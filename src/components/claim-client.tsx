"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { isAddress } from "viem";
import type { AppResource, UserKeyring } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { Badge, Button, Card, CardTitle, ErrorBox, PrivacyCompare, ProgressSteps, TxLink, cn } from "./ui";
import { buildTransfer, fetchShieldedState, getBscChain, keyringFromSeed, registerDiscoveryKey, submitAndWait, type LiveChain, type ProgressStatus, type ShieldedState } from "@/lib/anoma";
import { decodeSeed, formatUnits, parseUnits } from "@/lib/encoding";
import { simulateProving, fakeTxHash } from "@/lib/store";
import { loadSdk } from "@/lib/sdk";

type Dest = "pay" | "evm";

export function ClaimClient({ seed, search }: { seed: string; search: Record<string, string | undefined> }) {
  const isPreview = seed === "demo" || search.mode === "preview";
  return isPreview ? <PreviewClaim seed={seed} search={search} /> : <LiveClaim seed={seed} />;
}

function Shell({ children, preview }: { children: React.ReactNode; preview?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6">
      {preview ? (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/15 p-3 text-center text-sm font-semibold text-amber-200">
          PREVIEW MODE · SIMULATED claim link — no real funds, nothing is sent on BNB Chain.
        </div>
      ) : null}
      {children}
      <Card>
        <CardTitle hint="Your claim never links your wallet to the giveaway creator.">What BscScan sees vs what stays private</CardTitle>
        <PrivacyCompare compact />
      </Card>
      <p className="text-center text-xs text-zinc-500">Powered by <a className="underline" href="https://anomapay.app" target="_blank" rel="noreferrer">AnomaPay</a> on BNB Chain · <Link className="underline" href="/">Create your own private giveaway</Link></p>
    </div>
  );
}

function DestinationForm({ dest, setDest, value, setValue, disabled, error }: { dest: Dest; setDest: (d: Dest) => void; value: string; setValue: (v: string) => void; disabled?: boolean; error?: string | null }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {([
          ["pay", "Claim privately", "To my AnomaPay Pay Address. Stays shielded."],
          ["evm", "Withdraw to wallet", "To any BSC 0x address. Creator never learns it."],
        ] as const).map(([k, t, d]) => (
          <button key={k} disabled={disabled} onClick={() => setDest(k)} className={cn("rounded-xl border p-3 text-left transition", dest === k ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10 bg-black/30 hover:border-white/20")}>
            <p className="text-sm font-semibold text-white">{t}</p>
            <p className="mt-0.5 text-xs text-zinc-400">{d}</p>
          </button>
        ))}
      </div>
      <input value={value} onChange={(e) => setValue(e.target.value.trim())} disabled={disabled} placeholder={dest === "pay" ? "Paste your AnomaPay Pay Address" : "0x… your BSC wallet address"} className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 font-mono text-sm text-white placeholder:font-sans placeholder:text-zinc-600" />
      {dest === "pay" ? <p className="text-xs text-zinc-500">No AnomaPay account yet? Create one free at <a className="underline" href="https://anomapay.app" target="_blank" rel="noreferrer">anomapay.app</a> and copy your Pay Address.</p> : null}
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

  const load = useCallback(async () => {
    if (!seedBytes) return;
    setLoading(true); setLoadErr(null);
    try {
      const [k, c] = await Promise.all([keyringFromSeed(seedBytes), getBscChain()]);
      setKr(k); setChain(c);
      await registerDiscoveryKey(k).catch(() => {});
      setState(await fetchShieldedState(k, c));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : String(e));
    } finally { setLoading(false); }
  }, [seedBytes]);

  useEffect(() => { void load(); }, [load]);

  const bal = state?.balances.find((b) => b.raw > 0n) ?? null;
  // Auto-retry while the indexer is still scanning for this one-time key.
  useEffect(() => {
    if (!state || bal || state.synced || tx) return;
    const t = setTimeout(() => void load(), 10_000);
    return () => clearTimeout(t);
  }, [state, bal, tx, load]);

  if (!seedBytes) {
    return <Shell><Card><CardTitle>Invalid claim link</CardTitle><p className="text-sm text-zinc-400">This link is malformed. Ask the creator to resend it.</p></Card></Shell>;
  }

  const claim = async () => {
    if (!kr || !chain || !state || !bal) return;
    setErr(null); setDestErr(null);
    const v = await validateDest(dest, value);
    if (v) { setDestErr(v); return; }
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
      setState(await fetchShieldedState(kr, chain).catch(() => state));
    } catch (e) {
      setStatus((s) => (s ? "failed" : null));
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  };

  const sending = !!status && status !== "completed" && status !== "failed";

  return (
    <Shell>
      <Card>
        <CardTitle hint="Someone sent you a private reward with AnomaPay." right={<Badge tone="green">Live · BSC</Badge>}>🎁 You won a private giveaway</CardTitle>
        {loading && !state ? <p className="text-sm text-zinc-400">Unlocking your one-time private address…</p> : null}
        <ErrorBox>{loadErr}</ErrorBox>
        {tx ? (
          <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.06] p-4">
            <p className="text-lg font-semibold text-emerald-200">Claimed ✓ {claimedAmount}</p>
            <p className="text-sm text-zinc-300">{dest === "pay" ? "Sent privately to your AnomaPay account." : "Withdrawn to your wallet."} Transaction: <TxLink hash={tx} /></p>
          </div>
        ) : state && bal ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-center">
              <p className="text-xs uppercase tracking-wider text-zinc-500">Ready to claim</p>
              <p className="mt-1 text-4xl font-bold text-white">{formatUnits(bal.raw, bal.token.decimals)} <span className="text-2xl text-zinc-400">{bal.token.symbol}</span></p>
              <p className="mt-1 text-xs text-zinc-500">A small AnomaPay network fee is deducted when you claim.</p>
            </div>
            <DestinationForm dest={dest} setDest={setDest} value={value} setValue={setValue} disabled={sending || !!busy} error={destErr} />
            <Button onClick={claim} disabled={sending || !!busy || !value} className="w-full">{busy ?? (dest === "pay" ? "Claim privately" : "Withdraw to my wallet")}</Button>
          </div>
        ) : state && !bal ? (
          <div className="space-y-3 text-sm text-zinc-400">
            {!state.synced ? (
              <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3 text-cyan-100">The AnomaPay indexer is still scanning for this link{state.syncDelay ? " (" + state.syncDelay.toLocaleString() + " blocks to go)" : ""}. This page retries every 10 seconds.</p>
            ) : (
              <p>Nothing to claim on this link. It was already claimed, or the creator&apos;s funding transaction has not settled yet.</p>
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
    setStartedAt(Date.now());
    await simulateProving((s) => setStatus(s));
    updatePreview((s) => ({ ...s, claims: { ...s.claims, [seed]: { kind: dest, destination: value, at: Date.now(), tx: fakeTxHash() } } }));
  };

  const sending = !!status && status !== "completed";
  return (
    <Shell preview>
      <Card className="border-amber-400/20">
        <CardTitle hint={title} right={<Badge tone="amber">Preview · Simulated</Badge>}>🎁 You won a private giveaway</CardTitle>
        {claimed ? (
          <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4">
            <p className="text-lg font-semibold text-amber-100">Claimed ✓ {formatUnits(amount, decimals)} {symbol} (simulated)</p>
            <p className="text-sm text-zinc-300">{claimed.kind === "pay" ? "Sent privately to a Pay Address." : "Withdrawn to " + claimed.destination.slice(0, 10) + "…"} Tx: <TxLink hash={claimed.tx} simulated /></p>
            <p className="text-xs text-zinc-500">On real BSC, this claim reveals only the withdrawal edge (if you withdraw), never who sent it or which giveaway it came from.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-center">
              <p className="text-xs uppercase tracking-wider text-zinc-500">Ready to claim (simulated)</p>
              <p className="mt-1 text-4xl font-bold text-white">{formatUnits(amount, decimals)} <span className="text-2xl text-zinc-400">{symbol}</span></p>
            </div>
            <DestinationForm dest={dest} setDest={setDest} value={value} setValue={setValue} disabled={sending} error={destErr} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={claim} disabled={sending || !value} className="flex-1">{dest === "pay" ? "Simulate private claim" : "Simulate withdrawal"}</Button>
              <Button variant="secondary" onClick={fill} disabled={sending}>Use a demo {dest === "pay" ? "Pay Address" : "0x address"}</Button>
            </div>
          </div>
        )}
        <div className="mt-4"><ProgressSteps status={status} startedAt={startedAt} simulated /></div>
      </Card>
    </Shell>
  );
}
