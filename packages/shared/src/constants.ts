export const CATEGORIES = [
  "Tax & Banking",
  "Insurance",
  "Identity & Welfare",
  "Property & Bills",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const TIME_ZONE = "Asia/Kolkata";

export const URGENT_WINDOW_DAYS = 30;

export const UNDO_WINDOW_MS = 10_000;

export const MAX_UTTERANCE_CHARS = 1000;

export const MAX_DOCUMENTS = 500;

export const MAX_DOCUMENTS_IN_PROMPT = 150;

export const MIN_ALIASES = 4;

export const MAX_ALIASES = 6;

export const LOCATION_SEPARATOR = " > ";

export const LLM_MODES = ["gemini", "fallback", "mock"] as const;

export type LlmMode = (typeof LLM_MODES)[number];

export const SAMPLE_CHIPS = [
  {
    id: "log-15h",
    label: "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai",
    kind: "LOG",
  },
  {
    id: "query-papa-tax",
    label: "Papa ke tax ke kagaz kahan hain?",
    kind: "QUERY",
  },
  {
    id: "query-mummy",
    label: "Mummy ke kagaz kahan hain?",
    kind: "QUERY",
  },
  {
    id: "log-ration-correction",
    label: "Ration card kitchen ke drawer mein red nahi blue folder mein rakha hai",
    kind: "LOG",
  },
] as const;
