"use client";
import { useMemo, useState } from "react";
import type { Parameters, TokenRegistry } from "@anomaorg/anoma-app-sdk";
import { useApp } from "./app-state";
import { useGiveaways } from "./giveaways-state";
import { Badge, Button, Card, CardTitle, Dot, ErrorBox, ProgressSteps, SecurityWarning, TxLink, cn, inputCls } from "./ui";
import { IconCheck, IconEnvelope, IconGift, IconLock, IconPlus, IconSpark, IconX } from "./icons";
import { WinnerLinks } from "./winner-links";
import {
  buildTransfer, claimNullifierFor, giveawayTokens, keyringFromSeed, payAddressOf, publicKeysOf, submitAndWait, type ProgressStatus,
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
  const [splitTotal, setSplitTotal] = useState("");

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

      // Winner discovery keys are NOT registered here: each claim page registers its own key on demand
      // (fetchIndexerResources -> /tags 401/404 -> /add_key), so creating a giveaway never hits Galileo's /add_key rate limit.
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
  const locked = !!prepared || sending;
  const applyPreset = (n: number, amt: string) => { reset(); setRows(Array.from({ length: n }, (_, i) => ({ label: "Winner " + (i + 1), amount: amt }))); };
  const equalSplit = () => {
    if (!token) return;
    try {
      const q = parseUnits(splitTotal || "0", token.decimals);
      if (q <= 0n) throw new Error("Enter a total above 0");
      let per = q / BigInt(rows.length);
      const step = token.decimals > 6 ? 10n ** BigInt(token.decimals - 6) : 1n;
      per -= per % step;
      if (per <= 0n) throw new Error("Total too small to split");
      const s = formatUnits(per, token.decimals, 6).replace(/,/g, "");
      setErr(null);
      setRows(rows.map((r) => ({ ...r, amount: s })));
    } catch (e) { setErr((e as Error).message); }
  };
  const pct = available > 0n ? Number((total * 10000n) / available) / 100 : total > 0n ? 101 : 0;

  return (
    <Card className={mode === "preview" ? "!border-amber-400/20" : undefined}>
      <CardTitle
        step="Step 02"
        icon={<IconGift className="h-5 w-5" />}
        hint="Each winner gets a one-time shielded Pay Address. One private transaction funds them all."
        right={mode === "preview" ? <Badge tone="amber">Preview · Simulated</Badge> : <Badge tone="green"><Dot tone="green" />Live · BSC</Badge>}
      >
        Create studio
      </CardTitle>

      {!liveReady ? (
        <div className="vd-inset flex flex-col items-center rounded-2xl px-6 py-10 text-center">
          <span className="vd-float flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300"><IconEnvelope className="h-6 w-6" /></span>
          <p className="mt-4 font-display text-lg font-semibold text-white">Your envelopes are waiting</p>
          <p className="mt-1 max-w-sm text-sm text-zinc-400">Connect your wallet and shield some {sym} first, or switch to Preview Mode to try the flow with simulated funds.</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-sm">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Giveaway title · stays in your browser</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={locked} className={inputCls} />
            </label>
            <div className="text-sm">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Token</span>
              <div className="flex rounded-xl border border-white/10 bg-black/40 p-1" role="radiogroup" aria-label="Token">
                {tokenOptions.map((t) => (
                  <button key={t.symbol} role="radio" aria-checked={sym === t.symbol} disabled={locked} onClick={() => setSym(t.symbol)} className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold transition", sym === t.symbol ? "bg-white/10 text-white" : "text-zinc-500 hover:text-zinc-300")}>{t.symbol}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Presets</span>
            <button disabled={locked} onClick={() => applyPreset(2, "0.3")} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-zinc-200 transition hover:border-emerald-400/40 hover:text-white disabled:opacity-40"><span className="vd-num">2 × 0.3</span> test</button>
            <button disabled={locked} onClick={() => applyPreset(3, "10")} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-zinc-200 transition hover:border-emerald-400/40 hover:text-white disabled:opacity-40"><span className="vd-num">3 × 10</span> classic</button>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] py-0.5 pl-3 pr-0.5">
              <input value={splitTotal} onChange={(e) => setSplitTotal(e.target.value)} disabled={locked} inputMode="decimal" placeholder="Total" aria-label="Total to split equally" className="vd-num w-16 bg-transparent text-xs text-white placeholder:text-zinc-600 focus:outline-none" />
              <button disabled={locked} onClick={equalSplit} className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40">Split equally</button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {rows.map((r, i) => (
              <div key={i} className="group relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.045] to-white/[0.01] p-3 transition focus-within:border-emerald-400/40">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-400/10 font-mono text-[11px] font-bold text-emerald-300">{String(i + 1).padStart(2, "0")}</span>
                    <input value={r.label} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} disabled={locked} placeholder={"Winner " + (i + 1)} className="w-28 bg-transparent text-sm font-medium text-zinc-200 placeholder:text-zinc-600 focus:outline-none" aria-label={"Winner " + (i + 1) + " label"} />
                  </span>
                  <button disabled={rows.length <= 1 || locked} onClick={() => setRows(rows.filter((_, j) => j !== i))} title="Remove winner" aria-label={"Remove winner " + (i + 1)} className="rounded-md p-1 text-zinc-600 transition hover:bg-white/5 hover:text-rose-300 disabled:opacity-30"><IconX className="h-3.5 w-3.5" /></button>
                </div>
                <div className="flex items-baseline gap-2">
                  <input value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} disabled={locked} inputMode="decimal" placeholder="0.00" className="vd-num min-w-0 flex-1 bg-transparent text-2xl font-semibold text-white placeholder:text-zinc-700 focus:outline-none" aria-label={"Winner " + (i + 1) + " amount"} />
                  <span className="text-xs font-semibold text-zinc-500">{sym}</span>
                </div>
              </div>
            ))}
            {rows.length < MAX_WINNERS && !locked ? (
              <button onClick={() => setRows([...rows, { label: "Winner " + (rows.length + 1), amount: "" }])} className="flex min-h-[92px] items-center justify-center gap-2 rounded-2xl border border-dashed border-white/12 text-sm font-semibold text-zinc-500 transition hover:border-emerald-400/40 hover:text-emerald-300">
                <IconPlus className="h-4 w-4" />Add winner
              </button>
            ) : null}
          </div>

          <div className="vd-inset rounded-2xl p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Total prize pool</p>
                <p className="vd-num text-3xl font-semibold text-white">{token ? formatUnits(total, token.decimals) : 0} <span className="text-base text-zinc-500">{sym}</span></p>
              </div>
              <p className="text-xs text-zinc-500">Available <span className="vd-num text-zinc-300">{token ? formatUnits(available, token.decimals) : 0}</span> {sym}</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className={cn("h-full rounded-full transition-all", pct > 100 ? "bg-rose-400" : "bg-gradient-to-r from-emerald-400 to-cyan-300")} style={{ width: Math.min(pct, 100) + "%" }} />
            </div>
            <p className="mt-2 text-[11px] text-zinc-500">Tip: equal amounts give the strongest privacy. The AnomaPay network fee is taken from each link when the winner claims.</p>
          </div>

          <SecurityWarning />

          {!prepared && !done ? (
            <Button size="lg" onClick={prepare} disabled={!!busy || invalid || total === 0n} className="w-full"><IconSpark className="h-4 w-4" />{busy ? "Preparing…" : "Generate " + rows.length + " claim link" + (rows.length === 1 ? "" : "s")}</Button>
          ) : null}
          {busy ? <p className="text-sm text-cyan-200">{busy}</p> : null}

          {prepared && !done ? (
            <div className="vd-fade-up space-y-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.04] p-4">
              <p className="font-display text-base font-semibold text-white">Review & seal</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-black/30 p-3"><p className="vd-num text-xl font-semibold text-white">{prepared.giveaway.winners.length}</p><p className="text-[11px] text-zinc-500">envelopes</p></div>
                <div className="rounded-xl bg-black/30 p-3"><p className="vd-num text-xl font-semibold text-white">{formatUnits(total, prepared.giveaway.decimals)}</p><p className="text-[11px] text-zinc-500">{prepared.giveaway.tokenSymbol} total</p></div>
                <div className="rounded-xl bg-black/30 p-3"><p className="vd-num text-xl font-semibold text-white">{formatUnits(prepared.fee, prepared.giveaway.decimals, 6)}</p><p className="text-[11px] text-zinc-500">fee{mode === "preview" ? " (sim)" : ""}</p></div>
              </div>
              <p className="text-xs text-zinc-400">{prepared.giveaway.winners.length} one-time Pay Addresses, funded in <b className="text-white">one</b> shielded transaction.</p>
              {!sending && status !== "completed" ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" variant={mode === "live" ? "primary" : "gold"} onClick={send} className="flex-1"><IconLock className="h-4 w-4" />{mode === "live" ? "Send privately on BSC" : "Simulate private send"}</Button>
                  <Button size="lg" variant="ghost" onClick={reset}>Cancel</Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <ProgressSteps status={status} startedAt={startedAt} simulated={mode === "preview"} />
          <ErrorBox>{err}</ErrorBox>

          {done ? (
            <div className="vd-fade-up space-y-4 rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.05] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-display text-base font-semibold text-emerald-200"><IconCheck className="h-4 w-4" />{done.title}: {done.winners.length} claim links ready</p>
                <span className="text-xs text-zinc-400">Funding tx <TxLink hash={done.txHash} simulated={done.mode === "preview"} /></span>
              </div>
              <WinnerLinks giveaway={done} />
              <Button variant="secondary" onClick={() => { setDone(null); reset(); }}><IconPlus className="h-4 w-4" />Create another giveaway</Button>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
