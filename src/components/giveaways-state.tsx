"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useApp } from "./app-state";
import { loadLiveGiveaways, saveLiveGiveaways, type Giveaway } from "@/lib/store";
import { checkNullifiers } from "@/lib/anoma";

type Ctx = {
  giveaways: Giveaway[];
  upsert: (g: Giveaway) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refreshClaims: () => Promise<void>;
  checking: boolean;
  checkError: string | null;
  importGiveaways: (data: unknown) => Promise<{ added: number; updated: number; skipped: number }>;
};
const GCtx = createContext<Ctx | null>(null);
export const useGiveaways = () => {
  const c = useContext(GCtx);
  if (!c) throw new Error("useGiveaways must be inside <GiveawaysProvider>");
  return c;
};

export function GiveawaysProvider({ children }: { children: ReactNode }) {
  const { mode, keyring, payAddress, preview, updatePreview } = useApp();
  const [live, setLive] = useState<Giveaway[]>([]);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  useEffect(() => {
    if (!keyring || !payAddress) { setLive([]); return; }
    loadLiveGiveaways(keyring, payAddress).then(setLive);
  }, [keyring, payAddress]);

  const persistLive = useCallback(async (list: Giveaway[]) => {
    setLive(list);
    if (keyring && payAddress) await saveLiveGiveaways(keyring, payAddress, list);
  }, [keyring, payAddress]);

  const upsert = useCallback(async (g: Giveaway) => {
    if (g.mode === "preview") {
      updatePreview((s) => ({ ...s, giveaways: [g, ...s.giveaways.filter((x) => x.id !== g.id)] }));
      return;
    }
    const list = [g, ...live.filter((x) => x.id !== g.id)];
    await persistLive(list);
  }, [live, persistLive, updatePreview]);

  const remove = useCallback(async (id: string) => {
    if (mode === "preview") { updatePreview((s) => ({ ...s, giveaways: s.giveaways.filter((x) => x.id !== id) })); return; }
    await persistLive(live.filter((x) => x.id !== id));
  }, [mode, live, persistLive, updatePreview]);

  const refreshClaims = useCallback(async () => {
    if (mode === "preview") return;
    const nfs = live.flatMap((g) => g.winners.filter((w) => w.claimNullifier && !w.claimedTx).map((w) => w.claimNullifier as string));
    if (nfs.length === 0) return;
    setChecking(true); setCheckError(null);
    try {
      const spent = await checkNullifiers(nfs);
      if (spent.size === 0) return;
      const next = live.map((g) => ({
        ...g,
        winners: g.winners.map((w) => (w.claimNullifier && spent.has(w.claimNullifier) ? { ...w, claimedTx: spent.get(w.claimNullifier) ?? null, claimedAt: w.claimedAt ?? Date.now() } : w)),
      }));
      await persistLive(next);
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : String(e));
    } finally { setChecking(false); }
  }, [mode, live, persistLive]);

  const importGiveaways = useCallback(async (data: unknown) => {
    const raw = (data && typeof data === "object" && !Array.isArray(data) && Array.isArray((data as { giveaways?: unknown }).giveaways))
      ? (data as { giveaways: unknown[] }).giveaways
      : Array.isArray(data) ? data : null;
    if (!raw) throw new Error("Not a VeilDrop backup file (expected a giveaways list)");
    const valid = raw.filter(isGiveaway);
    const mine = valid.filter((x) => x.mode === mode);
    if (mode === "live" && (!keyring || !payAddress) && mine.length) throw new Error("Connect & unlock your wallet before importing live giveaways");
    const current = mode === "live" ? live : preview.giveaways;
    let added = 0, updated = 0;
    const byId = new Map(current.map((x) => [x.id, x] as const));
    for (const imp of mine) {
      const ex = byId.get(imp.id);
      if (!ex) { byId.set(imp.id, imp); added++; continue; }
      const winners = ex.winners.map((w) => {
        const iw = imp.winners.find((z) => z.seed === w.seed);
        return iw && !w.claimedTx && iw.claimedTx ? { ...w, claimedTx: iw.claimedTx, claimedAt: iw.claimedAt } : w;
      });
      byId.set(imp.id, { ...ex, txHash: ex.txHash ?? imp.txHash, requestId: ex.requestId ?? imp.requestId, winners });
      updated++;
    }
    const list = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
    if (mode === "live") await persistLive(list);
    else updatePreview((s) => ({ ...s, giveaways: list }));
    return { added, updated, skipped: raw.length - mine.length };
  }, [mode, keyring, payAddress, live, preview.giveaways, persistLive, updatePreview]);

  const giveaways = useMemo(() => {
    if (mode === "live") return live;
    return preview.giveaways.map((g) => ({
      ...g,
      winners: g.winners.map((w) => (preview.claims[w.seed] ? { ...w, claimedTx: preview.claims[w.seed].tx, claimedAt: preview.claims[w.seed].at } : w)),
    }));
  }, [mode, live, preview]);

  const value = useMemo(() => ({ giveaways, upsert, remove, refreshClaims, checking, checkError, importGiveaways }), [giveaways, upsert, remove, refreshClaims, checking, checkError, importGiveaways]);
  return <GCtx.Provider value={value}>{children}</GCtx.Provider>;
}

function isGiveaway(x: unknown): x is Giveaway {
  if (!x || typeof x !== "object") return false;
  const g = x as Record<string, unknown>;
  if (typeof g.id !== "string" || (g.mode !== "live" && g.mode !== "preview") || typeof g.title !== "string") return false;
  if (typeof g.tokenSymbol !== "string" || typeof g.tokenAddress !== "string" || typeof g.decimals !== "number" || typeof g.createdAt !== "number") return false;
  if (!Array.isArray(g.winners) || g.winners.length === 0) return false;
  return g.winners.every((w: unknown) => {
    if (!w || typeof w !== "object") return false;
    const v = w as Record<string, unknown>;
    return typeof v.label === "string" && typeof v.amount === "string" && /^\d+$/.test(v.amount) && typeof v.seed === "string" && v.seed.length > 20 && typeof v.payAddress === "string";
  });
}
