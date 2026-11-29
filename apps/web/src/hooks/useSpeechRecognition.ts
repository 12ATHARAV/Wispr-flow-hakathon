import { useCallback, useEffect, useRef, useState } from "react";
import type { RecognitionConstructor, RecognitionLike } from "../global";

export type MicLang = "hi-IN" | "en-IN";

function getRecognitionCtor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function errorMessage(code: string): string | null {
  switch (code) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "Mic ki ijaazat nahi mili. Browser settings mein mic allow kijiye, ya Wispr Flow ya keyboard se likhiye.";
    case "no-speech":
      return "Kuch sunai nahi diya. Mic dabakar phir se boliye.";
    case "audio-capture":
      return "Mic nahi mila. Wispr Flow ya keyboard se likhiye.";
    case "network":
      return "Mic ke liye internet chahiye. Wispr Flow ya keyboard se likhiye.";
    default:
      return "Mic mein dikkat aayi. Wispr Flow ya keyboard se likhiye.";
  }
}

export interface RecognitionApi {
  supported: boolean;
  listening: boolean;
  error: string | null;
  start: (lang: MicLang, onTranscript: (text: string) => void) => void;
  stop: () => void;
}

export function useSpeechRecognition(): RecognitionApi {
  const [ctor] = useState(getRecognitionCtor);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      recRef.current?.abort();
      recRef.current = null;
    };
  }, []);

  const start = useCallback(
    (lang: MicLang, onTranscript: (text: string) => void) => {
      if (!ctor) return;
      recRef.current?.abort();
      setError(null);
      let rec: RecognitionLike;
      try {
        rec = new ctor();
      } catch {
        setError(errorMessage("unknown"));
        return;
      }
      rec.lang = lang;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results.item(i).item(0).transcript;
        }
        onTranscript(transcript.replace(/\s+/g, " ").trim());
      };
      rec.onerror = (event) => {
        setError(errorMessage(event.error));
      };
      rec.onend = () => {
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
      };
      recRef.current = rec;
      try {
        rec.start();
        setListening(true);
      } catch {
        recRef.current = null;
        setListening(false);
        setError(errorMessage("unknown"));
      }
    },
    [ctor],
  );

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  return { supported: ctor !== null, listening, error, start, stop };
}
