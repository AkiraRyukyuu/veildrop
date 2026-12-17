"use client";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "./app-state";
import { Badge, Button, cn } from "./ui";
import { shortAddr } from "@/lib/encoding";

export function ModeToggle() {
  const { mode, setMode } = useApp();
  return (
    <div className="flex items-center rounded-xl border border-white/10 bg-black/40 p-1 text-xs font-semibold" role="radiogroup" aria-label="App mode">
      <button role="radio" aria-checked={mode === "live"} onClick={() => setMode("live")} className={cn("rounded-lg px-3 py-1.5 transition", mode === "live" ? "bg-emerald-400 text-zinc-950" : "text-zinc-400 hover:text-white")}>
        ● Live BSC
      </button>
      <button role="radio" aria-checked={mode === "preview"} onClick={() => setMode("preview")} className={cn("rounded-lg px-3 py-1.5 transition", mode === "preview" ? "bg-amber-400 text-zinc-950" : "text-zinc-400 hover:text-white")}>
        Preview Mode (Simulated)
      </button>
    </div>
  );
}

export function WalletButton() {
  const { mode, address, payAddress, wallets, scanWallets, connect, connecting, disconnect } = useApp();
  const [open, setOpen] = useState(false);
  if (mode === "preview") return <Badge tone="amber">Demo creator · no wallet needed</Badge>;
  if (address && payAddress) {
    return (
      <div className="flex items-center gap-2">
        <Badge tone="green">BSC · {shortAddr(address, 6, 4)}</Badge>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={disconnect}>Disconnect</Button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Button
        disabled={connecting}
        onClick={async () => {
          const list = wallets.length ? wallets : await scanWallets();
          if (list.length === 1) void connect(list[0]);
          else setOpen((o) => !o);
        }}
      >
        {connecting ? "Check your wallet…" : "Connect wallet"}
      </Button>
      {open ? (
        <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-white/10 bg-zinc-950 p-2 shadow-2xl">
          {wallets.length === 0 ? (
            <p className="p-3 text-sm text-zinc-400">No injected wallet found. Install OKX Wallet or MetaMask, or switch to Preview Mode.</p>
          ) : (
            wallets.map((w) => (
              <button key={w.id} onClick={() => { setOpen(false); void connect(w); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-zinc-100 hover:bg-white/5">
                {w.icon ? <img src={w.icon} alt="" className="h-6 w-6 rounded" /> : <span className="h-6 w-6 rounded bg-white/10" />}
                {w.name}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/5 bg-[#06080c]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-300 to-cyan-400 text-sm font-black text-zinc-950">V</span>
          <span className="text-lg font-bold tracking-tight text-white">VeilDrop</span>
          <span className="hidden text-xs text-zinc-500 sm:inline">private giveaways · AnomaPay on BNB Chain</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <ModeToggle />
          <WalletButton />
        </div>
      </div>
      <ModeBanner />
    </header>
  );
}

export function ModeBanner() {
  const { mode, hydrated } = useApp();
  if (!hydrated) return null;
  if (mode === "preview") {
    return (
      <div className="border-t border-amber-400/30 bg-amber-400/15 px-4 py-2 text-center text-xs font-semibold text-amber-200 sm:text-sm">
        PREVIEW MODE · SIMULATED — no wallet, no real funds, no onchain transactions. Switch to Live BSC to use real AnomaPay.
      </div>
    );
  }
  return (
    <div className="border-t border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-1.5 text-center text-xs text-emerald-200/90">
      LIVE · BNB Smart Chain mainnet (chainId 56) · real funds via AnomaPay
    </div>
  );
}
