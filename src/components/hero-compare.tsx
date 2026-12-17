"use client";
import { useEffect, useState } from "react";
import { cn } from "./ui";
import { IconAlert, IconCheck, IconCube, IconEnvelope, IconEye, IconLock, IconShield } from "./icons";

const exposed = [
  { to: "0x7f3a…c91E", amt: "50.00", tag: "@cryptokid" },
  { to: "0x2b9d…04aF", amt: "25.00", tag: "@moonmaxi" },
  { to: "0xe41c…7d22", amt: "25.00", tag: "@degenlina" },
];

export function HeroCompare() {
  const [mode, setMode] = useState<"exposed" | "shielded">("exposed");
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setMode((m) => (m === "exposed" ? "shielded" : "exposed")), 4200);
    return () => clearInterval(t);
  }, [auto]);
  const pick = (m: "exposed" | "shielded") => { setAuto(false); setMode(m); };
  const isExposed = mode === "exposed";

  return (
    <div className="relative">
      <div aria-hidden className={cn("absolute -inset-6 -z-10 rounded-[40px] blur-3xl transition-colors duration-700", isExposed ? "bg-rose-500/10" : "bg-emerald-400/15")} />
      <div className="vd-glass overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/10" /><span className="h-2.5 w-2.5 rounded-full bg-white/10" /><span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          </div>
          <p className="truncate font-mono text-[11px] text-zinc-500">bscscan.com/address/0xA11c…creator</p>
          <span className="font-mono text-[11px] text-[#F3BA2F]">BSC</span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black/40 p-1" role="tablist" aria-label="Compare public transfer and VeilDrop">
            <button role="tab" aria-selected={isExposed} onClick={() => pick("exposed")} className={cn("flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition sm:text-xs", isExposed ? "bg-rose-500/15 text-rose-200 shadow-[inset_0_0_0_1px_rgba(251,113,133,0.35)]" : "text-zinc-500 hover:text-zinc-300")}>
              <IconEye className="h-3.5 w-3.5" />Public transfer · Exposed
            </button>
            <button role="tab" aria-selected={!isExposed} onClick={() => pick("shielded")} className={cn("flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition sm:text-xs", !isExposed ? "bg-emerald-400/15 text-emerald-200 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.35)]" : "text-zinc-500 hover:text-zinc-300")}>
              <IconShield className="h-3.5 w-3.5" />VeilDrop · Shielded
            </button>
          </div>

          <div className="relative mt-4 min-h-[300px]">
            {isExposed ? (
              <div key="exposed" className="vd-fade-up space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-rose-400/25 bg-rose-500/[0.06] px-3 py-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-rose-200"><IconAlert className="h-3.5 w-3.5" />Creator wallet doxxed</span>
                  <span className="font-mono text-[11px] text-rose-200/80">0xA11c…9f3B</span>
                </div>
                {exposed.map((r) => (
                  <div key={r.to} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5">
                    <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">Transfer</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-zinc-200">→ {r.to}</p>
                      <p className="text-[11px] text-rose-300/90">linked to {r.tag} in replies</p>
                    </div>
                    <span className="vd-num text-sm font-semibold text-white">{r.amt} <span className="text-[11px] text-zinc-500">USDT</span></span>
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  {["Winners public", "Amounts public", "Treasury traceable"].map((t) => (
                    <div key={t} className="rounded-lg border border-rose-400/20 bg-rose-500/[0.05] px-1 py-2 text-[10px] font-semibold text-rose-200 sm:text-[11px]">✕ {t}</div>
                  ))}
                </div>
              </div>
            ) : (
              <div key="shielded" className="vd-fade-up space-y-2.5">
                <div className="flex items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-300"><IconCube className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-emerald-100">1 call → AnomaPay Protocol Adapter</p>
                    <p className="truncate font-mono text-[11px] text-emerald-200/70">0x96F7…D053b · execute(transaction)</p>
                  </div>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300"><IconCheck className="h-3 w-3" />ZK proof</span>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5">
                  <p className="mb-1.5 text-[11px] text-zinc-500">Commitments (opaque)</p>
                  <p className="break-all font-mono text-[11px] leading-relaxed text-zinc-400">0x3a9f…e1c7 · 0xb07d…22f9 · 0x51ce…8a04 · 0xd6e2…0b3c</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="vd-envelope rounded-xl px-2 py-3 text-center">
                      <IconEnvelope className="mx-auto h-5 w-5 text-emerald-300" />
                      <p className="mt-1.5 text-[11px] font-semibold text-white">Envelope #{i}</p>
                      <p className="flex items-center justify-center gap-1 font-mono text-[10px] text-zinc-500"><IconLock className="h-3 w-3" />sealed</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  {["Winners hidden", "Amounts hidden", "No link to you"].map((t) => (
                    <div key={t} className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.05] px-1 py-2 text-[10px] font-semibold text-emerald-200 sm:text-[11px]">✓ {t}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
