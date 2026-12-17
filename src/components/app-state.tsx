"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Address, EIP1193Provider } from "viem";
import type { UserKeyring } from "@anomaorg/anoma-app-sdk";
import { KEYRING_SIGN_MESSAGE, MODE_KEY, SESSION_KEYRING_KEY } from "@/lib/config";
import { loadSdk } from "@/lib/sdk";
import {
  fetchShieldedState,
  getBscChain,
  keyringFromSignature,
  type LiveChain,
  type ShieldedState,
} from "@/lib/anoma";
import { connectWallet, discoverWallets, signKeyringMessage, type WalletInfo } from "@/lib/wallet";
import { loadPreview, savePreview, type Mode, type PreviewState } from "@/lib/store";

type Ctx = {
  mode: Mode;
  setMode: (m: Mode) => void;
  hydrated: boolean;
  // live
  wallets: WalletInfo[];
  scanWallets: () => Promise<WalletInfo[]>;
  provider: EIP1193Provider | null;
  address: Address | null;
  keyring: UserKeyring | null;
  payAddress: string | null;
  chain: LiveChain | null;
  chainError: string | null;
  shielded: ShieldedState | null;
  shieldedLoading: boolean;
  shieldedError: string | null;
  connecting: boolean;
  connectError: string | null;
  connect: (w: WalletInfo) => Promise<void>;
  disconnect: () => void;
  refreshShielded: () => Promise<void>;
  // preview
  preview: PreviewState;
  updatePreview: (fn: (s: PreviewState) => PreviewState) => void;
  previewPayAddress: string | null;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp must be used inside <AppProvider>");
  return c;
}

type SessionBlob = { walletId: string; address: Address; keyring: unknown };

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>("live");
  const [hydrated, setHydrated] = useState(false);
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [provider, setProvider] = useState<EIP1193Provider | null>(null);
  const [address, setAddress] = useState<Address | null>(null);
  const [keyring, setKeyring] = useState<UserKeyring | null>(null);
  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [chain, setChain] = useState<LiveChain | null>(null);
  const [chainError, setChainError] = useState<string | null>(null);
  const [shielded, setShielded] = useState<ShieldedState | null>(null);
  const [shieldedLoading, setShieldedLoading] = useState(false);
  const [shieldedError, setShieldedError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>(() => ({ balances: {}, giveaways: [], claims: {} }));
  const [previewPayAddress, setPreviewPayAddress] = useState<string | null>(null);
  const restored = useRef(false);

  useEffect(() => {
    const m = localStorage.getItem(MODE_KEY);
    if (m === "preview" || m === "live") setModeState(m);
    setPreview(loadPreview());
    setHydrated(true);
  }, []);

  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  }, []);

  const updatePreview = useCallback((fn: (s: PreviewState) => PreviewState) => {
    setPreview((prev) => {
      const next = fn(prev);
      savePreview(next);
      return next;
    });
  }, []);

  // Live BSC configuration from the AnomaPay backend.
  useEffect(() => {
    getBscChain()
      .then(setChain)
      .catch((e: unknown) => setChainError(e instanceof Error ? e.message : String(e)));
  }, []);

  // A realistic (but unfunded) Pay Address for Preview Mode, derived locally with the real SDK.
  useEffect(() => {
    loadSdk()
      .then((sdk) => {
        const kr = sdk.createUserKeyringFromIkm(new TextEncoder().encode("veildrop-preview-creator"), "veildrop:preview");
        setPreviewPayAddress(sdk.getPayAddressFromKeyring(kr));
      })
      .catch(() => setPreviewPayAddress(null));
  }, []);

  const scanWallets = useCallback(async () => {
    const list = await discoverWallets();
    setWallets(list);
    return list;
  }, []);

  const finishUnlock = useCallback(async (kr: UserKeyring) => {
    const sdk = await loadSdk();
    setKeyring(kr);
    setPayAddress(sdk.getPayAddressFromKeyring(kr));
    // No unconditional /add_key here: refreshShielded -> fetchShieldedState registers the key only if /tags returns 401/404.
  }, []);

  // Restore the session (same shielded account) after a page reload without re-signing.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    (async () => {
      const raw = sessionStorage.getItem(SESSION_KEYRING_KEY);
      const list = await scanWallets();
      if (!raw) return;
      try {
        const blob = JSON.parse(raw) as SessionBlob;
        const w = list.find((x) => x.id === blob.walletId) ?? list[0];
        if (!w) return;
        const accounts = (await w.provider.request({ method: "eth_accounts" })) as string[];
        if (!accounts.map((a) => a.toLowerCase()).includes(blob.address.toLowerCase())) {
          sessionStorage.removeItem(SESSION_KEYRING_KEY);
          return;
        }
        const sdk = await loadSdk();
        const kr = sdk.fromUserKeyringJson(blob.keyring as Parameters<typeof sdk.fromUserKeyringJson>[0]);
        setProvider(w.provider);
        setAddress(blob.address);
        await finishUnlock(kr);
      } catch {
        sessionStorage.removeItem(SESSION_KEYRING_KEY);
      }
    })();
  }, [scanWallets, finishUnlock]);

  const connect = useCallback(
    async (w: WalletInfo) => {
      setConnecting(true);
      setConnectError(null);
      try {
        const addr = await connectWallet(w.provider);
        // Deterministic: the same wallet signing the same message always yields the same shielded account.
        const sig = await signKeyringMessage(w.provider, addr, KEYRING_SIGN_MESSAGE);
        const kr = await keyringFromSignature(sig);
        const sdk = await loadSdk();
        sessionStorage.setItem(
          SESSION_KEYRING_KEY,
          JSON.stringify({ walletId: w.id, address: addr, keyring: sdk.toUserKeyringJson(kr) } satisfies SessionBlob),
        );
        setProvider(w.provider);
        setAddress(addr);
        await finishUnlock(kr);
      } catch (e) {
        setConnectError(e instanceof Error ? (e as { shortMessage?: string }).shortMessage ?? e.message : String(e));
      } finally {
        setConnecting(false);
      }
    },
    [finishUnlock],
  );

  const disconnect = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEYRING_KEY);
    setProvider(null);
    setAddress(null);
    setKeyring(null);
    setPayAddress(null);
    setShielded(null);
  }, []);

  const refreshShielded = useCallback(async () => {
    if (!keyring || !chain) return;
    setShieldedLoading(true);
    setShieldedError(null);
    try {
      setShielded(await fetchShieldedState(keyring, chain));
    } catch (e) {
      setShieldedError(e instanceof Error ? e.message : String(e));
    } finally {
      setShieldedLoading(false);
    }
  }, [keyring, chain]);

  useEffect(() => {
    if (keyring && chain && mode === "live") void refreshShielded();
  }, [keyring, chain, mode, refreshShielded]);

  // Keep the session in sync if the user switches account in the wallet.
  useEffect(() => {
    const p = provider as (EIP1193Provider & { on?: (e: string, cb: (a: string[]) => void) => void; removeListener?: (e: string, cb: (a: string[]) => void) => void }) | null;
    if (!p?.on) return;
    const onAccounts = (accs: string[]) => {
      if (!address || !accs.map((a) => a.toLowerCase()).includes(address.toLowerCase())) disconnect();
    };
    p.on("accountsChanged", onAccounts);
    return () => p.removeListener?.("accountsChanged", onAccounts);
  }, [provider, address, disconnect]);

  const value = useMemo<Ctx>(
    () => ({
      mode, setMode, hydrated, wallets, scanWallets, provider, address, keyring, payAddress, chain, chainError,
      shielded, shieldedLoading, shieldedError, connecting, connectError, connect, disconnect, refreshShielded,
      preview, updatePreview, previewPayAddress,
    }),
    [mode, setMode, hydrated, wallets, scanWallets, provider, address, keyring, payAddress, chain, chainError, shielded, shieldedLoading, shieldedError, connecting, connectError, connect, disconnect, refreshShielded, preview, updatePreview, previewPayAddress],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
