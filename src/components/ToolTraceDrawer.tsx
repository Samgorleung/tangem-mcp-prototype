import { ChevronDown, ChevronUp, Terminal, Trash2 } from 'lucide-react';
import type { ToolTraceEntry, ToolTraceStatus } from '../types/tangem';

interface ToolTraceDrawerProps {
  open: boolean;
  entries: ToolTraceEntry[];
  onToggle: () => void;
  onClear: () => void;
}

function statusPillClass(status: ToolTraceStatus): string {
  switch (status) {
    case 'clear':
    case 'ok':
      return 'pill-emerald';
    case 'blocked':
    case 'error':
      return 'pill-red';
    case 'caution':
    case 'dry-run':
      return 'pill-amber';
  }
}

function statusLabel(status: ToolTraceStatus): string {
  switch (status) {
    case 'ok':
      return 'OK';
    case 'clear':
      return 'CLEAR';
    case 'blocked':
      return 'BLOCKED';
    case 'caution':
      return 'CAUTION';
    case 'dry-run':
      return 'DRY-RUN';
    case 'error':
      return 'ERROR';
  }
}

export function ToolTraceDrawer({
  open,
  entries,
  onToggle,
  onClear,
}: ToolTraceDrawerProps) {
  return (
    <section
      className="trace-drawer"
      data-trace-drawer="true"
      aria-label="MCP Tool Trace"
    >
      <div className="trace-drawer-header">
        <button
          type="button"
          className="trace-toggle-btn"
          onClick={onToggle}
          aria-expanded={open}
        >
          <Terminal size={15} />
          <strong>MCP Tool Trace</strong>
          <span className="pill pill-slate">{entries.length}</span>
          <span className="muted-xs">
            Live timestamped log of Tangem MCP &amp; GoPlus Security calls
          </span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        {entries.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={onClear}
            title="Clear trace log"
          >
            <Trash2 size={13} />
            Clear
          </button>
        )}
      </div>

      {open && (
        <div className="trace-drawer-body">
          {entries.length === 0 ? (
            <div className="trace-empty muted-xs">
              No tool calls recorded yet. Click <strong>Play Autopilot Demo</strong> or run a
              GoPlus check / CoinGecko lookup to populate the live trace.
            </div>
          ) : (
            <ul className="trace-list">
              {entries.map((entry) => (
                <li key={entry.id} className="trace-row">
                  <span className="mono-xs muted-xs trace-time">
                    {entry.timestampIso.slice(11, 19)}Z
                  </span>
                  <span
                    className={`pill ${
                      entry.server === 'goplus'
                        ? 'pill-purple'
                        : entry.server === 'coingecko'
                          ? 'pill-slate'
                          : 'pill-blue'
                    }`}
                  >
                    {entry.server}
                  </span>
                  <code className="mono-xs trace-tool">{entry.toolName}</code>
                  <span className={`pill ${statusPillClass(entry.status)}`}>
                    {statusLabel(entry.status)}
                  </span>
                  <span className="trace-summary">{entry.summary}</span>
                  {entry.source === 'autopilot' && (
                    <span className="pill pill-slate trace-tag">autopilot</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
