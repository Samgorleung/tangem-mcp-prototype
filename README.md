# Tangem MCP Prototype

A zero-cost, non-custodial React + TypeScript + Vite web prototype built around the exact live **Tangem MCP (Beta)** tool schemas and a client-side **GoPlus Security** Pre-Flight Risk Gate. Runs as a static SPA with zero backend servers and no API keys required.

- **Live Demo (Vercel)**: https://tangem-mcp-prototype.vercel.app
- **Repository**: https://github.com/Samgorleung/tangem-mcp-prototype

> **Non-custodial by design:** Private keys never leave your Tangem hardware card. Tangem MCP write tools never broadcast funds directly — they prepare an unsigned `intentId` and `tangem://` deeplink for you to review and sign on your Tangem card.

---

## Features

- **Portfolio Health Dashboard (Tab 1)**: Overall `0–100` wallet readiness score across four live signals:
  - **Custody & Data Hygiene** — flags unshared assets (`addresses: []`), provider balance failures (`rawAmount: null`), and custom tokens lacking `tokenId`.
  - **Diversification & Concentration** — top-asset USD weight when CoinGecko is enabled, or funded asset/network spread in Privacy Mode (`Monoculture Risk`, `Concentrated`, `Balanced`).
  - **Swap Route Reliability** — healthy vs. failing Tangem Express providers isolated per row.
  - **24h Market Weather** — USD-weighted 24h momentum (`Storm`, `Rain`, `Clear`, `Rally`) via keyless CoinGecko Simple Price API with 60-second caching, or an honest `Off (Privacy Mode)` state when disabled.
- **Portfolio Overview & Swap Quote Comparison (Tab 1)**:
  - Exact `wallets__get_tokens`, `transactions__get_balances`, `express__pairs`, and `express__exchange_quote` schemas.
  - Decimal-safe minor-unit formatting, raw MCP JSON inspector, local **Import JSON** modal, and 1-click **Use Route** handoff into Tab 2.
- **GoPlus Security Pre-Flight Risk Gate (Tab 2)**:
  - Queries GoPlus free public REST endpoints (`address_security` and ERC-20 `token_security`) with session-level in-memory caching.
  - Clear **GREEN (Clear)**, **AMBER (Caution / Unverified)**, and **RED (Blocked)** badges, honest `unsupported_chain` handling for Bitcoin/non-EVM networks, 1-click **Load Sample Risky Address** demo helper, hard block in Live MCP Handoff, and a compact pre-flight audit log.
- **Safe Send / Swap Builder (Tab 2)**:
  - Enforces Tangem MCP guardrails (trusted wallet metadata only, single-side swap amount `fromAmount` XOR `toAmount`, explicit `sendNotification` choice, 3-point user confirmation checklist).
  - Outputs exact copyable MCP JSON payloads, prepared `intentId`, 1:1 `tangem://intent?id=<uuid>&source=transaction&type=send` deeplinks, and locally rendered scannable QR codes with SVG download.
- **6-Step Autopilot Demo & Collapsible MCP Tool Trace**:
  - Top-bar **Play Autopilot Demo** walks through Portfolio Health, `rawAmount: null` isolation, swap quotes, GoPlus RED block, GoPlus GREEN pass, and Dry-Run QR generation (~3 seconds per step) with **Pause / Resume / Next / Replay / Stop**.
  - Strictly locked to **Dry-Run Mock Mode** (never triggers live Tangem write calls) and automatically pauses on any manual user interaction.
  - Collapsible **MCP Tool Trace** drawer records live timestamped Tangem MCP, GoPlus Security, and CoinGecko activity.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server (http://localhost:5173)
npm run dev

# 3. Type-check and build production static bundle (dist/)
npm run build
```

> **Windows PowerShell tip:** If `npm.ps1` is blocked by execution policy, use `npm.cmd install`, `npm.cmd run dev`, and `npm.cmd run build`.

### Deploying to Vercel Hobby

- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**: None required

---

## Live Beta Findings

Real-world quirks observed during live testing against Tangem MCP (Beta) and `goplus-mcp`, and how this prototype guards against them:

| Source | Endpoint / Tool | Observed Beta Issue | Prototype Guardrail |
| :--- | :--- | :--- | :--- |
| **Tangem MCP** | `express__exchange_quote` (`changelly`, `float`) | Returns `expiredAt: null`, failing MCP `outputSchema` validation (`expected string, received null`). | Isolated cleanly per row in the quote table; blocked in the Swap Builder with guidance to use `fixed` or another provider. |
| **Tangem MCP** | `express__exchange_quote` (`changehero`, `float`) | Returns fractional minor-unit strings for `toAmount` (e.g., `"272530.94"`, `"52113.861"`), crashing raw `BigInt` parsers. | All formatting and comparisons use decimal-safe string arithmetic in `src/utils/units.ts`. |
| **Tangem MCP** | `express__exchange_quote` (`swapkit`, `float`) | Returns `Internal error. Do not retry.` on some routes. | Surfaced per-row as an isolated provider error without breaking the quote table; write intents are never auto-retried. |
| **Tangem MCP** | `wallets__get_tokens` & `transactions__get_balances` | Returns `addresses: []` when address sharing is off, multiple addresses for BTC (Legacy + SegWit), and `rawAmount: null` on provider read failures. | Blocks balance/send/swap flows when `addresses: []`, requires explicit address selection, and renders `rawAmount: null` as a provider error — never `0`. |
| **`goplus-mcp`** | `malicious_address` | MCP wrapper iterates over flat response flag keys and stamps a false `securityScore: 100` / `riskCount: 0` on every field, hiding real `"1"` threat flags (`stealing_attack`, `blacklist_doubt`, `sanctioned`) inside `rawData`. | Never trust wrapper summary scores; always evaluate raw flag values (`=== "1"`), and query GoPlus public REST directly in `src/utils/goplus.ts`. |
| **`goplus-mcp`** | `approval_security` | Calls GoPlus v1 spender-contract `approval_security` rather than GoPlus v2 wallet EOA `token_approval_security`. | Documented in `AGENTS.md`; do not treat a v1 contract response alone as a full EOA ERC-20 allowance audit. |

---

## Workspace Guardrails & Changelog

- See [AGENTS.md](./AGENTS.md) for the full Tangem MCP + GoPlus Security operational rules.
- See [CHANGELOG.md](./CHANGELOG.md) for versioned release history.

---

Built by [**Tactical Scale**](https://www.tactical-scale.com) · Non-custodial prototype. Private keys never leave your Tangem card.
