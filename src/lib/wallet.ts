"use client";
import {
  createPublicClient,
  createWalletClient,
  custom,
  erc20Abi,
  maxUint256,
  type Address,
  type EIP1193Provider,
  type Hex,
} from "viem";
import { bsc } from "viem/chains";
import type { TokenRegistry, UserKeyring, Parameters } from "@anomaorg/anoma-app-sdk";
import { BSC_CHAIN_ID, PERMIT2_ADDRESS, PERMIT_DEADLINE_MS } from "./config";
import { bytesToHex, hexToBytes, randomSeed, toB64 } from "./encoding";
import { loadSdk } from "./sdk";
import type { LiveChain } from "./anoma";

export type WalletInfo = { id: string; name: string; icon?: string; provider: EIP1193Provider };

type Eip6963Detail = { info: { uuid: string; name: string; icon: string; rdns: string }; provider: EIP1193Provider };

/** Discovers injected wallets via EIP-6963, falling back to window.okxwallet / window.ethereum. */
export function discoverWallets(timeoutMs = 400): Promise<WalletInfo[]> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve([]);
    const found = new Map<string, WalletInfo>();
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<Eip6963Detail>).detail;
      if (d?.provider && d.info) found.set(d.info.rdns || d.info.uuid, { id: d.info.rdns || d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider });
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      const w = window as unknown as { okxwallet?: EIP1193Provider; ethereum?: EIP1193Provider & { isMetaMask?: boolean } };
      if (found.size === 0) {
        if (w.okxwallet) found.set("okx", { id: "okx", name: "OKX Wallet", provider: w.okxwallet });
        if (w.ethereum) found.set("injected", { id: "injected", name: w.ethereum.isMetaMask ? "MetaMask" : "Browser wallet", provider: w.ethereum });
      }
      resolve([...found.values()]);
    }, timeoutMs);
  });
}

export async function connectWallet(provider: EIP1193Provider): Promise<Address> {
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider) });
  const [address] = await wallet.requestAddresses();
  if (!address) throw new Error("No account returned by the wallet");
  await ensureBsc(provider);
  return address;
}

export async function ensureBsc(provider: EIP1193Provider) {
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider) });
  const id = await wallet.getChainId();
  if (id === BSC_CHAIN_ID) return;
  try {
    await wallet.switchChain({ id: BSC_CHAIN_ID });
  } catch {
    await wallet.addChain({ chain: bsc });
    await wallet.switchChain({ id: BSC_CHAIN_ID });
  }
}

export async function signKeyringMessage(provider: EIP1193Provider, account: Address, message: string): Promise<Hex> {
  const wallet = createWalletClient({ account, chain: bsc, transport: custom(provider) });
  return wallet.signMessage({ account, message });
}

const pub = (provider: EIP1193Provider) => createPublicClient({ chain: bsc, transport: custom(provider) });

export async function erc20Balance(provider: EIP1193Provider, token: Address, owner: Address) {
  return pub(provider).readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [owner] });
}

export async function permit2Allowance(provider: EIP1193Provider, token: Address, owner: Address) {
  return pub(provider).readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [owner, PERMIT2_ADDRESS] });
}

/** One-time ERC20 approve(Permit2, max). Returns the BSC tx hash after it is mined. */
export async function approvePermit2(provider: EIP1193Provider, token: Address, owner: Address): Promise<Hex> {
  await ensureBsc(provider);
  const wallet = createWalletClient({ account: owner, chain: bsc, transport: custom(provider) });
  const hash = await wallet.writeContract({ account: owner, address: token, abi: erc20Abi, functionName: "approve", args: [PERMIT2_ADDRESS, maxUint256], chain: bsc });
  await pub(provider).waitForTransactionReceipt({ hash, timeout: 180_000 });
  return hash;
}

/**
 * Builds shield (deposit) parameters: ephemeral "wrap" resource consumed via a
 * Permit2 PermitWitnessTransferFrom (witness = action tree root) and a
 * persistent resource created for the user's keyring.
 */
export async function buildShieldParameters(opts: {
  provider: EIP1193Provider;
  owner: Address;
  chain: LiveChain;
  token: TokenRegistry;
  quantity: bigint;
  keyring: UserKeyring;
}): Promise<Parameters> {
  const sdk = await loadSdk();
  const { provider, owner, chain, token, quantity, keyring } = opts;
  await ensureBsc(provider);
  const tb = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  const mint = tb.client.createMintResources({
    userAddress: owner,
    forwarderAddress: chain.forwarderAddress,
    token: token.address,
    quantity,
    keyring,
  });

  const nonceBytes = randomSeed();
  const nonce = BigInt(bytesToHex(nonceBytes));
  const deadline = Math.floor((Date.now() + PERMIT_DEADLINE_MS) / 1000);
  const wallet = createWalletClient({ account: owner, chain: bsc, transport: custom(provider) });
  const signature = await wallet.signTypedData({
    account: owner,
    domain: { name: "Permit2", chainId: chain.chainId, verifyingContract: PERMIT2_ADDRESS },
    primaryType: "PermitWitnessTransferFrom",
    types: {
      PermitWitnessTransferFrom: [
        { name: "permitted", type: "TokenPermissions" },
        { name: "spender", type: "address" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
        { name: "witness", type: "Witness" },
      ],
      TokenPermissions: [
        { name: "token", type: "address" },
        { name: "amount", type: "uint256" },
      ],
      Witness: [{ name: "actionTreeRoot", type: "bytes32" }],
    },
    message: {
      permitted: { token: token.address, amount: quantity },
      spender: chain.forwarderAddress,
      nonce,
      deadline: BigInt(deadline),
      witness: { actionTreeRoot: mint.actionTree.toWitness() as Hex },
    },
  });

  const permit2Data = { nonce: toB64(nonceBytes), deadline, signature: toB64(hexToBytes(signature)) };
  return tb.buildMintParameters(
    { createdResource: mint.createdResource, consumedResource: mint.consumedResource },
    permit2Data,
    owner,
    token.address,
    keyring,
  );
}
