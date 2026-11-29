import type { KeyboardEvent, RefObject } from "react";
import { FilePlusCorner, LoaderCircle, Mic, MicOff, Search, Square } from "lucide-react";
import { MAX_UTTERANCE_CHARS } from "@kaagaz/shared";
import type { InputMode } from "@kaagaz/shared";
import type { MicLang } from "../hooks/useSpeechRecognition";
import { btnInk, btnPrimary, btnSecondary, cardBox, focusRing } from "../ui";

export interface InputCardProps {
  text: string;
  onTextChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  busy: boolean;
  onSubmit: (mode: InputMode) => void;
  micSupported: boolean;
  listening: boolean;
  micError: string | null;
  micLang: MicLang;
  onMicLangChange: (lang: MicLang) => void;
  onToggleMic: () => void;
}

const MIC_LANGS: { value: MicLang; label: string; hi: boolean }[] = [
  { value: "hi-IN", label: "हिंदी", hi: true },
  { value: "en-IN", label: "English (India)", hi: false },
];

function BusyLabel() {
  return (
    <span className="inline-flex items-center gap-3">
      <LoaderCircle aria-hidden="true" className="size-7 motion-safe:animate-spin motion-reduce:hidden" strokeWidth={2.5} />
      <span>Soch rahe hain...</span>
    </span>
  );
}

export function InputCard({
  text,
  onTextChange,
  textareaRef,
  busy,
  onSubmit,
  micSupported,
  listening,
  micError,
  micLang,
  onMicLangChange,
  onToggleMic,
}: InputCardProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    onSubmit("auto");
  };

  return (
    <section aria-labelledby="input-heading" className={`${cardBox} p-4 sm:p-6`}>
      <h2 id="input-heading" className="sr-only">
        Kagaz bataiye ya poochiye
      </h2>
      <label htmlFor="utterance" className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-3xl font-semibold text-ink">Boliye ya likhiye</span>
        <span lang="hi" className="text-lg text-muted">
          बोलिए या लिखिए
        </span>
      </label>
      <p id="utterance-help" className="mb-3 text-lg text-muted">
        Enter dabane par bhej denge. Nayi line ke liye Shift + Enter.
      </p>
      <textarea
        id="utterance"
        ref={textareaRef}
        data-testid="utterance-input"
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={MAX_UTTERANCE_CHARS}
        rows={4}
        autoFocus
        autoComplete="off"
        spellCheck={false}
        aria-describedby="utterance-help"
        placeholder="Jaise: Aadhaar card almirah ke top shelf pe blue folder mein rakha hai"
        className={`block min-h-36 w-full resize-y rounded-sm border-2 border-ink bg-paper px-4 py-3 text-2xl leading-snug text-ink placeholder:text-muted ${focusRing}`}
      />

      <div className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <button
            type="button"
            data-testid="btn-mic"
            className={`${listening ? btnInk : btnSecondary} sm:flex-1 ${listening ? "min-h-[72px] text-2xl" : ""}`}
            disabled={!micSupported}
            aria-pressed={listening}
            aria-describedby={micSupported ? undefined : "mic-unsupported"}
            onClick={onToggleMic}
          >
            {!micSupported ? (
              <>
                <MicOff aria-hidden="true" className="size-7" strokeWidth={2.5} />
                <span>Mic nahi chalega</span>
              </>
            ) : listening ? (
              <>
                <Square aria-hidden="true" className="size-7 fill-current" strokeWidth={2.5} />
                <span>Rokein</span>
              </>
            ) : (
              <>
                <Mic aria-hidden="true" className="size-7" strokeWidth={2.5} />
                <span>Mic se boliye</span>
              </>
            )}
          </button>
          <div role="group" aria-label="Mic ki bhasha" className="flex gap-3">
            {MIC_LANGS.map((l) => (
              <button
                key={l.value}
                type="button"
                data-testid={`btn-mic-lang-${l.value}`}
                aria-pressed={micLang === l.value}
                disabled={!micSupported || listening}
                onClick={() => onMicLangChange(l.value)}
                className={`${micLang === l.value ? btnInk : btnSecondary} flex-1 px-4 text-lg sm:flex-none`}
              >
                <span lang={l.hi ? "hi" : "en-IN"}>{l.label}</span>
              </button>
            ))}
          </div>
        </div>

        {listening && (
          <p
            data-testid="mic-listening"
            className="flex items-center gap-3 rounded-sm border-2 border-ink bg-accent-tint px-4 py-3 text-2xl font-bold text-ink"
          >
            <span aria-hidden="true" className="inline-block size-4 rounded-full bg-accent-deep motion-safe:animate-pulse" />
            Sun rahe hain... boliye, phir Rokein dabaiye.
          </p>
        )}
        {!micSupported && (
          <p id="mic-unsupported" data-testid="mic-unsupported" className="text-lg text-muted">
            Is browser mein mic support nahi hai. Wispr Flow ya keyboard se likhiye.
          </p>
        )}
        {micError && (
          <p data-testid="mic-error" role="alert" className="rounded-sm border-2 border-urgent-edge bg-urgent-bg px-4 py-3 text-lg font-bold text-urgent">
            {micError}
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          data-testid="btn-log"
          className={`${btnPrimary} flex-col gap-1 py-4`}
          disabled={busy}
          aria-busy={busy}
          onClick={() => onSubmit("LOG")}
        >
          {busy ? (
            <BusyLabel />
          ) : (
            <>
              <span className="inline-flex items-center gap-3">
                <FilePlusCorner aria-hidden="true" className="size-8" strokeWidth={2.5} />
                <span>Kagaz Log Karein</span>
              </span>
              <span lang="hi" className="text-lg font-normal">
                कागज़ रखा है, याद रखो
              </span>
            </>
          )}
        </button>
        <button
          type="button"
          data-testid="btn-query"
          className={`${btnPrimary} flex-col gap-1 py-4`}
          disabled={busy}
          aria-busy={busy}
          onClick={() => onSubmit("QUERY")}
        >
          {busy ? (
            <BusyLabel />
          ) : (
            <>
              <span className="inline-flex items-center gap-3">
                <Search aria-hidden="true" className="size-8" strokeWidth={2.5} />
                <span>Kagaz Poochein</span>
              </span>
              <span lang="hi" className="text-lg font-normal">
                कागज़ कहाँ है?
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
