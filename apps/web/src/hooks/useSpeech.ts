import { useCallback, useEffect, useRef, useState } from "react";
import { pickVoice } from "../lib/voice";
import { recordSpoken } from "../lib/spoken";

export const SPEECH_RATE = 0.9;

function synthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

export interface SpeechApi {
  supported: boolean;
  speaking: boolean;
  lastSpoken: string | null;
  speak: (text: string) => void;
  replay: () => void;
  stop: () => void;
}

export function useSpeech(): SpeechApi {
  const [supported] = useState(synthesisSupported);
  const [speaking, setSpeaking] = useState(false);
  const [lastSpoken, setLastSpoken] = useState<string | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const lastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => {
      voiceRef.current = pickVoice(synth.getVoices());
    };
    load();
    synth.addEventListener("voiceschanged", load);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      synth.cancel();
    };
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      lastRef.current = trimmed;
      setLastSpoken(trimmed);
      recordSpoken(trimmed);
      if (!supported) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(trimmed);
      const voice = voiceRef.current ?? pickVoice(synth.getVoices());
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = "hi-IN";
      }
      utterance.rate = SPEECH_RATE;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      synth.speak(utterance);
      if (synth.paused) synth.resume();
    },
    [supported],
  );

  const replay = useCallback(() => {
    if (lastRef.current) speak(lastRef.current);
  }, [speak]);

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  return { supported, speaking, lastSpoken, speak, replay, stop };
}
