// Thin typed HTTP clients for the AnomaPay v2 backend ("pay") and the Galileo indexer.
// SDK 2.0.1 does not export API clients, so the routes below mirror the ones the
// production AnomaPay web app uses (verified 2026-12-17).
import type { Parameters } from "@anomaorg/anoma-app-sdk";
import { INDEXER_URL, PAY_BACKEND_URL } from "./config";
import { bigintReplacer } from "./encoding";

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown) {
    super(message);
    this.name = "ApiError";
  }
}

async function parse(res: Response, label: string) {
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* plain text */
  }
  if (!res.ok) {
    const detail =
      (body && typeof body === "object" &&
        ((body as { error?: string }).error ??
          (body as { errors?: { detail?: string } }).errors?.detail ??
          (body as { message?: string }).message)) ||
      res.statusText;
    throw new ApiError(label + " failed (" + res.status + "): " + detail, res.status, body);
  }
  return body;
}

async function get<T>(baseUrl: string, path: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(baseUrl + path, { method: "GET", headers });
  return (await parse(res, "GET " + path)) as T;
}

async function post<T>(baseUrl: string, path: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body, bigintReplacer),
  });
  return (await parse(res, "POST " + path)) as T;
}

/** Same wire transform as the AnomaPay app: snake_case keys inside each resource object only. */
export function serializeParameters(p: Parameters) {
  const snake = (k: string) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()).replace(/^_/, "");
  const conv = <T extends { resource: object }>({ resource, ...rest }: T) => ({
    ...rest,
    resource: Object.fromEntries(Object.entries(resource).map(([k, v]) => [snake(k), v])),
  });
  return {
    resources: p.resources.map((r) => ("consumed" in r ? { consumed: conv(r.consumed) } : { created: conv(r.created) })),
  };
}

// ---------- Backend ----------
export type BackendToken = {
  symbol: string;
  name: string;
  decimals: number;
  address: `0x${string}`;
  feeEnabled: boolean;
  swapProviders?: string[];
  kind?: string;
  apy?: number | null;
};
export type BackendChainConfig = {
  chain: string;
  chainId: number;
  enabled: boolean;
  testnet: boolean;
  protocolAdapterAddress: `0x${string}`;
  transferLogicVerifyingKey: string;
  forwarderAddress: `0x${string}`;
  percentageFee: number;
  baseFee?: number;
  resourceFee?: number;
  genericCallForwarderAddress: `0x${string}`;
  genericCallLogicVerifyingKey: string;
  feeDiscoveryPk: string;
  feeEncryptionPk: string;
  feeAuthorityPk: string;
  feeNullifierKeyCommitment: string;
  tokens: BackendToken[];
  settings?: { maxResources?: number };
};

export type TxResult = {
  status?: string;
  transactionHash?: string | null;
  hash?: string | null;
  error?: string | null;
  [k: string]: unknown;
};

export const backend = {
  configuration: () => get<{ configurations: BackendChainConfig[] }>(PAY_BACKEND_URL, "/configuration/all"),
  tokenPrices: (ids: string[]) =>
    get<{ prices: { network: string; address: string; usdPrice: number; lastUpdatedAt: string }[] }>(
      PAY_BACKEND_URL,
      "/tokens/prices?tokens=" + ids.join(","),
    ),
  permit2Allowance: (network: string, owner: string, token: string) =>
    get<{ erc20Allowance: string }>(PAY_BACKEND_URL, "/tokens/" + network + "/" + owner + "/permit2/" + token + "/allowance"),
  tokenBalances: (network: string, owner: string) =>
    get<{ address: string; decimals: number; symbol: string; value: string }[]>(
      PAY_BACKEND_URL,
      "/tokens/" + network + "/" + owner + "/balances",
    ),
  estimateFee: (network: string, feeToken: string, parameters: Parameters) =>
    post<{ baseFee: string; percentageFee: string; token: { symbol: string; decimals: number } }>(
      PAY_BACKEND_URL,
      "/transactions/" + network + "/estimate-fee",
      { feeToken, transaction: serializeParameters(parameters) },
    ),
  estimateDuration: (network: string, parameters: Parameters) =>
    post<{ estimatedTotalSeconds?: number }>(PAY_BACKEND_URL, "/transactions/" + network + "/estimate-duration", serializeParameters(parameters)),
  /** Submits parameters for proving + on-chain settlement. Returns a job id. */
  transfer: (network: string, parameters: Parameters) =>
    post<{ requestId: string }>(PAY_BACKEND_URL, "/transactions/" + network, serializeParameters(parameters)),
  transactionResult: (requestId: string) => get<TxResult>(PAY_BACKEND_URL, "/transactions/" + requestId),
  transactionReceipt: (network: string, txHash: string) =>
    get<unknown>(PAY_BACKEND_URL, "/transactions/receipt/" + network + "/" + txHash),
};

// ---------- Indexer (Galileo) ----------
export type IndexerTagsResponse = {
  resources: {
    chain: number;
    resources: { resource_payload: { blob: string }; transaction_hash: string; transaction_timestamp: number }[];
  }[];
};
export type NullifyingTxResponse = {
  chain_id: number;
  nullifiers: { tag: string; transaction_hash: string; timestamp: number }[];
}[];

export const indexer = {
  health: () =>
    get<{ status: string; version: string; indexed_chains: { chain_id: number; last_block: number }[] }>(INDEXER_URL, "/health"),
  addKey: (publicKeyHex: string, secretKeyHex: string) =>
    post<{ status: string }>(INDEXER_URL, "/add_key", { public_key: publicKeyHex, secret_key: secretKeyHex }),
  syncStatus: (discoverySecretHex: string) =>
    get<{ synced: boolean; delay: number; chain_id: number }[]>(INDEXER_URL, "/sync-status", { "x-discovery-key": discoverySecretHex }),
  tags: (discoverySecretHex: string) => get<IndexerTagsResponse>(INDEXER_URL, "/tags", { "x-discovery-key": discoverySecretHex }),
  nullifyingTransactions: (nullifiers: string[]) =>
    post<NullifyingTxResponse>(INDEXER_URL, "/nullifying-transactions", { nullifiers }),
};
