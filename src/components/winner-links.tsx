"use client";
import { useSyncExternalStore } from "react";
import { Badge, CopyButton, TxLink } from "./ui";
import { claimUrl, type Giveaway } from "@/lib/store";
import { formatUnits, shortAddr } from "@/lib/encoding";

const noopSubscribe = () => () => {};

export function WinnerLinks({ giveaway }: { giveaway: Giveaway }) {
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
  const funded = !!giveaway.txHash;
  return (
    <ul className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10">
      {giveaway.winners.map((w) => {
        const url = claimUrl(giveaway, w, origin);
        const claimed = !!w.claimedTx;
        return (
          <li key={w.seed} className="flex flex-col gap-2 bg-black/20 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-white">{w.label}</span>
                <span className="text-xs text-zinc-400">{formatUnits(BigInt(w.amount), giveaway.decimals)} {giveaway.tokenSymbol}</span>
                {!funded ? <Badge tone="zinc">Not funded yet</Badge> : claimed ? <Badge tone="green">Claimed</Badge> : <Badge tone="cyan">Unclaimed</Badge>}
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-zinc-500" title={url}>{url.replace(/^https?:\/\//, "").slice(0, 32)}… · one-time address {shortAddr(w.payAddress, 6, 4)}</p>
              {claimed && w.claimedTx ? <p className="mt-1 text-[11px] text-zinc-500">Claim tx: <TxLink hash={w.claimedTx} simulated={giveaway.mode === "preview"} /></p> : null}
            </div>
            <div className="flex shrink-0 gap-2">
              <CopyButton value={url} label="Copy link" />
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/10">Open ↗</a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
