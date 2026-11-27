import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type {
  BuilderPrefill,
  ExpressProviderMeta,
  QuoteComparisonRow,
  WalletToken,
  WorkspaceSnapshot,
} from '../types/tangem';
import {
  compareDecimalStrings,
  describeAddressFormat,
  formatDurationSeconds,
  formatUsd,
  getBalanceKey,
  getTokenKey,
  minorToApproxNumber,
  minorToMajorString,
  truncateAddress,
} from '../utils/units';
import {
  resolveCoinGeckoId,
  type CoinGeckoPriceMap,
} from '../utils/coingecko';
import { computePortfolioHealth } from '../utils/portfolioHealth';
import { PortfolioHealthCard } from './PortfolioHealthCard';

interface PortfolioTabProps {
  snapshot: WorkspaceSnapshot;
  pricesEnabled: boolean;
  pricesLoading: boolean;
  pricesError: string | null;
  prices: CoinGeckoPriceMap;
  pricesUpdatedAt: string | null;
  pricesFromCache?: boolean;
  autopilotHighlight?: 'none' | 'tokens' | 'health' | 'quotes';
  onTogglePrices: (enabled: boolean) => void;
  onRefreshPrices: () => void;
  onStartAction: (prefill: BuilderPrefill) => void;
}

interface ResolvedAssetRow {
  rowKey: string;
  token: WalletToken;
  address: string | null;
  addressFormat: string;
  balanceStatus: 'ok' | 'null-error' | 'unshared' | 'missing';
  rawAmount: string | null;
  formattedAmount: string;
  approxNumber: number;
  usdPrice: number | null;
  usdChange24h: number | null;
  usdValue: number | null;
  canSend: boolean;
  canSwap: boolean;
}

export function PortfolioTab({
  snapshot,
  pricesEnabled,
  pricesLoading,
  pricesError,
  prices,
  pricesUpdatedAt,
  pricesFromCache = false,
  autopilotHighlight = 'none',
  onTogglePrices,
  onRefreshPrices,
  onStartAction,
}: PortfolioTabProps) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [showRawSchema, setShowRawSchema] = useState(false);
  const [quoteFilter, setQuoteFilter] = useState<'all' | 'ok' | 'error' | 'cex' | 'dex-bridge'>(
    'all'
  );
  const [quoteSort, setQuoteSort] = useState<'output' | 'duration'>('output');
  const overviewSectionRef = useRef<HTMLElement | null>(null);
  const quotesSectionRef = useRef<HTMLElement | null>(null);

  const healthReport = useMemo(
    () =>
      computePortfolioHealth({
        snapshot,
        pricesEnabled,
        prices,
        pricesLoading,
        pricesError,
      }),
    [snapshot, pricesEnabled, prices, pricesLoading, pricesError]
  );

  useEffect(() => {
    if (autopilotHighlight === 'tokens' && overviewSectionRef.current) {
      overviewSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (autopilotHighlight === 'quotes' && quotesSectionRef.current) {
      quotesSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [autopilotHighlight]);

  const providerMap = useMemo(() => {
    const map = new Map<string, ExpressProviderMeta>();
    for (const provider of snapshot.providers) {
      map.set(provider.id, provider);
    }
    return map;
  }, [snapshot.providers]);

  const assetRows = useMemo<ResolvedAssetRow[]>(() => {
    const rows: ResolvedAssetRow[] = [];

    for (const token of snapshot.tokensResponse.tokens) {
      const cgId = resolveCoinGeckoId(token.tokenId, token.symbol);
      const priceEntry = pricesEnabled && cgId ? prices[cgId] : undefined;
      const usdPrice = priceEntry ? priceEntry.usd : null;
      const usdChange24h =
        priceEntry && typeof priceEntry.usd_24h_change === 'number'
          ? priceEntry.usd_24h_change
          : null;

      if (token.addresses.length === 0) {
        rows.push({
          rowKey: `${getTokenKey(token.networkId, token.contractAddress)}:unshared`,
          token,
          address: null,
          addressFormat: 'Not shared by Tangem app',
          balanceStatus: 'unshared',
          rawAmount: null,
          formattedAmount: '—',
          approxNumber: 0,
          usdPrice,
          usdChange24h,
          usdValue: null,
          canSend: false,
          canSwap: false,
        });
        continue;
      }

      for (const address of token.addresses) {
        const balanceResp = snapshot.balancesByAddress[getBalanceKey(token.networkId, address)];
        const entry = balanceResp?.balances.find((item) => {
          if (!token.contractAddress) {
            return item.contractAddress === null;
          }
          return (
            item.contractAddress !== null &&
            item.contractAddress.toLowerCase() === token.contractAddress.toLowerCase()
          );
        });

        let balanceStatus: ResolvedAssetRow['balanceStatus'] = 'missing';
        let rawAmount: string | null = null;
        let formattedAmount = '—';
        let approxNumber = 0;

        if (entry) {
          if (entry.rawAmount === null) {
            balanceStatus = 'null-error';
            rawAmount = null;
            formattedAmount = 'Provider error';
          } else {
            balanceStatus = 'ok';
            rawAmount = entry.rawAmount;
            formattedAmount = minorToMajorString(entry.rawAmount, entry.decimals, 8);
            approxNumber = minorToApproxNumber(entry.rawAmount, entry.decimals);
          }
        }

        const usdValue =
          balanceStatus === 'ok' && usdPrice !== null ? approxNumber * usdPrice : null;

        rows.push({
          rowKey: `${getTokenKey(token.networkId, token.contractAddress)}:${address}`,
          token,
          address,
          addressFormat: describeAddressFormat(token.networkId, address),
          balanceStatus,
          rawAmount,
          formattedAmount,
          approxNumber,
          usdPrice,
          usdChange24h,
          usdValue,
          canSend: Boolean(token.tokenId && address),
          canSwap: Boolean(address),
        });
      }
    }

    return rows;
  }, [snapshot, pricesEnabled, prices]);

  const portfolioStats = useMemo(() => {
    const sharedAddresses = new Set<string>();
    let unsharedTokens = 0;
    let totalUsd = 0;
    let hasAnyUsd = false;
    let nullReadCount = 0;

    for (const token of snapshot.tokensResponse.tokens) {
      if (token.addresses.length === 0) unsharedTokens += 1;
      for (const addr of token.addresses) {
        sharedAddresses.add(`${token.networkId}:${addr}`);
      }
    }

    for (const row of assetRows) {
      if (row.balanceStatus === 'null-error') nullReadCount += 1;
      if (row.usdValue !== null) {
        totalUsd += row.usdValue;
        hasAnyUsd = true;
      }
    }

    return {
      assetCount: snapshot.tokensResponse.tokens.length,
      sharedAddressCount: sharedAddresses.size,
      unsharedTokens,
      totalUsd,
      hasAnyUsd,
      nullReadCount,
    };
  }, [snapshot, assetRows]);

  const bestQuoteOutput = useMemo(() => {
    let best: string | null = null;
    for (const row of snapshot.quoteRows) {
      if (row.status === 'ok' && row.quote) {
        if (best === null || compareDecimalStrings(row.quote.toAmount, best) > 0) {
          best = row.quote.toAmount;
        }
      }
    }
    return best;
  }, [snapshot.quoteRows]);

  const sortedFilteredQuotes = useMemo(() => {
    const filtered = snapshot.quoteRows.filter((row) => {
      if (quoteFilter === 'all') return true;
      if (quoteFilter === 'ok') return row.status === 'ok';
      if (quoteFilter === 'error') return row.status === 'error';
      const meta = providerMap.get(row.providerId);
      return meta?.type === quoteFilter;
    });

    return [...filtered].sort((a, b) => {
      // Valid quotes always appear before errors
      if (a.status !== b.status) {
        return a.status === 'ok' ? -1 : 1;
      }
      if (a.status === 'error' || b.status === 'error') {
        return a.providerId.localeCompare(b.providerId);
      }
      const qa = a.quote!;
      const qb = b.quote!;

      if (quoteSort === 'duration') {
        const da = qa.averageDuration ?? Number.MAX_SAFE_INTEGER;
        const db = qb.averageDuration ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      }

      return compareDecimalStrings(qb.toAmount, qa.toAmount);
    });
  }, [snapshot.quoteRows, quoteFilter, quoteSort, providerMap]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedValue(text);
      window.setTimeout(() => setCopiedValue(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const firstQuote = snapshot.quoteRows[0];
  const quotePairHeading = firstQuote
    ? `${minorToMajorString(
        firstQuote.requestedFromAmountMinor,
        firstQuote.fromAsset.decimals,
        6
      )} ${firstQuote.fromAsset.symbol} → ${firstQuote.toAsset.symbol}`
    : 'ETH → BTC';

  const handleUseRoute = (row: QuoteComparisonRow) => {
    const fromToken = snapshot.tokensResponse.tokens.find(
      (t) =>
        t.networkId === row.fromAsset.network &&
        (t.contractAddress ?? '0').toLowerCase() === row.fromAsset.contractAddress.toLowerCase()
    );
    onStartAction({
      mode: 'swap',
      fromNetworkId: row.fromAsset.network,
      fromTokenKey: getTokenKey(
        row.fromAsset.network,
        row.fromAsset.contractAddress === '0' ? undefined : row.fromAsset.contractAddress
      ),
      fromAddress: fromToken?.addresses[0],
      toNetworkId: row.toAsset.network,
      toTokenKey: getTokenKey(
        row.toAsset.network,
        row.toAsset.contractAddress === '0' ? undefined : row.toAsset.contractAddress
      ),
      providerId: row.providerId,
      rateType: row.rateType,
      amountHuman: minorToMajorString(
        row.requestedFromAmountMinor,
        row.fromAsset.decimals,
        row.fromAsset.decimals
      ),
    });
  };

  return (
    <div className="tab-stack">
      {/* v0.3.0 Portfolio Health Dashboard */}
      <PortfolioHealthCard
        report={healthReport}
        highlighted={autopilotHighlight === 'health'}
      />

      {/* Portfolio Overview Section */}
      <section
        ref={overviewSectionRef}
        className={`card ${autopilotHighlight === 'tokens' ? 'autopilot-highlight' : ''}`}
      >
        <div className="section-header">
          <div>
            <div className="eyebrow">
              <Wallet size={14} />
              <span>wallets__get_tokens + transactions__get_balances</span>
            </div>
            <h2>Portfolio Overview</h2>
            <p className="muted-sm">{snapshot.description}</p>
          </div>

          <div className="coingecko-controls">
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={pricesEnabled}
                onChange={(e) => onTogglePrices(e.target.checked)}
              />
              <span className="toggle-switch" />
              <span className="toggle-text">
                <strong>CoinGecko USD</strong>
                <small>Optional free API</small>
              </span>
            </label>
            {pricesEnabled && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onRefreshPrices}
                disabled={pricesLoading}
              >
                <RefreshCw size={14} className={pricesLoading ? 'spin' : ''} />
                {pricesLoading ? 'Fetching…' : 'Refresh'}
              </button>
            )}
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="metrics-grid">
          <div className="metric-card">
            <span className="metric-label">Wallet ID (MCP Session)</span>
            <div className="metric-value-row">
              <code className="mono-strong">
                {truncateAddress(snapshot.tokensResponse.walletId, 10, 8)}
              </code>
              <button
                type="button"
                className="icon-btn-inline"
                title="Copy full walletId"
                onClick={() => handleCopy(snapshot.tokensResponse.walletId)}
              >
                {copiedValue === snapshot.tokensResponse.walletId ? (
                  <Check size={14} />
                ) : (
                  <Copy size={14} />
                )}
              </button>
            </div>
            <span className="metric-sub">Captured {snapshot.capturedAt}</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">Assets / Shared Addresses</span>
            <div className="metric-big">
              {portfolioStats.assetCount} <span className="metric-slash">/</span>{' '}
              {portfolioStats.sharedAddressCount}
            </div>
            <span className="metric-sub">
              {portfolioStats.unsharedTokens > 0
                ? `${portfolioStats.unsharedTokens} asset(s) missing shared addresses`
                : 'BTC + EVM addresses shared'}
            </span>
          </div>

          <div className="metric-card">
            <span className="metric-label">Estimated Portfolio USD</span>
            <div className="metric-big">
              {!pricesEnabled
                ? 'Off'
                : pricesLoading && !portfolioStats.hasAnyUsd
                  ? 'Loading…'
                  : portfolioStats.hasAnyUsd
                    ? formatUsd(portfolioStats.totalUsd)
                    : 'Unavailable'}
            </div>
            <span className="metric-sub">
              {!pricesEnabled
                ? 'Tangem MCP has no native USD prices'
                : pricesError
                  ? pricesError
                  : pricesUpdatedAt
                    ? `CoinGecko estimate · ${pricesUpdatedAt}${pricesFromCache ? ' (60s cache)' : ''}`
                    : 'External display estimate only'}
            </span>
          </div>
        </div>

        {portfolioStats.unsharedTokens > 0 && (
          <div className="alert-bar alert-amber">
            <AlertTriangle size={16} />
            <span>
              <strong>Address sharing disabled for {portfolioStats.unsharedTokens} asset(s):</strong>{' '}
              <code>addresses: []</code> returned by <code>wallets__get_tokens</code>. Enable
              address sharing in the Tangem app to query balances or build transactions.
            </span>
          </div>
        )}

        {portfolioStats.nullReadCount > 0 && (
          <div
            className={`alert-bar alert-amber ${
              autopilotHighlight === 'health' ? 'autopilot-highlight-soft' : ''
            }`}
          >
            <ShieldAlert size={16} />
            <span>
              <strong>Provider read error detected:</strong> {portfolioStats.nullReadCount} entry
              returned <code>rawAmount: null</code>. Per Tangem MCP spec, <code>null</code> is a
              provider lookup failure and is never displayed as <code>0</code>.
            </span>
          </div>
        )}

        {pricesEnabled && pricesError && (
          <div className="alert-bar alert-slate">
            <Coins size={16} />
            <span>
              <strong>CoinGecko lookup notice:</strong> {pricesError} Native Tangem MCP balances
              remain unaffected.
            </span>
          </div>
        )}

        {/* Holdings Table */}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Asset &amp; Metadata</th>
                <th>Shared Wallet Address</th>
                <th className="align-right">Balance (Human &amp; rawAmount)</th>
                {pricesEnabled && <th className="align-right">Est. USD (CoinGecko)</th>}
                <th className="align-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {assetRows.map((row) => (
                <tr
                  key={row.rowKey}
                  className={
                    autopilotHighlight === 'health' && row.balanceStatus === 'null-error'
                      ? 'row-highlight-amber'
                      : ''
                  }
                >
                  <td>
                    <div className="asset-cell">
                      <div className="asset-symbol-badge">{row.token.symbol}</div>
                      <div>
                        <div className="asset-name-row">
                          <strong>{row.token.name}</strong>
                          <span className="pill pill-slate">{row.token.networkId}</span>
                          {!row.token.tokenId && (
                            <span
                              className="pill pill-amber"
                              title="Custom token without tokenId cannot be sent with transactions__send_transaction"
                            >
                              Custom (No tokenId)
                            </span>
                          )}
                        </div>
                        <div className="muted-xs mono">
                          decimals: {row.token.decimals} ·{' '}
                          {row.token.contractAddress
                            ? `contract: ${truncateAddress(row.token.contractAddress, 6, 4)}`
                            : 'native coin (contract: null / "0")'}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td>
                    {row.address ? (
                      <div className="address-cell">
                        <div className="copy-inline">
                          <code className="mono">{truncateAddress(row.address, 10, 8)}</code>
                          <button
                            type="button"
                            className="icon-btn-inline"
                            title="Copy wallet address"
                            onClick={() => handleCopy(row.address!)}
                          >
                            {copiedValue === row.address ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                        <span className="muted-xs">{row.addressFormat}</span>
                      </div>
                    ) : (
                      <span className="pill pill-amber">addresses: [] (Unshared)</span>
                    )}
                  </td>

                  <td className="align-right">
                    {row.balanceStatus === 'ok' ? (
                      <div className="balance-cell">
                        <strong className="mono-strong">
                          {row.formattedAmount} {row.token.symbol}
                        </strong>
                        <span className="muted-xs mono" title="Exact rawAmount in minor units">
                          raw: {row.rawAmount}
                        </span>
                      </div>
                    ) : row.balanceStatus === 'null-error' ? (
                      <div className="balance-cell">
                        <span className="pill pill-red">rawAmount: null</span>
                        <span className="muted-xs">Provider failed to read</span>
                      </div>
                    ) : (
                      <span className="muted-xs">Unavailable</span>
                    )}
                  </td>

                  {pricesEnabled && (
                    <td className="align-right">
                      {row.usdValue !== null ? (
                        <div className="balance-cell">
                          <strong>{formatUsd(row.usdValue)}</strong>
                          {row.usdPrice !== null && (
                            <span className="muted-xs">
                              @{formatUsd(row.usdPrice)}
                              {row.usdChange24h !== null && (
                                <span
                                  className={
                                    row.usdChange24h >= 0 ? 'delta-pos' : 'delta-neg'
                                  }
                                >
                                  {' '}
                                  ({row.usdChange24h >= 0 ? '+' : ''}
                                  {row.usdChange24h.toFixed(1)}%)
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="muted-xs">—</span>
                      )}
                    </td>
                  )}

                  <td className="align-right">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        disabled={!row.canSend}
                        title={
                          !row.address
                            ? 'Address not shared'
                            : !row.token.tokenId
                              ? 'Custom token lacks tokenId — blocked by Tangem MCP'
                              : 'Open Safe Send Builder'
                        }
                        onClick={() =>
                          onStartAction({
                            mode: 'send',
                            fromNetworkId: row.token.networkId,
                            fromTokenKey: getTokenKey(
                              row.token.networkId,
                              row.token.contractAddress
                            ),
                            fromAddress: row.address ?? undefined,
                          })
                        }
                      >
                        <Send size={12} />
                        Send
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary-soft btn-xs"
                        disabled={!row.canSwap}
                        onClick={() =>
                          onStartAction({
                            mode: 'swap',
                            fromNetworkId: row.token.networkId,
                            fromTokenKey: getTokenKey(
                              row.token.networkId,
                              row.token.contractAddress
                            ),
                            fromAddress: row.address ?? undefined,
                          })
                        }
                      >
                        <ArrowUpDown size={12} />
                        Swap
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Raw MCP Schema Inspector */}
        <div className="raw-inspector">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRawSchema((prev) => !prev)}
          >
            {showRawSchema ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {showRawSchema ? 'Hide Raw MCP JSON' : 'Inspect Raw MCP JSON (Step 1 Schemas)'}
          </button>

          {showRawSchema && (
            <div className="raw-json-grid">
              <div>
                <div className="raw-json-label">wallets__get_tokens</div>
                <pre className="code-block">
                  {JSON.stringify(snapshot.tokensResponse, null, 2)}
                </pre>
              </div>
              <div>
                <div className="raw-json-label">transactions__get_balances (per address)</div>
                <pre className="code-block">
                  {JSON.stringify(snapshot.balancesByAddress, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Swap Route & Quote Comparison Section */}
      <section
        ref={quotesSectionRef}
        className={`card ${autopilotHighlight === 'quotes' ? 'autopilot-highlight' : ''}`}
      >
        <div className="section-header">
          <div>
            <div className="eyebrow">
              <ArrowUpDown size={14} />
              <span>express__pairs + express__exchange_quote</span>
            </div>
            <h2>Swap Route &amp; Quote Comparison ({quotePairHeading})</h2>
            <p className="muted-sm">
              Comparing Tangem Express routes using exact minor-unit quote schemas. Per-provider
              beta errors are isolated per row.
            </p>
          </div>

          <div className="filter-bar">
            <div className="segmented-sm" role="group" aria-label="Filter quotes">
              {(['all', 'ok', 'cex', 'dex-bridge', 'error'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  className={quoteFilter === filter ? 'active' : ''}
                  onClick={() => setQuoteFilter(filter)}
                >
                  {filter === 'all'
                    ? 'All'
                    : filter === 'ok'
                      ? 'Valid'
                      : filter === 'cex'
                        ? 'CEX'
                        : filter === 'dex-bridge'
                          ? 'DEX-Bridge'
                          : 'Errors'}
                </button>
              ))}
            </div>

            <div className="segmented-sm" role="group" aria-label="Sort quotes">
              <button
                type="button"
                className={quoteSort === 'output' ? 'active' : ''}
                onClick={() => setQuoteSort('output')}
              >
                Best Output
              </button>
              <button
                type="button"
                className={quoteSort === 'duration' ? 'active' : ''}
                onClick={() => setQuoteSort('duration')}
              >
                Fastest
              </button>
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Rate Type</th>
                <th className="align-right">Quoted Receive (toAmount)</th>
                <th className="align-right">Min / Max (Source)</th>
                <th>Execution &amp; Duration</th>
                <th className="align-right">Route Action</th>
              </tr>
            </thead>
            <tbody>
              {sortedFilteredQuotes.map((row) => {
                const providerMeta = providerMap.get(row.providerId);
                const isBest =
                  row.status === 'ok' &&
                  row.quote &&
                  bestQuoteOutput !== null &&
                  compareDecimalStrings(row.quote.toAmount, bestQuoteOutput) === 0;

                const bestNum =
                  bestQuoteOutput && row.quote
                    ? minorToApproxNumber(bestQuoteOutput, row.quote.toDecimals)
                    : 0;
                const rowNum =
                  row.status === 'ok' && row.quote
                    ? minorToApproxNumber(row.quote.toAmount, row.quote.toDecimals)
                    : 0;
                const spreadPct =
                  bestNum > 0 && rowNum > 0 ? ((rowNum - bestNum) / bestNum) * 100 : null;

                const toCgId = resolveCoinGeckoId(undefined, row.toAsset.symbol);
                const toUsdPrice = pricesEnabled && toCgId ? prices[toCgId]?.usd : undefined;
                const toUsdValue =
                  row.status === 'ok' && toUsdPrice !== undefined ? rowNum * toUsdPrice : null;

                return (
                  <tr key={row.id} className={row.status === 'error' ? 'row-error' : ''}>
                    <td>
                      <div className="provider-cell">
                        <div className="asset-name-row">
                          <strong>{providerMeta?.name ?? row.providerId}</strong>
                          {providerMeta && (
                            <span
                              className={`pill ${
                                providerMeta.type === 'cex' ? 'pill-blue' : 'pill-purple'
                              }`}
                            >
                              {providerMeta.type}
                            </span>
                          )}
                        </div>
                        <div className="muted-xs mono">
                          id: {row.providerId}
                          {providerMeta ? ` · slippage ≤ ${providerMeta.slippage}%` : ''}
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="rate-cell">
                        <span
                          className={`pill ${
                            row.rateType === 'fixed' ? 'pill-emerald' : 'pill-slate'
                          }`}
                        >
                          {row.rateType}
                        </span>
                        {row.quote?.expiredAt && (
                          <span className="muted-xs mono" title={row.quote.expiredAt}>
                            exp: {row.quote.expiredAt.slice(11, 19)}Z
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="align-right">
                      {row.status === 'ok' && row.quote ? (
                        <div className="balance-cell">
                          <div className="quote-output-row">
                            {isBest && (
                              <span className="pill pill-emerald">
                                <Sparkles size={11} /> Best
                              </span>
                            )}
                            <strong className="mono-strong">
                              {minorToMajorString(row.quote.toAmount, row.quote.toDecimals, 8)}{' '}
                              {row.toAsset.symbol}
                            </strong>
                          </div>
                          <div className="muted-xs mono">
                            raw: {row.quote.toAmount}
                            {spreadPct !== null && !isBest && (
                              <span className="delta-neg"> ({spreadPct.toFixed(2)}%)</span>
                            )}
                            {toUsdValue !== null && (
                              <span> · ≈ {formatUsd(toUsdValue)}</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="quote-error-cell">
                          <span className="pill pill-red">Quote Failed</span>
                          <div className="muted-xs">{row.errorMessage}</div>
                        </div>
                      )}
                    </td>

                    <td className="align-right">
                      {row.status === 'ok' && row.quote ? (
                        <div className="balance-cell mono-xs">
                          <span>
                            min:{' '}
                            {minorToMajorString(row.quote.minAmount, row.quote.fromDecimals, 6)}{' '}
                            {row.fromAsset.symbol}
                          </span>
                          <span className="muted-xs">
                            max:{' '}
                            {row.quote.maxAmount
                              ? `${minorToMajorString(
                                  row.quote.maxAmount,
                                  row.quote.fromDecimals,
                                  2
                                )} ${row.fromAsset.symbol}`
                              : 'Not specified'}
                          </span>
                        </div>
                      ) : (
                        <span className="muted-xs">—</span>
                      )}
                    </td>

                    <td>
                      {row.status === 'ok' && row.quote ? (
                        <div className="exec-cell">
                          <div className="asset-name-row">
                            <span className="pill pill-slate">txType: {row.quote.txType}</span>
                            <span className="muted-xs">
                              ~{formatDurationSeconds(row.quote.averageDuration)}
                            </span>
                          </div>
                          {row.quote.gas && (
                            <span className="muted-xs mono">gas: {row.quote.gas}</span>
                          )}
                          {row.betaNote && <span className="beta-note">{row.betaNote}</span>}
                        </div>
                      ) : (
                        <span className="beta-note">{row.betaNote ?? 'Beta provider error'}</span>
                      )}
                    </td>

                    <td className="align-right">
                      <button
                        type="button"
                        className="btn btn-primary-soft btn-xs"
                        disabled={row.status !== 'ok'}
                        onClick={() => handleUseRoute(row)}
                      >
                        Use Route
                        <ArrowRight size={12} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
