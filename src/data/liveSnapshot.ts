import type { ExpressProviderMeta, WorkspaceSnapshot } from '../types/tangem';

/**
 * Exact live providers list captured from MCP resource:
 * express+tangem-express://providers
 */
export const LIVE_EXPRESS_PROVIDERS: ExpressProviderMeta[] = [
  { id: 'simplex', name: 'Simplex', type: 'onramp', slippage: 2.5, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'changelly', name: 'Changelly', type: 'cex', slippage: 5, isExtraIdSupported: true, exchangeOnlyWithinSingleAddress: false },
  { id: 'mercuryo', name: 'Mercuryo', type: 'onramp', slippage: 1, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'changehero', name: 'ChangeHero', type: 'cex', slippage: 5, isExtraIdSupported: true, exchangeOnlyWithinSingleAddress: false },
  { id: 'simpleswap', name: 'SimpleSwap', type: 'cex', slippage: 5, isExtraIdSupported: true, exchangeOnlyWithinSingleAddress: false },
  { id: 'moonpay', name: 'MoonPay', type: 'onramp', slippage: 5, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: '1inch', name: '1Inch', type: 'dex', slippage: 2, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'changenow', name: 'ChangeNow', type: 'cex', slippage: 3, isExtraIdSupported: true, exchangeOnlyWithinSingleAddress: false },
  { id: 'okx-on-chain', name: 'OKX', type: 'dex', slippage: 2, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'jupiter', name: 'Jupiter', type: 'dex', slippage: 3.5, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: true },
  { id: 'li-fi', name: 'LI.FI', type: 'dex-bridge', slippage: 3.5, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'swapkit', name: 'SwapKit', type: 'dex-bridge', slippage: 3.5, isExtraIdSupported: false, exchangeOnlyWithinSingleAddress: false },
  { id: 'moonpay-trade', name: 'MoonPay Trade', type: 'dex-bridge', slippage: 3.5, isExtraIdSupported: true, exchangeOnlyWithinSingleAddress: false },
];

/**
 * Verbatim Step 1 live responses from Tangem MCP read-only tools:
 * - wallets__get_tokens
 * - transactions__get_balances (BTC Legacy, BTC SegWit, ETH)
 * - express__pairs (ETH <-> BTC)
 * - express__exchange_quote (0.02 ETH -> BTC across all 6 pair providers)
 */
export const LIVE_STEP1_SNAPSHOT: WorkspaceSnapshot = {
  id: 'live',
  label: 'Redacted Live Schema Capture',
  capturedAt: '2026-11-26T18:45:55Z',
  description:
    'Redacted snapshot mirroring live read-only Tangem MCP beta schemas (0 BTC across 2 placeholder addresses, 0.02366 ETH, and 6-provider quotes for 0.02 ETH → BTC). Real walletId and addresses removed for public deployment.',
  providers: LIVE_EXPRESS_PROVIDERS,
  tokensResponse: {
    walletId: 'REDACTED_WALLET_ID_000000000000000000000000000000000000000000000',
    tokens: [
      {
        name: 'Bitcoin',
        symbol: 'BTC',
        networkId: 'bitcoin',
        decimals: 8,
        tokenId: 'bitcoin',
        addresses: [
          '1RedactedLegacyBtcAddress111111111',
          'bc1qredactedsegw2taddress00000000000000000',
        ],
      },
      {
        name: 'Ethereum',
        symbol: 'ETH',
        networkId: 'ethereum',
        decimals: 18,
        tokenId: 'ethereum',
        addresses: ['0x0000000000000000000000000000000000001001'],
      },
    ],
  },
  balancesByAddress: {
    'bitcoin:1RedactedLegacyBtcAddress111111111': {
      status: 'OK',
      balances: [{ contractAddress: null, rawAmount: '0', decimals: 8 }],
    },
    'bitcoin:bc1qredactedsegw2taddress00000000000000000': {
      status: 'OK',
      balances: [{ contractAddress: null, rawAmount: '0', decimals: 8 }],
    },
    'ethereum:0x0000000000000000000000000000000000001001': {
      status: 'OK',
      balances: [{ contractAddress: null, rawAmount: '23660000000000000', decimals: 18 }],
    },
  },
  pairsResponse: {
    pairs: [
      {
        from: { contractAddress: '0', network: 'ethereum' },
        to: { contractAddress: '0', network: 'bitcoin' },
        providers: [
          { id: 'changelly', rateTypes: ['float', 'fixed'] },
          { id: 'changehero', rateTypes: ['float'] },
          { id: 'simpleswap', rateTypes: ['float'] },
          { id: 'li-fi', rateTypes: ['float'] },
          { id: 'swapkit', rateTypes: ['float'] },
          { id: 'moonpay-trade', rateTypes: ['float'] },
        ],
      },
      {
        from: { contractAddress: '0', network: 'bitcoin' },
        to: { contractAddress: '0', network: 'ethereum' },
        providers: [
          { id: 'changelly', rateTypes: ['float', 'fixed'] },
          { id: 'changehero', rateTypes: ['float'] },
          { id: 'simpleswap', rateTypes: ['float'] },
          { id: 'li-fi', rateTypes: ['float'] },
          { id: 'swapkit', rateTypes: ['float'] },
          { id: 'moonpay-trade', rateTypes: ['float'] },
        ],
      },
      {
        from: { contractAddress: '0', network: 'bitcoin' },
        to: { contractAddress: '0', network: 'bitcoin' },
        providers: [{ id: 'changenow', rateTypes: ['fixed'] }],
      },
    ],
  },
  quoteRows: [
    {
      id: 'eth-btc-changelly-fixed',
      providerId: 'changelly',
      rateType: 'fixed',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 1605,
        exchangeOnlyWithinSingleAddress: false,
        expiredAt: '2026-11-26T18:46:54.000Z',
        fromAmount: '20000000000000000',
        fromDecimals: 18,
        maxAmount: '323957207600000000000',
        minAmount: '10602240000000000',
        toAmount: '54546',
        toDecimals: 8,
        txType: 'send',
      },
    },
    {
      id: 'eth-btc-lifi-float',
      providerId: 'li-fi',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 1130,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '20000000000000000',
        fromDecimals: 18,
        gas: '493000',
        minAmount: '1',
        toAmount: '54484',
        toDecimals: 8,
        txType: 'swap',
      },
    },
    {
      id: 'eth-btc-moonpay-trade-float',
      providerId: 'moonpay-trade',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '20000000000000000',
        fromDecimals: 18,
        minAmount: '0',
        toAmount: '54130',
        toDecimals: 8,
        txType: 'swap',
      },
      betaNote: 'Provider omits averageDuration and maxAmount.',
    },
    {
      id: 'eth-btc-simpleswap-float',
      providerId: 'simpleswap',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 2248,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '20000000000000000',
        fromDecimals: 18,
        minAmount: '5992289268000000',
        toAmount: '52813',
        toDecimals: 8,
        txType: 'send',
      },
    },
    {
      id: 'eth-btc-changehero-float',
      providerId: 'changehero',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 2221,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '20000000000000000',
        fromDecimals: 18,
        minAmount: '5874793400000000',
        toAmount: '52113.861',
        toDecimals: 8,
        txType: 'send',
      },
      betaNote: 'Returns fractional minor units ("52113.861"); parsed with decimal-safe math.',
    },
    {
      id: 'eth-btc-changelly-float',
      providerId: 'changelly',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'error',
      errorMessage:
        'Tool result does not match outputSchema: [expiredAt]: Invalid input: expected string, received null',
      betaNote: 'Known Tangem MCP beta outputSchema bug on Changelly float; use fixed instead.',
    },
    {
      id: 'eth-btc-swapkit-float',
      providerId: 'swapkit',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '20000000000000000',
      status: 'error',
      errorMessage: 'Internal error. Do not retry.',
      betaNote: 'Observed live on SwapKit for 0.02 ETH → BTC; surfaced cleanly per-row.',
    },
  ],
};
