# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Updated `README.md` with the live Vercel demo URL (`https://tangem-mcp-prototype.vercel.app`) and linked **Tactical Scale** to `https://www.tactical-scale.com`.
- Updated the app footer so **Tactical Scale** links to `https://www.tactical-scale.com` alongside a separate **GitHub** repository link.

## [0.3.0] - 2026-11-27

### Added

- Pre-Flight Risk Gate on Tab 2 (**Safe Send / Swap Builder**) powered by GoPlus Security's free public REST API (`address_security` and `token_security` for ERC-20 contracts) with session-level in-memory caching and zero API key requirements.
- Supported EVM network-to-chain-ID mapping (`ethereum`, `bsc`/`binance-smart-chain`, `polygon`/`polygon-pos`, `arbitrum`/`arbitrum-one`, `optimism`/`optimistic-ethereum`, `avalanche`, and `base`), returning an honest `unsupported_chain` caution status for non-EVM networks like Bitcoin instead of faking a green pass.
- Clear GREEN (**Clear**), AMBER (**Caution / Unverified**), and RED (**Blocked**) risk badges, a 1-click **Load Sample Risky Address** demo helper in Dry-Run mode (using the public Ronin Bridge Exploiter address with offline fallback), and a compact session pre-flight audit log recording scan results and timestamps.
- GoPlus API usage, non-EVM caution rules, and `goplus-mcp` wrapper caveats (inspecting raw `"1"` flags instead of summarized scores, and v1 contract vs. v2 EOA `approval_security` behavior) documented in `AGENTS.md`.
- Upgraded keyless CoinGecko Simple Price utility (`src/utils/coingecko.ts`) with `include_24hr_change=true`, `include_last_updated_at=true`, safe null/stale parsing, and 60-second in-memory caching.
- **Portfolio Health Dashboard** (`PortfolioHealthCard`) at the top of Tab 1 scoring overall wallet readiness (0–100) across 4 concise signal tiles: Custody & Data Hygiene, Diversification & Concentration, Swap Route Reliability, and 24h Market Weather (`Storm` / `Rain` / `Clear` / `Rally`, or honest `Off (Privacy Mode)` when CoinGecko is disabled).
- **Autopilot Demo** (`AutopilotBar`) with a 6-step guided walkthrough (~3 seconds per step, Pause/Resume/Next/Replay/Stop controls, auto-pausing cleanly on manual user interaction) and a collapsible **MCP Tool Trace** drawer (`ToolTraceDrawer`) logging Tangem MCP, GoPlus Security, and CoinGecko calls with timestamps and status badges.
- Added isolated Changelly `float` and SwapKit beta error rows to the Demo Multi-Asset quote table so Swap Route Reliability and Autopilot Step 3 showcase beta error handling out of the box.
- Added project `README.md` with Quick Start instructions, Vercel deployment notes, and a **Live Beta Findings** table, plus a subtle non-custodial Tactical Scale footer across the app.

### Security

- Locked the **Autopilot Demo** strictly to Dry-Run Mock Mode (documented in `AGENTS.md`) so guided walkthroughs can never trigger live Tangem write calls.
- Verified `response.code === 1` on all GoPlus responses, handled `code === 4029` rate limits and API errors gracefully as AMBER caution, and blocked intent preparation whenever a RED malicious address or token contract flag is detected (hard block in Live MCP Handoff; explicit override warning required in Dry-Run mode).

## [0.1.0] - 2026-11-26

### Added

- Two-tab React + TypeScript + Vite prototype (**Portfolio & Swap Quotes** and **Safe Send / Swap Builder**) built for zero-cost static hosting with no backend server.
- Exact TypeScript interfaces and schema-faithful datasets modeled from Tangem MCP beta tools (`wallets__get_tokens`, `transactions__get_balances`, `express__pairs`, `express__exchange_quote`, `express+tangem-express://providers`, `transactions__send_transaction`, and `express__exchange_intent_create`).
- Opt-in free CoinGecko Simple Price API toggle for estimated USD portfolio and quote valuations, disabled by default because Tangem MCP does not provide native fiat prices.
- Filterable and sortable swap route and quote comparison table with 1-click route handoff into the builder, decimal-safe minor-unit formatting for fractional provider quotes (such as ChangeHero), and per-row isolation of provider beta errors (including the Changelly `float` `expiredAt: null` validation bug and SwapKit internal errors).
- Guarded **Safe Send / Swap Builder** supporting both **Dry-Run Mock Mode** (on by default for demos) and **Live MCP Handoff**, complete with network address validation, balance and quote min/max checks, single-side swap amount enforcement (`fromAmount` XOR `toAmount`), required explicit `sendNotification` selection, a 3-point user confirmation checklist, copyable exact MCP tool payloads, and locally rendered scannable QR codes with SVG download.
- Local **Import JSON** modal for loading fresh `wallets__get_tokens` and `transactions__get_balances` snapshots in the browser, plus an expandable raw MCP JSON inspector.
- Workspace guardrail documentation in `AGENTS.md` covering Tangem MCP beta limits and observed quirks.

### Changed

- Updated dry-run mock and live-handoff fallback deeplink templates to match the verified live Tangem intent format 1:1 (`tangem://intent?id=<uuid>&source=transaction&type=send` for sends and `tangem://intent?id=<uuid>&source=exchange&type=swap` for swaps).
- Set **Demo Multi-Asset** as the default snapshot on load while retaining **Live Schema (Redacted)** and **Import JSON** for local live testing.

### Security

- Redacted all personal wallet identifiers and BTC/ETH addresses from sample fixtures, replacing them with format-preserving placeholder values safe for public GitHub and Vercel deployment.
- Enforced strict pre-flight safety guardrails: blocking sends for custom tokens without a `tokenId`, blocking balance/send/swap flows when `addresses` is empty (`[]`), displaying `rawAmount: null` as a provider error rather than zero, excluding Tangem Pay in UK workflows, and requiring explicit user confirmation before preparing any unsigned Tangem hardware-signing intent.

[Unreleased]: https://github.com/Samgorleung/tangem-mcp-prototype/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Samgorleung/tangem-mcp-prototype/compare/v0.1.0...v0.3.0
[0.1.0]: https://github.com/Samgorleung/tangem-mcp-prototype/releases/tag/v0.1.0
