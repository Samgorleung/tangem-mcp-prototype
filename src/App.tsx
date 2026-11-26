import { useCallback, useEffect, useState } from 'react';
import { Layers, ShieldCheck, Upload, Wallet } from 'lucide-react';
import { LIVE_STEP1_SNAPSHOT } from './data/liveSnapshot';
import { DEMO_PORTFOLIO_SNAPSHOT } from './data/demoSnapshot';
import type { BuilderPrefill, WorkspaceSnapshot } from './types/tangem';
import {
  fetchCoinGeckoPrices,
  resolveCoinGeckoId,
  type CoinGeckoPriceMap,
} from './utils/coingecko';
import { RulesBanner } from './components/RulesBanner';
import { PortfolioTab } from './components/PortfolioTab';
import { SafeBuilderTab } from './components/SafeBuilderTab';
import { ImportModal } from './components/ImportModal';

export function App() {
  const [activeTab, setActiveTab] = useState<'portfolio' | 'builder'>('portfolio');
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(DEMO_PORTFOLIO_SNAPSHOT);
  const [showImportModal, setShowImportModal] = useState(false);
  const [builderPrefill, setBuilderPrefill] = useState<BuilderPrefill | null>(null);

  // Optional free CoinGecko USD price lookup state (disabled by default to reflect MCP limits)
  const [pricesEnabled, setPricesEnabled] = useState(false);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [pricesError, setPricesError] = useState<string | null>(null);
  const [prices, setPrices] = useState<CoinGeckoPriceMap>({});
  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<string | null>(null);

  const loadPrices = useCallback(
    async (signal?: AbortSignal) => {
      const ids = snapshot.tokensResponse.tokens
        .map((t) => resolveCoinGeckoId(t.tokenId, t.symbol))
        .filter((id): id is string => Boolean(id));

      // Also include quote destination symbols
      for (const q of snapshot.quoteRows) {
        const destId = resolveCoinGeckoId(undefined, q.toAsset.symbol);
        if (destId) ids.push(destId);
      }

      setPricesLoading(true);
      setPricesError(null);

      try {
        const data = await fetchCoinGeckoPrices(ids, signal);
        setPrices(data);
        setPricesUpdatedAt(new Date().toLocaleTimeString());
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPricesError(
          err instanceof Error ? err.message : 'Unable to reach CoinGecko public API.'
        );
      } finally {
        setPricesLoading(false);
      }
    },
    [snapshot]
  );

  useEffect(() => {
    if (!pricesEnabled) return;
    const controller = new AbortController();
    void loadPrices(controller.signal);
    return () => controller.abort();
  }, [pricesEnabled, loadPrices]);

  const handleStartAction = (prefill: BuilderPrefill) => {
    setBuilderPrefill(prefill);
    setActiveTab('builder');
  };

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="top-header-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              <Layers size={18} />
            </div>
            <div>
              <div className="brand-title-row">
                <h1>Tangem MCP Prototype</h1>
                <span className="pill pill-blue">Zero-Cost Local UI</span>
              </div>
              <p className="brand-sub">
                Exact Step 1 Tangem MCP beta schemas · Read-only portfolio + guarded intent builder
              </p>
            </div>
          </div>

          <div className="snapshot-controls">
            <div className="segmented-sm" role="group" aria-label="Wallet dataset">
              <button
                type="button"
                className={snapshot.id === 'demo' ? 'active' : ''}
                onClick={() => setSnapshot(DEMO_PORTFOLIO_SNAPSHOT)}
              >
                Demo Multi-Asset
              </button>
              <button
                type="button"
                className={snapshot.id === 'live' ? 'active' : ''}
                onClick={() => setSnapshot(LIVE_STEP1_SNAPSHOT)}
              >
                Live Schema (Redacted)
              </button>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowImportModal(true)}
            >
              <Upload size={14} />
              Import JSON
            </button>
          </div>
        </div>

        <nav className="primary-tabs" aria-label="Main sections">
          <button
            type="button"
            className={`primary-tab ${activeTab === 'portfolio' ? 'active' : ''}`}
            onClick={() => setActiveTab('portfolio')}
          >
            <Wallet size={16} />
            <span>1. Portfolio &amp; Swap Quotes</span>
          </button>
          <button
            type="button"
            className={`primary-tab ${activeTab === 'builder' ? 'active' : ''}`}
            onClick={() => setActiveTab('builder')}
          >
            <ShieldCheck size={16} />
            <span>2. Safe Send / Swap Builder</span>
          </button>
        </nav>
      </header>

      <main className="main-content">
        <RulesBanner />

        {activeTab === 'portfolio' ? (
          <PortfolioTab
            snapshot={snapshot}
            pricesEnabled={pricesEnabled}
            pricesLoading={pricesLoading}
            pricesError={pricesError}
            prices={prices}
            pricesUpdatedAt={pricesUpdatedAt}
            onTogglePrices={setPricesEnabled}
            onRefreshPrices={() => void loadPrices()}
            onStartAction={handleStartAction}
          />
        ) : (
          <SafeBuilderTab
            snapshot={snapshot}
            prefill={builderPrefill}
            onConsumePrefill={() => setBuilderPrefill(null)}
          />
        )}
      </main>

      {showImportModal && (
        <ImportModal
          currentSnapshot={snapshot}
          onClose={() => setShowImportModal(false)}
          onImport={(imported) => setSnapshot(imported)}
        />
      )}
    </div>
  );
}
export default App;
