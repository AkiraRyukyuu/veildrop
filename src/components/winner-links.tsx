"use client";
import { useSyncExternalStore } from "react";
import { CopyButton, StatusPill, TxLink, cn } from "./ui";
import { IconEnvelope, IconExternal, IconLock } from "./icons";
import { claimUrl, type Giveaway } from "@/lib/store";
import { formatUnits, shortAddr } from "@/lib/encoding";

const noopSubscribe = () => () => {};

export function WinnerLinks({ giveaway }: { giveaway: Giveaway }) {
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
  const funded = !!giveaway.txHash;
  return (
    <div className="@container"><ul className="grid gap-3 @lg:grid-cols-2 @2xl:grid-cols-3">
      {giveaway.winners.map((w, i) => {
        const url = claimUrl(giveaway, w, origin);
        const claimed = !!w.claimedTx;
        return (
          <li key={w.seed} className={cn("vd-envelope flex flex-col rounded-2xl p-4", claimed && "opacity-80")}>
            <div className="relative flex items-start justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl border", claimed ? "border-white/10 bg-white/5 text-zinc-400" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300")}>
                  <IconEnvelope className="h-4 w-4" />
                </span>
                <span className="leading-tight">
                  <span className="block font-mono text-[10px] font-semibold tracking-[0.18em] text-zinc-500">SLOT {String(i + 1).padStart(2, "0")}</span>
                  <span className="block max-w-[9rem] truncate text-sm font-medium text-white">{w.label}</span>
                </span>
              </span>
              <StatusPill state={!funded ? "unfunded" : claimed ? "claimed" : "unclaimed"} />
            </div>
            <p className="vd-num relative mt-4 text-[26px] font-semibold leading-none text-white">
              {formatUnits(BigInt(w.amount), giveaway.decimals)} <span className="text-sm font-medium text-zinc-500">{giveaway.tokenSymbol}</span>
            </p>
            <div className="vd-perf relative my-3" />
            <p className="relative flex items-center gap-1.5 truncate font-mono text-[10px] text-zinc-500" title={url}>
              <IconLock className="h-3 w-3 shrink-0" />one-time {shortAddr(w.payAddress, 6, 4)}
            </p>
            {claimed && w.claimedTx ? <p className="relative mt-1 text-[11px] text-zinc-500">Claim tx <TxLink hash={w.claimedTx} simulated={giveaway.mode === "preview"} /></p> : null}
            <div className="relative mt-auto flex gap-2 pt-3">
              <CopyButton value={url} label="Copy DM Link" variant="primary" className="flex-1" />
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-xs font-semibold text-zinc-200 transition hover:bg-white/10">Open<IconExternal className="h-3 w-3" /></a>
            </div>
          </li>
        );
      })}
    </ul></div>
  );
}
