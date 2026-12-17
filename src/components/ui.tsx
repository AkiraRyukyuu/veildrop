"use client";
import { useEffect, useState, type ReactNode } from "react";
import { BSC_EXPLORER } from "@/lib/config";
import { shortAddr } from "@/lib/encoding";
import type { ProgressStatus } from "@/lib/anoma";
import { IconAlert, IconCheck, IconCopy, IconEyeOff, IconEye, IconExternal, IconLock } from "./icons";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={cn("vd-glass rounded-3xl p-5 sm:p-7", className)}>{children}</section>;
}

export function CardTitle({ children, hint, right, step, icon }: { children: ReactNode; hint?: ReactNode; right?: ReactNode; step?: string; icon?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-emerald-400/15 to-cyan-400/5 text-emerald-300">{icon}</span> : null}
        <div className="min-w-0">
          {step ? <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-emerald-300/80">{step}</p> : null}
          <h2 className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">{children}</h2>
          {hint ? <p className="mt-1 max-w-prose text-sm leading-relaxed text-zinc-400">{hint}</p> : null}
        </div>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

type BadgeTone = "green" | "amber" | "zinc" | "red" | "cyan" | "violet" | "gold";
const tones: Record<BadgeTone, string> = {
  green: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  zinc: "border-white/12 bg-white/[0.04] text-zinc-300",
  red: "border-rose-400/35 bg-rose-500/10 text-rose-300",
  cyan: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  violet: "border-violet-400/30 bg-violet-400/10 text-violet-300",
  gold: "border-[#F3BA2F]/35 bg-[#F3BA2F]/10 text-[#F7CF6A]",
};
export function Badge({ tone = "zinc", children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide", tones[tone], className)}>{children}</span>;
}

export function Dot({ tone = "green", pulse }: { tone?: "green" | "cyan" | "amber" | "red" | "zinc"; pulse?: boolean }) {
  const c = { green: "bg-emerald-400", cyan: "bg-cyan-300", amber: "bg-amber-300", red: "bg-rose-400", zinc: "bg-zinc-500" }[tone];
  return (
    <span className="relative inline-flex h-2 w-2">
      {pulse ? <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", c)} /> : null}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", c)} />
    </span>
  );
}

export function StatusPill({ state }: { state: "unfunded" | "unclaimed" | "claimed" }) {
  if (state === "claimed") return <Badge tone="green" className="shadow-[0_0_18px_-4px_rgba(16,185,129,0.7)]"><IconCheck className="h-3 w-3" />Claimed</Badge>;
  if (state === "unclaimed") return <Badge tone="cyan" className="shadow-[0_0_18px_-4px_rgba(34,211,238,0.6)]"><Dot tone="cyan" pulse />Unclaimed</Badge>;
  return <Badge tone="zinc"><Dot tone="zinc" />Not funded yet</Badge>;
}

export function Button({
  children, onClick, disabled, variant = "primary", className, type = "button", title, size = "md",
}: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "ghost" | "danger" | "gold"; className?: string; type?: "button" | "submit"; title?: string; size?: "sm" | "md" | "lg";
}) {
  const v = {
    primary: "bg-gradient-to-b from-emerald-300 to-emerald-500 text-zinc-950 shadow-[0_10px_30px_-12px_rgba(16,185,129,0.8),inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-110 disabled:from-emerald-400/30 disabled:to-emerald-500/30 disabled:text-zinc-900/60 disabled:shadow-none",
    secondary: "border border-white/12 bg-white/[0.05] text-white hover:border-white/20 hover:bg-white/[0.09] disabled:opacity-50",
    ghost: "text-zinc-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-50",
    danger: "border border-rose-400/30 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20",
    gold: "bg-gradient-to-b from-[#F7CF6A] to-[#F3BA2F] text-zinc-950 shadow-[0_10px_30px_-12px_rgba(243,186,47,0.7)] hover:brightness-110 disabled:opacity-40",
  }[variant];
  const s = { sm: "h-8 px-3 text-xs rounded-lg", md: "h-10 px-4 text-sm rounded-xl", lg: "h-12 px-6 text-[15px] rounded-2xl" }[size];
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled} className={cn("inline-flex items-center justify-center gap-2 font-semibold transition duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100", s, v, className)}>
      {children}
    </button>
  );
}

export function CopyButton({ value, label = "Copy", className, variant = "chip" }: { value: string; label?: string; className?: string; variant?: "chip" | "primary" }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const t = document.createElement("textarea");
      t.value = value;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1600);
  };
  const cls = variant === "primary"
    ? "h-9 rounded-xl bg-white text-zinc-950 hover:bg-emerald-200 px-3 text-xs font-semibold"
    : "h-8 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 text-xs font-medium text-zinc-200 hover:border-white/20 hover:bg-white/10";
  return (
    <button type="button" onClick={copy} className={cn("inline-flex shrink-0 items-center gap-1.5 transition", cls, className)}>
      {done ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
      {done ? "Copied" : label}
    </button>
  );
}

export function TxLink({ hash, simulated }: { hash?: string | null; simulated?: boolean }) {
  if (!hash) return <span className="text-zinc-500">pending</span>;
  if (simulated) return <span className="font-mono text-xs text-amber-300" title="Simulated hash, not on BscScan">{shortAddr(hash, 8, 6)} · simulated</span>;
  return (
    <a className="inline-flex items-center gap-1 font-mono text-xs text-cyan-300 underline decoration-cyan-300/30 underline-offset-2 hover:text-cyan-200" href={BSC_EXPLORER + "/tx/" + hash} target="_blank" rel="noreferrer">
      {shortAddr(hash, 8, 6)}<IconExternal className="h-3 w-3" />
    </a>
  );
}

const STEPS: { key: ProgressStatus; label: string; hint: string }[] = [
  { key: "submitting", label: "Submit", hint: "Sending the shielded transaction request" },
  { key: "queued", label: "Queued", hint: "Waiting for a prover" },
  { key: "proving", label: "ZK proving", hint: "Generating the zero-knowledge proof (~60s)" },
  { key: "submitted", label: "Settling on BSC", hint: "Proof verified, settling onchain" },
  { key: "completed", label: "Confirmed", hint: "Confirmed on BNB Chain" },
];
const order: Record<ProgressStatus, number> = { submitting: 0, queued: 1, proving: 2, proven: 3, submitted: 3, completed: 4, failed: -1 };

export function ProgressSteps({ status, startedAt, simulated }: { status: ProgressStatus | null; startedAt?: number | null; simulated?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const running = !!status && status !== "completed" && status !== "failed";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (!status) return null;
  const idx = order[status];
  const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : null;
  const pct = status === "failed" ? 0 : Math.min(100, ((idx + (status === "completed" ? 0 : 0.5)) / 4) * 100);
  return (
    <div className="vd-inset vd-fade-up overflow-hidden rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="flex items-center gap-2 font-medium text-zinc-300">
          {status === "failed" ? <Dot tone="red" /> : status === "completed" ? <Dot tone="green" /> : <Dot tone="cyan" pulse />}
          {simulated ? "Simulated proving timeline" : "Live AnomaPay ZK proving"}
        </span>
        {elapsed !== null ? <span className="vd-num text-zinc-400">{elapsed}s</span> : null}
      </div>
      <div className="mb-4 h-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div className={cn("h-full rounded-full transition-all duration-700", status === "failed" ? "bg-rose-400" : "bg-gradient-to-r from-emerald-400 to-cyan-300")} style={{ width: pct + "%" }} />
      </div>
      <ol className="grid grid-cols-5 gap-1">
        {STEPS.map((s, i) => {
          const state = status === "failed" ? (i === 0 ? "done" : "todo") : i < idx ? "done" : i === idx ? (status === "completed" ? "done" : "active") : "todo";
          return (
            <li key={s.key} className="flex flex-col items-center gap-1.5 text-center">
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-semibold transition",
                state === "done" && "border-emerald-400/50 bg-emerald-400/15 text-emerald-300",
                state === "active" && "vd-pulse border-cyan-300/70 bg-cyan-300/10 text-cyan-200",
                state === "todo" && "border-white/10 text-zinc-600")}>{state === "done" ? <IconCheck className="h-3.5 w-3.5" /> : i + 1}</span>
              <span className={cn("text-[10px] leading-tight sm:text-[11px]", state === "todo" ? "text-zinc-600" : "text-zinc-200")}>{s.label}</span>
            </li>
          );
        })}
      </ol>
      {running ? <p className="mt-3 text-center text-xs text-zinc-400">{STEPS[Math.max(0, Math.min(idx, 4))].hint}</p> : null}
    </div>
  );
}

export function PrivacyCompare({ compact }: { compact?: boolean }) {
  const publicItems = [
    "An AnomaPay protocol adapter call",
    "A verified zero-knowledge proof",
    "Opaque commitments & nullifiers",
    "Encrypted blobs only recipients can open",
    "Shield / withdraw edges (wallet + amount)",
  ];
  const privateItems = [
    "Who the winners are",
    "How much each winner received",
    "How many winners were paid",
    "Which link belongs to whom",
    "Any link between you and winners",
  ];
  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-2" : "md:grid-cols-2")}>
      <div className="vd-inset rounded-2xl p-4">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-200"><IconEye className="h-4 w-4 text-zinc-400" />What BscScan sees</p>
        <ul className="space-y-2 text-sm text-zinc-400">{publicItems.map((x) => <li key={x} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-zinc-600" />{x}</li>)}</ul>
      </div>
      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4 shadow-[inset_0_1px_0_rgba(110,231,183,0.08)]">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-200"><IconEyeOff className="h-4 w-4" />What stays private</p>
        <ul className="space-y-2 text-sm text-emerald-50/80">{privateItems.map((x) => <li key={x} className="flex gap-2"><IconCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />{x}</li>)}</ul>
      </div>
    </div>
  );
}

export function SecurityWarning() {
  return (
    <div className="flex gap-3 rounded-2xl border border-[#F3BA2F]/30 bg-gradient-to-r from-[#F3BA2F]/[0.09] to-transparent p-4 text-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3BA2F]/15 text-[#F7CF6A]"><IconLock className="h-4 w-4" /></span>
      <div>
        <p className="font-semibold text-[#F7CF6A]">Claim links work like cash</p>
        <p className="mt-0.5 text-zinc-300/80">Anyone holding a link can claim it. DM each link only to its winner. Never post links publicly or in group chats.</p>
      </div>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <div className="flex gap-2 break-words rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200"><IconAlert className="mt-0.5 h-4 w-4 shrink-0" /><div className="min-w-0">{children}</div></div>;
}

export const inputCls = "h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-emerald-400/50 focus:ring-4 focus:ring-emerald-400/10 disabled:opacity-60";
