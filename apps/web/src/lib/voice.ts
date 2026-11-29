export interface VoiceLike {
  lang: string;
  name: string;
  default: boolean;
}

function normLang(lang: string): string {
  return lang.replace(/_/g, "-").toLowerCase();
}

export function pickVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  if (voices.length === 0) return null;
  const preferences: ((lang: string) => boolean)[] = [
    (l) => l === "hi-in",
    (l) => l === "hi" || l.startsWith("hi-"),
    (l) => l === "en-in",
  ];
  for (const matches of preferences) {
    const found = voices.find((v) => matches(normLang(v.lang)));
    if (found) return found;
  }
  return voices.find((v) => v.default) ?? voices[0] ?? null;
}
