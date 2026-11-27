/**
 * Optional zero-cost CoinGecko Simple Price lookup.
 * Tangem MCP does NOT provide native USD/fiat rates; this helper is strictly
 * opt-in for display estimates only.
 *
 * Uses keyless Simple Price endpoint with 24h change & last_updated_at,
 * safe null parsing for stale fields, and 60-second in-memory session caching.
 */

export interface CoinGeckoPriceEntry {
  usd: number;
  usd_24h_change: number | null;
  last_updated_at: number | null;
}

export type CoinGeckoPriceMap = Record<string, CoinGeckoPriceEntry>;

export interface CoinGeckoFetchResult {
  prices: CoinGeckoPriceMap;
  fromCache: boolean;
  fetchedAtMs: number;
}

interface CoinGeckoCacheRecord {
  prices: CoinGeckoPriceMap;
  fetchedAtMs: number;
}

export const COINGECKO_CACHE_TTL_MS = 60_000;

const priceCache = new Map<string, CoinGeckoCacheRecord>();

const TOKEN_ID_TO_COINGECKO: Record<string, string> = {
  bitcoin: 'bitcoin',
  ethereum: 'ethereum',
  tether: 'tether',
  'usd-coin': 'usd-coin',
  'matic-network': 'polygon-ecosystem-token',
  binancecoin: 'binancecoin',
  solana: 'solana',
};

export function clearCoinGeckoCache(): void {
  priceCache.clear();
}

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

export function parseCoinGeckoResponse(raw: unknown): CoinGeckoPriceMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const parsed: CoinGeckoPriceMap = {};
  for (const [id, entryRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (!entryRaw || typeof entryRaw !== 'object' || Array.isArray(entryRaw)) {
      continue;
    }
    const record = entryRaw as Record<string, unknown>;
    const usdVal = record.usd;
    if (typeof usdVal !== 'number' || !Number.isFinite(usdVal)) {
      continue;
    }

    const changeRaw = record.usd_24h_change;
    const usd24hChange =
      typeof changeRaw === 'number' && Number.isFinite(changeRaw) ? changeRaw : null;

    const updatedRaw = record.last_updated_at;
    const lastUpdatedAt =
      typeof updatedRaw === 'number' && Number.isFinite(updatedRaw) && updatedRaw > 0
        ? updatedRaw
        : null;

    parsed[id] = {
      usd: usdVal,
      usd_24h_change: usd24hChange,
      last_updated_at: lastUpdatedAt,
    };
  }

  return parsed;
}

export async function fetchCoinGeckoPrices(
  coingeckoIds: string[],
  options?: { signal?: AbortSignal; forceRefresh?: boolean }
): Promise<CoinGeckoFetchResult> {
  const uniqueIds = Array.from(new Set(coingeckoIds.filter(Boolean))).sort();
  const nowMs = Date.now();
  if (uniqueIds.length === 0) {
    return { prices: {}, fromCache: false, fetchedAtMs: nowMs };
  }

  const cacheKey = uniqueIds.join(',');
  if (!options?.forceRefresh) {
    const cached = priceCache.get(cacheKey);
    if (cached && nowMs - cached.fetchedAtMs < COINGECKO_CACHE_TTL_MS) {
      return {
        prices: cached.prices,
        fromCache: true,
        fetchedAtMs: cached.fetchedAtMs,
      };
    }
  }

  const url = new URL('https://api.coingecko.com/api/v3/simple/price');
  url.searchParams.set('ids', uniqueIds.join(','));
  url.searchParams.set('vs_currencies', 'usd');
  url.searchParams.set('include_24hr_change', 'true');
  url.searchParams.set('include_last_updated_at', 'true');

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: options?.signal,
  });

  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? 'CoinGecko public rate limit reached (HTTP 429). Try again in a minute.'
        : `CoinGecko lookup failed (HTTP ${response.status}).`
    );
  }

  const rawJson: unknown = await response.json();
  const prices = parseCoinGeckoResponse(rawJson);
  priceCache.set(cacheKey, { prices, fetchedAtMs: nowMs });

  return {
    prices,
    fromCache: false,
    fetchedAtMs: nowMs,
  };
}
