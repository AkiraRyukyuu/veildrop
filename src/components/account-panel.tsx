"use client";
import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import type { TokenRegistry } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { Badge, Button, Card, CardTitle, CopyButton, ErrorBox, ProgressSteps, TxLink } from "./ui";
import { giveawayTokens, submitAndWait, type ProgressStatus } from "@/lib/anoma";
import { approvePermit2, buildShieldParameters, erc20Balance, permit2Allowance } from "@/lib/wallet";
import { formatUnits, parseUnits, shortAddr } from "@/lib/encoding";
import { fakeTxHash, simulateProving } from "@/lib/store";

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
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs uppercase tracking-wider text-zinc-500">Your AnomaPay Pay Address{simulated ? " (demo)" : ""}</span>
        {value ? <CopyButton value={value} /> : null}
      </div>
      <p className="break-all font-mono text-xs leading-relaxed text-zinc-200">{value ?? "Deriving…"}</p>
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
        <CardTitle hint="Connect OKX Wallet or MetaMask on BNB Chain. One free signature derives your private AnomaPay account in this browser.">1 · Unlock your private account</CardTitle>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={connecting} onClick={async () => { const l = wallets.length ? wallets : await scanWallets(); if (l[0]) void connect(l[0]); }}>
            {connecting ? "Check your wallet…" : "Connect wallet & unlock"}
          </Button>
          <span className="text-xs text-zinc-500">No gas. Same wallet + same signature = same shielded account after reload.</span>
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
    catch (e) { setErr((e as { shortMessage?: string }).shortMessage ?? (e as Error).message); }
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
      setErr((e as { shortMessage?: string }).shortMessage ?? (e as Error).message);
    } finally { setBusy(null); }
  };

  return (
    <Card>
      <CardTitle hint="Shield USDT or USDC from your BSC wallet into your private AnomaPay balance. Giveaways are paid from this balance." right={<Badge tone="green">Live · BSC</Badge>}>1 · Your private balance</CardTitle>
      <div className="space-y-4">
        <PayAddressRow value={payAddress} />
        <div className="grid gap-3 sm:grid-cols-2">
          {tokens.map((t) => {
            const b = shielded?.balances.find((x) => x.token.address.toLowerCase() === t.address.toLowerCase());
            return (
              <div key={t.address} className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-xs text-zinc-500">Shielded {t.symbol}</p>
                <p className="mt-1 text-2xl font-semibold text-white">{b ? formatUnits(b.raw, t.decimals) : shieldedLoading ? "…" : "0"}</p>
                {b?.usd ? <p className="text-xs text-zinc-500">≈ ${b.usd.toFixed(2)}</p> : null}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => void refreshShielded()} disabled={shieldedLoading}>{shieldedLoading ? "Refreshing…" : "Refresh balance"}</Button>
          {shielded && !shielded.synced ? <Badge tone="amber">Indexer still scanning for your key{shielded.syncDelay ? " · " + shielded.syncDelay.toLocaleString() + " blocks behind" : ""}</Badge> : null}
          {shielded?.synced ? <Badge tone="green">Indexer synced</Badge> : null}
        </div>
        <ErrorBox>{shieldedError}</ErrorBox>

        <div className="rounded-xl border border-white/10 p-4">
          <p className="mb-3 text-sm font-semibold text-white">Shield (deposit) from {shortAddr(address, 6, 4)}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <select value={token?.address ?? ""} onChange={(e) => setTokenAddr(e.target.value)} className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white">
              {tokens.map((t) => <option key={t.address} value={t.address}>{t.symbol}</option>)}
            </select>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Amount, e.g. 5" className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-600" />
            {needsApproval ? (
              <Button onClick={doApprove} disabled={!!busy}>Approve {token?.symbol} (one-time)</Button>
            ) : (
              <Button onClick={doShield} disabled={!!busy || !qty || !!amountErr || (walletBal !== null && qty !== null && qty > walletBal)}>Sign & shield</Button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-500">
            <span>Wallet balance: {walletBal !== null && token ? formatUnits(walletBal, token.decimals) + " " + token.symbol : "…"}</span>
            {needsApproval ? <span className="text-amber-300">First deposit needs a one-time ERC-20 approval to Permit2 (costs a little BNB gas).</span> : <span>Gasless for you: a Permit2 signature, AnomaPay relays the transaction.</span>}
          </div>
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
    <Card className="border-amber-400/20">
      <CardTitle hint="Demo creator account with simulated funds. Nothing here touches BNB Chain." right={<Badge tone="amber">Preview · Simulated</Badge>}>1 · Your private balance</CardTitle>
      <div className="space-y-4">
        <PayAddressRow value={previewPayAddress} simulated />
        <div className="grid gap-3 sm:grid-cols-2">
          {PREVIEW_TOKENS.map((t) => (
            <div key={t.symbol} className="rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="text-xs text-zinc-500">Shielded {t.symbol} <span className="text-amber-300">(simulated)</span></p>
              <p className="mt-1 text-2xl font-semibold text-white">{formatUnits(BigInt(preview.balances[t.symbol] ?? "0"), t.decimals)}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-white/10 p-4">
          <p className="mb-3 text-sm font-semibold text-white">Simulated shield (deposit)</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <select value={sym} onChange={(e) => setSym(e.target.value)} className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white">
              {PREVIEW_TOKENS.map((t) => <option key={t.symbol}>{t.symbol}</option>)}
            </select>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Amount, e.g. 50" className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-600" />
            <Button onClick={shield} disabled={!!status && status !== "completed"}>Simulate shield</Button>
          </div>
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
