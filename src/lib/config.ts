// Live endpoints verified on 2026-12-17 against the AnomaPay v2 production web app.
export const PAY_BACKEND_URL =
  process.env.NEXT_PUBLIC_ANOMA_BACKEND_URL ?? "https://pay.v2.prod.heliax.app";
export const INDEXER_URL =
  process.env.NEXT_PUBLIC_ANOMA_INDEXER_URL ?? "https://galileo.v2.prod.heliax.app";

/** BNB Smart Chain mainnet. The backend addresses it by network name ("bsc"), not chain id. */
export const BSC_CHAIN_ID = 56;
export const BSC_NETWORK = "bsc";
export const BSC_EXPLORER = "https://bscscan.com";

/** Canonical Uniswap Permit2 (same address on every EVM chain, used by AnomaPay). */
export const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3" as const;

/** Default giveaway tokens on BSC (both 18 decimals on BSC). */
export const DEFAULT_TOKEN_SYMBOLS = ["USDT", "USDC"] as const;
export const BSC_USDT = "0x55d398326f99059ff775485246999027b3197955" as const;
export const BSC_USDC = "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d" as const;

/** Permit2 signature validity used by AnomaPay (30 minutes). */
export const PERMIT_DEADLINE_MS = 30 * 60 * 1000;

/** Salt passed to createUserKeyringFromIkm (same salt the SDK examples use). */
export const KEYRING_SALT = "anoma-pay:keyring-seed";

/** Message the creator signs to deterministically derive their VeilDrop shielded account. */
export const KEYRING_SIGN_MESSAGE = [
  "VeilDrop: unlock my private AnomaPay account on BNB Chain.",
  "",
  "Signing this message derives your shielded keys locally in this browser.",
  "It does not send a transaction and costs no gas.",
  "",
  "Version: 1",
].join("\n");

export const SESSION_KEYRING_KEY = "veildrop:keyring:v1";
export const GIVEAWAYS_KEY_PREFIX = "veildrop:giveaways:v1:";
export const PREVIEW_STATE_KEY = "veildrop:preview:v1";
export const MODE_KEY = "veildrop:mode";
