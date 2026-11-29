import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_UTTERANCE_CHARS,
  buildLocationAnswer,
  buildRenewalSummarySpeech,
  toDocumentViews,
  todayInZone,
} from "@kaagaz/shared";
import type { DocumentView, HealthResponse, InputMode, UtteranceResponse } from "@kaagaz/shared";
import { api, isUnreachable } from "./api";
import type { ApiFailure } from "./api";
import { useSpeech } from "./hooks/useSpeech";
import { useSpeechRecognition } from "./hooks/useSpeechRecognition";
import type { MicLang } from "./hooks/useSpeechRecognition";
import { useNow } from "./hooks/useNow";
import { MIC_LANG_KEY, TEXT_SIZE_KEY, readCachedDocuments, readStorage, writeCachedDocuments, writeStorage } from "./lib/storage";
import { applyTextSize, nextTextSize, parseTextSize } from "./lib/textSize";
import type { TextSize } from "./lib/textSize";
import { computeUndoDeadline, remainingMs } from "./lib/undo";
import { TopBar } from "./components/TopBar";
import { KeyBanner, OfflineBanner } from "./components/Banners";
import { InputCard } from "./components/InputCard";
import { SampleChips } from "./components/SampleChips";
import type { SampleChip } from "./components/SampleChips";
import { MatchList, ReplayControls, StatusBanner, UndoBar } from "./components/StatusPanel";
import type { MatchState, StatusState, StatusTone, UndoState } from "./components/StatusPanel";
import { RenewalSection } from "./components/RenewalSection";
import { DocumentList } from "./components/DocumentList";
import { Footer } from "./components/Footer";
import { focusRing } from "./ui";

export const DOUBLE_TAP_GUARD_MS = 600;

const UNDO_EXPIRED_TEXT = "Undo ka samay nikal gaya";

function toneFor(data: UtteranceResponse): StatusTone {
  if (data.log) return "ok";
  if (data.query) {
    if (data.query.match_type === "ambiguous") return "warn";
    if (data.query.match_type === "none" || data.query.matches.length === 0) return "urgent";
    return "ok";
  }
  return "urgent";
}

function collectAliases(data: UtteranceResponse): string[] {
  if (!data.query) return [];
  const known = new Set(data.query.matches.map((d) => d.id));
  const out: string[] = [];
  for (const [id, aliases] of Object.entries(data.query.matched_aliases)) {
    if (!known.has(id)) continue;
    for (const a of aliases) if (!out.includes(a)) out.push(a);
  }
  return out;
}

function status(tone: StatusTone, text: string, notice: string | null = null, aliases: string[] = []): StatusState {
  return { tone, text, notice, aliases };
}

export function App() {
  const speech = useSpeech();
  const mic = useSpeechRecognition();
  const { speak } = speech;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [text, setText] = useState("");
  const [documents, setDocuments] = useState<DocumentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [offline, setOffline] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<StatusState | null>(null);
  const [match, setMatch] = useState<MatchState | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [textSize, setTextSize] = useState<TextSize>(() => parseTextSize(readStorage(TEXT_SIZE_KEY)));
  const [micLang, setMicLang] = useState<MicLang>(() =>
    readStorage(MIC_LANG_KEY) === "en-IN" ? "en-IN" : "hi-IN",
  );

  const busyRef = useRef(false);
  const lastActivationRef = useRef(0);
  const todayRef = useRef<string | null>(null);
  const now = useNow(undo !== null);

  useEffect(() => {
    applyTextSize(textSize);
    writeStorage(TEXT_SIZE_KEY, textSize);
  }, [textSize]);

  useEffect(() => {
    writeStorage(MIC_LANG_KEY, micLang);
  }, [micLang]);

  useEffect(() => {
    if (undo && remainingMs(undo.deadline, now) <= 0) setUndo(null);
  }, [undo, now]);

  const applyDocuments = useCallback((docs: DocumentView[], today?: string) => {
    if (today) todayRef.current = today;
    setDocuments(docs);
    setUsingCache(false);
    setOffline(false);
    writeCachedDocuments({ today: todayRef.current ?? todayInZone(new Date()), documents: docs });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [h, d] = await Promise.all([api.health(), api.documents()]);
    if (h.ok) setHealth(h.data);
    if (d.ok) {
      applyDocuments(d.data.documents, d.data.today);
    } else if (isUnreachable(d.error)) {
      setOffline(true);
      const cached = readCachedDocuments();
      if (cached) {
        todayRef.current = cached.today;
        setDocuments(toDocumentViews(cached.documents, new Date()));
        setUsingCache(true);
      }
    } else {
      setCurrent(status("urgent", d.error.message));
    }
    setLoading(false);
  }, [applyDocuments]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const tryBegin = (): boolean => {
    const t = Date.now();
    if (busyRef.current || t - lastActivationRef.current < DOUBLE_TAP_GUARD_MS) return false;
    lastActivationRef.current = t;
    busyRef.current = true;
    setBusy(true);
    return true;
  };

  const finish = () => {
    busyRef.current = false;
    setBusy(false);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const reportFailure = (error: ApiFailure) => {
    if (isUnreachable(error)) setOffline(true);
    setCurrent(status("urgent", error.message));
    speak(error.message);
  };

  const submit = async (mode: InputMode, override?: string) => {
    const value = (override ?? text).trim().slice(0, MAX_UTTERANCE_CHARS);
    if (!value) {
      const hint = "Pehle kuch boliye ya likhiye. Jaise: Papa ke tax ke kagaz kahan hain?";
      setCurrent(status("warn", hint));
      speak(hint);
      textareaRef.current?.focus();
      return;
    }
    if (!tryBegin()) return;
    if (mic.listening) mic.stop();
    setConfirmingReset(false);
    const res = await api.utterance(value, mode);
    if (!res.ok) {
      reportFailure(res.error);
      finish();
      return;
    }
    const data = res.data;
    applyDocuments(data.documents);
    setText("");
    setPickedId(null);
    setCurrent(status(toneFor(data), data.display_text, data.notice, collectAliases(data)));
    if (data.log) {
      const receivedAt = Date.now();
      const deadline = computeUndoDeadline(data.log.undo.expires_at, receivedAt);
      setUndo({
        token: data.log.undo.token,
        deadline,
        total: deadline - receivedAt,
        name: data.log.document.canonical_name,
      });
      setMatch(null);
    } else if (data.query) {
      setMatch(
        data.query.matches.length > 0
          ? { matchType: data.query.match_type, docs: data.query.matches, aliases: data.query.matched_aliases }
          : null,
      );
    } else {
      setMatch(null);
    }
    speak(data.spoken_text);
    finish();
  };

  const handleChip = (chip: SampleChip) => {
    if (busyRef.current) return;
    setText(chip.label);
    void submit("auto", chip.label);
  };

  const handleUndo = async () => {
    if (!undo || !tryBegin()) return;
    const token = undo.token;
    const res = await api.undo(token);
    setUndo(null);
    if (res.ok) {
      applyDocuments(res.data.documents);
      setMatch(null);
      setPickedId(null);
      setCurrent(status("info", res.data.spoken_text));
      speak(res.data.spoken_text);
    } else if (res.error.status === 410 || res.error.code === "undo_expired") {
      setCurrent(status("urgent", UNDO_EXPIRED_TEXT));
      speak(UNDO_EXPIRED_TEXT);
    } else {
      reportFailure(res.error);
    }
    finish();
  };

  const handleLoadDemo = async () => {
    if (!tryBegin()) return;
    const res = await api.loadDemo();
    if (res.ok) {
      applyDocuments(res.data.documents, res.data.today);
      setUndo(null);
      setMatch(null);
      setPickedId(null);
      const msg = `Demo ke ${res.data.documents.length} kagaz load ho gaye. Ab poochiye: Papa ke tax ke kagaz kahan hain?`;
      setCurrent(status("ok", msg));
      speak(msg);
    } else {
      reportFailure(res.error);
    }
    finish();
  };

  const handleConfirmReset = async () => {
    if (!tryBegin()) return;
    const res = await api.resetDemo();
    setConfirmingReset(false);
    if (res.ok) {
      applyDocuments(res.data.documents, res.data.today);
      setUndo(null);
      setMatch(null);
      setPickedId(null);
      const msg = "Sab kagaz hata diye. Ab nayi shuruaat kijiye.";
      setCurrent(status("info", msg));
      speak(msg);
    } else {
      reportFailure(res.error);
    }
    finish();
  };

  const handleDelete = async (doc: DocumentView) => {
    if (!tryBegin()) return;
    const res = await api.deleteDocument(doc.id);
    if (res.ok) {
      applyDocuments(res.data.documents, res.data.today);
      setUndo(null);
      setMatch((m) => (m ? { ...m, docs: m.docs.filter((d) => d.id !== doc.id) } : m));
      const msg = `${doc.canonical_name} list se hata diya.`;
      setCurrent(status("info", msg));
      speak(msg);
    } else if (res.error.status === 404) {
      void refresh();
      reportFailure({ ...res.error, message: "Yeh kagaz pehle hi hata diya gaya tha." });
    } else {
      reportFailure(res.error);
    }
    finish();
  };

  const handlePick = (doc: DocumentView) => {
    setPickedId(doc.id);
    const answer = buildLocationAnswer(doc);
    setCurrent(status("ok", answer, null, match?.aliases[doc.id] ?? []));
    speak(answer);
  };

  const handleSpeakDoc = (doc: DocumentView) => {
    speak(buildLocationAnswer(doc));
  };

  const handleToggleMic = () => {
    if (!mic.supported) return;
    if (mic.listening) {
      mic.stop();
      return;
    }
    speech.stop();
    const base = text.trim();
    mic.start(micLang, (transcript) => {
      setText(base ? `${base} ${transcript}` : transcript);
    });
  };

  const highlightIds = useMemo(() => {
    if (!match) return new Set<string>();
    if (pickedId) return new Set([pickedId]);
    return new Set(match.docs.map((d) => d.id));
  }, [match, pickedId]);

  const keysMissing = health !== null && health.keys_missing.length > 0;
  const undoNow = undo ? Math.max(now, undo.deadline - undo.total) : now;
  const undoVisible = undo !== null && remainingMs(undo.deadline, undoNow) > 0;

  return (
    <div className="min-h-screen bg-paper bg-[linear-gradient(to_bottom,transparent_calc(100%-1px),rgb(28_24_19/0.07)_calc(100%-1px))] bg-size-[100%_2.5rem] text-ink">
      <a
        href="#main"
        className={`sr-only rounded-sm border-2 border-ink bg-card text-lg font-bold text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-14 focus:min-w-14 focus:items-center focus:px-4 focus:py-3 ${focusRing}`}
      >
        Seedha kaam par jaayein
      </a>
      <TopBar
        textSize={textSize}
        onCycleTextSize={() => setTextSize((s) => nextTextSize(s))}
        hasDocuments={documents.length > 0}
        busy={busy}
        confirmingReset={confirmingReset}
        onLoadDemo={() => void handleLoadDemo()}
        onAskReset={() => setConfirmingReset(true)}
        onConfirmReset={() => void handleConfirmReset()}
        onCancelReset={() => setConfirmingReset(false)}
      />
      <main id="main" className="mx-auto flex max-w-3xl flex-col gap-8 px-4 pt-6 sm:px-6">
        {(keysMissing || offline) && (
          <div className="flex flex-col gap-3">
            {offline && <OfflineBanner busy={loading} hasCache={usingCache} onRetry={() => void refresh()} />}
            {keysMissing && <KeyBanner />}
          </div>
        )}

        <InputCard
          text={text}
          onTextChange={setText}
          textareaRef={textareaRef}
          busy={busy}
          onSubmit={(mode) => void submit(mode)}
          micSupported={mic.supported}
          listening={mic.listening}
          micError={mic.error}
          micLang={micLang}
          onMicLangChange={setMicLang}
          onToggleMic={handleToggleMic}
        />

        <section aria-labelledby="answer-heading" className="flex flex-col gap-4">
          <h2 id="answer-heading" className="sr-only">
            Jawab
          </h2>
          <StatusBanner status={current} />
          {undoVisible && undo && <UndoBar undo={undo} now={undoNow} busy={busy} onUndo={() => void handleUndo()} />}
          <ReplayControls
            canReplay={speech.lastSpoken !== null}
            speaking={speech.speaking}
            supported={speech.supported}
            onReplay={speech.replay}
            onStop={speech.stop}
          />
          {match && <MatchList match={match} pickedId={pickedId} onPick={handlePick} onSpeak={handleSpeakDoc} />}
        </section>

        <SampleChips busy={busy} onPick={handleChip} />

        <RenewalSection documents={documents} onSpeak={() => speak(buildRenewalSummarySpeech(documents))} />

        <DocumentList
          documents={documents}
          loading={loading}
          busy={busy}
          readOnly={usingCache}
          highlightIds={highlightIds}
          matchedAliases={match?.aliases ?? {}}
          onSpeak={handleSpeakDoc}
          onDelete={(doc) => void handleDelete(doc)}
          onLoadDemo={() => void handleLoadDemo()}
        />
      </main>
      <Footer />
    </div>
  );
}
