import { useState } from 'react';
import { ChevronDown, ChevronUp, Shield } from 'lucide-react';

export function RulesBanner() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rules-banner">
      <div className="rules-banner-top">
        <div className="rules-summary">
          <Shield size={15} className="rules-icon" />
          <strong>Tangem MCP Beta Guardrails (AGENTS.md):</strong>
          <span className="rule-chip">wallets__get_tokens first</span>
          <span className="rule-chip">No native USD prices</span>
          <span className="rule-chip">No smart contracts</span>
          <span className="rule-chip">No Tangem Pay (UK)</span>
          <span className="rule-chip">Explicit confirm before writes</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {expanded ? 'Hide details' : 'Beta quirks'}
        </button>
      </div>

      {expanded && (
        <ul className="rules-detail-list">
          <li>
            <strong>Source of truth:</strong> Always read <code>wallets__get_tokens</code> first.
            Empty <code>addresses: []</code> means the Tangem app has not shared addresses.
          </li>
          <li>
            <strong>Balances:</strong> <code>transactions__get_balances</code> covers BTC +
            supported EVM networks only; <code>rawAmount: null</code> is a read error, never zero.
          </li>
          <li>
            <strong>Swaps &amp; beta quirks:</strong> Native coins use{' '}
            <code>contractAddress: &quot;0&quot;</code>; pass only one side amount;{' '}
            <code>changelly</code> + <code>float</code> currently fails MCP outputSchema validation
            (<code>expiredAt: null</code>); ChangeHero returns fractional minor units.
          </li>
          <li>
            <strong>Hardware signing:</strong> Write tools never broadcast funds directly — they
            prepare an <code>intentId</code> and <code>tangem://</code> deeplink for review in the
            Tangem app.
          </li>
        </ul>
      )}
    </div>
  );
}
