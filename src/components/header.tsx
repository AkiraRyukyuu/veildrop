"use client";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "./app-state";
import { Badge, Button, Dot, cn } from "./ui";
import { IconWallet, VeilMark } from "./icons";
import { shortAddr } from "@/lib/encoding";

export function ModeToggle() {
  const { mode, setMode } = useApp();
  return (
    <div className="flex items-center rounded-xl border border-white/10 bg-black/50 p-1 text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]" role="radiogroup" aria-label="App mode">
      <button role="radio" aria-checked={mode === "live"} onClick={() => setMode("live")} className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition", mode === "live" ? "bg-emerald-400 text-zinc-950 shadow-[0_6px_20px_-8px_rgba(16,185,129,0.9)]" : "text-zinc-400 hover:text-white")}>
        <span className={cn("h-1.5 w-1.5 rounded-full", mode === "live" ? "bg-zinc-950" : "bg-emerald-400")} />Live BSC
      </button>
      <button role="radio" aria-checked={mode === "preview"} onClick={() => setMode("preview")} className={cn("rounded-lg px-3 py-1.5 transition", mode === "preview" ? "bg-amber-400 text-zinc-950 shadow-[0_6px_20px_-8px_rgba(251,191,36,0.9)]" : "text-zinc-400 hover:text-white")}>
        Preview<span className="hidden sm:inline"> Mode (Simulated)</span><span className="sm:hidden"> (Sim)</span>
      </button>
    </div>
  );
}

export function WalletButton() {
  const { mode, address, payAddress, wallets, scanWallets, connect, connecting, disconnect } = useApp();
  const [open, setOpen] = useState(false);
  if (mode === "preview") return <span className="hidden sm:inline-flex"><Badge tone="amber">Demo creator · no wallet</Badge></span>;
  if (address && payAddress) {
    return (
      <div className="flex items-center gap-1">
        <span className="flex h-9 items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-3 font-mono text-xs text-emerald-200"><Dot tone="green" />{shortAddr(address, 6, 4)}</span>
        <Button variant="ghost" size="sm" onClick={disconnect}>Disconnect</Button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Button
        size="md"
        disabled={connecting}
        onClick={async () => {
          const list = wallets.length ? wallets : await scanWallets();
          if (list.length === 1) void connect(list[0]);
          else setOpen((o) => !o);
        }}
      >
        <IconWallet className="h-4 w-4" />
        {connecting ? "Check wallet…" : "Connect"}
      </Button>
      {open ? (
        <div className="vd-glass absolute right-0 z-30 mt-2 w-64 rounded-2xl p-2">
          {wallets.length === 0 ? (
            <p className="p-3 text-sm text-zinc-400">No injected wallet found. Install OKX Wallet or MetaMask, or switch to Preview Mode.</p>
          ) : (
            wallets.map((w) => (
              <button key={w.id} onClick={() => { setOpen(false); void connect(w); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-zinc-100 hover:bg-white/[0.06]">
                {w.icon ? <img src={w.icon} alt="" className="h-6 w-6 rounded-md" /> : <span className="h-6 w-6 rounded-md bg-white/10" />}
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
    <header className="relative z-20 sm:sticky sm:top-0 border-b border-white/[0.06] bg-[#05070B]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <VeilMark className="h-9 w-9 drop-shadow-[0_0_14px_rgba(34,211,238,0.35)] transition group-hover:scale-105" />
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight text-white">VeilDrop</span>
            <span className="hidden text-[11px] text-zinc-500 sm:block">Private giveaways · AnomaPay × BNB Chain</span>
          </span>
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-2">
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
      <div className="border-t border-amber-400/30 bg-[repeating-linear-gradient(135deg,rgba(251,191,36,0.16)_0_12px,rgba(251,191,36,0.1)_12px_24px)] px-4 py-2 text-center text-xs font-semibold tracking-wide text-amber-200 sm:text-sm">
        PREVIEW MODE · SIMULATED — no wallet, no real funds, no onchain transactions
      </div>
    );
  }
  return (
    <div className="border-t border-emerald-400/15 bg-emerald-400/[0.05] px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-emerald-200/90">
      <span className="inline-flex items-center gap-2"><Dot tone="green" pulse />LIVE · BNB Smart Chain mainnet (chainId 56) · real funds via AnomaPay</span>
    </div>
  );
}
