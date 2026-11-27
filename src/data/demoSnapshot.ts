import type { WorkspaceSnapshot } from '../types/tangem';
import { LIVE_EXPRESS_PROVIDERS } from './liveSnapshot';

/**
 * Rich portfolio demo snapshot adhering strictly to the live Step 1 schemas,
 * showcasing Tangem MCP edge cases:
 * - Multi-address Bitcoin (Legacy + Native SegWit)
 * - EVM native + ERC-20 token (USDC)
 * - Custom token with NO tokenId (blocked from send_transaction)
 * - Unshared address asset (addresses: [])
 * - Simulated provider read error (rawAmount: null -> never displayed as 0)
 */
export const DEMO_PORTFOLIO_SNAPSHOT: WorkspaceSnapshot = {
  id: 'demo',
  label: 'Demo Multi-Asset Wallet',
  capturedAt: '2026-11-26T18:45:55Z',
  description:
    'Dry-run portfolio showcase using exact Tangem MCP schemas to demonstrate ERC-20 balances, custom tokens without tokenId, unshared addresses, and null balance errors.',
  providers: LIVE_EXPRESS_PROVIDERS,
  tokensResponse: {
    walletId: 'DEMO0000A1B2C3D4E5F678901234567890ABCDEF1234567890ABCDEF12345678',
    tokens: [
      {
        name: 'Bitcoin',
        symbol: 'BTC',
        networkId: 'bitcoin',
        decimals: 8,
        tokenId: 'bitcoin',
        addresses: [
          '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
          'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
        ],
      },
      {
        name: 'Ethereum',
        symbol: 'ETH',
        networkId: 'ethereum',
        decimals: 18,
        tokenId: 'ethereum',
        addresses: ['0x71C7656EC7ab88b098defB751B7401B5f6d8976F'],
      },
      {
        name: 'USD Coin',
        symbol: 'USDC',
        networkId: 'ethereum',
        decimals: 6,
        tokenId: 'usd-coin',
        contractAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
        addresses: ['0x71C7656EC7ab88b098defB751B7401B5f6d8976F'],
      },
      {
        name: 'Custom Vault Token (No tokenId)',
        symbol: 'CVLT',
        networkId: 'ethereum',
        decimals: 18,
        contractAddress: '0x000000000000000000000000000000000000dEaD',
        addresses: ['0x71C7656EC7ab88b098defB751B7401B5f6d8976F'],
      },
      {
        name: 'Arbitrum ETH (Unshared)',
        symbol: 'ETH',
        networkId: 'arbitrum-one',
        decimals: 18,
        tokenId: 'ethereum',
        addresses: [],
      },
    ],
  },
  balancesByAddress: {
    'bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa': {
      status: 'OK',
      balances: [{ contractAddress: null, rawAmount: '0', decimals: 8 }],
    },
    'bitcoin:bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh': {
      status: 'OK',
      balances: [{ contractAddress: null, rawAmount: '14250000', decimals: 8 }],
    },
    'ethereum:0x71C7656EC7ab88b098defB751B7401B5f6d8976F': {
      status: 'OK',
      balances: [
        { contractAddress: null, rawAmount: '1450000000000000000', decimals: 18 },
        {
          contractAddress: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
          rawAmount: '2450500000',
          decimals: 6,
        },
        {
          contractAddress: '0x000000000000000000000000000000000000dEaD',
          rawAmount: null,
          decimals: 18,
        },
      ],
    },
  },
  pairsResponse: {
    pairs: [
      {
        from: { contractAddress: '0', network: 'ethereum' },
        to: { contractAddress: '0', network: 'bitcoin' },
        providers: [
          { id: 'changelly', rateTypes: ['float', 'fixed'] },
          { id: 'li-fi', rateTypes: ['float'] },
          { id: 'changehero', rateTypes: ['float'] },
          { id: 'simpleswap', rateTypes: ['float'] },
          { id: 'moonpay-trade', rateTypes: ['float'] },
        ],
      },
      {
        from: { contractAddress: '0', network: 'bitcoin' },
        to: { contractAddress: '0', network: 'ethereum' },
        providers: [
          { id: 'changelly', rateTypes: ['float', 'fixed'] },
          { id: 'li-fi', rateTypes: ['float'] },
          { id: 'changehero', rateTypes: ['float'] },
        ],
      },
    ],
  },
  quoteRows: [
    {
      id: 'demo-eth-btc-changelly-fixed',
      providerId: 'changelly',
      rateType: 'fixed',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '100000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 1605,
        exchangeOnlyWithinSingleAddress: false,
        expiredAt: '2026-11-26T18:34:07.000Z',
        fromAmount: '100000000000000000',
        fromDecimals: 18,
        maxAmount: '323987419730000000000',
        minAmount: '10603230000000000',
        toAmount: '274429',
        toDecimals: 8,
        txType: 'send',
      },
    },
    {
      id: 'demo-eth-btc-lifi-float',
      providerId: 'li-fi',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '100000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 1130,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '100000000000000000',
        fromDecimals: 18,
        gas: '493000',
        minAmount: '1',
        toAmount: '274380',
        toDecimals: 8,
        txType: 'swap',
      },
    },
    {
      id: 'demo-eth-btc-changehero-float',
      providerId: 'changehero',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '100000000000000000',
      status: 'ok',
      quote: {
        allowanceContract: null,
        averageDuration: 2221,
        exchangeOnlyWithinSingleAddress: false,
        fromAmount: '100000000000000000',
        fromDecimals: 18,
        minAmount: '5895668600000000',
        toAmount: '272530.94',
        toDecimals: 8,
        txType: 'send',
      },
      betaNote: 'Step 1 live 0.1 ETH capture: fractional minor units ("272530.94").',
    },
    {
      id: 'demo-eth-btc-changelly-float',
      providerId: 'changelly',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '100000000000000000',
      status: 'error',
      errorMessage:
        'Tool result does not match outputSchema: [expiredAt]: Invalid input: expected string, received null',
      betaNote: 'Known Tangem MCP beta outputSchema bug on Changelly float; use fixed instead.',
    },
    {
      id: 'demo-eth-btc-swapkit-float',
      providerId: 'swapkit',
      rateType: 'float',
      fromAsset: { network: 'ethereum', contractAddress: '0', symbol: 'ETH', decimals: 18 },
      toAsset: { network: 'bitcoin', contractAddress: '0', symbol: 'BTC', decimals: 8 },
      requestedFromAmountMinor: '100000000000000000',
      status: 'error',
      errorMessage: 'Internal error. Do not retry.',
      betaNote: 'Isolated per-provider Express error so the rest of the quote table stays usable.',
    },
  ],
};
