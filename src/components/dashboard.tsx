"use client";
import { useEffect } from "react";
import { useApp } from "./app-state";
import { useGiveaways } from "./giveaways-state";
import { Badge, Button, Card, CardTitle, ErrorBox, TxLink } from "./ui";
import { WinnerLinks } from "./winner-links";
import { formatUnits } from "@/lib/encoding";

export function Dashboard() {
  const { mode, keyring } = useApp();
  const { giveaways, refreshClaims, checking, checkError, remove } = useGiveaways();

  useEffect(() => {
    if (mode !== "live" || !keyring) return;
    void refreshClaims();
    const t = setInterval(() => void refreshClaims(), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, keyring, giveaways.length]);

  return (
    <Card>
      <CardTitle
        hint={mode === "live" ? "Stored encrypted in this browser with your AnomaPay storage key. Claim status is read from the Galileo indexer (a link is Claimed once its note's nullifier appears onchain)." : "Simulated giveaways stored in this browser."}
        right={mode === "live" ? <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => void refreshClaims()} disabled={checking}>{checking ? "Checking…" : "Check claims"}</Button> : <Badge tone="amber">Simulated</Badge>}
      >
        3 · Giveaway dashboard
      </CardTitle>
      <ErrorBox>{checkError}</ErrorBox>
      {giveaways.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-500">No giveaways yet. Create one above.</p>
      ) : (
        <div className="space-y-5">
          {giveaways.map((g) => {
            const claimed = g.winners.filter((w) => w.claimedTx).length;
            const total = g.winners.reduce((s, w) => s + BigInt(w.amount), 0n);
            return (
              <div key={g.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">{g.title}</p>
                    <p className="text-xs text-zinc-500">
                      {new Date(g.createdAt).toLocaleString()} · {formatUnits(total, g.decimals)} {g.tokenSymbol} · {claimed}/{g.winners.length} claimed · funding tx <TxLink hash={g.txHash} simulated={g.mode === "preview"} />
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {g.mode === "preview" ? <Badge tone="amber">Simulated</Badge> : <Badge tone="green">Live</Badge>}
                    {g.mode === "preview" || !g.txHash ? <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => { if (confirm("Remove this giveaway from this browser?" + (g.mode === "live" ? " Unclaimed links can no longer be recovered." : ""))) void remove(g.id); }}>Remove</Button> : null}
                  </div>
                </div>
                <WinnerLinks giveaway={g} />
              </div>
            );
          })}
        </div>
      )}
      {mode === "live" && giveaways.length > 0 ? (
        <p className="mt-4 text-xs text-zinc-500">On BscScan, a giveaway shows up as one AnomaPay protocol-adapter call with a ZK proof. No winner address and no individual amount is visible.</p>
      ) : null}
    </Card>
  );
}
