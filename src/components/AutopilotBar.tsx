import {
  CheckCircle2,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';
import type { AutopilotStatus } from '../types/tangem';

export interface AutopilotStepMeta {
  step: 1 | 2 | 3 | 4 | 5 | 6;
  tabLabel: string;
  title: string;
  caption: string;
}

export const AUTOPILOT_STEPS: AutopilotStepMeta[] = [
  {
    step: 1,
    tabLabel: 'Tab 1',
    title: 'Load Demo Multi-Asset Wallet',
    caption: 'Activates Demo Multi-Asset snapshot and logs wallets__get_tokens.',
  },
  {
    step: 2,
    tabLabel: 'Tab 1',
    title: 'Inspect Portfolio Health & Null Reads',
    caption: 'Highlights the 0–100 Portfolio Health card and rawAmount: null isolation.',
  },
  {
    step: 3,
    tabLabel: 'Tab 1',
    title: 'Compare Swap Quotes & Beta Quirks',
    caption: 'Highlights Best Output route alongside isolated Express beta errors.',
  },
  {
    step: 4,
    tabLabel: 'Tab 2',
    title: 'GoPlus Risk Gate — RED Block',
    caption: 'Loads Ronin Bridge Exploiter address and triggers GoPlus RED hard block.',
  },
  {
    step: 5,
    tabLabel: 'Tab 2',
    title: 'GoPlus Risk Gate — GREEN Pass',
    caption: 'Switches to clean sample address and verifies GoPlus GREEN pass.',
  },
  {
    step: 6,
    tabLabel: 'Tab 2',
    title: 'Dry-Run Confirm, Deeplink & QR',
    caption: 'Completes Dry-Run checklist and renders intentId, 1:1 tangem:// deeplink & QR.',
  },
];

interface AutopilotBarProps {
  status: AutopilotStatus;
  currentStep: number;
  pausedByUser: boolean;
  onPause: () => void;
  onResume: () => void;
  onNext: () => void;
  onReplay: () => void;
  onStop: () => void;
}

export function AutopilotBar({
  status,
  currentStep,
  pausedByUser,
  onPause,
  onResume,
  onNext,
  onReplay,
  onStop,
}: AutopilotBarProps) {
  if (status === 'idle') return null;

  const activeMeta =
    AUTOPILOT_STEPS.find((item) => item.step === currentStep) ?? AUTOPILOT_STEPS[0];

  return (
    <div
      className={`autopilot-bar autopilot-${status}`}
      data-autopilot-controls="true"
      role="region"
      aria-label="Autopilot Demo Controls"
    >
      <div className="autopilot-bar-left">
        <div className="autopilot-badges">
          <span className="pill pill-blue">
            {status === 'completed' ? (
              <>
                <CheckCircle2 size={12} /> Demo Complete
              </>
            ) : status === 'paused' ? (
              <>Paused · Step {currentStep}/6</>
            ) : (
              <>Autopilot · Step {currentStep}/6</>
            )}
          </span>
          <span className="pill pill-amber">
            <FlaskConical size={12} />
            Dry-Run Mock Locked
          </span>
          <span className="pill pill-slate">{activeMeta.tabLabel}</span>
        </div>

        <div className="autopilot-copy">
          <strong>{activeMeta.title}</strong>
          <span>
            {pausedByUser
              ? 'Paused automatically after manual interaction — resume, step, or stop anytime.'
              : activeMeta.caption}
          </span>
        </div>
      </div>

      <div className="autopilot-actions">
        {status === 'playing' ? (
          <button type="button" className="btn btn-outline btn-xs" onClick={onPause}>
            <Pause size={13} />
            Pause
          </button>
        ) : status === 'paused' ? (
          <button type="button" className="btn btn-primary btn-xs" onClick={onResume}>
            <Play size={13} />
            Resume
          </button>
        ) : null}

        {status !== 'completed' && (
          <button type="button" className="btn btn-outline btn-xs" onClick={onNext}>
            <SkipForward size={13} />
            Next
          </button>
        )}

        <button type="button" className="btn btn-outline btn-xs" onClick={onReplay}>
          <RotateCcw size={13} />
          Replay
        </button>

        <button type="button" className="btn btn-ghost btn-xs" onClick={onStop}>
          <Square size={13} />
          Stop
        </button>
      </div>
    </div>
  );
}
