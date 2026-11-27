# Tangem MCP Workspace Rules (Beta)

Follow these constraints for all Tangem MCP tool usage and prototype code in this workspace:

1. **Always call `wallets__get_tokens` first**
   - Treat `wallets__get_tokens` as the sole source of truth for `walletId`, `networkId`, `tokenId`, `contractAddress`, `decimals`, and `addresses`. Never invent IDs, decimals, or wallet addresses.
   - If `addresses` is empty (`[]`), the Tangem app has not shared addresses for this session — block balance lookups, sends, and swaps and prompt the user to enable address sharing.
   - An asset may return multiple addresses (e.g., Bitcoin legacy `1...` and SegWit `bc1...`). Always confirm which address to use before creating a send or swap intent.

2. **Balance lookup limits (`transactions__get_balances`)**
   - Supports Bitcoin and supported EVM networks only; ERC-20 token balances are supported on EVM networks only. Call once per `(networkId, walletAddress)`.
   - `rawAmount` is returned in minor units (divide by `10^decimals`). `"0"` means zero balance; `null` means the provider failed to read that entry (do not display `null` as `0`).

3. **No native USD / fiat prices**
   - Tangem MCP does not return USD or fiat exchange rates.
   - Optional display valuations may use a free, unauthenticated external feed (e.g., CoinGecko Simple Price API) with clear labeling as an estimate — never derive on-chain amounts from fiat prices.

4. **No arbitrary smart contract calls**
   - Tangem MCP beta supports standard coin/token transfers (`transactions__send_transaction`) and Tangem Express swaps (`express__*`) only.
   - Custom tokens without a `tokenId` in `wallets__get_tokens` cannot be sent via `transactions__send_transaction`.

5. **No Tangem Pay in the UK**
   - Tangem Pay (`pay__get_balance`, `pay__list_transactions`) is not available in the UK. Do not call `pay__*` tools in UK workflows or without explicit user opt-in.

6. **Explicit user confirmation required before all write / intent tools**
   - Never call `transactions__send_transaction` or `express__exchange_intent_create` without explicit user confirmation of: asset, network, exact `fromAddress`, `toAddress` / `payoutAddress`, amount, provider & `rateType` (for swaps), and whether `sendNotification` should be `true` or `false` (never guess `sendNotification`).
   - These tools do **not** broadcast transactions; they prepare a `tangem://` deeplink / intent for the user to review and sign on their Tangem hardware wallet.
   - Observed live `transactions__send_transaction` response schema: `{ "intentId": "<uuid>", "deeplink": "tangem://intent?id=<uuid>&source=transaction&type=send" }`.
   - The **Autopilot Demo** walkthrough in the web UI must always remain strictly locked to **Dry-Run Mock Mode** and never trigger live Tangem write calls (`transactions__send_transaction` or `express__exchange_intent_create`).
   - Do not auto-retry `express__exchange_intent_create` on error/timeout (each call stores a new intent snapshot).

7. **Observed Tangem Express beta quirks**
   - Use `contractAddress: "0"` for native coins in `express__*` tools.
   - Always call `express__exchange_quote` before `express__exchange_intent_create`, and pass only the single side amount originally quoted (never both `fromAmount` and `toAmount`).
   - `express__exchange_quote` with `provider: "changelly"` and `rateType: "float"` currently fails MCP `outputSchema` validation (`expiredAt: null` instead of string/omitted); handle per-provider errors gracefully and use `fixed` for Changelly where supported.
   - Some providers (e.g., `changehero`) return fractional minor-unit strings for `toAmount` (e.g., `"272530.94"`). Always format/compare minor-unit strings with decimal-safe parsing rather than raw `BigInt`.

8. **Keep `CHANGELOG.md` up to date**
   - For every notable change (features, schema updates, bug fixes, or security/redaction changes), add a plain-language bullet under `## [Unreleased]` in `CHANGELOG.md` following Keep a Changelog format (`Added`, `Changed`, `Fixed`, `Removed`, `Security`, ISO dates `YYYY-MM-DD`, no raw commit dumps).
   - Never include real `walletId` values, wallet addresses, or live `intentId` values in `CHANGELOG.md`.

9. **GoPlus Security Pre-Flight Risk Gate (Free Public REST API)**
   - Uses GoPlus public endpoints without an API key: `address_security/{address}?chain_id={chainId}` and (for ERC-20 tokens with `contractAddress`) `token_security/{chainId}?contract_addresses={contractAddress}`.
   - Always check `response.code === 1` before trusting scan results. Handle JSON `code === 4029` (rate limit), HTTP 429, and network failures gracefully as **AMBER (Caution / Unverified)** and cache verified results in memory per session to avoid throttling.
   - Supported EVM chain mappings only (`ethereum` → `1`, `bsc`/`binance-smart-chain` → `56`, `polygon`/`polygon-pos` → `137`, `arbitrum`/`arbitrum-one` → `42161`, `optimism`/`optimistic-ethereum` → `10`, `avalanche` → `43114`, `base` → `8453`). Non-EVM chains such as Bitcoin must return an honest `unsupported_chain` (AMBER) status — **never fake a green pass for BTC**.
   - Any `RED` malicious flag blocks intent preparation (hard block in Live MCP Handoff; explicit override confirmation allowed only in Dry-Run Mock demos).
   - Never trust `goplus-mcp`'s summarized `securityScore`/`riskCount` on `malicious_address`; always inspect raw flag values (`=== "1"`).
   - Note that `goplus-mcp` `approval_security` hits the GoPlus v1 contract endpoint, not GoPlus v2 EOA `token_approval_security`.
