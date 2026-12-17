"use client";
import Link from "next/link";
import { AccountPanel } from "./account-panel";
import { CreateGiveaway } from "./create-giveaway";
import { Dashboard } from "./dashboard";
import { GiveawaysProvider } from "./giveaways-state";
import { HeroCompare } from "./hero-compare";
import { useApp } from "./app-state";
import { IconArrowRight, IconEnvelope, IconLink, IconShield } from "./icons";

const steps = [
  { n: "01", t: "Shield funds", d: "One Permit2 signature moves USDT/USDC into your private AnomaPay balance.", Icon: IconShield },
  { n: "02", t: "Mint claim envelopes", d: "A fresh one-time Pay Address per winner, all funded in a single shielded tx.", Icon: IconEnvelope },
  { n: "03", t: "DM private links", d: "Winners claim to AnomaPay or withdraw to any wallet. You never see it.", Icon: IconLink },
];

export function HomeClient() {
  const { mode, setMode } = useApp();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="grid items-center gap-10 pb-12 pt-10 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-16">
        <div className="vd-fade-up">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-xs text-zinc-300">
            <span className="rounded-full bg-[#F3BA2F]/15 px-2 py-0.5 font-semibold text-[#F7CF6A]">BNB Chain</span>
            Powered by AnomaPay SDK v2<span className="hidden sm:inline"> · zero-knowledge</span>
          </div>
          <h1 className="font-display text-[42px] font-bold leading-[1.02] tracking-[-0.035em] text-white sm:text-6xl lg:text-[68px]">
            Giveaways,<br />
            <span className="vd-gradient-text">without doxxing</span><br />
            your winners.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-zinc-400 sm:text-lg">
            Today winners drop their wallet in the replies and anyone can trace who got what. VeilDrop seals each prize into a private claim link: no public wallet, no visible amount, nothing tying winners to you.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#app" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-b from-emerald-300 to-emerald-500 px-6 text-[15px] font-semibold text-zinc-950 shadow-[0_14px_40px_-14px_rgba(16,185,129,0.9),inset_0_1px_0_rgba(255,255,255,0.5)] transition hover:brightness-110">
              Start a private giveaway<IconArrowRight className="h-4 w-4" />
            </a>
            <Link href="/claim/demo" className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] px-6 text-[15px] font-semibold text-white transition hover:bg-white/[0.09]">
              <IconEnvelope className="h-4 w-4 text-emerald-300" />Open a demo envelope
            </Link>
          </div>
          {mode === "live" ? (
            <button onClick={() => setMode("preview")} className="mt-4 text-sm font-medium text-amber-300/90 hover:text-amber-200">No BSC funds handy? Try Preview Mode →</button>
          ) : null}
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/[0.06] pt-6">
            {[["1 tx", "funds every winner"], ["0", "wallets exposed"], ["~60s", "ZK proof"]].map(([a, b]) => (
              <div key={b}>
                <dt className="vd-num text-2xl font-semibold text-white">{a}</dt>
                <dd className="mt-1 text-xs text-zinc-500">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
        <HeroCompare />
      </section>

      <section className="relative mb-14 grid gap-3 md:grid-cols-3">
        {steps.map(({ n, t, d, Icon }, i) => (
          <div key={n} className="vd-glass relative rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold tracking-[0.2em] text-emerald-300">{n}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-cyan-300"><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-4 font-display text-lg font-semibold text-white">{t}</p>
            <p className="mt-1 text-sm leading-relaxed text-zinc-400">{d}</p>
            {i < 2 ? <span aria-hidden className="absolute -right-3 top-1/2 z-10 hidden h-px w-6 bg-gradient-to-r from-emerald-400/70 to-cyan-300/70 md:block" /> : null}
          </div>
        ))}
      </section>

      <GiveawaysProvider>
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">Creator workspace</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">Seal your next giveaway</h2>
          </div>
        </div>
        <section id="app" className="grid scroll-mt-28 items-start gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <AccountPanel />
          <CreateGiveaway />
        </section>
        <div className="mb-16 mt-6">
          <Dashboard />
        </div>
      </GiveawaysProvider>
    </div>
  );
}
