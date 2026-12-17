"use client";
// Live AnomaPay (BSC mainnet) logic for VeilDrop, built only on verified
// @anomaorg/anoma-app-sdk@2.0.1 exports.
import type {
  AppResource,
  Parameters,
  Receiver,
  SupportedChainConfig,
  TokenRegistry,
  UserKeyring,
  UserPublicKeys,
} from "@anomaorg/anoma-app-sdk";
import { backend, indexer, type BackendChainConfig, type TxResult } from "./api";
import { BSC_CHAIN_ID, BSC_NETWORK, DEFAULT_TOKEN_SYMBOLS, KEYRING_SALT } from "./config";
import { bytesToHex, hexToBytes, normHex } from "./encoding";
import { loadSdk } from "./sdk";

export type LiveChain = SupportedChainConfig & { maxResources: number };

/** Maps the backend network configuration to the SupportedChainConfig shape the SDK expects. */
export function toChainConfig(c: BackendChainConfig): LiveChain {
  return {
    chainId: c.chainId,
    enabled: c.enabled,
    testnet: c.testnet,
    protocolAdapterAddress: c.protocolAdapterAddress,
    transferLogicVerifyingKey: c.transferLogicVerifyingKey,
    forwarderAddress: c.forwarderAddress,
    percentageFee: c.percentageFee,
    baseFee: c.baseFee ?? 0,
    resourceFee: c.resourceFee ?? 0,
    genericCallForwarderAddress: c.genericCallForwarderAddress,
    genericCallLogicVerifyingKey: c.genericCallLogicVerifyingKey,
    network: c.chain,
    networkName: "BNB Chain",
    tokens: c.tokens.map((t) => ({
      address: t.address,
      decimals: t.decimals,
      name: t.name,
      symbol: t.symbol,
      network: c.chain,
      feeEnabled: t.feeEnabled,
      apy: t.apy ?? null,
    })),
    feePublicKeys: {
      authorityPublicKey: hexToBytes(c.feeAuthorityPk),
      discoveryPublicKey: hexToBytes(c.feeDiscoveryPk),
      encryptionPublicKey: hexToBytes(c.feeEncryptionPk),
      nullifierKeyCommitment: hexToBytes(c.feeNullifierKeyCommitment),
    },
    explorerUrl: "https://bscscan.com",
    explorerName: "BscScan",
    maxResources: c.settings?.maxResources ?? 50,
  };
}

let chainPromise: Promise<LiveChain> | null = null;
export function getBscChain(): Promise<LiveChain> {
  if (!chainPromise) {
    chainPromise = backend
      .configuration()
      .then(({ configurations }) => {
        const bsc = configurations.find((c) => c.chainId === BSC_CHAIN_ID && c.enabled);
        if (!bsc) throw new Error("BSC is not enabled in the AnomaPay backend configuration");
        return toChainConfig(bsc);
      })
      .catch((e) => {
        chainPromise = null;
        throw e;
      });
  }
  return chainPromise;
}

export function giveawayTokens(chain: LiveChain): TokenRegistry[] {
  return DEFAULT_TOKEN_SYMBOLS.map((s) => chain.tokens.find((t) => t.symbol === s)).filter(
    (t): t is TokenRegistry => !!t,
  );
}

export async function tokenPrices(tokens: TokenRegistry[]): Promise<Record<`${string}:${string}`, number>> {
  if (tokens.length === 0) return {};
  const ids = tokens.map((t) => t.network + ":" + t.address.toLowerCase());
  const { prices } = await backend.tokenPrices(ids);
  const out: Record<string, number> = {};
  for (const p of prices) out[p.network + ":" + p.address.toLowerCase()] = p.usdPrice;
  return out as Record<`${string}:${string}`, number>;
}

// ---------- Keyrings ----------
export async function keyringFromSignature(signatureHex: string): Promise<UserKeyring> {
  const sdk = await loadSdk();
  // Hash the 65-byte signature into 32 bytes of input key material.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", hexToBytes(signatureHex)));
  return sdk.createUserKeyringFromIkm(digest, KEYRING_SALT);
}

export async function keyringFromSeed(seed: Uint8Array<ArrayBuffer>): Promise<UserKeyring> {
  const sdk = await loadSdk();
  return sdk.createUserKeyring(seed);
}

export async function payAddressOf(keyring: UserKeyring): Promise<string> {
  const sdk = await loadSdk();
  return sdk.getPayAddressFromKeyring(keyring);
}

export async function publicKeysOf(keyring: UserKeyring): Promise<UserPublicKeys> {
  const sdk = await loadSdk();
  return sdk.extractUserPublicKeys(keyring);
}

const discoverySecret = (k: UserKeyring) => bytesToHex(k.discoveryKeyPair.privateKey);

/** Registers the keyring's discovery key with Galileo so it can route encrypted resources to it. */
export const isRateLimited = (e: unknown) => (e as { status?: number } | null)?.status === 429;
const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Registers the keyring's discovery key with Galileo so it can route encrypted resources to it. Retries HTTP 429 with backoff (3s, 6s). */
export async function registerDiscoveryKey(k: UserKeyring) {
  const waits = [3000, 6000];
  for (let attempt = 0; ; attempt++) {
    try {
      await indexer.addKey(bytesToHex(k.discoveryKeyPair.publicKey), discoverySecret(k));
      return;
    } catch (e) {
      if (!isRateLimited(e) || attempt >= waits.length) throw e;
      await sleepMs(waits[attempt]);
    }
  }
}

/** Human label for the indexer badge. Brand-new keys briefly report a delay counted from block 0 (huge number). */
export function indexerSyncLabel(syncDelay: number | null | undefined): string {
  if (!syncDelay || syncDelay > 1_000_000) return "Indexer syncing";
  return "Indexer scanning · " + syncDelay.toLocaleString() + " blocks";
}

export async function bscSyncStatus(k: UserKeyring) {
  const all = await indexer.syncStatus(discoverySecret(k));
  return all.find((s) => s.chain_id === BSC_CHAIN_ID) ?? null;
}

// ---------- Shielded resources & balances ----------
export type ShieldedState = {
  resources: AppResource[];
  balances: { token: TokenRegistry; raw: bigint; formatted: string; usd: number }[];
  synced: boolean;
  syncDelay: number | null;
};

async function fetchIndexerResources(k: UserKeyring) {
  try {
    return await indexer.tags(discoverySecret(k));
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 404) {
      // Only register when the indexer says it doesn't know this key yet.
      await registerDiscoveryKey(k);
      for (let attempt = 0; ; attempt++) {
        try { return await indexer.tags(discoverySecret(k)); }
        catch (e2) {
          // Right after registration the key can briefly still answer 401 while Galileo picks it up.
          const st = (e2 as { status?: number }).status;
          if ((st === 401 || st === 404) && attempt < 5) { await sleepMs(2000); continue; }
          throw e2;
        }
      }
    }
    throw e;
  }
}

export async function fetchShieldedState(k: UserKeyring, chain: LiveChain): Promise<ShieldedState> {
  const sdk = await loadSdk();
  const tagsRes = await fetchIndexerResources(k);
  const encrypted = tagsRes.resources
    .filter((c) => c.chain === chain.chainId)
    .flatMap((c) =>
      c.resources.map((r) => ({
        payload: ("0x" + normHex(r.resource_payload.blob)) as `0x${string}`,
        transactionHash: r.transaction_hash,
        transactionTimestamp: r.transaction_timestamp,
        chainId: c.chain,
      })),
    );
  const decrypted = await sdk.deserializeResourcesPayload(k.encryptionKeyPair.privateKey, encrypted);
  const owned = sdk.attachNullifiers(sdk.pickNonEphemeralResources(decrypted), new sdk.NullifierKey(k.nullifierKeyPair.nk));

  const spent = new Set<string>();
  for (let i = 0; i < owned.length; i += 100) {
    const batch = owned.slice(i, i + 100).map((o) => o.nullifierHex);
    const res = await indexer.nullifyingTransactions(batch);
    for (const chainEntry of res) for (const n of chainEntry.nullifiers) spent.add(normHex(n.tag));
  }

  const resources: AppResource[] = owned
    .filter((o) => !spent.has(normHex(o.nullifierHex)))
    .filter((o) => sdk.isAllowedToken(chain.tokens, chain.network, o.erc20TokenAddress))
    .map((o) => ({
      ...o.encoded,
      chainId: o.chainId,
      network: chain.network,
      erc20TokenAddress: o.erc20TokenAddress,
      forwarder: o.forwarder,
    }));

  const prices = await tokenPrices(chain.tokens.filter((t) => resources.some((r) => r.erc20TokenAddress.toLowerCase() === t.address.toLowerCase()))).catch(() => ({}));
  const agg = sdk.aggregateTokenBalances(resources, chain.tokens, prices);
  const balances = Object.values(agg.balancesPerToken).map((b) => ({
    token: b.token,
    raw: b.raw,
    formatted: b.formatted,
    usd: b.amountInUsd,
  }));

  let synced = true;
  let syncDelay: number | null = null;
  try {
    const s = await bscSyncStatus(k);
    if (s) {
      synced = s.synced;
      syncDelay = s.delay;
    }
  } catch {
    /* ignore */
  }
  return { resources, balances, synced, syncDelay };
}

// ---------- Building shielded transfers ----------
export type TransferReceiver =
  | { type: "AnomaAddress"; userPublicKeys: UserPublicKeys; quantity: bigint }
  | { type: "EvmAddress"; address: `0x${string}`; quantity: bigint };

/**
 * Builds a single shielded transaction paying 1..N receivers from the sender's
 * resources, plus AnomaPay's fee receiver. Mirrors the AnomaPay app: start with
 * fee 0, ask the backend for an estimate, rebuild until it converges (within 5%).
 */
export async function buildTransfer(opts: {
  chain: LiveChain;
  sender: UserKeyring;
  resources: AppResource[];
  token: TokenRegistry;
  receivers: TransferReceiver[];
  /** When set, the fee is taken out of this receiver (used for "claim everything"). */
  deductFeeFromReceiver?: number;
}): Promise<{ parameters: Parameters; fee: bigint }> {
  const sdk = await loadSdk();
  const { chain, sender, token } = opts;
  const tb = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  const senderPub = sdk.extractUserPublicKeys(sender);

  const build = (fee: bigint): Parameters => {
    const resolver = new sdk.ParametersDraftResolver(tb, senderPub, sender.nullifierKeyPair.nk, chain);
    opts.receivers.forEach((r, i) => {
      const quantity = opts.deductFeeFromReceiver === i ? r.quantity - fee : r.quantity;
      if (quantity <= 0n) throw new Error("The network fee is larger than the amount");
      const receiver: Receiver =
        r.type === "AnomaAddress"
          ? { type: "AnomaAddress", userPublicKeys: r.userPublicKeys, quantity, token }
          : { type: "EvmAddress", address: r.address, quantity, token };
      resolver.addReceiver(receiver);
    });
    resolver.addReceiver({ type: "AnomaAddress", userPublicKeys: chain.feePublicKeys, quantity: fee, token });
    try {
      const resolved = resolver.build(opts.resources);
      return new sdk.PayloadBuilder(resolved).withAuthorization(sender.authorityKeyPair.privateKey).build();
    } catch (e) {
      if (e instanceof sdk.InsufficientResourcesError) {
        throw new Error(fee === 0n ? "Not enough shielded balance" : "Not enough shielded balance to cover the amount plus the network fee");
      }
      throw e;
    }
  };

  let fee = 0n;
  let parameters = build(fee);
  for (let i = 0; i < 5; i++) {
    const est = await backend.estimateFee(chain.network, token.address, parameters);
    const base = BigInt(est.baseFee);
    const pct = BigInt(est.percentageFee);
    const next = base > pct ? base : pct;
    if (fee * 100n >= next * 95n) break;
    fee = next;
    parameters = build(fee);
  }
  return { parameters, fee };
}

/** The nullifier of the resource sent to a claim keyring: once it appears onchain, the link was claimed. */
export async function claimNullifierFor(parameters: Parameters, claimKeyring: UserKeyring): Promise<string | null> {
  const sdk = await loadSdk();
  const [owned] = sdk.getOwnedCreatedResources(sdk.getCreatedResources(parameters), claimKeyring.encryptionKeyPair.publicKey);
  if (!owned) return null;
  const nf = sdk.Resource.decode(owned.resource).nullifier(new sdk.NullifierKey(claimKeyring.nullifierKeyPair.nk));
  return normHex(nf.toHex());
}

export async function checkNullifiers(nullifiers: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (nullifiers.length === 0) return out;
  const res = await indexer.nullifyingTransactions(nullifiers);
  for (const c of res) for (const n of c.nullifiers) out.set(normHex(n.tag), n.transaction_hash);
  return out;
}

// ---------- Submission ----------
export type ProgressStatus = "submitting" | "queued" | "proving" | "proven" | "submitted" | "completed" | "failed";

export async function submitAndWait(
  parameters: Parameters,
  onStatus: (s: ProgressStatus, raw?: string) => void,
  network: string = BSC_NETWORK,
): Promise<{ requestId: string; txHash: string | null; result: TxResult }> {
  onStatus("submitting");
  const { requestId } = await backend.transfer(network, parameters);
  onStatus("queued");
  const started = Date.now();
  // Proving usually takes about a minute; give it up to 10 minutes.
  while (Date.now() - started < 10 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 2500));
    let res: TxResult;
    try {
      res = await backend.transactionResult(requestId);
    } catch {
      continue;
    }
    const raw = String(res.status ?? "").toLowerCase();
    if (raw === "failed" || raw === "unprocessable" || res.error) {
      throw new Error(res.error ? String(res.error) : "The AnomaPay backend reported the transaction failed");
    }
    const txHash = (res.transactionHash ?? res.hash ?? null) as string | null;
    if (raw === "completed" || raw === "settled") {
      onStatus("completed", raw);
      return { requestId, txHash: txHash ? "0x" + normHex(txHash) : null, result: res };
    }
    if (raw.includes("prov") && raw !== "proven") onStatus("proving", raw);
    else if (raw === "proven") onStatus("proven", raw);
    else if (raw === "submitted") onStatus("submitted", raw);
    else onStatus("queued", raw);
  }
  throw new Error("Timed out waiting for the transaction. Check the dashboard again in a few minutes.");
}
