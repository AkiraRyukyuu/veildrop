"use client";
import { useEffect, useState, type ReactNode } from "react";
import { BSC_EXPLORER } from "@/lib/config";
import { shortAddr } from "@/lib/encoding";
import type { ProgressStatus } from "@/lib/anoma";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.02)] backdrop-blur sm:p-6", className)}>{children}</section>;
}

export function CardTitle({ children, hint, right }: { children: ReactNode; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-white">{children}</h2>
        {hint ? <p className="mt-1 text-sm text-zinc-400">{hint}</p> : null}
      </div>
      {right}
    </div>
  );
}

type BadgeTone = "green" | "amber" | "zinc" | "red" | "cyan" | "violet";
const tones: Record<BadgeTone, string> = {
  green: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  zinc: "border-white/15 bg-white/5 text-zinc-300",
  red: "border-rose-400/30 bg-rose-400/10 text-rose-300",
  cyan: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  violet: "border-violet-400/30 bg-violet-400/10 text-violet-300",
};
export function Badge({ tone = "zinc", children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

export function Button({
  children, onClick, disabled, variant = "primary", className, type = "button", title,
}: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "ghost" | "danger"; className?: string; type?: "button" | "submit"; title?: string;
}) {
  const v = {
    primary: "bg-emerald-400 text-zinc-950 hover:bg-emerald-300 disabled:bg-emerald-400/40",
    secondary: "border border-white/15 bg-white/5 text-white hover:bg-white/10 disabled:opacity-50",
    ghost: "text-zinc-300 hover:bg-white/5 hover:text-white disabled:opacity-50",
    danger: "border border-rose-400/30 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20",
  }[variant];
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled} className={cn("inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed", v, className)}>
      {children}
    </button>
  );
}

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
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
        setTimeout(() => setDone(false), 1500);
      }}
      className={cn("inline-flex shrink-0 items-center rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-white/10", className)}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

export function TxLink({ hash, simulated }: { hash?: string | null; simulated?: boolean }) {
  if (!hash) return <span className="text-zinc-500">pending</span>;
  if (simulated) return <span className="font-mono text-xs text-amber-300" title="Simulated hash, not on BscScan">{shortAddr(hash, 10, 6)} (simulated)</span>;
  return (
    <a className="font-mono text-xs text-cyan-300 underline decoration-cyan-300/30 underline-offset-2 hover:text-cyan-200" href={BSC_EXPLORER + "/tx/" + hash} target="_blank" rel="noreferrer">
      {shortAddr(hash, 10, 6)} ↗
    </a>
  );
}

const STEPS: { key: ProgressStatus; label: string; hint: string }[] = [
  { key: "submitting", label: "Submit", hint: "Sending the shielded transaction request" },
  { key: "queued", label: "Queued", hint: "Waiting for a prover" },
  { key: "proving", label: "ZK proving", hint: "Generating the zero-knowledge proof (~60s)" },
  { key: "submitted", label: "Settling on BSC", hint: "Proof verified, settling onchain" },
  { key: "completed", label: "Done", hint: "Confirmed on BNB Chain" },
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
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
        <span>{simulated ? "Simulated proving timeline" : "Live AnomaPay proving"}</span>
        {elapsed !== null ? <span className="font-mono">{elapsed}s</span> : null}
      </div>
      <ol className="space-y-2">
        {STEPS.map((s, i) => {
          const state = status === "failed" ? (i === 0 ? "done" : "todo") : i < idx ? "done" : i === idx ? (status === "completed" ? "done" : "active") : "todo";
          return (
            <li key={s.key} className="flex items-center gap-3">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border text-xs",
                state === "done" && "border-emerald-400/50 bg-emerald-400/15 text-emerald-300",
                state === "active" && "border-cyan-300/60 bg-cyan-300/10 text-cyan-200 animate-pulse",
                state === "todo" && "border-white/10 text-zinc-600")}>{state === "done" ? "✓" : i + 1}</span>
              <div className="min-w-0">
                <p className={cn("text-sm", state === "todo" ? "text-zinc-500" : "text-zinc-100")}>{s.label}</p>
                {state === "active" ? <p className="text-xs text-zinc-400">{s.hint}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function PrivacyCompare({ compact }: { compact?: boolean }) {
  const publicItems = [
    "The AnomaPay protocol adapter contract was called",
    "A zero-knowledge proof was verified",
    "Opaque commitments and nullifiers (random-looking 32-byte values)",
    "Encrypted blobs only the recipient can decrypt",
    "When you shield or withdraw: the public wallet and amount on that edge",
  ];
  const privateItems = [
    "Who the winners are and their wallets",
    "How much each winner received",
    "How many winners got paid from the pool",
    "Which claim link belongs to which person",
    "The link between your wallet and the winners' wallets",
  ];
  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-2" : "md:grid-cols-2")}>
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-200"><span className="text-lg">🔎</span> What BscScan sees</p>
        <ul className="space-y-1.5 text-sm text-zinc-400">{publicItems.map((x) => <li key={x} className="flex gap-2"><span className="text-zinc-600">•</span>{x}</li>)}</ul>
      </div>
      <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-200"><span className="text-lg">🛡️</span> What stays private</p>
        <ul className="space-y-1.5 text-sm text-emerald-100/80">{privateItems.map((x) => <li key={x} className="flex gap-2"><span className="text-emerald-500">✓</span>{x}</li>)}</ul>
      </div>
    </div>
  );
}

export function SecurityWarning() {
  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4 text-sm text-amber-100">
      <p className="font-semibold text-amber-200">⚠ Claim links work like cash</p>
      <p className="mt-1 text-amber-100/80">Anyone who opens a link can claim the funds. Send each link only to its winner, through a private DM. Never post links publicly or in a group chat.</p>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <div className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200 break-words">{children}</div>;
}
