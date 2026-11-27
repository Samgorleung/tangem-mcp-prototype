import type { WorkspaceSnapshot } from '../types/tangem';
import { getBalanceKey, getTokenKey, minorToApproxNumber } from './units';
import { resolveCoinGeckoId, type CoinGeckoPriceMap } from './coingecko';

export type HealthTone = 'green' | 'amber' | 'red' | 'neutral';

export type WeatherCondition = 'Storm' | 'Rain' | 'Clear' | 'Rally' | 'Off' | 'Unavailable';

export interface HealthSignalTile {
  id: 'hygiene' | 'concentration' | 'routes' | 'weather';
  title: string;
  statusLabel: string;
  headline: string;
  detail: string;
  tone: HealthTone;
  score: number;
  maxScore: number;
  includedInScore: boolean;
}

export interface PortfolioHealthReport {
  overallScore: number;
  overallTone: HealthTone;
  overallLabel: string;
  summary: string;
  activeSignalCount: number;
  weatherCondition: WeatherCondition;
  weighted24hChange: number | null;
  signals: {
    hygiene: HealthSignalTile;
    concentration: HealthSignalTile;
    routes: HealthSignalTile;
    weather: HealthSignalTile;
  };
}

export interface ComputePortfolioHealthParams {
  snapshot: WorkspaceSnapshot;
  pricesEnabled: boolean;
  prices: CoinGeckoPriceMap;
  pricesLoading?: boolean;
  pricesError?: string | null;
}

export function classifyMarketWeather(weighted24hChange: number): {
  condition: Exclude<WeatherCondition, 'Off' | 'Unavailable'>;
  tone: HealthTone;
  score: number;
} {
  if (weighted24hChange <= -5) {
    return { condition: 'Storm', tone: 'red', score: 10 };
  }
  if (weighted24hChange < 0) {
    return { condition: 'Rain', tone: 'amber', score: 17 };
  }
  if (weighted24hChange >= 5) {
    return { condition: 'Rally', tone: 'green', score: 25 };
  }
  return { condition: 'Clear', tone: 'green', score: 23 };
}

export function computePortfolioHealth({
  snapshot,
  pricesEnabled,
  prices,
  pricesLoading = false,
  pricesError = null,
}: ComputePortfolioHealthParams): PortfolioHealthReport {
  let unsharedCount = 0;
  let nullBalanceCount = 0;
  let customNoTokenIdCount = 0;

  // Track aggregated positive balances per token key for concentration & weather
  const assetHoldings = new Map<
    string,
    {
      symbol: string;
      networkId: string;
      amountApprox: number;
      usdValue: number | null;
      change24h: number | null;
      lastUpdatedAt: number | null;
    }
  >();

  const activeNetworks = new Set<string>();

  for (const token of snapshot.tokensResponse.tokens) {
    if (!token.tokenId) {
      customNoTokenIdCount += 1;
    }
    if (token.addresses.length === 0) {
      unsharedCount += 1;
      continue;
    }

    const cgId = resolveCoinGeckoId(token.tokenId, token.symbol);
    const priceEntry = pricesEnabled && cgId ? prices[cgId] : undefined;
    const tokenKey = getTokenKey(token.networkId, token.contractAddress);

    for (const address of token.addresses) {
      const balanceResp = snapshot.balancesByAddress[getBalanceKey(token.networkId, address)];
      const entry = balanceResp?.balances.find((item) =>
        token.contractAddress
          ? item.contractAddress !== null &&
            item.contractAddress.toLowerCase() === token.contractAddress.toLowerCase()
          : item.contractAddress === null
      );

      if (!entry) continue;
      if (entry.rawAmount === null) {
        nullBalanceCount += 1;
        continue;
      }

      const amountApprox = minorToApproxNumber(entry.rawAmount, entry.decimals);
      if (amountApprox <= 0) continue;

      activeNetworks.add(token.networkId);
      const usdContribution = priceEntry ? amountApprox * priceEntry.usd : null;

      const existing = assetHoldings.get(tokenKey);
      if (existing) {
        existing.amountApprox += amountApprox;
        if (usdContribution !== null) {
          existing.usdValue = (existing.usdValue ?? 0) + usdContribution;
        }
      } else {
        assetHoldings.set(tokenKey, {
          symbol: token.symbol,
          networkId: token.networkId,
          amountApprox,
          usdValue: usdContribution,
          change24h: priceEntry ? priceEntry.usd_24h_change : null,
          lastUpdatedAt: priceEntry ? priceEntry.last_updated_at : null,
        });
      }
    }
  }

  // (a) Custody & Data Hygiene
  const hygieneIssues: string[] = [];
  if (unsharedCount > 0) hygieneIssues.push(`${unsharedCount} unshared (addresses: [])`);
  if (nullBalanceCount > 0) hygieneIssues.push(`${nullBalanceCount} null balance read`);
  if (customNoTokenIdCount > 0) hygieneIssues.push(`${customNoTokenIdCount} custom (no tokenId)`);

  const hygieneScore = Math.max(
    6,
    25 - unsharedCount * 6 - nullBalanceCount * 6 - customNoTokenIdCount * 4
  );
  const hygiene: HealthSignalTile = {
    id: 'hygiene',
    title: 'Custody & Data Hygiene',
    statusLabel:
      hygieneIssues.length === 0
        ? 'Clean'
        : hygieneIssues.length === 1
          ? 'Minor Gap'
          : 'Attention',
    headline:
      hygieneIssues.length === 0
        ? '0 schema/read anomalies'
        : `${hygieneIssues.length} hygiene flag${hygieneIssues.length > 1 ? 's' : ''}`,
    detail:
      hygieneIssues.length === 0
        ? 'All wallet addresses shared, balances valid, and assets send-ready.'
        : hygieneIssues.join(' · '),
    tone: hygieneIssues.length === 0 ? 'green' : hygieneIssues.length >= 3 ? 'red' : 'amber',
    score: hygieneScore,
    maxScore: 25,
    includedInScore: true,
  };

  // (b) Diversification & Concentration
  const fundedList = Array.from(assetHoldings.values());
  const usdFundedList = fundedList.filter(
    (h): h is typeof h & { usdValue: number } => h.usdValue !== null && h.usdValue > 0
  );
  const totalUsd = usdFundedList.reduce((acc, h) => acc + h.usdValue, 0);

  let concentration: HealthSignalTile;
  if (pricesEnabled && totalUsd > 0) {
    const sorted = [...usdFundedList].sort((a, b) => b.usdValue - a.usdValue);
    const top = sorted[0];
    const topWeightPct = (top.usdValue / totalUsd) * 100;

    if (topWeightPct >= 80) {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Monoculture Risk',
        headline: `${topWeightPct.toFixed(0)}% in ${top.symbol}`,
        detail: `Top asset holds ${topWeightPct.toFixed(1)}% of USD value across ${fundedList.length} funded asset(s).`,
        tone: 'red',
        score: 10,
        maxScore: 25,
        includedInScore: true,
      };
    } else if (topWeightPct >= 60) {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Concentrated',
        headline: `${topWeightPct.toFixed(0)}% in ${top.symbol}`,
        detail: `Top weight is ${topWeightPct.toFixed(1)}% across ${fundedList.length} funded assets (${activeNetworks.size} networks).`,
        tone: 'amber',
        score: 18,
        maxScore: 25,
        includedInScore: true,
      };
    } else {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Balanced',
        headline: `Top: ${top.symbol} (${topWeightPct.toFixed(0)}%)`,
        detail: `Well-distributed across ${fundedList.length} funded assets on ${activeNetworks.size} network(s).`,
        tone: 'green',
        score: 25,
        maxScore: 25,
        includedInScore: true,
      };
    }
  } else {
    const nonZeroCount = fundedList.length;
    const netCount = activeNetworks.size;
    if (nonZeroCount === 0) {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Unfunded',
        headline: '0 funded assets',
        detail: 'No positive balances found in current snapshot.',
        tone: 'amber',
        score: 12,
        maxScore: 25,
        includedInScore: true,
      };
    } else if (nonZeroCount === 1) {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Monoculture Risk',
        headline: `100% in ${fundedList[0].symbol}`,
        detail: `1 funded asset on ${netCount} network (${fundedList[0].networkId}). USD pricing off.`,
        tone: 'red',
        score: 10,
        maxScore: 25,
        includedInScore: true,
      };
    } else if (nonZeroCount === 2) {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Moderate Spread',
        headline: `2 assets · ${netCount} net${netCount > 1 ? 's' : ''}`,
        detail: `${fundedList.map((f) => f.symbol).join(', ')} funded. Toggle CoinGecko USD for exact weights.`,
        tone: 'amber',
        score: 19,
        maxScore: 25,
        includedInScore: true,
      };
    } else {
      concentration = {
        id: 'concentration',
        title: 'Diversification & Concentration',
        statusLabel: 'Balanced',
        headline: `${nonZeroCount} assets · ${netCount} net${netCount > 1 ? 's' : ''}`,
        detail: `${fundedList.map((f) => f.symbol).join(', ')} funded. Toggle CoinGecko USD for exact weights.`,
        tone: 'green',
        score: 24,
        maxScore: 25,
        includedInScore: true,
      };
    }
  }

  // (c) Swap Route Reliability
  const totalQuotes = snapshot.quoteRows.length;
  const healthyQuotes = snapshot.quoteRows.filter((q) => q.status === 'ok').length;
  const failedQuotes = totalQuotes - healthyQuotes;
  const healthyRatio = totalQuotes > 0 ? healthyQuotes / totalQuotes : 0;

  let routes: HealthSignalTile;
  if (totalQuotes === 0) {
    routes = {
      id: 'routes',
      title: 'Swap Route Reliability',
      statusLabel: 'No Quotes',
      headline: '0 routes loaded',
      detail: 'No Express swap quotes captured in this snapshot.',
      tone: 'neutral',
      score: 15,
      maxScore: 25,
      includedInScore: true,
    };
  } else if (healthyRatio >= 0.85) {
    routes = {
      id: 'routes',
      title: 'Swap Route Reliability',
      statusLabel: 'Reliable',
      headline: `${healthyQuotes}/${totalQuotes} providers healthy`,
      detail:
        failedQuotes === 0
          ? 'All queried Tangem Express providers returned valid quotes.'
          : `${failedQuotes} beta error isolated safely.`,
      tone: 'green',
      score: 25,
      maxScore: 25,
      includedInScore: true,
    };
  } else if (healthyRatio >= 0.55) {
    routes = {
      id: 'routes',
      title: 'Swap Route Reliability',
      statusLabel: 'Beta Quirks',
      headline: `${healthyQuotes}/${totalQuotes} healthy`,
      detail: `${failedQuotes} provider error(s) isolated (e.g., Changelly float schema / SwapKit).`,
      tone: 'amber',
      score: 19,
      maxScore: 25,
      includedInScore: true,
    };
  } else {
    routes = {
      id: 'routes',
      title: 'Swap Route Reliability',
      statusLabel: 'Degraded',
      headline: `${healthyQuotes}/${totalQuotes} healthy`,
      detail: `${failedQuotes} of ${totalQuotes} Express routes failed; inspect quote table carefully.`,
      tone: 'red',
      score: 10,
      maxScore: 25,
      includedInScore: true,
    };
  }

  // (d) 24h Market Weather
  let weatherCondition: WeatherCondition = 'Off';
  let weighted24hChange: number | null = null;
  let weather: HealthSignalTile;

  if (!pricesEnabled) {
    weather = {
      id: 'weather',
      title: '24h Market Weather',
      statusLabel: 'Off (Privacy Mode)',
      headline: 'External API Off',
      detail: 'Tangem MCP has no native fiat prices. Enable CoinGecko USD to view 24h weather.',
      tone: 'neutral',
      score: 0,
      maxScore: 25,
      includedInScore: false,
    };
  } else if (pricesLoading && totalUsd === 0) {
    weatherCondition = 'Unavailable';
    weather = {
      id: 'weather',
      title: '24h Market Weather',
      statusLabel: 'Fetching…',
      headline: 'Loading 24h data',
      detail: 'Querying keyless CoinGecko Simple Price API…',
      tone: 'neutral',
      score: 0,
      maxScore: 25,
      includedInScore: false,
    };
  } else {
    const withChange = usdFundedList.filter(
      (h): h is typeof h & { change24h: number } =>
        h.change24h !== null && Number.isFinite(h.change24h)
    );
    const weightDenominator = withChange.reduce((acc, h) => acc + h.usdValue, 0);

    if (weightDenominator <= 0) {
      weatherCondition = 'Unavailable';
      weather = {
        id: 'weather',
        title: '24h Market Weather',
        statusLabel: 'Unavailable',
        headline: 'No 24h delta',
        detail: pricesError
          ? pricesError
          : 'CoinGecko returned missing or stale usd_24h_change values.',
        tone: 'amber',
        score: 0,
        maxScore: 25,
        includedInScore: false,
      };
    } else {
      const weighted =
        withChange.reduce((acc, h) => acc + h.usdValue * h.change24h, 0) / weightDenominator;
      weighted24hChange = weighted;
      const classified = classifyMarketWeather(weighted);
      weatherCondition = classified.condition;

      const latestUpdatedUnix = withChange.reduce<number | null>((maxTs, h) => {
        if (h.lastUpdatedAt === null) return maxTs;
        return maxTs === null ? h.lastUpdatedAt : Math.max(maxTs, h.lastUpdatedAt);
      }, null);

      const updatedNote = latestUpdatedUnix
        ? ` · updated ${new Date(latestUpdatedUnix * 1000).toISOString().slice(11, 16)}Z`
        : '';

      const sign = weighted >= 0 ? '+' : '';
      weather = {
        id: 'weather',
        title: '24h Market Weather',
        statusLabel: classified.condition,
        headline: `${sign}${weighted.toFixed(2)}% (24h)`,
        detail: `USD-weighted momentum across ${withChange.length} asset(s)${updatedNote}.`,
        tone: classified.tone,
        score: classified.score,
        maxScore: 25,
        includedInScore: true,
      };
    }
  }

  const allTiles = [hygiene, concentration, routes, weather];
  const activeTiles = allTiles.filter((t) => t.includedInScore);
  const earned = activeTiles.reduce((sum, t) => sum + t.score, 0);
  const maxPossible = activeTiles.reduce((sum, t) => sum + t.maxScore, 0);
  const overallScore = maxPossible > 0 ? Math.round((earned / maxPossible) * 100) : 0;

  const overallTone: HealthTone =
    overallScore >= 80 ? 'green' : overallScore >= 60 ? 'amber' : 'red';
  const overallLabel =
    overallScore >= 80 ? 'Healthy' : overallScore >= 60 ? 'Watch' : 'Needs Attention';

  const summary =
    activeTiles.length === 4
      ? `Scored across all 4 live signals (including CoinGecko 24h weather).`
      : `Scored across 3 on-chain/MCP signals (24h Market Weather in Privacy Mode).`;

  return {
    overallScore,
    overallTone,
    overallLabel,
    summary,
    activeSignalCount: activeTiles.length,
    weatherCondition,
    weighted24hChange,
    signals: { hygiene, concentration, routes, weather },
  };
}
