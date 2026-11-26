import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { PreparedIntentResult } from '../types/tangem';

interface QrCodeCardProps {
  result: PreparedIntentResult;
  onReset: () => void;
}

export function QrCodeCard({ result, onReset }: QrCodeCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setQrError(null);

    Promise.all([
      QRCode.toDataURL(result.deeplink, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0F172A', light: '#FFFFFF' },
      }),
      QRCode.toString(result.deeplink, {
        type: 'svg',
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0F172A', light: '#FFFFFF' },
      }),
    ])
      .then(([dataUrl, svg]) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrSvg(svg);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setQrError(err instanceof Error ? err.message : 'Failed to generate QR code');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [result.deeplink]);

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleDownloadSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `tangem-intent-${result.intentId.slice(0, 8)}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const payloadJson = JSON.stringify(result.payload, null, 2);
  const isDryRun = result.mode === 'dry-run';

  return (
    <div className={`card intent-result-card ${isDryRun ? 'intent-dry-run' : 'intent-live'}`}>
      <div className="intent-result-header">
        <div className="intent-badge-row">
          {isDryRun ? (
            <span className="pill pill-amber">
              <ShieldAlert size={14} />
              DRY-RUN MOCK (No MCP Write Called)
            </span>
          ) : (
            <span className="pill pill-emerald">
              <ShieldCheck size={14} />
              LIVE MCP HANDOFF READY
            </span>
          )}
          <span className="pill pill-slate">{result.toolName}</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
          Clear / Edit
        </button>
      </div>

      <h3 className="intent-title">{result.summary.title}</h3>
      <p className="muted-sm">
        Tangem MCP never broadcasts funds automatically. Review the details and sign with your
        Tangem hardware card in the Tangem app.
      </p>

      <div className="intent-qr-grid">
        <div className="qr-box">
          {qrError ? (
            <div className="qr-fallback">{qrError}</div>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Scannable QR code for ${result.deeplink}`}
              className="qr-image"
            />
          ) : (
            <div className="qr-fallback">
              <QrCode size={28} />
              <span>Rendering QR…</span>
            </div>
          )}
          <div className="qr-caption">
            {isDryRun ? 'Mock Demo QR (tangem:// preview)' : 'Scan with phone running Tangem App'}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleDownloadSvg}
            disabled={!qrSvg}
          >
            <Download size={14} />
            Download SVG
          </button>
        </div>

        <div className="intent-fields">
          <div className="field-display">
            <label className="field-display-label">Prepared intentId</label>
            <div className="copy-row">
              <code className="mono-box">{result.intentId}</code>
              <button
                type="button"
                className="icon-btn"
                title="Copy intentId"
                onClick={() => handleCopy('intentId', result.intentId)}
              >
                {copiedField === 'intentId' ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          </div>

          <div className="field-display">
            <label className="field-display-label">Tangem Deeplink</label>
            <div className="copy-row">
              <code className="mono-box mono-wrap">{result.deeplink}</code>
              <button
                type="button"
                className="icon-btn"
                title="Copy deeplink"
                onClick={() => handleCopy('deeplink', result.deeplink)}
              >
                {copiedField === 'deeplink' ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
            <div className="deeplink-actions">
              <a
                href={result.deeplink}
                className="btn btn-primary btn-sm"
                onClick={(e) => {
                  if (isDryRun) {
                    e.preventDefault();
                  }
                }}
                title={
                  isDryRun
                    ? 'Disabled in Dry-Run mock mode to prevent opening an invalid mock intent'
                    : 'Open in Tangem app'
                }
                aria-disabled={isDryRun}
              >
                <ExternalLink size={14} />
                {isDryRun ? 'Open in Tangem (Disabled in Dry-Run)' : 'Open tangem:// Deeplink'}
              </a>
            </div>
          </div>

          <div className="summary-kv-grid">
            <div>
              <span className="kv-label">Amount</span>
              <span className="kv-value mono">{result.summary.amountDisplay}</span>
            </div>
            <div>
              <span className="kv-label">Network</span>
              <span className="kv-value">{result.summary.networkDisplay}</span>
            </div>
            {result.summary.providerDisplay && (
              <div>
                <span className="kv-label">Route / Provider</span>
                <span className="kv-value">{result.summary.providerDisplay}</span>
              </div>
            )}
            <div>
              <span className="kv-label">App Push Notification</span>
              <span className="kv-value">
                {result.summary.sendNotification ? 'Enabled (true)' : 'Disabled (false)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <details className="payload-details" open={!isDryRun}>
        <summary>
          <span>Exact MCP Tool Request Payload ({result.toolName})</span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={(e) => {
              e.preventDefault();
              handleCopy('payload', payloadJson);
            }}
          >
            {copiedField === 'payload' ? (
              <>
                <Check size={13} /> Copied JSON
              </>
            ) : (
              <>
                <Copy size={13} /> Copy JSON
              </>
            )}
          </button>
        </summary>
        <pre className="code-block">{payloadJson}</pre>
      </details>
    </div>
  );
}
