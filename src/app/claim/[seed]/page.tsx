import type { Metadata } from "next";
import { Suspense } from "react";
import { ClaimClient } from "@/components/claim-client";

export const metadata: Metadata = {
  title: "Claim your private reward · VeilDrop",
  description: "Claim a private giveaway reward sent with AnomaPay on BNB Chain.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function ClaimLoader({ params, searchParams }: PageProps<"/claim/[seed]">) {
  const { seed } = await params;
  const sp = await searchParams;
  const search: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(sp)) search[k] = Array.isArray(v) ? v[0] : v;
  return <ClaimClient seed={seed} search={search} />;
}

export default function ClaimPage(props: PageProps<"/claim/[seed]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 py-10 text-sm text-zinc-400">Loading your claim…</div>}>
      <ClaimLoader {...props} />
    </Suspense>
  );
}
