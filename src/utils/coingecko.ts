/**
 * Optional zero-cost CoinGecko Simple Price lookup.
 * Tangem MCP does NOT provide native USD/fiat rates; this helper is strictly
 * opt-in for display estimates only.
 */

export interface CoinGeckoPriceEntry {
  usd: number;
  usd_24h_change?: number;
}

export type CoinGeckoPriceMap = Record<string, CoinGeckoPriceEntry>;

const TOKEN_ID_TO_COINGECKO: Record<string, string> = {
  bitcoin: 'bitcoin',
  ethereum: 'ethereum',
  tether: 'tether',
  'usd-coin': 'usd-coin',
  'matic-network': 'polygon-ecosystem-token',
  'binancecoin': 'binancecoin',
  solana: 'solana',
};

export function resolveCoinGeckoId(tokenId?: string, symbol?: string): string | null {
  if (tokenId && TOKEN_ID_TO_COINGECKO[tokenId]) {
    return TOKEN_ID_TO_COINGECKO[tokenId];
  }
  if (tokenId) return tokenId;
  if (symbol) {
    const lower = symbol.toLowerCase();
    if (lower === 'btc') return 'bitcoin';
    if (lower === 'eth') return 'ethereum';
    if (lower === 'usdc') return 'usd-coin';
    if (lower === 'usdt') return 'tether';
  }
  return null;
}

export async function fetchCoinGeckoPrices(
  coingeckoIds: string[],
  signal?: AbortSignal
): Promise<CoinGeckoPriceMap> {
  const uniqueIds = Array.from(new Set(coingeckoIds.filter(Boolean)));
  if (uniqueIds.length === 0) return {};

  const url = new URL('https://api.coingecko.com/api/v3/simple/price');
  url.searchParams.set('ids', uniqueIds.join(','));
  url.searchParams.set('vs_currencies', 'usd');
  url.searchParams.set('include_24hr_change', 'true');

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? 'CoinGecko public rate limit reached (HTTP 429). Try again in a minute.'
        : `CoinGecko lookup failed (HTTP ${response.status}).`
    );
  }

  const data = (await response.json()) as CoinGeckoPriceMap;
  return data;
}
