import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers, Play, ShieldCheck, Terminal, Upload, Wallet } from 'lucide-react';
import { LIVE_STEP1_SNAPSHOT } from './data/liveSnapshot';
import { DEMO_PORTFOLIO_SNAPSHOT } from './data/demoSnapshot';
import type {
  AutopilotCommand,
  AutopilotStatus,
  BuilderPrefill,
  ToolTraceEntry,
  WorkspaceSnapshot,
} from './types/tangem';
import {
  fetchCoinGeckoPrices,
  resolveCoinGeckoId,
  type CoinGeckoPriceMap,
} from './utils/coingecko';
import { RulesBanner } from './components/RulesBanner';
import { PortfolioTab } from './components/PortfolioTab';
import { SafeBuilderTab } from './components/SafeBuilderTab';
import { ImportModal } from './components/ImportModal';
import { AutopilotBar } from './components/AutopilotBar';
import { ToolTraceDrawer } from './components/ToolTraceDrawer';

const AUTOPILOT_STEP_DURATION_MS = 3000;

function createTraceId(): string {
  return `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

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
  const [pricesFromCache, setPricesFromCache] = useState(false);

  // v0.3.0 MCP Tool Trace drawer state
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceEntries, setTraceEntries] = useState<ToolTraceEntry[]>([]);

  // v0.3.0 Autopilot Demo state (always locked to Dry-Run Mock Mode)
  const [autopilotStatus, setAutopilotStatus] = useState<AutopilotStatus>('idle');
  const [autopilotStep, setAutopilotStep] = useState<number>(0);
  const [autopilotRunId, setAutopilotRunId] = useState<number>(0);
  const [autopilotCommand, setAutopilotCommand] = useState<AutopilotCommand | null>(null);
  const [pausedByUser, setPausedByUser] = useState(false);

  const autopilotStatusRef = useRef<AutopilotStatus>('idle');
  const autopilotStepRef = useRef<number>(0);
  const autopilotRunIdRef = useRef<number>(0);
  const settledStepRef = useRef<number>(0);
  const stepTimerRef = useRef<number | null>(null);

  const appendTrace = useCallback((entry: Omit<ToolTraceEntry, 'id' | 'timestampIso'>) => {
    setTraceEntries((prev) =>
      [
        {
          ...entry,
          id: createTraceId(),
          timestampIso: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 40)
    );
  }, []);

  const clearStepTimer = useCallback(() => {
    if (stepTimerRef.current !== null) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const setStatusSynced = useCallback((next: AutopilotStatus) => {
    autopilotStatusRef.current = next;
    setAutopilotStatus(next);
  }, []);

  const executeAutopilotStep = useCallback(
    (runId: number, step: number) => {
      if (autopilotRunIdRef.current !== runId) return;
      clearStepTimer();
      autopilotStepRef.current = step;
      setAutopilotStep(step);
      setPausedByUser(false);

      const scheduleNext = (settledStep: number) => {
        settledStepRef.current = settledStep;
        if (autopilotRunIdRef.current !== runId || autopilotStatusRef.current !== 'playing') {
          return;
        }
        clearStepTimer();
        stepTimerRef.current = window.setTimeout(() => {
          if (autopilotRunIdRef.current !== runId || autopilotStatusRef.current !== 'playing') {
            return;
          }
          if (settledStep >= 6) {
            setStatusSynced('completed');
            return;
          }
          executeAutopilotStep(runId, settledStep + 1);
        }, AUTOPILOT_STEP_DURATION_MS);
      };

      if (step === 1) {
        setAutopilotCommand(null);
        setSnapshot(DEMO_PORTFOLIO_SNAPSHOT);
        setActiveTab('portfolio');
        appendTrace({
          server: 'tangem',
          toolName: 'wallets__get_tokens',
          status: 'ok',
          summary:
            'Loaded Demo Multi-Asset wallet (5 assets, 3 shared addresses, 1 unshared, 1 custom without tokenId)',
          source: 'autopilot',
        });
        scheduleNext(1);
        return;
      }

      if (step === 2) {
        setAutopilotCommand(null);
        setSnapshot(DEMO_PORTFOLIO_SNAPSHOT);
        setActiveTab('portfolio');
        appendTrace({
          server: 'tangem',
          toolName: 'transactions__get_balances',
          status: 'caution',
          summary:
            'Scored Portfolio Health & flagged 1 provider read error (rawAmount: null — never shown as 0)',
          source: 'autopilot',
        });
        scheduleNext(2);
        return;
      }

      if (step === 3) {
        setAutopilotCommand(null);
        setSnapshot(DEMO_PORTFOLIO_SNAPSHOT);
        setActiveTab('portfolio');
        appendTrace({
          server: 'tangem',
          toolName: 'express__exchange_quote',
          status: 'ok',
          summary:
            'Compared 5 Express routes (0.1 ETH → BTC): Changelly fixed Best; 2 beta errors isolated',
          source: 'autopilot',
        });
        scheduleNext(3);
        return;
      }

      if (step === 4 || step === 5 || step === 6) {
        setSnapshot(DEMO_PORTFOLIO_SNAPSHOT);
        setActiveTab('builder');
        setAutopilotCommand({ runId, step });
      }
    },
    [appendTrace, clearStepTimer, setStatusSynced]
  );

  const handleAutopilotStepSettled = useCallback(
    (runId: number, step: 4 | 5 | 6) => {
      if (autopilotRunIdRef.current !== runId) return;
      settledStepRef.current = step;
      if (autopilotStatusRef.current !== 'playing') return;

      clearStepTimer();
      stepTimerRef.current = window.setTimeout(() => {
        if (autopilotRunIdRef.current !== runId || autopilotStatusRef.current !== 'playing') {
          return;
        }
        if (step >= 6) {
          setStatusSynced('completed');
          return;
        }
        executeAutopilotStep(runId, step + 1);
      }, AUTOPILOT_STEP_DURATION_MS);
    },
    [clearStepTimer, executeAutopilotStep, setStatusSynced]
  );

  const startAutopilot = useCallback(() => {
    clearStepTimer();
    const nextRunId = autopilotRunIdRef.current + 1;
    autopilotRunIdRef.current = nextRunId;
    settledStepRef.current = 0;
    setAutopilotRunId(nextRunId);
    setTraceOpen(true);
    setStatusSynced('playing');
    setPausedByUser(false);
    executeAutopilotStep(nextRunId, 1);
  }, [clearStepTimer, executeAutopilotStep, setStatusSynced]);

  const pauseAutopilot = useCallback(
    (byUserInteraction = false) => {
      if (autopilotStatusRef.current !== 'playing') return;
      clearStepTimer();
      setStatusSynced('paused');
      setPausedByUser(byUserInteraction);
    },
    [clearStepTimer, setStatusSynced]
  );

  const resumeAutopilot = useCallback(() => {
    if (autopilotStatusRef.current !== 'paused') return;
    const runId = autopilotRunIdRef.current;
    const current = autopilotStepRef.current;
    setPausedByUser(false);
    setStatusSynced('playing');

    if (current >= 6 && settledStepRef.current >= 6) {
      setStatusSynced('completed');
      return;
    }

    if (settledStepRef.current >= current) {
      clearStepTimer();
      stepTimerRef.current = window.setTimeout(() => {
        if (autopilotRunIdRef.current !== runId || autopilotStatusRef.current !== 'playing') return;
        executeAutopilotStep(runId, Math.min(6, current + 1));
      }, 1400);
    }
  }, [clearStepTimer, executeAutopilotStep, setStatusSynced]);

  const nextAutopilotStep = useCallback(() => {
    clearStepTimer();
    const runId = autopilotRunIdRef.current;
    const current = autopilotStepRef.current;
    if (current >= 6) {
      setStatusSynced('completed');
      return;
    }
    executeAutopilotStep(runId, current + 1);
  }, [clearStepTimer, executeAutopilotStep, setStatusSynced]);

  const stopAutopilot = useCallback(() => {
    clearStepTimer();
    const nextRunId = autopilotRunIdRef.current + 1;
    autopilotRunIdRef.current = nextRunId;
    settledStepRef.current = 0;
    autopilotStepRef.current = 0;
    setAutopilotRunId(nextRunId);
    setAutopilotCommand(null);
    setAutopilotStep(0);
    setPausedByUser(false);
    setStatusSynced('idle');
  }, [clearStepTimer, setStatusSynced]);

  useEffect(() => {
    return () => clearStepTimer();
  }, [clearStepTimer]);

  // Pause Autopilot immediately on any manual interaction outside Autopilot/Trace controls
  const handleManualUserInteraction = (target: EventTarget | null) => {
    if (autopilotStatusRef.current !== 'playing') return;
    if (target instanceof Element) {
      if (
        target.closest('[data-autopilot-controls="true"]') ||
        target.closest('[data-trace-drawer="true"]') ||
        target.closest('[data-autopilot-trigger="true"]')
      ) {
        return;
      }
    }
    pauseAutopilot(true);
  };

  const loadPrices = useCallback(
    async (options?: { signal?: AbortSignal; forceRefresh?: boolean }) => {
      const ids = snapshot.tokensResponse.tokens
        .map((t) => resolveCoinGeckoId(t.tokenId, t.symbol))
        .filter((id): id is string => Boolean(id));

      for (const q of snapshot.quoteRows) {
        const destId = resolveCoinGeckoId(undefined, q.toAsset.symbol);
        if (destId) ids.push(destId);
      }

      setPricesLoading(true);
      setPricesError(null);

      try {
        const result = await fetchCoinGeckoPrices(ids, options);
        setPrices(result.prices);
        setPricesFromCache(result.fromCache);
        setPricesUpdatedAt(new Date(result.fetchedAtMs).toLocaleTimeString());
        appendTrace({
          server: 'coingecko',
          toolName: 'simple/price',
          status: 'ok',
          summary: `Fetched USD + 24h change for ${Object.keys(result.prices).length} asset(s)${
            result.fromCache ? ' (60s cache)' : ''
          }`,
          source: 'manual',
        });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof Error ? err.message : 'Unable to reach CoinGecko public API.';
        setPricesError(message);
        appendTrace({
          server: 'coingecko',
          toolName: 'simple/price',
          status: 'caution',
          summary: message,
          source: 'manual',
        });
      } finally {
        setPricesLoading(false);
      }
    },
    [snapshot, appendTrace]
  );

  useEffect(() => {
    if (!pricesEnabled) return;
    const controller = new AbortController();
    void loadPrices({ signal: controller.signal });
    return () => controller.abort();
  }, [pricesEnabled, loadPrices]);

  const handleStartAction = (prefill: BuilderPrefill) => {
    setBuilderPrefill(prefill);
    setActiveTab('builder');
  };

  const portfolioHighlight: 'none' | 'tokens' | 'health' | 'quotes' =
    autopilotStatus === 'idle' || activeTab !== 'portfolio'
      ? 'none'
      : autopilotStep === 1
        ? 'tokens'
        : autopilotStep === 2
          ? 'health'
          : autopilotStep === 3
            ? 'quotes'
            : 'none';

  const isAutopilotDryRunLocked = autopilotStatus === 'playing' || autopilotStatus === 'paused';

  return (
    <div
      className="app-shell"
      onPointerDownCapture={(e) => handleManualUserInteraction(e.target)}
      onKeyDownCapture={(e) => handleManualUserInteraction(e.target)}
    >
      <header className="top-header">
        <div className="top-header-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              <Layers size={18} />
            </div>
            <div>
              <div className="brand-title-row">
                <h1>Tangem MCP Prototype</h1>
                <span className="pill pill-blue">v0.3.0 · Static UI</span>
              </div>
              <p className="brand-sub">
                Tangem MCP beta schemas · Portfolio Health · GoPlus Risk Gate · Autopilot Demo
              </p>
            </div>
          </div>

          <div className="snapshot-controls">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-autopilot-trigger="true"
              onClick={startAutopilot}
            >
              <Play size={13} />
              Play Autopilot Demo
            </button>

            <button
              type="button"
              className={`btn btn-outline btn-sm ${traceOpen ? 'btn-active-outline' : ''}`}
              data-trace-drawer="true"
              onClick={() => setTraceOpen((prev) => !prev)}
            >
              <Terminal size={14} />
              MCP Trace ({traceEntries.length})
            </button>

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

        <AutopilotBar
          status={autopilotStatus}
          currentStep={autopilotStep}
          pausedByUser={pausedByUser}
          onPause={() => pauseAutopilot(false)}
          onResume={resumeAutopilot}
          onNext={nextAutopilotStep}
          onReplay={startAutopilot}
          onStop={stopAutopilot}
        />

        <ToolTraceDrawer
          open={traceOpen}
          entries={traceEntries}
          onToggle={() => setTraceOpen((prev) => !prev)}
          onClear={() => setTraceEntries([])}
        />

        {activeTab === 'portfolio' ? (
          <PortfolioTab
            snapshot={snapshot}
            pricesEnabled={pricesEnabled}
            pricesLoading={pricesLoading}
            pricesError={pricesError}
            prices={prices}
            pricesUpdatedAt={pricesUpdatedAt}
            pricesFromCache={pricesFromCache}
            autopilotHighlight={portfolioHighlight}
            onTogglePrices={setPricesEnabled}
            onRefreshPrices={() => void loadPrices({ forceRefresh: true })}
            onStartAction={handleStartAction}
          />
        ) : (
          <SafeBuilderTab
            snapshot={snapshot}
            prefill={builderPrefill}
            onConsumePrefill={() => setBuilderPrefill(null)}
            dryRunLocked={isAutopilotDryRunLocked}
            autopilotCommand={autopilotCommand}
            autopilotActiveRunId={autopilotRunId}
            onAutopilotStepSettled={handleAutopilotStepSettled}
            onLogTrace={appendTrace}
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

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>
            Built by{' '}
            <a
              href="https://www.tactical-scale.com"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              Tactical Scale
            </a>
          </span>
          <span className="footer-sep" aria-hidden="true">
            ·
          </span>
          <a
            href="https://github.com/Samgorleung/tangem-mcp-prototype"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            GitHub
          </a>
          <span className="footer-sep" aria-hidden="true">
            ·
          </span>
          <span className="footer-note">
            Non-custodial prototype. Private keys never leave your Tangem card.
          </span>
        </div>
      </footer>
    </div>
  );
}
export default App;
