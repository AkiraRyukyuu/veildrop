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

  const giveaways = useMemo(() => {
    if (mode === "live") return live;
    return preview.giveaways.map((g) => ({
      ...g,
      winners: g.winners.map((w) => (preview.claims[w.seed] ? { ...w, claimedTx: preview.claims[w.seed].tx, claimedAt: preview.claims[w.seed].at } : w)),
    }));
  }, [mode, live, preview]);

  const value = useMemo(() => ({ giveaways, upsert, remove, refreshClaims, checking, checkError }), [giveaways, upsert, remove, refreshClaims, checking, checkError]);
  return <GCtx.Provider value={value}>{children}</GCtx.Provider>;
}
