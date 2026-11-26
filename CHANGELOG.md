# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/Samgorleung/tangem-mcp-prototype/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Samgorleung/tangem-mcp-prototype/releases/tag/v0.1.0
