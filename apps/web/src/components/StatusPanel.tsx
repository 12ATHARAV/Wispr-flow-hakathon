import { CircleCheck, Info, MessageCircle, TriangleExclamationPoint, Undo2, Volume2, VolumeX } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DocumentView, MatchType } from "@kaagaz/shared";
import { LocationBadge } from "./LocationBadge";
import { btnInk, btnSecondary, btnUrgent } from "../ui";
import { remainingFraction, secondsLeft } from "../lib/undo";

export type StatusTone = "ok" | "warn" | "urgent" | "info";

export interface StatusState {
  tone: StatusTone;
  text: string;
  notice: string | null;
  aliases: string[];
}

export interface MatchState {
  matchType: MatchType;
  docs: DocumentView[];
  aliases: Record<string, string[]>;
}

export interface UndoState {
  token: string;
  deadline: number;
  total: number;
  name: string;
}

const TONES: Record<StatusTone, { box: string; icon: LucideIcon }> = {
  ok: { box: "border-ok bg-ok-bg text-ok", icon: CircleCheck },
  warn: { box: "border-warn bg-warn-bg text-warn", icon: MessageCircle },
  urgent: { box: "border-urgent-edge bg-urgent-bg text-urgent", icon: TriangleExclamationPoint },
  info: { box: "border-ink bg-card text-ink", icon: Info },
};

export function StatusBanner({ status }: { status: StatusState | null }) {
  const tone = status ? TONES[status.tone] : TONES.info;
  const Icon = tone.icon;
  return (
    <div
      data-testid="status-banner"
      data-tone={status?.tone ?? "idle"}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`rounded-sm border-4 p-5 ${status ? tone.box : "border-dashed border-ink bg-card text-muted"}`}
    >
      {status ? (
        <div className="flex items-start gap-4">
          <Icon aria-hidden="true" className="mt-1 size-8 shrink-0" strokeWidth={2.5} />
          <div className="flex min-w-0 flex-col gap-3">
            <p data-testid="status-text" className="text-2xl font-bold leading-snug">
              {status.text}
            </p>
            {status.aliases.length > 0 && (
              <p className="text-xl text-ink">
                <span>Aapke shabd in naamon se mile: </span>
                {status.aliases.map((a, i) => (
                  <span key={`${i}-${a}`}>
                    {i > 0 && ", "}
                    <mark
                      data-testid="matched-alias"
                      className="rounded-sm bg-accent-tint px-1.5 font-bold text-ink underline decoration-2 underline-offset-4"
                    >
                      {a}
                    </mark>
                  </span>
                ))}
              </p>
            )}
            {status.notice && (
              <p data-testid="status-notice" className="text-lg text-ink">
                {status.notice}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="text-2xl">Yahan jawab dikhega aur sunai dega.</p>
      )}
    </div>
  );
}

export function ReplayControls({
  canReplay,
  speaking,
  supported,
  onReplay,
  onStop,
}: {
  canReplay: boolean;
  speaking: boolean;
  supported: boolean;
  onReplay: () => void;
  onStop: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          data-testid="btn-replay"
          className={`${btnSecondary} flex-1 sm:flex-none`}
          disabled={!canReplay}
          onClick={onReplay}
        >
          <Volume2 aria-hidden="true" className="size-7" strokeWidth={2.5} />
          <span>Dobara Sunein</span>
        </button>
        {speaking && (
          <button type="button" data-testid="btn-stop-speech" className={`${btnInk} flex-1 sm:flex-none`} onClick={onStop}>
            <VolumeX aria-hidden="true" className="size-7" strokeWidth={2.5} />
            <span>Chup karein</span>
          </button>
        )}
      </div>
      {!supported && (
        <p data-testid="tts-unsupported" className="text-lg text-muted">
          Is browser mein awaaz nahi chal sakti. Jawab upar likha dikhega.
        </p>
      )}
    </div>
  );
}

export function UndoBar({
  undo,
  now,
  busy,
  onUndo,
}: {
  undo: UndoState;
  now: number;
  busy: boolean;
  onUndo: () => void;
}) {
  const secs = secondsLeft(undo.deadline, now);
  const pct = Math.round(remainingFraction(undo.deadline, undo.total, now) * 100);
  return (
    <div className="flex flex-col gap-3 rounded-sm border-2 border-urgent-edge bg-urgent-bg p-4">
      <button
        type="button"
        data-testid="btn-undo"
        className={`${btnUrgent} min-h-[72px] w-full justify-between text-2xl`}
        disabled={busy}
        onClick={onUndo}
      >
        <span className="inline-flex items-center gap-3">
          <Undo2 aria-hidden="true" className="size-8" strokeWidth={2.5} />
          <span>Galat? Undo karein</span>
        </span>
        <span
          className="inline-flex min-w-14 items-center justify-center rounded-sm border-2 border-card bg-card px-2 font-display text-3xl font-bold text-urgent"
        >
          <span data-testid="undo-countdown">{secs}</span>
          <span className="sr-only"> second baaki</span>
        </span>
      </button>
      <div aria-hidden="true" className="h-4 w-full overflow-hidden rounded-sm border-2 border-ink bg-card">
        <div className="h-full bg-urgent-edge motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-linear" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-lg text-urgent">
        {undo.name} galat save hua? {secs} second mein Undo dabaiye.
      </p>
    </div>
  );
}

export function MatchList({
  match,
  pickedId,
  onPick,
  onSpeak,
}: {
  match: MatchState;
  pickedId: string | null;
  onPick: (doc: DocumentView) => void;
  onSpeak: (doc: DocumentView) => void;
}) {
  if (match.docs.length === 0) return null;
  const ambiguous = match.matchType === "ambiguous";
  return (
    <section aria-labelledby="matches-heading" className="flex flex-col gap-4">
      <h2 id="matches-heading" className="font-display text-2xl font-semibold text-ink">
        {ambiguous ? "Kaunsa wala? Ek chuniye" : "Yeh mila"}
      </h2>
      <ul className="flex flex-col gap-4">
        {match.docs.map((doc) => {
          const picked = pickedId === doc.id;
          const aliases = match.aliases[doc.id] ?? [];
          return (
            <li
              key={doc.id}
              data-testid="match-card"
              data-doc-id={doc.id}
              className={`flex flex-col gap-3 rounded-sm bg-card p-4 shadow-hard ${
                picked ? "border-[5px] border-accent" : "border-2 border-ink"
              }`}
            >
              <p className="font-display text-2xl font-semibold leading-tight text-ink">{doc.canonical_name}</p>
              <LocationBadge location={doc.physical_location} size="md" />
              {aliases.length > 0 && (
                <p className="text-lg text-muted">
                  Mila is naam se: <span className="font-bold text-ink">{aliases.join(", ")}</span>
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {ambiguous ? (
                  <button
                    type="button"
                    data-testid={`btn-pick-${doc.id}`}
                    aria-pressed={picked}
                    className={`${btnInk} flex-1 sm:flex-none`}
                    onClick={() => onPick(doc)}
                  >
                    <CircleCheck aria-hidden="true" className="size-7" strokeWidth={2.5} />
                    <span>
                      Yahi wala<span className="sr-only">: {doc.canonical_name}</span>
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="btn-speak-match"
                    className={`${btnSecondary} flex-1 sm:flex-none`}
                    onClick={() => onSpeak(doc)}
                  >
                    <Volume2 aria-hidden="true" className="size-7" strokeWidth={2.5} />
                    <span>
                      Sunein<span className="sr-only">: {doc.canonical_name}</span>
                    </span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
