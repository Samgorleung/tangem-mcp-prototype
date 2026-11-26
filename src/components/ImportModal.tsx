import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type {
  BalancesByAddressMap,
  GetTokensResponse,
  WorkspaceSnapshot,
} from '../types/tangem';

interface ImportModalProps {
  currentSnapshot: WorkspaceSnapshot;
  onClose: () => void;
  onImport: (snapshot: WorkspaceSnapshot) => void;
}

export function ImportModal({ currentSnapshot, onClose, onImport }: ImportModalProps) {
  const [tokensJson, setTokensJson] = useState(() =>
    JSON.stringify(currentSnapshot.tokensResponse, null, 2)
  );
  const [balancesJson, setBalancesJson] = useState(() =>
    JSON.stringify(currentSnapshot.balancesByAddress, null, 2)
  );
  const [error, setError] = useState<string | null>(null);

  const handleApply = () => {
    try {
      const parsedTokens = JSON.parse(tokensJson) as GetTokensResponse;
      if (!parsedTokens || typeof parsedTokens.walletId !== 'string' || !Array.isArray(parsedTokens.tokens)) {
        throw new Error('wallets__get_tokens JSON must include "walletId" and a "tokens" array.');
      }

      const parsedBalances = JSON.parse(balancesJson) as BalancesByAddressMap;
      if (!parsedBalances || typeof parsedBalances !== 'object' || Array.isArray(parsedBalances)) {
        throw new Error(
          'Balances JSON must be an object keyed by "<networkId>:<walletAddress>" mapping to transactions__get_balances responses.'
        );
      }

      onImport({
        ...currentSnapshot,
        id: 'custom',
        label: 'Imported MCP JSON',
        capturedAt: new Date().toISOString(),
        description: 'Custom live JSON imported into the prototype using exact Tangem MCP schemas.',
        tokensResponse: parsedTokens,
        balancesByAddress: parsedBalances,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid JSON payload');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import MCP JSON">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3>Import Live Tangem MCP JSON</h3>
            <p className="muted-xs">
              Paste fresh JSON responses from <code>wallets__get_tokens</code> and{' '}
              <code>transactions__get_balances</code>. Runs 100% locally in your browser.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {error && <div className="alert-bar alert-red">{error}</div>}

        <div className="modal-body">
          <div className="form-field">
            <label htmlFor="import-tokens">wallets__get_tokens Response JSON</label>
            <textarea
              id="import-tokens"
              rows={8}
              className="mono textarea-code"
              value={tokensJson}
              onChange={(e) => setTokensJson(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="import-balances">
              transactions__get_balances Map (keyed by <code>networkId:walletAddress</code>)
            </label>
            <textarea
              id="import-balances"
              rows={8}
              className="mono textarea-code"
              value={balancesJson}
              onChange={(e) => setBalancesJson(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleApply}>
            <Upload size={14} />
            Load Snapshot
          </button>
        </div>
      </div>
    </div>
  );
}
