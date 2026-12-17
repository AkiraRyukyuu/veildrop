# VeilDrop

**Private giveaway claim links on BNB Chain, powered by AnomaPay.**

Built for the BNB Chain Privacy Hackathon (AnomaPay track).

## The problem

Crypto giveaways leak a lot of data. Winners post their wallet address in public replies, the creator pays each one with a public transfer, and anyone can see who won, how much they got, and every other wallet those winners touch. Winners get doxxed and targeted, and the creator's treasury becomes easy to track.

## What VeilDrop does

1. **Shield.** The creator moves USDT or USDC from their BSC wallet into a private AnomaPay balance. This takes one Permit2 signature. The first deposit of each token also needs a one-time ERC-20 approval.
2. **Generate links.** For each winner, VeilDrop creates a random 32-byte claim seed and derives a one-time AnomaPay keyring and Pay Address from it. A single shielded transaction funds every one-time address. Each winner gets a link like `/claim/<base58 seed>`.
3. **DM and claim.** The winner opens the link. Their browser rebuilds the one-time keyring from the seed and reads the shielded balance from the Galileo indexer. The winner can then:
   - **Claim privately** to their own AnomaPay Pay Address, so the funds stay shielded, or
   - **Withdraw** to any public BSC `0x…` address, without ever giving that address to the creator.

The creator's dashboard shows each link as **Unclaimed** or **Claimed**. A link counts as Claimed once the nullifier of the note sent to it appears onchain, which VeilDrop checks with the indexer.

**Claim-link backup.** Claim links exist only in the creator's browser, so the dashboard has **Export JSON** (downloads every giveaway and its claim links for the current mode) and **Import JSON** (validates the file and merges it by giveaway id, keeping claimed status). Live giveaways are re-encrypted with your AnomaPay storage key on import. Treat the backup file like cash.

> ⚠️ Claim links work like cash. Anyone holding a link can claim it. Send each link privately (DM) to its winner only.

## Live BSC Mode and Preview Mode

The header has a toggle between the two modes. The two are never mixed:

- **Live BSC** (default) uses real funds on BNB Smart Chain mainnet (chainId 56) through AnomaPay's production v2 backend.
- **Preview Mode (Simulated)** is for judges and anyone without BSC stablecoins. It walks through the same steps (shield, create, links, claim, withdraw) with simulated balances, a shortened proving timeline, and fake transaction hashes. Every screen in this mode is labelled with an amber "PREVIEW · SIMULATED" banner. Preview Mode still uses the real SDK to derive realistic Pay Addresses locally, but it makes no network calls.

`/claim/demo` always opens a simulated demo claim.

## How VeilDrop uses the AnomaPay SDK v2 (`@anomaorg/anoma-app-sdk@2.0.1`)

| Step | SDK / API used |
| --- | --- |
| WASM init (client only) | `initSdk()` (arm-bindings loads `index_bg.wasm` via `new URL(…, import.meta.url)`; the SDK is dynamically imported in the browser only) |
| Creator account | `createUserKeyringFromIkm(sha256(walletSignature), "anoma-pay:keyring-seed")`. The same wallet signing the same message always restores the same shielded account. The session is cached with `toUserKeyringJson` / `fromUserKeyringJson` |
| Claim accounts | `createUserKeyring(seed32)`, `getPayAddressFromKeyring`, `extractUserPublicKeys`, `decodePayAddress`, `isValidPayAddress` |
| Balances | Galileo `/add_key`, `/tags`, `/sync-status`, `/nullifying-transactions`, then `deserializeResourcesPayload`, `pickNonEphemeralResources`, `attachNullifiers`, `aggregateTokenBalances` |
| Shield | `TransferBuilder.init` → `client.createMintResources` → Permit2 `PermitWitnessTransferFrom` (witness = action tree root) → `buildMintParameters` |
| Multi-winner payout | `ParametersDraftResolver.addReceiver` once per winner, plus the AnomaPay fee receiver (`feePublicKeys`) → `build(resources)` → `PayloadBuilder.withAuthorization().build()`. The fee is estimated again until it converges, the same way the AnomaPay app does it |
| Claim status | `getCreatedResources` + `getOwnedCreatedResources` + `Resource.decode(...).nullifier(NullifierKey)` |
| Claim / withdraw | Same resolver with an `AnomaAddress` or `EvmAddress` receiver. The fee comes out of the claimed amount |

SDK 2.0.1 ships no HTTP clients, so `src/lib/api.ts` copies the routes the production AnomaPay web app calls:

- Backend: `https://pay.v2.prod.heliax.app`. `GET /configuration/all`, `POST /transactions/{network}` (network is `bsc`, **not** `56`), `POST /transactions/{network}/estimate-fee`, `GET /transactions/{requestId}`, `GET /tokens/prices`
- Indexer: `https://galileo.v2.prod.heliax.app`. The discovery secret key goes in the `x-discovery-key` header.

## Architecture

```
src/
  app/
    page.tsx                 landing + app (account, create, dashboard)
    claim/[seed]/page.tsx    winner claim page (noindex, no-referrer)
  components/
    app-state.tsx            mode, wallet, keyring, live chain config, shielded balance
    giveaways-state.tsx      giveaway store + claim-status polling
    account-panel.tsx        Pay Address, balances, shield flow
    create-giveaway.tsx      winners form → one-time keys → single shielded tx
    dashboard.tsx            sealed envelope cards, Unclaimed / Claimed, Export / Import JSON backup
    hero-compare.tsx         interactive Public transfer vs VeilDrop shielded comparison
    claim-client.tsx         live + preview claim flows
    ui.tsx                   badges, progress steps, privacy comparison
  lib/
    sdk.ts                   lazy client-only SDK + WASM loader
    anoma.ts                 chain config, balances, transfer builder, submission
    wallet.ts                EIP-6963 / EIP-1193 wallet, Permit2 approve + signature
    api.ts                   backend + Galileo clients
    store.ts                 encrypted giveaway storage, preview state
```

Live giveaways, including their claim seeds, are encrypted at rest in `localStorage` with the creator keyring's `storageKey` (SDK `encryptJson`). The claim page sets `referrer: no-referrer` so the seed in the URL never leaks through the Referer header.

## Local setup

Requires Node 22 or later (the SDK declares `engines.node >= 22`).

```bash
npm install
npm run dev          # http://localhost:3000
npm run typecheck    # next typegen && tsc --noEmit
npm run build && npm run start
```

Optional environment overrides: `NEXT_PUBLIC_ANOMA_BACKEND_URL`, `NEXT_PUBLIC_ANOMA_INDEXER_URL`.

## Privacy notes and limits

- Shielding and withdrawing are public edges. BscScan shows the creator's wallet depositing X, and a withdrawal sending Y to the destination address. What stays hidden is which winner got paid, how much each got, and any link between the creator and the winners.
- Equal prize amounts make it harder to match deposits to withdrawals by amount.
- Claim links are bearer secrets. VeilDrop cannot revoke a link after it has been shared.
