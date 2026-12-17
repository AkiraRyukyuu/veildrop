"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { isAddress } from "viem";
import type { AppResource, UserKeyring } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { Badge, Button, Card, CardTitle, Dot, ErrorBox, PrivacyCompare, ProgressSteps, TxLink, cn, inputCls } from "./ui";
import { IconAlert, IconCheck, IconEye, IconLock, IconShield, IconWallet } from "./icons";
import { buildTransfer, fetchShieldedState, getBscChain, isRateLimited, keyringFromSeed, submitAndWait, type LiveChain, type ProgressStatus, type ShieldedState } from "@/lib/anoma";
import { decodeSeed, formatUnits, parseUnits } from "@/lib/encoding";
import { simulateProving, fakeTxHash } from "@/lib/store";
import { loadSdk } from "@/lib/sdk";
import { ConfettiCanvas, celebrate } from "./confetti";
import { playCelebration, unlockCelebrationAudio } from "@/lib/celebrate-audio";
import { withScreeningHint } from "@/lib/errors";

type Dest = "pay" | "evm";

export function ClaimClient({ seed, search }: { seed: string; search: Record<string, string | undefined> }) {
  const isPreview = seed === "demo" || search.mode === "preview";
  return isPreview ? <PreviewClaim seed={seed} search={search} /> : <LiveClaim seed={seed} />;
}

function Shell({ children, preview }: { children: React.ReactNode; preview?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-12">
      <ConfettiCanvas />
      {preview ? (
        <div className="rounded-2xl border border-amber-400/40 bg-[repeating-linear-gradient(135deg,rgba(251,191,36,0.16)_0_12px,rgba(251,191,36,0.08)_12px_24px)] p-3 text-center text-sm font-semibold text-amber-200">
          PREVIEW MODE · SIMULATED claim link — no real funds, nothing is sent on BNB Chain.
        </div>
      ) : null}
      {children}
      <Card>
        <CardTitle icon={<IconEye className="h-5 w-5" />} hint="Your claim never links your wallet to the giveaway creator.">What BscScan sees vs what stays private</CardTitle>
        <PrivacyCompare compact />
      </Card>
      <p className="text-center text-xs text-zinc-500">Powered by <a className="underline decoration-white/20 underline-offset-2 hover:text-zinc-300" href="https://anomapay.app" target="_blank" rel="noreferrer">AnomaPay</a> on BNB Chain · <Link className="underline decoration-white/20 underline-offset-2 hover:text-zinc-300" href="/">Create your own private giveaway</Link></p>
    </div>
  );
}

function EnvelopeHero({ amount, symbol, title, label, preview, state , congrats }: { amount: string | null; symbol?: string; title?: string; label: string; preview?: boolean; state: "loading" | "ready" | "claimed" | "empty"; congrats?: boolean }) {
  const tone = preview ? "from-amber-300/25 via-amber-200/5" : "from-emerald-400/25 via-cyan-300/5";
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0A0F17] px-5 pb-6 pt-8 text-center">
      <div aria-hidden className={cn("absolute inset-x-0 top-0 h-48 bg-gradient-to-b to-transparent", tone)} />
      <div aria-hidden className="absolute left-1/2 top-10 h-40 w-40 -translate-x-1/2 rounded-full bg-emerald-400/20 blur-3xl" />
      <div className="relative mx-auto w-fit">
        <div className={cn("vd-float relative flex h-24 w-32 items-center justify-center", state === "claimed" && "[animation:none]")}>
          <svg viewBox="0 0 128 96" className="absolute inset-0 h-full w-full drop-shadow-[0_18px_40px_rgba(16,185,129,0.35)]" aria-hidden>
            <defs>
              <linearGradient id="envb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#12324a" /><stop offset="1" stopColor="#0b1a24" /></linearGradient>
              <linearGradient id="envs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#22d3ee" /></linearGradient>
            </defs>
            <rect x="4" y="16" width="120" height="76" rx="12" fill="url(#envb)" stroke="url(#envs)" strokeOpacity=".6" />
            <path d={state === "claimed" ? "M6 20 L64 -8 L122 20" : "M6 20 L64 60 L122 20"} fill="none" stroke="url(#envs)" strokeWidth="2" strokeLinejoin="round" />
            <path d="M6 88 L50 52 M122 88 L78 52" stroke="#ffffff" strokeOpacity=".08" strokeWidth="2" />
          </svg>
          <span className={cn("relative mt-6 flex h-9 w-9 items-center justify-center rounded-full border shadow-[0_0_24px_rgba(243,186,47,0.55)]", state === "claimed" ? "border-emerald-300/60 bg-emerald-400 text-zinc-950" : "border-[#F7CF6A]/70 bg-gradient-to-b from-[#F7CF6A] to-[#C99412] text-zinc-950")}>
            {state === "claimed" ? <IconCheck className="h-4 w-4" /> : <IconLock className="h-4 w-4" />}
          </span>
        </div>
      </div>
      {congrats ? (
        <p className="vd-fade-up relative mx-auto mt-5 w-fit rounded-full border border-[#F7CF6A]/50 bg-gradient-to-r from-emerald-400/15 via-[#F3BA2F]/20 to-pink-400/15 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFE6A3] shadow-[0_0_30px_-6px_rgba(243,186,47,0.7)] sm:text-xs">
          🎉 {state === "claimed" ? "Congrats! Prize claimed!" : "Congrats! You won a private giveaway"}
        </p>
      ) : null}
      <p className={cn("relative font-mono text-[11px] font-semibold uppercase tracking-[0.24em] text-zinc-400", congrats ? "mt-3" : "mt-5")}>{label}</p>
      {title ? <p className="relative mt-1 text-sm text-zinc-400">{title}</p> : null}
      <p className={cn("vd-num relative mt-3 text-5xl font-bold leading-none tracking-tight text-white sm:text-6xl", state === "loading" && "animate-pulse text-zinc-600")}>
        {amount ?? "•••"} {symbol ? <span className="text-2xl font-semibold text-zinc-500 sm:text-3xl">{symbol}</span> : null}
      </p>
      <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200"><IconShield className="h-3.5 w-3.5" />Zero wallet exposure to the giveaway host</span>
        {preview ? <Badge tone="amber">Preview · Simulated</Badge> : <Badge tone="green"><Dot tone="green" />Live · BSC</Badge>}
      </div>
    </div>
  );
}

function Receipt({ amount, dest, destination, tx, simulated, onCelebrate }: { amount: string; dest: Dest; destination?: string; tx: string | null; simulated?: boolean; onCelebrate?: () => void }) {
  const rows: [string, React.ReactNode, boolean][] = [
    ["Amount received", <span key="a" className="vd-num font-semibold text-white">{amount}</span>, true],
    ["Destination", dest === "pay" ? "AnomaPay Pay Address (shielded)" : "BSC wallet " + (destination ? destination.slice(0, 6) + "…" + destination.slice(-4) : ""), true],
    ["Giveaway host sees your wallet", "Never", true],
    ["Link to the host on BscScan", "None", true],
    ["Your amount on BscScan", dest === "pay" ? "Hidden" : "Withdrawal only", dest === "pay"],
  ];
  return (
    <div className={cn("vd-fade-up overflow-hidden rounded-2xl border", simulated ? "border-amber-400/30 bg-amber-400/[0.04]" : "border-emerald-400/30 bg-emerald-400/[0.04]")}>
      <div aria-hidden className="h-1 bg-gradient-to-r from-emerald-400 via-[#F3BA2F] to-cyan-300" />
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p className={cn("flex items-center gap-2 font-display text-lg font-semibold", simulated ? "text-amber-100" : "text-emerald-200")}><span aria-hidden>🎉</span><span className="bg-gradient-to-r from-emerald-200 via-[#FFE6A3] to-cyan-200 bg-clip-text text-transparent">Congrats! Prize Claimed ✓</span></p>
        <span className="flex shrink-0 items-center gap-2">
          {onCelebrate ? <button onClick={onCelebrate} className="whitespace-nowrap rounded-full border border-[#F7CF6A]/40 bg-[#F3BA2F]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FFE6A3] transition hover:bg-[#F3BA2F]/20">Celebrate again 🎉</button> : null}
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500 sm:inline">Privacy receipt{simulated ? " · simulated" : ""}</span>
        </span>
      </div>
      <div className="vd-perf mx-4" />
      <dl className="space-y-2.5 px-4 py-4 text-sm">
        {rows.map(([k, v, good]) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <dt className="text-zinc-400">{k}</dt>
            <dd className={cn("text-right", good ? "text-emerald-200" : "text-zinc-300")}>{v}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
          <dt className="text-zinc-400">Transaction</dt>
          <dd><TxLink hash={tx} simulated={simulated} /></dd>
        </div>
      </dl>
    </div>
  );
}

function DestinationForm({ dest, setDest, value, setValue, disabled, error }: { dest: Dest; setDest: (d: Dest) => void; value: string; setValue: (v: string) => void; disabled?: boolean; error?: string | null }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black/40 p-1" role="tablist" aria-label="Where to receive">
        {([
          ["pay", "Claim to AnomaPay Pay Address", "Stays fully shielded", IconShield],
          ["evm", "Withdraw to any 0x BSC Wallet", "Host never learns it", IconWallet],
        ] as const).map(([k, t, d, Ic]) => (
          <button key={k} role="tab" aria-selected={dest === k} disabled={disabled} onClick={() => setDest(k)} className={cn("rounded-xl px-3 py-2.5 text-left transition", dest === k ? "bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(52,211,153,0.4)]" : "hover:bg-white/[0.03]")}>
            <p className={cn("flex items-center gap-1.5 text-[13px] font-semibold leading-tight", dest === k ? "text-white" : "text-zinc-400")}><Ic className={cn("h-4 w-4 shrink-0", dest === k ? "text-emerald-300" : "text-zinc-600")} />{t}</p>
            <p className="mt-0.5 pl-5.5 text-[11px] text-zinc-500">{d}</p>
          </button>
        ))}
      </div>
      <input value={value} onChange={(e) => setValue(e.target.value.trim())} disabled={disabled} placeholder={dest === "pay" ? "Paste your AnomaPay Pay Address" : "0x… your BSC wallet address"} aria-label={dest === "pay" ? "AnomaPay Pay Address" : "BSC wallet address"} className={cn(inputCls, "h-12 font-mono placeholder:font-sans")} />
      {dest === "pay" ? <p className="text-xs text-zinc-500">No AnomaPay account yet? Create one free at <a className="underline" href="https://anomapay.app" target="_blank" rel="noreferrer">anomapay.app</a> and copy your Pay Address.</p> : <p className="text-xs text-zinc-500">BscScan will show a withdrawal from the AnomaPay pool to this wallet, never who sent it.</p>}
      {error ? <p className="text-xs text-rose-300">{error}</p> : null}
    </div>
  );
}

async function validateDest(dest: Dest, value: string): Promise<string | null> {
  if (!value) return "Enter a destination";
  if (dest === "evm") return isAddress(value) ? null : "That is not a valid 0x address";
  const sdk = await loadSdk();
  return sdk.isValidPayAddress(value) ? null : "That is not a valid AnomaPay Pay Address";
}

// ---------------- Live ----------------
function LiveClaim({ seed }: { seed: string }) {
  const seedBytes = useMemo(() => decodeSeed(seed), [seed]);
  const [kr, setKr] = useState<UserKeyring | null>(null);
  const [chain, setChain] = useState<LiveChain | null>(null);
  const [state, setState] = useState<ShieldedState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [dest, setDest] = useState<Dest>("pay");
  const [value, setValue] = useState("");
  const [destErr, setDestErr] = useState<string | null>(null);
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [claimedAmount, setClaimedAmount] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  const load = useCallback(async () => {
    if (!seedBytes) return;
    setLoading(true); setLoadErr(null); setRateLimited(false);
    try {
      const [k, c] = await Promise.all([keyringFromSeed(seedBytes), getBscChain()]);
      setKr(k); setChain(c);
      // fetchShieldedState -> /tags; registers this one-time key only if the indexer returns 401/404.
      setState(await fetchShieldedState(k, c));
    } catch (e) {
      if (isRateLimited(e) || (e as { status?: number }).status === 401) {
        setRateLimited(true);
      } else {
        setLoadErr(e instanceof Error ? e.message : String(e));
      }
    } finally { setLoading(false); }
  }, [seedBytes]);

  useEffect(() => { void load(); }, [load]);

  const bal = state?.balances.find((b) => b.raw > 0n) ?? null;
  // Auto-retry while the indexer is still scanning for this one-time key.
  useEffect(() => {
    if (tx) return;
    if (!rateLimited && (!state || bal || state.synced)) return;
    const t = setTimeout(() => void load(), 10_000);
    return () => clearTimeout(t);
  }, [state, bal, tx, load, rateLimited]);

  const welcomed = useRef(false);
  useEffect(() => {
    if (welcomed.current || tx || !bal) return;
    welcomed.current = true;
    const t = setTimeout(() => celebrate("gentle"), 350);
    return () => clearTimeout(t);
  }, [bal, tx]);

  if (!seedBytes) {
    return <Shell><Card><CardTitle icon={<IconAlert className="h-5 w-5" />}>Invalid claim link</CardTitle><p className="text-sm text-zinc-400">This link is malformed. Ask the creator to resend it.</p></Card></Shell>;
  }

  const claim = async () => {
    if (!kr || !chain || !state || !bal) return;
    setErr(null); setDestErr(null);
    const v = await validateDest(dest, value);
    if (v) { setDestErr(v); return; }
    unlockCelebrationAudio();
    try {
      setBusy("Building your private claim…");
      const sdk = await loadSdk();
      const resources: AppResource[] = state.resources.filter((r) => r.erc20TokenAddress.toLowerCase() === bal.token.address.toLowerCase());
      const receiver = dest === "pay"
        ? { type: "AnomaAddress" as const, userPublicKeys: sdk.decodePayAddress(value), quantity: bal.raw }
        : { type: "EvmAddress" as const, address: value as `0x${string}`, quantity: bal.raw };
      const { parameters, fee } = await buildTransfer({ chain, sender: kr, resources, token: bal.token, receivers: [receiver], deductFeeFromReceiver: 0 });
      setClaimedAmount(formatUnits(bal.raw - fee, bal.token.decimals) + " " + bal.token.symbol);
      setBusy(null); setStartedAt(Date.now());
      const res = await submitAndWait(parameters, (s) => setStatus(s));
      setTx(res.txHash);
      celebrate("full"); playCelebration("full");
      setState(await fetchShieldedState(kr, chain).catch(() => state));
    } catch (e) {
      setStatus((s) => (s ? "failed" : null));
      setErr(withScreeningHint(e instanceof Error ? e.message : String(e), "Your claim link is still valid and unused. Try another clean 0x BSC wallet, or switch to the AnomaPay Pay Address tab."));
    } finally { setBusy(null); }
  };

  const sending = !!status && status !== "completed" && status !== "failed";
  const replay = () => { celebrate("full"); playCelebration("full"); };
  const heroState = tx ? "claimed" : loading && !state ? "loading" : bal ? "ready" : "empty";
  return (
    <Shell>
      <EnvelopeHero
        state={heroState}
        congrats={!!tx || !!bal}
        label={tx ? "Envelope opened" : bal ? "You won a private giveaway" : loading ? "Unsealing your envelope" : "Sealed envelope"}
        amount={tx ? claimedAmount?.split(" ")[0] ?? null : bal ? formatUnits(bal.raw, bal.token.decimals) : null}
        symbol={tx ? claimedAmount?.split(" ")[1] : bal?.token.symbol}
      />
      <Card>
        {loading && !state ? <p className="flex items-center gap-2 text-sm text-zinc-400"><span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" />Unlocking your one-time private address…</p> : null}
        <ErrorBox>{loadErr}</ErrorBox>
        {rateLimited && !tx ? (
          <p className="mb-3 flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3 text-sm text-cyan-100"><span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" />Indexer rate-limited, retrying automatically… Your prize is safe on this link.</p>
        ) : null}
        {tx ? (
          <Receipt amount={claimedAmount ?? ""} dest={dest} destination={value} tx={tx} onCelebrate={replay} />
        ) : state && bal ? (
          <div className="space-y-4">
            <DestinationForm dest={dest} setDest={setDest} value={value} setValue={setValue} disabled={sending || !!busy} error={destErr} />
            <Button size="lg" onClick={claim} disabled={sending || !!busy || !value} className="w-full"><IconLock className="h-4 w-4" />{busy ?? (dest === "pay" ? "Claim privately" : "Withdraw to my wallet")}</Button>
            <p className="text-center text-[11px] text-zinc-500">A small AnomaPay network fee is deducted when you claim.</p>
          </div>
        ) : state && !bal ? (
          <div className="space-y-3 text-sm text-zinc-400">
            {rateLimited ? null : !state.synced ? (
              <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3 text-cyan-100">The AnomaPay indexer is still scanning for this link{state.syncDelay && state.syncDelay <= 1_000_000 ? " (" + state.syncDelay.toLocaleString() + " blocks to go)" : ""}. This page retries every 10 seconds.</p>
            ) : rateLimited ? null : (
              <p className="rounded-xl border border-white/10 bg-black/30 p-3">Nothing to claim on this link. It was already claimed, or the creator&apos;s funding transaction has not settled yet.</p>
            )}
            <Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? "Checking…" : "Check again"}</Button>
          </div>
        ) : null}
        <div className="mt-4 space-y-3">
          <ProgressSteps status={status} startedAt={startedAt} />
          <ErrorBox>{err}</ErrorBox>
        </div>
      </Card>
    </Shell>
  );
}

// ---------------- Preview ----------------
function PreviewClaim({ seed, search }: { seed: string; search: Record<string, string | undefined> }) {
  const { preview, updatePreview, hydrated } = useApp();
  const decimals = Number(search.d ?? "18") || 18;
  const symbol = search.t ?? "USDT";
  const amount = useMemo(() => { try { return search.a ? BigInt(search.a) : parseUnits("25", decimals); } catch { return parseUnits("25", decimals); } }, [search.a, decimals]);
  const title = search.title ?? (seed === "demo" ? "VeilDrop demo giveaway" : "Private giveaway");
  const claimed = hydrated ? preview.claims[seed] : undefined;
  const [dest, setDest] = useState<Dest>("pay");
  const [value, setValue] = useState("");
  const [destErr, setDestErr] = useState<string | null>(null);
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  const fill = async () => {
    if (dest === "evm") { setValue("0x" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("")); return; }
    const sdk = await loadSdk();
    setValue(sdk.getPayAddressFromKeyring(sdk.createUserKeyring(crypto.getRandomValues(new Uint8Array(32)))));
  };

  const claim = async () => {
    setDestErr(null);
    const v = await validateDest(dest, value);
    if (v) { setDestErr(v); return; }
    unlockCelebrationAudio();
    setStartedAt(Date.now());
    await simulateProving((s) => setStatus(s));
    updatePreview((s) => ({ ...s, claims: { ...s.claims, [seed]: { kind: dest, destination: value, at: Date.now(), tx: fakeTxHash() } } }));
  };

  const sending = !!status && status !== "completed";
  const welcomed = useRef(false);
  useEffect(() => {
    if (!hydrated || welcomed.current || claimed) return;
    welcomed.current = true;
    const t = setTimeout(() => celebrate("gentle"), 350);
    return () => clearTimeout(t);
  }, [hydrated, claimed]);
  const wasClaimed = useRef<boolean | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const now = !!claimed;
    if (wasClaimed.current === false && now) { celebrate("full"); playCelebration("full"); }
    wasClaimed.current = now;
  }, [hydrated, claimed]);
  const replay = () => { celebrate("full"); playCelebration("full"); };
  return (
    <Shell preview>
      <EnvelopeHero preview congrats={hydrated} state={claimed ? "claimed" : "ready"} label={claimed ? "Envelope opened" : "You won a private giveaway"} title={title} amount={formatUnits(amount, decimals)} symbol={symbol} />
      <Card className="!border-amber-400/20">
        {claimed ? (
          <div className="space-y-3">
            <Receipt simulated amount={formatUnits(amount, decimals) + " " + symbol + " (simulated)"} dest={claimed.kind} destination={claimed.destination} tx={claimed.tx} onCelebrate={replay} />
            <p className="text-xs text-zinc-500">On real BSC, this claim reveals only the withdrawal edge (if you withdraw), never who sent it or which giveaway it came from.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <DestinationForm dest={dest} setDest={setDest} value={value} setValue={setValue} disabled={sending} error={destErr} />
            <div className="flex flex-wrap gap-2">
              <Button size="lg" variant="gold" onClick={claim} disabled={sending || !value} className="flex-1"><IconLock className="h-4 w-4" />{dest === "pay" ? "Simulate private claim" : "Simulate withdrawal"}</Button>
              <Button size="lg" variant="secondary" onClick={fill} disabled={sending}>Use a demo {dest === "pay" ? "Pay Address" : "0x address"}</Button>
            </div>
          </div>
        )}
        <div className="mt-4"><ProgressSteps status={status} startedAt={startedAt} simulated /></div>
      </Card>
    </Shell>
  );
}
