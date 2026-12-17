"use client";
import { useMemo, useState } from "react";
import type { Parameters, TokenRegistry } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { useGiveaways } from "./giveaways-state";
import { Badge, Button, Card, CardTitle, ErrorBox, ProgressSteps, SecurityWarning, TxLink } from "./ui";
import { WinnerLinks } from "./winner-links";
import {
  buildTransfer, claimNullifierFor, giveawayTokens, keyringFromSeed, payAddressOf, publicKeysOf, registerDiscoveryKey, submitAndWait, type ProgressStatus,
} from "@/lib/anoma";
import { encodeSeed, formatUnits, parseUnits, randomSeed } from "@/lib/encoding";
import { fakeTxHash, simulateProving, type Giveaway, type WinnerLink } from "@/lib/store";
import { loadSdk } from "@/lib/sdk";

type Row = { label: string; amount: string };
const MAX_WINNERS = 10;

type Prepared = { giveaway: Giveaway; parameters: Parameters | null; fee: bigint };

export function CreateGiveaway() {
  const { mode, chain, keyring, shielded, preview, updatePreview, refreshShielded } = useApp();
  const { upsert } = useGiveaways();
  const liveTokens = useMemo(() => (chain ? giveawayTokens(chain) : []), [chain]);
  const tokenOptions: Pick<TokenRegistry, "symbol" | "decimals" | "address">[] =
    mode === "live" ? liveTokens : [{ symbol: "USDT", decimals: 18, address: "0x55d398326f99059ff775485246999027b3197955" }, { symbol: "USDC", decimals: 18, address: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d" }];
  const [title, setTitle] = useState("Community giveaway");
  const [sym, setSym] = useState("USDT");
  const [rows, setRows] = useState<Row[]>([{ label: "Winner 1", amount: "" }, { label: "Winner 2", amount: "" }, { label: "Winner 3", amount: "" }]);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<Giveaway | null>(null);

  const token = tokenOptions.find((t) => t.symbol === sym) ?? tokenOptions[0];
  const amounts = rows.map((r) => { try { return token ? parseUnits(r.amount || "0", token.decimals) : 0n; } catch { return -1n; } });
  const invalid = amounts.some((a) => a <= 0n);
  const total = amounts.reduce((s, a) => s + (a > 0n ? a : 0n), 0n);
  const available = !token ? 0n : mode === "live"
    ? shielded?.balances.find((b) => b.token.address.toLowerCase() === token.address.toLowerCase())?.raw ?? 0n
    : BigInt(preview.balances[token.symbol] ?? "0");
  const liveReady = mode === "preview" || (!!keyring && !!chain && !!shielded);

  const reset = () => { setPrepared(null); setStatus(null); setErr(null); setStartedAt(null); };

  const prepare = async () => {
    if (!token) return;
    reset(); setDone(null);
    if (invalid) { setErr("Every winner needs an amount above 0"); return; }
    if (total > available) { setErr("Not enough shielded " + token.symbol + ". Shield more first."); return; }
    setBusy(mode === "live" ? "Generating one-time claim keys and building the shielded transaction…" : "Generating claim links…");
    try {
      const sdk = await loadSdk();
      const winners: WinnerLink[] = [];
      const claimKeyrings = [];
      for (let i = 0; i < rows.length; i++) {
        const seed = randomSeed();
        const kr = mode === "live" ? await keyringFromSeed(seed) : sdk.createUserKeyring(seed);
        claimKeyrings.push(kr);
        winners.push({ label: rows[i].label || "Winner " + (i + 1), amount: amounts[i].toString(), seed: encodeSeed(seed), payAddress: await payAddressOf(kr), claimNullifier: null });
      }
      const base: Giveaway = {
        id: crypto.randomUUID(), mode, title: title.trim() || "Giveaway", tokenSymbol: token.symbol, tokenAddress: token.address,
        decimals: token.decimals, createdAt: Date.now(), fee: "0", winners, requestId: null, txHash: null,
      };
      if (mode === "preview") { setPrepared({ giveaway: base, parameters: null, fee: 0n }); return; }

      // Live: register each one-time discovery key so Galileo indexes the winner's encrypted note.
      await Promise.all(claimKeyrings.map((k) => registerDiscoveryKey(k)));
      const receivers = await Promise.all(claimKeyrings.map(async (k, i) => ({ type: "AnomaAddress" as const, userPublicKeys: await publicKeysOf(k), quantity: amounts[i] })));
      const { parameters, fee } = await buildTransfer({ chain: chain!, sender: keyring!, resources: shielded!.resources, token: token as TokenRegistry, receivers });
      for (let i = 0; i < winners.length; i++) winners[i].claimNullifier = await claimNullifierFor(parameters, claimKeyrings[i]);
      setPrepared({ giveaway: { ...base, fee: fee.toString() }, parameters, fee });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  };

  const send = async () => {
    if (!prepared) return;
    setErr(null); setStartedAt(Date.now());
    const g = prepared.giveaway;
    try {
      if (mode === "preview") {
        await simulateProving((s) => setStatus(s));
        const final = { ...g, txHash: fakeTxHash() };
        updatePreview((s) => ({ ...s, balances: { ...s.balances, [g.tokenSymbol]: (BigInt(s.balances[g.tokenSymbol] ?? "0") - total).toString() } }));
        await upsert(final);
        setDone(final); setPrepared(null);
        return;
      }
      // Save first (seeds are the only way to claim), then submit.
      await upsert(g);
      const res = await submitAndWait(prepared.parameters!, (s) => setStatus(s));
      const final = { ...g, requestId: res.requestId, txHash: res.txHash };
      await upsert(final);
      setDone(final); setPrepared(null);
      void refreshShielded();
    } catch (e) {
      setStatus("failed");
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  const sending = !!status && status !== "completed" && status !== "failed";

  return (
    <Card className={mode === "preview" ? "border-amber-400/20" : undefined}>
      <CardTitle
        hint="Each winner gets a one-time shielded Pay Address. One private transaction funds them all, and each winner gets a claim link."
        right={mode === "preview" ? <Badge tone="amber">Preview · Simulated</Badge> : <Badge tone="green">Live · BSC</Badge>}
      >
        2 · Create a private giveaway
      </CardTitle>

      {!liveReady ? (
        <p className="rounded-xl border border-white/10 bg-black/30 p-4 text-sm text-zinc-400">Connect your wallet and shield some {sym} first, or switch to Preview Mode to try the flow with simulated funds.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-sm">
              <span className="mb-1 block text-xs text-zinc-500">Giveaway title (stays in your browser)</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!!prepared || sending} className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-white" />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs text-zinc-500">Token</span>
              <select value={sym} onChange={(e) => setSym(e.target.value)} disabled={!!prepared || sending} className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-white sm:w-32">
                {tokenOptions.map((t) => <option key={t.symbol}>{t.symbol}</option>)}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex gap-2">
                <input value={r.label} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} disabled={!!prepared || sending} placeholder={"Winner " + (i + 1)} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white" aria-label={"Winner " + (i + 1) + " label"} />
                <input value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} disabled={!!prepared || sending} inputMode="decimal" placeholder={"Amount " + sym} className="w-32 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white sm:w-40" aria-label={"Winner " + (i + 1) + " amount"} />
                <Button variant="ghost" className="px-2" disabled={rows.length <= 1 || !!prepared || sending} onClick={() => setRows(rows.filter((_, j) => j !== i))} title="Remove winner">✕</Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="secondary" className="px-3 py-1 text-xs" disabled={rows.length >= MAX_WINNERS || !!prepared || sending} onClick={() => setRows([...rows, { label: "Winner " + (rows.length + 1), amount: "" }])}>+ Add winner</Button>
              <p className="text-xs text-zinc-400">
                Total <span className="font-semibold text-white">{token ? formatUnits(total, token.decimals) : 0} {sym}</span> · Available {token ? formatUnits(available, token.decimals) : 0} {sym}
              </p>
            </div>
            <p className="text-xs text-zinc-500">Tip: equal amounts (e.g. 10 / 10 / 10) give the strongest privacy. The AnomaPay network fee is taken from each link when the winner claims.</p>
          </div>

          <SecurityWarning />

          {!prepared && !done ? (
            <Button onClick={prepare} disabled={!!busy || invalid || total === 0n} className="w-full sm:w-auto">{busy ? "Preparing…" : "Generate " + rows.length + " claim link" + (rows.length === 1 ? "" : "s")}</Button>
          ) : null}
          {busy ? <p className="text-sm text-cyan-200">{busy}</p> : null}

          {prepared && !done ? (
            <div className="space-y-3 rounded-xl border border-white/10 bg-black/30 p-4">
              <p className="text-sm font-semibold text-white">Review</p>
              <ul className="space-y-1 text-sm text-zinc-300">
                <li>{prepared.giveaway.winners.length} one-time Pay Addresses, funded in <b>one</b> shielded transaction</li>
                <li>Total {formatUnits(total, prepared.giveaway.decimals)} {prepared.giveaway.tokenSymbol}</li>
                <li>AnomaPay fee now: {formatUnits(prepared.fee, prepared.giveaway.decimals, 6)} {prepared.giveaway.tokenSymbol}{mode === "preview" ? " (simulated)" : ""}</li>
              </ul>
              {!sending && status !== "completed" ? (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={send}>{mode === "live" ? "Send privately on BSC" : "Simulate private send"}</Button>
                  <Button variant="ghost" onClick={reset}>Cancel</Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <ProgressSteps status={status} startedAt={startedAt} simulated={mode === "preview"} />
          <ErrorBox>{err}</ErrorBox>

          {done ? (
            <div className="space-y-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.05] p-4">
              <p className="text-sm font-semibold text-emerald-200">✓ {done.title}: {done.winners.length} claim links ready</p>
              <p className="text-xs text-zinc-400">Funding transaction: <TxLink hash={done.txHash} simulated={done.mode === "preview"} /></p>
              <WinnerLinks giveaway={done} />
              <Button variant="secondary" onClick={() => { setDone(null); reset(); }}>Create another giveaway</Button>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
