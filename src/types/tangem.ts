/**
 * Exact TypeScript definitions mirroring live Tangem MCP beta tool responses
 * verified in Step 1 against:
 * - wallets__get_tokens
 * - transactions__get_balances
 * - express+tangem-express://providers
 * - express__pairs
 * - express__exchange_quote
 * - transactions__send_transaction (request schema)
 * - express__exchange_intent_create (request schema)
 */

export interface WalletToken {
  name: string;
  symbol: string;
  networkId: string;
  decimals: number;
  /** Absent for custom tokens added by contract; send_transaction cannot send these. */
  tokenId?: string;
  /** Absent for the native coin of a network. */
  contractAddress?: string;
  /** Empty if the Tangem app has not shared addresses; may contain multiple (e.g. BTC Legacy + SegWit). */
  addresses: string[];
}

export interface GetTokensResponse {
  walletId: string;
  tokens: WalletToken[];
}

export interface BalanceEntry {
  contractAddress: string | null;
  /** Minor units string ("0" = empty). null means provider read failed — NOT zero. */
  rawAmount: string | null;
  decimals: number;
}

export interface GetBalancesResponse {
  status: string;
  balances: BalanceEntry[];
}

/** Keyed by `${networkId}:${walletAddress}` matching one transactions__get_balances call per address. */
export type BalancesByAddressMap = Record<string, GetBalancesResponse>;

export type ExpressProviderType = 'cex' | 'dex' | 'dex-bridge' | 'onramp';
export type ExpressRateType = 'float' | 'fixed';

export interface ExpressProviderMeta {
  id: string;
  name: string;
  type: ExpressProviderType;
  slippage: number;
  isExtraIdSupported: boolean;
  exchangeOnlyWithinSingleAddress: boolean;
}

export interface ExpressAssetRef {
  network: string;
  /** "0" for native coins; token contract address for tokens. */
  contractAddress: string;
}

export interface ExpressPairProvider {
  id: string;
  rateTypes: ExpressRateType[];
}

export interface ExpressPair {
  from: ExpressAssetRef;
  to: ExpressAssetRef;
  providers: ExpressPairProvider[];
}

export interface ExpressPairsResponse {
  pairs: ExpressPair[];
}

export interface ExpressQuoteResponse {
  allowanceContract: string | null;
  /** Optional: omitted by some providers (e.g. moonpay-trade). */
  averageDuration?: number;
  exchangeOnlyWithinSingleAddress: boolean;
  /** Optional: returned on fixed quotes; omitted on float (Changelly float returns null -> MCP beta schema error). */
  expiredAt?: string;
  fromAmount: string;
  fromDecimals: number;
  /** Optional: returned by DEX/bridge providers (e.g. li-fi). */
  gas?: string;
  /** Optional: omitted by providers without a hard cap in quote response. */
  maxAmount?: string;
  minAmount: string;
  /** Minor units string; may include fractional decimals (e.g. ChangeHero "52113.861"). */
  toAmount: string;
  toDecimals: number;
  txType: 'send' | 'swap';
}

export interface QuoteComparisonRow {
  id: string;
  providerId: string;
  rateType: ExpressRateType;
  fromAsset: ExpressAssetRef & { symbol: string; decimals: number };
  toAsset: ExpressAssetRef & { symbol: string; decimals: number };
  requestedFromAmountMinor: string;
  status: 'ok' | 'error';
  quote?: ExpressQuoteResponse;
  errorMessage?: string;
  betaNote?: string;
}

export interface SendTransactionRequestPayload {
  request: {
    networkId: string;
    tokenId: string;
    fromAddress: string;
    toAddress: string;
    /** Human units string with "." separator, e.g. "0.01" */
    amount: string;
    sendNotification: boolean;
    memo?: string | null;
    comment?: string | null;
  };
}

export interface ExchangeIntentCreateAsset {
  network: string;
  contractAddress: string;
  decimals: number;
}

export interface ExchangeIntentCreatePayload {
  fromAsset: ExchangeIntentCreateAsset;
  toAsset: ExchangeIntentCreateAsset;
  fromAddress: string;
  payoutAddress: string;
  provider: string;
  rateType: ExpressRateType;
  /** Minor units digits-only string. Float: required. Fixed: XOR with toAmount. */
  fromAmount?: string;
  /** Minor units digits-only string. Fixed only, XOR with fromAmount. */
  toAmount?: string;
  toExtraId?: string;
  sendNotification: boolean;
}

export interface PreparedIntentResult {
  kind: 'send' | 'swap';
  mode: 'dry-run' | 'live-handoff';
  intentId: string;
  deeplink: string;
  createdAtIso: string;
  toolName: 'transactions__send_transaction' | 'express__exchange_intent_create';
  payload: SendTransactionRequestPayload | ExchangeIntentCreatePayload;
  summary: {
    title: string;
    fromAddress: string;
    toAddress: string;
    amountDisplay: string;
    networkDisplay: string;
    providerDisplay?: string;
    sendNotification: boolean;
  };
}

export interface WorkspaceSnapshot {
  id: 'live' | 'demo' | 'custom';
  label: string;
  capturedAt: string;
  description: string;
  tokensResponse: GetTokensResponse;
  balancesByAddress: BalancesByAddressMap;
  pairsResponse: ExpressPairsResponse;
  quoteRows: QuoteComparisonRow[];
  providers: ExpressProviderMeta[];
}

export interface BuilderPrefill {
  mode: 'send' | 'swap';
  fromNetworkId?: string;
  fromTokenKey?: string;
  fromAddress?: string;
  toNetworkId?: string;
  toTokenKey?: string;
  providerId?: string;
  rateType?: ExpressRateType;
  amountHuman?: string;
}

export type ToolTraceStatus = 'ok' | 'blocked' | 'clear' | 'caution' | 'dry-run' | 'error';

export interface ToolTraceEntry {
  id: string;
  timestampIso: string;
  server: 'tangem' | 'goplus' | 'coingecko';
  toolName: string;
  status: ToolTraceStatus;
  summary: string;
  source: 'autopilot' | 'manual';
}

export type AutopilotStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface AutopilotCommand {
  runId: number;
  step: 4 | 5 | 6;
}

