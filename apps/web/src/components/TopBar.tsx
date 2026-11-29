import { AArrowUp, Database, RotateCcw, X } from "lucide-react";
import type { TextSize } from "../lib/textSize";
import { btnInk, btnSecondary, btnUrgent } from "../ui";

export interface TopBarProps {
  textSize: TextSize;
  onCycleTextSize: () => void;
  hasDocuments: boolean;
  busy: boolean;
  confirmingReset: boolean;
  onLoadDemo: () => void;
  onAskReset: () => void;
  onConfirmReset: () => void;
  onCancelReset: () => void;
}

export function TopBar({
  textSize,
  onCycleTextSize,
  hasDocuments,
  busy,
  confirmingReset,
  onLoadDemo,
  onAskReset,
  onConfirmReset,
  onCancelReset,
}: TopBarProps) {
  return (
    <header className="border-b-2 border-ink bg-paper">
      <div className="mx-auto flex max-w-3xl flex-wrap items-end justify-between gap-x-6 gap-y-4 px-4 pb-5 pt-6 sm:px-6">
        <div>
          <h1 className="font-display text-4xl font-bold sm:text-5xl italic leading-none tracking-tight text-ink">
            Kaagaz
            <span className="text-accent-deep underline decoration-accent decoration-4 underline-offset-[10px]">
              Bolo
            </span>
          </h1>
          <p className="mt-3 text-lg text-muted">
            <span lang="hi">कागज़ बोलो</span>
            <span aria-hidden="true"> · </span>
            <span>kagaz kahan rakha, bas boliye</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            data-testid="btn-text-size"
            className={btnSecondary}
            onClick={onCycleTextSize}
            aria-label={`Akshar bada karein. Abhi ${textSize} pratishat`}
          >
            <AArrowUp aria-hidden="true" className="size-7" strokeWidth={2.5} />
            <span aria-hidden="true">A+ {textSize}%</span>
          </button>
          {hasDocuments ? (
            <button
              type="button"
              data-testid="btn-demo-reset"
              className={btnSecondary}
              disabled={busy || confirmingReset}
              aria-expanded={confirmingReset}
              aria-controls="reset-confirm"
              onClick={onAskReset}
            >
              <RotateCcw aria-hidden="true" className="size-6" strokeWidth={2.5} />
              <span>Reset</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-demo-load"
              className={btnInk}
              disabled={busy}
              onClick={onLoadDemo}
            >
              <Database aria-hidden="true" className="size-6" strokeWidth={2.5} />
              <span>Demo Data Load Karein</span>
            </button>
          )}
        </div>
      </div>
      {confirmingReset && hasDocuments && (
        <div id="reset-confirm" className="border-t-2 border-ink bg-urgent-bg">
          <div
            role="group"
            aria-label="Reset ki pushti"
            className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 sm:px-6"
          >
            <p className="text-2xl font-bold text-urgent">
              Sab kagaz hata dein? Yeh wapas nahi aayenge.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                data-testid="btn-demo-reset-confirm"
                className={`${btnUrgent} min-h-[72px] flex-1 text-2xl`}
                disabled={busy}
                onClick={onConfirmReset}
              >
                <RotateCcw aria-hidden="true" className="size-7" strokeWidth={2.5} />
                <span>Haan, sab hatao</span>
              </button>
              <button
                type="button"
                data-testid="btn-demo-reset-cancel"
                className={`${btnSecondary} min-h-[72px] flex-1 text-2xl`}
                onClick={onCancelReset}
              >
                <X aria-hidden="true" className="size-7" strokeWidth={2.5} />
                <span>Nahi, rehne do</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
