import { KeyRound, RotateCcw, ServerOff } from "lucide-react";
import { btnSecondary } from "../ui";

export function KeyBanner() {
  return (
    <div
      data-testid="key-banner"
      className="flex items-start gap-4 rounded-sm border-2 border-warn bg-warn-bg p-4 text-warn"
    >
      <KeyRound aria-hidden="true" className="mt-0.5 size-7 shrink-0" strokeWidth={2.5} />
      <div className="flex flex-col gap-1">
        <p className="text-xl font-bold">Gemini key not set. Running in offline mode.</p>
        <p className="text-lg">Offline matcher chal raha hai, sab demo kaam karega.</p>
      </div>
    </div>
  );
}

export function OfflineBanner({ onRetry, busy, hasCache }: { onRetry: () => void; busy: boolean; hasCache: boolean }) {
  return (
    <div
      data-testid="offline-banner"
      className="flex flex-col gap-4 rounded-sm border-2 border-warn bg-warn-bg p-4 text-warn sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-4">
        <ServerOff aria-hidden="true" className="mt-0.5 size-7 shrink-0" strokeWidth={2.5} />
        <p className="text-xl font-bold">
          {hasCache
            ? "Server se sampark nahi ho pa raha. Purani list dikha rahe hain."
            : "Server se sampark nahi ho pa raha."}
        </p>
      </div>
      <button type="button" data-testid="btn-retry" className={btnSecondary} disabled={busy} onClick={onRetry}>
        <RotateCcw aria-hidden="true" className="size-6" strokeWidth={2.5} />
        <span>Phir koshish karein</span>
      </button>
    </div>
  );
}
