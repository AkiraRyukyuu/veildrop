"use client";
import { AccountPanel } from "./account-panel";
import { CreateGiveaway } from "./create-giveaway";
import { Dashboard } from "./dashboard";
import { GiveawaysProvider } from "./giveaways-state";
import { useApp } from "./app-state";
import { Card, CardTitle, PrivacyCompare } from "./ui";
import Link from "next/link";

const steps = [
  ["Shield", "Move USDT or USDC from your BSC wallet into your private AnomaPay balance with one Permit2 signature."],
  ["Generate links", "VeilDrop creates a fresh one-time Pay Address per winner and funds them all in a single shielded transaction."],
  ["DM & claim", "Winners open their link and claim privately to AnomaPay, or withdraw to any wallet. You never see their address."],
];

export function HomeClient() {
  const { mode, setMode } = useApp();
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <section className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <p className="mb-3 inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">AnomaPay SDK v2 · BNB Smart Chain mainnet</p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">Giveaways without doxxing your winners.</h1>
          <p className="mt-4 max-w-xl text-base text-zinc-400 sm:text-lg">
            Today, winners have to post their wallet in the replies and everyone can trace who got what. VeilDrop turns each prize into a private claim link: no public wallet, no visible amount, nothing to tie the winners to you.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#app" className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-300">Start a private giveaway</a>
            <Link href="/claim/demo" className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">See a demo claim link</Link>
            {mode === "live" ? (
              <button onClick={() => setMode("preview")} className="rounded-xl px-3 py-2.5 text-sm font-semibold text-amber-300 hover:text-amber-200">No BSC funds? Try Preview Mode →</button>
            ) : null}
          </div>
        </div>
        <Card>
          <CardTitle hint="Plain English, for creators and winners.">What stays private</CardTitle>
          <PrivacyCompare compact />
        </Card>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {steps.map(([t, d], i) => (
          <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <p className="text-xs font-semibold text-emerald-300">Step {i + 1}</p>
            <p className="mt-1 font-semibold text-white">{t}</p>
            <p className="mt-1 text-sm text-zinc-400">{d}</p>
          </div>
        ))}
      </section>

      <GiveawaysProvider>
        <section id="app" className="grid scroll-mt-28 gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <AccountPanel />
          </div>
          <div className="space-y-6">
            <CreateGiveaway />
          </div>
        </section>
        <Dashboard />
      </GiveawaysProvider>
    </div>
  );
}
