"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./app-state";
import { useGiveaways } from "./giveaways-state";
import { Badge, Button, Card, CardTitle, Dot, ErrorBox, TxLink } from "./ui";
import { IconCube, IconDownload, IconEnvelope, IconRefresh, IconUpload } from "./icons";
import { WinnerLinks } from "./winner-links";
import { bigintReplacer, formatUnits } from "@/lib/encoding";

export function Dashboard() {
  const { mode, keyring } = useApp();
  const { giveaways, refreshClaims, checking, checkError, remove, importGiveaways } = useGiveaways();
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ioErr, setIoErr] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "live" || !keyring) return;
    void refreshClaims();
    const t = setInterval(() => void refreshClaims(), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, keyring, giveaways.length]);

  const exportJson = () => {
    setIoErr(null);
    const payload = { app: "veildrop", version: 1, mode, exportedAt: new Date().toISOString(), giveaways };
    const blob = new Blob([JSON.stringify(payload, bigintReplacer, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "veildrop-" + mode + "-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setNote("Backup downloaded. It contains claim links, so keep it as safe as cash.");
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setIoErr(null); setNote(null);
    try {
      const data = JSON.parse(await f.text());
      const r = await importGiveaways(data);
      setNote("Imported: " + r.added + " new, " + r.updated + " merged" + (r.skipped ? ", " + r.skipped + " skipped (other mode or invalid)" : "") + ".");
    } catch (e) {
      setIoErr("Import failed: " + (e instanceof Error ? e.message : String(e)));
    } finally { if (fileRef.current) fileRef.current.value = ""; }
  };

  const totals = giveaways.reduce((s, g) => ({ links: s.links + g.winners.length, claimed: s.claimed + g.winners.filter((w) => w.claimedTx).length }), { links: 0, claimed: 0 });

  return (
    <Card>
      <CardTitle
        step="Step 03"
        icon={<IconCube className="h-5 w-5" />}
        hint={mode === "live" ? "Stored encrypted in this browser with your AnomaPay storage key. A link flips to Claimed once its note's nullifier appears onchain (Galileo indexer)." : "Simulated giveaways stored in this browser."}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {mode === "live" ? <Button variant="secondary" size="sm" onClick={() => void refreshClaims()} disabled={checking}><IconRefresh className={checking ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />{checking ? "Checking…" : "Check claims"}</Button> : <Badge tone="amber">Simulated</Badge>}
            <Button variant="secondary" size="sm" onClick={exportJson} disabled={giveaways.length === 0}><IconDownload className="h-3.5 w-3.5" />Export JSON</Button>
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><IconUpload className="h-3.5 w-3.5" />Import JSON</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Import JSON backup" onChange={(e) => void onFile(e.target.files?.[0])} />
          </div>
        }
      >
        Envelope dashboard
      </CardTitle>
      {giveaways.length > 0 ? (
        <div className="mb-5 grid grid-cols-3 gap-3">
          {[[String(giveaways.length), "giveaways"], [String(totals.links), "sealed links"], [totals.claimed + "/" + totals.links, "opened"]].map(([a, b]) => (
            <div key={b} className="vd-inset rounded-2xl px-4 py-3"><p className="vd-num text-2xl font-semibold text-white">{a}</p><p className="text-[11px] text-zinc-500">{b}</p></div>
          ))}
        </div>
      ) : null}
      <div className="space-y-2">
        <ErrorBox>{checkError}</ErrorBox>
        <ErrorBox>{ioErr}</ErrorBox>
        {note ? <p className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-3 py-2 text-xs text-cyan-100">{note}</p> : null}
      </div>
      {giveaways.length === 0 ? (
        <div className="vd-inset flex flex-col items-center rounded-2xl px-6 py-10 text-center">
          <IconEnvelope className="h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-400">No giveaways yet. Seal one above, or import a JSON backup.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {giveaways.map((g) => {
            const claimed = g.winners.filter((w) => w.claimedTx).length;
            const total = g.winners.reduce((s, w) => s + BigInt(w.amount), 0n);
            return (
              <div key={g.id} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.06] pb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-display text-lg font-semibold text-white">{g.title}</p>
                      {g.mode === "preview" ? <Badge tone="amber">Simulated</Badge> : <Badge tone="green"><Dot tone="green" />Live</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {new Date(g.createdAt).toLocaleString()} · <span className="vd-num text-zinc-300">{formatUnits(total, g.decimals)}</span> {g.tokenSymbol} · <span className="font-semibold text-emerald-300">{claimed}/{g.winners.length} claimed</span> · funding tx <TxLink hash={g.txHash} simulated={g.mode === "preview"} />
                    </p>
                  </div>
                  {g.mode === "preview" || !g.txHash ? <Button variant="ghost" size="sm" onClick={() => { if (confirm("Remove this giveaway from this browser?" + (g.mode === "live" ? " Unclaimed links can no longer be recovered." : ""))) void remove(g.id); }}>Remove</Button> : null}
                </div>
                <WinnerLinks giveaway={g} />
              </div>
            );
          })}
        </div>
      )}
      {mode === "live" && giveaways.length > 0 ? (
        <p className="mt-5 text-xs text-zinc-500">On BscScan, a giveaway shows up as one AnomaPay protocol-adapter call with a ZK proof. No winner address and no individual amount is visible.</p>
      ) : null}
    </Card>
  );
}
