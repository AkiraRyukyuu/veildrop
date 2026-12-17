"use client";
import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import type { TokenRegistry } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { Badge, Button, Card, CardTitle, CopyButton, Dot, ErrorBox, ProgressSteps, TxLink, cn, inputCls } from "./ui";
import { IconRefresh, IconShield, IconWallet } from "./icons";
import { giveawayTokens, indexerSyncLabel, submitAndWait, type ProgressStatus } from "@/lib/anoma";
import { approvePermit2, buildShieldParameters, erc20Balance, permit2Allowance } from "@/lib/wallet";
import { formatUnits, parseUnits, shortAddr } from "@/lib/encoding";
import { fakeTxHash, simulateProving } from "@/lib/store";
import { withScreeningHint } from "@/lib/errors";

const SCREEN_TIP = "AnomaPay's compliance screening rejected this 0x address. Try a fresh BSC wallet or send shielded USDT directly to your VeilDrop Pay Address.";

const PREVIEW_TOKENS = [
  { symbol: "USDT", decimals: 18 },
  { symbol: "USDC", decimals: 18 },
];

export function AccountPanel() {
  const { mode } = useApp();
  return mode === "live" ? <LiveAccount /> : <PreviewAccount />;
}

function PayAddressRow({ value, simulated }: { value: string | null; simulated?: boolean }) {
  return (
    <div className="vd-inset rounded-2xl p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          <Dot tone={simulated ? "amber" : "green"} />AnomaPay Pay Address{simulated ? " · demo" : ""}
        </span>
        {value ? <CopyButton value={value} /> : null}
      </div>
      <p className="line-clamp-2 break-all font-mono text-[11px] leading-relaxed text-zinc-300" title={value ?? undefined}>{value ?? "Deriving…"}</p>
    </div>
  );
}

function BalanceTile({ symbol, amount, usd, simulated, loading }: { symbol: string; amount: string; usd?: number; simulated?: boolean; loading?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-transparent p-4">
      <div aria-hidden className={cn("absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl", symbol === "USDT" ? "bg-emerald-400/15" : "bg-cyan-400/15")} />
      <div className="relative flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-zinc-950", symbol === "USDT" ? "bg-emerald-400" : "bg-sky-400")}>{symbol === "USDT" ? "₮" : "$"}</span>
          Shielded {symbol}
        </span>
        {simulated ? <span className="text-[10px] font-semibold text-amber-300">SIM</span> : <IconShield className="h-3.5 w-3.5 text-emerald-400/70" />}
      </div>
      <p className={cn("vd-num relative mt-3 truncate text-[28px] font-semibold leading-none text-white", loading && "animate-pulse text-zinc-500")}>{amount}</p>
      <p className="relative mt-1.5 text-[11px] text-zinc-500">{usd ? "≈ $" + usd.toFixed(2) : symbol + " · BNB Chain"}</p>
    </div>
  );
}

function LiveAccount() {
  const { address, provider, payAddress, chain, chainError, shielded, shieldedLoading, shieldedError, refreshShielded, connectError, scanWallets, connect, wallets, connecting, keyring } = useApp();
  const tokens = useMemo(() => (chain ? giveawayTokens(chain) : []), [chain]);
  const [tokenAddr, setTokenAddr] = useState<string>("");
  const token = tokens.find((t) => t.address === tokenAddr) ?? tokens[0];
  const [amount, setAmount] = useState("");
  const [walletBal, setWalletBal] = useState<bigint | null>(null);
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);

  const refreshWallet = async (t: TokenRegistry | undefined) => {
    if (!provider || !address || !t) return;
    try {
      const [b, a] = await Promise.all([erc20Balance(provider, t.address, address), permit2Allowance(provider, t.address, address)]);
      setWalletBal(b);
      setAllowance(a);
    } catch {
      setWalletBal(null);
      setAllowance(null);
    }
  };
  useEffect(() => {
    void refreshWallet(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, address, token?.address]);

  if (!address || !payAddress) {
    return (
      <Card>
        <CardTitle step="Step 01" icon={<IconWallet className="h-5 w-5" />} hint="Connect OKX Wallet or MetaMask on BNB Chain. One free signature derives your private AnomaPay account in this browser.">Unlock your private account</CardTitle>
        <div className="vd-inset rounded-2xl p-5">
          <div className="grid gap-3 text-sm text-zinc-400 sm:grid-cols-3">
            {[["No gas", "Just a signature"], ["Deterministic", "Same wallet → same account"], ["Local keys", "Never leave your browser"]].map(([a, b]) => (
              <div key={a}><p className="font-semibold text-zinc-200">{a}</p><p className="text-xs">{b}</p></div>
            ))}
          </div>
          <Button size="lg" className="mt-5 w-full" disabled={connecting} onClick={async () => { const l = wallets.length ? wallets : await scanWallets(); if (l[0]) void connect(l[0]); }}>
            <IconWallet className="h-4 w-4" />{connecting ? "Check your wallet…" : "Connect wallet & unlock"}
          </Button>
        </div>
        <div className="mt-3 space-y-2">
          <ErrorBox>{connectError}</ErrorBox>
          <ErrorBox>{chainError ? "AnomaPay config: " + chainError : null}</ErrorBox>
        </div>
      </Card>
    );
  }

  let qty: bigint | null = null;
  let amountErr: string | null = null;
  if (token && amount) {
    try { qty = parseUnits(amount, token.decimals); if (qty <= 0n) amountErr = "Enter an amount above 0"; } catch (e) { amountErr = (e as Error).message; }
  }
  const needsApproval = qty !== null && allowance !== null && allowance < qty;

  const doApprove = async () => {
    if (!provider || !token) return;
    setErr(null); setBusy("Approving Permit2 (one-time)…");
    try { await approvePermit2(provider, token.address, address as Address); await refreshWallet(token); }
    catch (e) { setErr(withScreeningHint((e as { shortMessage?: string }).shortMessage ?? (e as Error).message, SCREEN_TIP)); }
    finally { setBusy(null); }
  };

  const doShield = async () => {
    if (!provider || !token || !chain || !keyring || !qty) return;
    setErr(null); setLastTx(null); setStatus(null);
    try {
      setBusy("Sign the Permit2 message in your wallet…");
      const params = await buildShieldParameters({ provider, owner: address as Address, chain, token, quantity: qty, keyring });
      setBusy("Shielding…"); setStartedAt(Date.now());
      const res = await submitAndWait(params, (s) => setStatus(s));
      setLastTx(res.txHash); setAmount("");
      await Promise.all([refreshShielded(), refreshWallet(token)]);
    } catch (e) {
      setStatus((s) => (s ? "failed" : null));
      setErr(withScreeningHint((e as { shortMessage?: string }).shortMessage ?? (e as Error).message, SCREEN_TIP));
    } finally { setBusy(null); }
  };

  return (
    <Card>
      <CardTitle step="Step 01" icon={<IconShield className="h-5 w-5" />} hint="Giveaways are paid from this private balance." right={<Badge tone="green"><Dot tone="green" />Live · BSC</Badge>}>Private balance</CardTitle>
      <div className="space-y-4">
        <PayAddressRow value={payAddress} />
        <div className="grid grid-cols-2 gap-3">
          {tokens.map((t) => {
            const b = shielded?.balances.find((x) => x.token.address.toLowerCase() === t.address.toLowerCase());
            return <BalanceTile key={t.address} symbol={t.symbol} amount={b ? formatUnits(b.raw, t.decimals) : shieldedLoading ? "…" : "0"} usd={b?.usd} loading={shieldedLoading && !b} />;
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <Button variant="secondary" size="sm" onClick={() => void refreshShielded()} disabled={shieldedLoading}><IconRefresh className={cn("h-3.5 w-3.5", shieldedLoading && "animate-spin")} />{shieldedLoading ? "Refreshing" : "Refresh"}</Button>
          {shielded && !shielded.synced ? <Badge tone="amber">{indexerSyncLabel(shielded.syncDelay)}</Badge> : null}
          {shielded?.synced ? <Badge tone="green"><Dot tone="green" />Indexer synced</Badge> : null}
        </div>
        <ErrorBox>{shieldedError}</ErrorBox>

        <div className="rounded-2xl border border-white/[0.08] bg-black/20 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-white">Shield from wallet</p>
            <span className="font-mono text-[11px] text-zinc-500">{shortAddr(address, 6, 4)}</span>
          </div>
          <div className="grid grid-cols-[7rem_1fr] gap-2">
            <select value={token?.address ?? ""} onChange={(e) => setTokenAddr(e.target.value)} className={inputCls}>
              {tokens.map((t) => <option key={t.address} value={t.address}>{t.symbol}</option>)}
            </select>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" className={cn(inputCls, "vd-num text-base")} />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>Wallet: <span className="vd-num text-zinc-300">{walletBal !== null && token ? formatUnits(walletBal, token.decimals) : "…"}</span> {token?.symbol}</span>
            {walletBal !== null && token && walletBal > 0n ? <button className="font-semibold text-emerald-300 hover:text-emerald-200" onClick={() => setAmount(formatUnits(walletBal, token.decimals, token.decimals).replace(/,/g, ""))}>Max</button> : null}
          </div>
          {needsApproval ? (
            <Button size="lg" variant="gold" className="mt-3 w-full" onClick={doApprove} disabled={!!busy}>Approve {token?.symbol} for Permit2 · one-time</Button>
          ) : (
            <Button size="lg" className="mt-3 w-full" onClick={doShield} disabled={!!busy || !qty || !!amountErr || (walletBal !== null && qty !== null && qty > walletBal)}><IconShield className="h-4 w-4" />Sign & shield</Button>
          )}
          <p className="mt-2 text-[11px] text-zinc-500">{needsApproval ? "First deposit needs a one-time ERC-20 approval to Permit2 (a little BNB gas)." : "Gasless for you: a Permit2 signature, AnomaPay relays the transaction."}</p>
          {amountErr ? <p className="mt-2 text-xs text-rose-300">{amountErr}</p> : null}
          {busy ? <p className="mt-3 text-sm text-cyan-200">{busy}</p> : null}
          <div className="mt-3 space-y-3">
            <ProgressSteps status={status} startedAt={startedAt} />
            {lastTx ? <p className="text-sm text-emerald-300">Shielded ✓ <TxLink hash={lastTx} /></p> : null}
            <ErrorBox>{err}</ErrorBox>
          </div>
        </div>
      </div>
    </Card>
  );
}

function PreviewAccount() {
  const { preview, updatePreview, previewPayAddress } = useApp();
  const [sym, setSym] = useState("USDT");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tok = PREVIEW_TOKENS.find((t) => t.symbol === sym)!;

  const shield = async () => {
    setErr(null); setTx(null);
    let q: bigint;
    try { q = parseUnits(amount, tok.decimals); if (q <= 0n) throw new Error("Enter an amount above 0"); } catch (e) { setErr((e as Error).message); return; }
    setStartedAt(Date.now());
    await simulateProving((s) => setStatus(s));
    updatePreview((s) => ({ ...s, balances: { ...s.balances, [sym]: (BigInt(s.balances[sym] ?? "0") + q).toString() } }));
    setTx(fakeTxHash()); setAmount("");
  };

  return (
    <Card className="!border-amber-400/20">
      <CardTitle step="Step 01" icon={<IconShield className="h-5 w-5" />} hint="Demo creator with simulated funds. Nothing touches BNB Chain." right={<Badge tone="amber">Preview · Simulated</Badge>}>Private balance</CardTitle>
      <div className="space-y-4">
        <PayAddressRow value={previewPayAddress} simulated />
        <div className="grid grid-cols-2 gap-3">
          {PREVIEW_TOKENS.map((t) => <BalanceTile key={t.symbol} symbol={t.symbol} amount={formatUnits(BigInt(preview.balances[t.symbol] ?? "0"), t.decimals)} simulated />)}
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/20 p-4">
          <p className="mb-3 text-sm font-semibold text-white">Simulated shield</p>
          <div className="grid grid-cols-[7rem_1fr] gap-2">
            <select value={sym} onChange={(e) => setSym(e.target.value)} className={inputCls}>
              {PREVIEW_TOKENS.map((t) => <option key={t.symbol}>{t.symbol}</option>)}
            </select>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" className={cn(inputCls, "vd-num text-base")} />
          </div>
          <Button size="lg" className="mt-3 w-full" onClick={shield} disabled={!!status && status !== "completed"}><IconShield className="h-4 w-4" />Simulate shield</Button>
          <div className="mt-3 space-y-3">
            <ProgressSteps status={status} startedAt={startedAt} simulated />
            {tx ? <p className="text-sm text-amber-200">Simulated ✓ <TxLink hash={tx} simulated /></p> : null}
            <ErrorBox>{err}</ErrorBox>
          </div>
        </div>
      </div>
    </Card>
  );
}
