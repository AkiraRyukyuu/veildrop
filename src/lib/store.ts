"use client";
import type { UserKeyring } from "@anomaorg/anoma-app-sdk";
import { GIVEAWAYS_KEY_PREFIX, PREVIEW_STATE_KEY } from "./config";
import { loadSdk } from "./sdk";

export type Mode = "live" | "preview";

export type WinnerLink = {
  label: string;
  /** Raw token units as a decimal string. */
  amount: string;
  /** Base58 32-byte claim seed. Anyone holding it can claim, so treat it like cash. */
  seed: string;
  payAddress: string;
  claimNullifier: string | null;
  claimedTx?: string | null;
  claimedAt?: number | null;
};

export type Giveaway = {
  id: string;
  mode: Mode;
  title: string;
  tokenSymbol: string;
  tokenAddress: string;
  decimals: number;
  createdAt: number;
  requestId?: string | null;
  txHash?: string | null;
  fee: string;
  winners: WinnerLink[];
};

export function claimUrl(g: Pick<Giveaway, "mode" | "title" | "tokenSymbol" | "decimals">, w: WinnerLink, origin = typeof window !== "undefined" ? window.location.origin : "") {
  if (g.mode === "live") return origin + "/claim/" + w.seed;
  const q = new URLSearchParams({ mode: "preview", a: w.amount, t: g.tokenSymbol, d: String(g.decimals), title: g.title });
  return origin + "/claim/" + w.seed + "?" + q.toString();
}

// ---------- Live giveaways: encrypted at rest with the keyring's storage key ----------
const liveKey = (payAddress: string) => GIVEAWAYS_KEY_PREFIX + payAddress.slice(0, 24);

export async function loadLiveGiveaways(keyring: UserKeyring, payAddress: string): Promise<Giveaway[]> {
  const raw = localStorage.getItem(liveKey(payAddress));
  if (!raw) return [];
  const sdk = await loadSdk();
  try {
    return await sdk.decryptJson<Giveaway[]>(keyring.storageKey, raw, (_k, v) => v);
  } catch {
    return [];
  }
}

export async function saveLiveGiveaways(keyring: UserKeyring, payAddress: string, list: Giveaway[]) {
  const sdk = await loadSdk();
  localStorage.setItem(liveKey(payAddress), await sdk.encryptJson(keyring.storageKey, list));
}

// ---------- Preview (simulated) state ----------
export type PreviewClaim = { kind: "pay" | "evm"; destination: string; at: number; tx: string };
export type PreviewState = {
  balances: Record<string, string>;
  giveaways: Giveaway[];
  claims: Record<string, PreviewClaim>;
};

const emptyPreview = (): PreviewState => ({
  balances: { USDT: (250n * 10n ** 18n).toString(), USDC: (100n * 10n ** 18n).toString() },
  giveaways: [],
  claims: {},
});

export function loadPreview(): PreviewState {
  if (typeof window === "undefined") return emptyPreview();
  try {
    const raw = localStorage.getItem(PREVIEW_STATE_KEY);
    return raw ? { ...emptyPreview(), ...(JSON.parse(raw) as PreviewState) } : emptyPreview();
  } catch {
    return emptyPreview();
  }
}

export function savePreview(s: PreviewState) {
  localStorage.setItem(PREVIEW_STATE_KEY, JSON.stringify(s));
}

export function resetPreview() {
  localStorage.removeItem(PREVIEW_STATE_KEY);
}

export function fakeTxHash(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return "0x" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Simulated proving timeline used only in Preview Mode (compressed from ~60s to ~7s). */
export async function simulateProving(onStatus: (s: "submitting" | "queued" | "proving" | "proven" | "submitted" | "completed") => void) {
  onStatus("submitting");
  await sleep(700);
  onStatus("queued");
  await sleep(900);
  onStatus("proving");
  await sleep(3200);
  onStatus("proven");
  await sleep(900);
  onStatus("submitted");
  await sleep(1100);
  onStatus("completed");
}
