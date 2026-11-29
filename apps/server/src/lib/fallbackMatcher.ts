import {
  MAX_ALIASES,
  MIN_ALIASES,
  canonicalToken,
  charNgrams,
  contentTokens,
  isValidIsoDate,
  jaccard,
  normalizeLocation,
  normalizeText,
  todayInZone,
} from "@kaagaz/shared";
import type { Category, DocumentRecord, Intent, LlmLogFields } from "@kaagaz/shared";

export type FallbackMatchType = "exact" | "semantic_alias" | "ambiguous" | "none";

export interface FallbackMatchResult {
  matched_ids: string[];
  match_type: FallbackMatchType;
  matched_aliases: Record<string, string[]>;
}

export interface ParsedLog extends LlmLogFields {
  owner: string | null;
}

const QUERY_WORDS = new Set([
  "kahan",
  "where",
  "dhoondo",
  "dhundo",
  "dhoondho",
  "dhundho",
  "dhoondhna",
  "dhundhna",
  "dhoondh",
  "dhundh",
  "batao",
  "bataiye",
  "bataye",
  "bataao",
  "find",
  "search",
]);

const QUERY_PHRASES = ["mila nahi", "mil nahi", "nahi mil", "nahi mila", "nahin mil", "kahan pe", "kahan par"];

const KEEP_VERBS = new Set(["rakha", "rakhi", "rakhe", "rakh", "rakhwa", "rakhwaya", "kept", "put", "placed", "stored", "keep"]);

const LOCATION_POSTPOSITIONS = new Set(["mein", "me", "main", "pe", "par", "andar", "upar", "neeche", "niche", "in", "inside", "on"]);

const STRONG_LOCATION_NOUNS = [
  "almirah",
  "almari",
  "alamari",
  "almira",
  "almaari",
  "cupboard",
  "wardrobe",
  "shelf",
  "drawer",
  "daraaz",
  "daraz",
  "draz",
  "dabba",
  "dibba",
  "dabbe",
  "peti",
  "trunk",
  "suitcase",
  "attachi",
  "thaila",
  "thaili",
  "locker",
  "tijori",
  "lifafa",
  "envelope",
  "rack",
  "mez",
  "palang",
  "kitchen",
  "rasoi",
  "pooja",
  "puja",
  "mandir",
  "fridge",
  "cabinet",
  "showcase",
  "diwan",
  "deewan",
  "takhat",
  "sandook",
  "sanduk",
  "kamra",
  "bedroom",
  "godrej",
  "basta",
  "pouch",
];

const WEAK_LOCATION_NOUNS = ["box", "bag", "safe", "folder", "file", "cover", "table", "bed", "jhola", "purse", "wallet", "diary"];

const STRONG_SET = new Set(STRONG_LOCATION_NOUNS);
const WEAK_SET = new Set(WEAK_LOCATION_NOUNS);

export const NO_LOCATION_PLACEHOLDER = "Jagah nahi batayi";

export const LOCATION_NOUNS: ReadonlySet<string> = new Set([...STRONG_LOCATION_NOUNS, ...WEAK_LOCATION_NOUNS]);

const POSITIONAL = new Set(["upar", "neeche", "niche", "peeche", "piche", "paas", "pass", "bagal", "saamne", "samne", "beech", "kone"]);
const ADJ_SUFFIX = new Set(["wala", "wali", "wale", "vala", "vali", "vale"]);
const GENITIVE = new Set(["ke", "ki", "ka"]);
const SEGMENT_BREAKS = new Set(["mein", "me", "main", "pe", "par", "andar", "in", "inside", "on", "at", "into", "under"]);

const FILLERS = new Set([
  "rakha",
  "rakhi",
  "rakhe",
  "rakh",
  "diya",
  "di",
  "diye",
  "kept",
  "put",
  "placed",
  "stored",
  "keep",
  "hai",
  "hain",
  "he",
  "h",
  "tha",
  "thi",
  "the",
  "maine",
  "mai",
  "ne",
  "humne",
  "hamne",
  "ho",
  "gaya",
  "gayi",
  "gaye",
  "hua",
  "hui",
  "huwa",
  "ji",
  "please",
  "plz",
  "kripya",
  "abhi",
  "a",
  "an",
  "my",
  "i",
  "have",
  "has",
  "is",
  "it",
  "its",
  "are",
  "was",
  "haan",
  "accha",
  "acha",
  "ok",
  "okay",
  "dekho",
  "suno",
  "ko",
  "renewal",
  "renew",
  "expiry",
  "expire",
  "expires",
  "valid",
  "validity",
  "due",
  "last",
  "date",
  "tak",
  "till",
  "until",
  "hoga",
  "hogi",
  "karna",
  "karni",
  "and",
  "aur",
  "toh",
  "to",
  "bhi",
  "yahan",
  "wahan",
]);

const LEADING_NAME_FILLERS = new Set([
  "maine",
  "mai",
  "main",
  "ne",
  "humne",
  "hamne",
  "apna",
  "apni",
  "apne",
  "mera",
  "meri",
  "mere",
  "hamara",
  "hamari",
  "hamare",
  "ye",
  "yeh",
  "woh",
  "wo",
  "the",
  "my",
  "i",
  "our",
  "a",
  "an",
  "we",
  "have",
  "has",
  "had",
  "kept",
  "keep",
  "put",
  "placed",
  "stored",
  "store",
  "hum",
]);

const RELATIONS: Record<string, string> = {
  papa: "Papa",
  mummy: "Mummy",
  dadi: "Dadi",
  dada: "Dada",
  nana: "Nana",
  nani: "Nani",
  bhai: "Bhai",
  bhaiya: "Bhaiya",
  didi: "Didi",
  behen: "Behen",
  bahan: "Behen",
  beta: "Beta",
  beti: "Beti",
  chacha: "Chacha",
  chachi: "Chachi",
  mama: "Mama",
  mami: "Mami",
  bua: "Bua",
  pati: "Pati",
  patni: "Patni",
  wife: "Wife",
  husband: "Husband",
  dadaji: "Dadaji",
  dadiji: "Dadiji",
  nanaji: "Nanaji",
  naniji: "Naniji",
  sasur: "Sasur",
  saas: "Saas",
};

const ACRONYMS = new Set([
  "sbi",
  "lic",
  "pan",
  "hdfc",
  "icici",
  "pnb",
  "udid",
  "bses",
  "itr",
  "tds",
  "fd",
  "ppf",
  "uan",
  "epf",
  "gst",
  "rc",
  "dl",
  "ppo",
  "kyc",
  "atm",
  "bob",
  "boi",
  "uco",
  "idbi",
  "nsc",
  "kvp",
  "mtnl",
  "bsnl",
  "lpg",
  "emi",
]);

const CORRECTION_NEGATORS = new Set(["nahi", "nahin", "nai", "no", "not"]);

function cleanToken(t: string): string {
  return t.replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

function trigramSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  return jaccard(charNgrams(a), charNgrams(b));
}

function isLocationNoun(lower: string): boolean {
  if (LOCATION_NOUNS.has(lower)) return true;
  if (lower.length < 5) return false;
  for (const noun of STRONG_LOCATION_NOUNS) {
    if (noun.length >= 5 && trigramSimilarity(lower, noun) >= 0.5) return true;
  }
  return false;
}

function isStrongLocationNoun(lower: string): boolean {
  if (STRONG_SET.has(lower)) return true;
  return !WEAK_SET.has(lower) && isLocationNoun(lower);
}

function textHasQueryMarker(raw: string, tokens: string[]): boolean {
  if (raw.includes("?")) return true;
  if (tokens.some((t) => QUERY_WORDS.has(t))) return true;
  const joined = ` ${tokens.join(" ")} `;
  return QUERY_PHRASES.some((p) => joined.includes(` ${p} `));
}

export function classifyIntent(text: string): Intent {
  const norm = normalizeText(text);
  const tokens = norm ? norm.split(" ").map(canonicalToken) : [];
  if (tokens.length === 0) return "UNKNOWN";
  if (textHasQueryMarker(text, tokens)) return "QUERY";
  if (tokens.some((t) => KEEP_VERBS.has(t))) return "LOG";
  const hasNoun = tokens.some((t) => isLocationNoun(t));
  const hasPost = tokens.some((t) => LOCATION_POSTPOSITIONS.has(t));
  if (hasNoun && hasPost) return "LOG";
  return "UNKNOWN";
}

interface Tok {
  raw: string;
  lower: string;
}

function toToks(text: string): Tok[] {
  return text
    .split(/\s+/)
    .map(cleanToken)
    .filter((t) => t.length > 0)
    .map((t) => ({ raw: t, lower: t.toLowerCase() }));
}

function isStructuralWord(lower: string): boolean {
  return (
    FILLERS.has(lower) ||
    GENITIVE.has(lower) ||
    SEGMENT_BREAKS.has(lower) ||
    POSITIONAL.has(lower) ||
    CORRECTION_NEGATORS.has(lower)
  );
}

export function resolveSelfCorrections(text: string): string {
  const parts = text.split(/\s+/).filter((p) => p.length > 0);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i] ?? "";
    const lower = cleanToken(cur).toLowerCase();
    const next = parts[i + 1];
    const after = parts[i + 2];
    if (next !== undefined && after !== undefined) {
      const nextLower = cleanToken(next).toLowerCase();
      const afterLower = cleanToken(after).toLowerCase();
      const isNeg = CORRECTION_NEGATORS.has(nextLower) && !(nextLower === "no" && /^\d+$/.test(afterLower));
      const isSorry = nextLower === "sorry";
      if (
        (isNeg || isSorry) &&
        lower.length > 0 &&
        !isStructuralWord(lower) &&
        afterLower.length > 0 &&
        !isStructuralWord(afterLower)
      ) {
        i += 1;
        continue;
      }
    }
    out.push(cur);
  }
  const joined = out.join(" ");
  const m = /\bmatlab\b/i.exec(joined);
  if (!m) return joined;
  const before = joined.slice(0, m.index).trim().split(/\s+/).filter(Boolean);
  const afterText = joined.slice(m.index + m[0].length).trim();
  let cut = before.length;
  for (let i = before.length - 1; i >= 0; i--) {
    const w = cleanToken(before[i] ?? "").toLowerCase();
    if (GENITIVE.has(w) || SEGMENT_BREAKS.has(w)) break;
    cut = i;
  }
  return [...before.slice(0, cut), afterText].filter(Boolean).join(" ");
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  janvari: 1,
  janwari: 1,
  janauri: 1,
  janvary: 1,
  feb: 2,
  february: 2,
  farvari: 2,
  farwari: 2,
  faravari: 2,
  febuary: 2,
  mar: 3,
  march: 3,
  maarch: 3,
  apr: 4,
  april: 4,
  aprail: 4,
  apral: 4,
  may: 5,
  mai: 5,
  mei: 5,
  jun: 6,
  june: 6,
  joon: 6,
  jul: 7,
  july: 7,
  julai: 7,
  julaai: 7,
  aug: 8,
  august: 8,
  agast: 8,
  agust: 8,
  sep: 9,
  sept: 9,
  september: 9,
  sitambar: 9,
  sitamber: 9,
  oct: 10,
  october: 10,
  aktubar: 10,
  aktoobar: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  navambar: 11,
  navamber: 11,
  dec: 12,
  december: 12,
  disambar: 12,
  disamber: 12,
  dismbar: 12,
};

const MONTH_ALT = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join("|");

const EXPIRY_KEYWORDS_RE = /\b(renewal|renew|expiry|expire|expires|expired|valid|validity|due|last date|tak|till|until)\b/i;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function buildIso(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  return isValidIsoDate(iso) ? iso : null;
}

function normalizeYear(y: string | undefined): number | null {
  if (y === undefined || y === "") return null;
  const n = Number(y);
  if (!Number.isInteger(n)) return null;
  return y.length === 2 ? 2000 + n : n;
}

function resolveMissingYear(month: number, day: number, now: Date): string | null {
  const today = todayInZone(now);
  const year = Number(today.slice(0, 4));
  const thisYear = buildIso(year, month, day);
  if (thisYear !== null && thisYear >= today) return thisYear;
  return buildIso(year + 1, month, day);
}

export interface ExpiryMatch {
  iso: string;
  start: number;
  end: number;
}

export function extractExpiry(text: string, now: Date): ExpiryMatch | null {
  if (!EXPIRY_KEYWORDS_RE.test(text)) return null;
  const lower = text.toLowerCase();
  const patterns: { re: RegExp; build: (m: RegExpExecArray) => string | null }[] = [
    {
      re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/,
      build: (m) => buildIso(Number(m[1]), Number(m[2]), Number(m[3])),
    },
    {
      re: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/,
      build: (m) => {
        const year = normalizeYear(m[3]);
        return year === null ? null : buildIso(year, Number(m[2]), Number(m[1]));
      },
    },
    {
      re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_ALT})\\b\\.?(?:\\s*,?\\s*(\\d{4}))?`, "i"),
      build: (m) => {
        const month = MONTHS[(m[2] ?? "").toLowerCase()];
        if (month === undefined) return null;
        const year = normalizeYear(m[3]);
        const day = Number(m[1]);
        return year === null ? resolveMissingYear(month, day, now) : buildIso(year, month, day);
      },
    },
    {
      re: new RegExp(`\\b(${MONTH_ALT})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(\\d{4}))?`, "i"),
      build: (m) => {
        const month = MONTHS[(m[1] ?? "").toLowerCase()];
        if (month === undefined) return null;
        const year = normalizeYear(m[3]);
        const day = Number(m[2]);
        return year === null ? resolveMissingYear(month, day, now) : buildIso(year, month, day);
      },
    },
  ];
  for (const { re, build } of patterns) {
    const m = re.exec(lower);
    if (!m) continue;
    const iso = build(m);
    if (iso !== null) return { iso, start: m.index, end: m.index + m[0].length };
  }
  return null;
}

function formatNameToken(raw: string): string {
  const lower = raw.toLowerCase();
  if (GENITIVE.has(lower) || lower === "wala" || lower === "wali" || lower === "wale") return lower;
  if (/\d/.test(raw)) return raw.toUpperCase();
  if (ACRONYMS.has(lower)) return lower.toUpperCase();
  if (raw.length >= 2 && raw === raw.toUpperCase() && /\p{L}/u.test(raw)) return raw;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function formatLocationToken(raw: string): string {
  const lower = raw.toLowerCase();
  if (ALMIRAH_SPELLINGS.has(lower)) return "almirah";
  if (/\d/.test(raw)) return raw.toUpperCase();
  if (ACRONYMS.has(lower)) return lower.toUpperCase();
  if (raw.length >= 2 && raw === raw.toUpperCase() && /\p{L}/u.test(raw)) return raw;
  return lower;
}

const LOCATION_MODIFIERS = new Set([
  "steel",
  "lohe",
  "lakdi",
  "wooden",
  "plastic",
  "godrej",
  "bada",
  "badi",
  "bade",
  "chhota",
  "chhoti",
  "chhote",
  "chota",
  "choti",
  "purana",
  "purani",
  "naya",
  "nayi",
  "top",
  "bottom",
  "middle",
  "upper",
  "lower",
  "red",
  "laal",
  "lal",
  "blue",
  "neela",
  "neeli",
  "green",
  "hara",
  "hari",
  "yellow",
  "peela",
  "peeli",
  "black",
  "kaala",
  "kaali",
  "white",
  "safed",
  "brown",
  "bhura",
  "pink",
  "orange",
  "grey",
  "kitchen",
  "bedroom",
  "pooja",
  "puja",
  "pehla",
  "pehli",
  "doosra",
  "doosri",
  "dusra",
  "dusri",
  "teesra",
  "teesri",
  "first",
  "second",
  "third",
]);

const LOCATION_DESCRIPTORS = new Set([
  ...LOCATION_MODIFIERS,
  "loha",
  "lohe",
  "lohey",
  "iron",
  "metal",
  "study",
  "drawing",
  "guest",
  "bade",
  "chhote",
  "chote",
  "purane",
  "naye",
  "nayi",
  "upar",
  "neeche",
  "niche",
  "pehle",
  "doosre",
  "dusre",
  "teesre",
  "kala",
  "kale",
  "kali",
  "safed",
]);

function walkBackModifiers(toks: Tok[], nounIdx: number): number {
  let start = nounIdx;
  while (start > 1) {
    const prev = toks[start - 1]?.lower ?? "";
    const prev2 = toks[start - 2]?.lower ?? "";
    if ((ADJ_SUFFIX.has(prev) || GENITIVE.has(prev)) && start - 2 >= 1 && LOCATION_DESCRIPTORS.has(prev2)) {
      start -= 2;
      continue;
    }
    if (LOCATION_DESCRIPTORS.has(prev) || ENGLISH_POSITIONAL.has(prev)) {
      start -= 1;
      continue;
    }
    if (prev === "the" && start - 2 >= 1 && ENGLISH_POSITIONAL.has(prev2)) {
      start -= 2;
      continue;
    }
    break;
  }
  return start;
}

const MATERIAL_DESCRIPTORS = new Set(["steel", "loha", "lohe", "lohey", "iron", "metal", "lakdi", "wooden", "plastic", "godrej"]);

const PARTICIPLES = new Set([
  "lipte",
  "lipta",
  "lipti",
  "lapete",
  "lapeta",
  "lapeti",
  "bandhe",
  "bandha",
  "bandhi",
  "pade",
  "pada",
  "padi",
  "rakhe",
  "rakha",
  "rakhi",
  "dabe",
  "daba",
  "dabi",
  "chhupa",
  "chhupe",
  "chhupi",
  "sambhal",
  "sambhale",
]);
const PARTICIPLE_AUX = new Set(["hue", "hua", "hui", "huye", "huwe", "huwa", "kar", "ke"]);
const ENGLISH_SEPARATORS = new Set(["of", "in", "inside", "into", "on", "at", "within"]);
const ENGLISH_POSITIONAL = new Set(["under", "behind", "above", "below", "beside", "near", "underneath"]);
const HINDI_POSTPOSITIONS = new Set(["mein", "me", "main", "pe", "par", "ke", "ki", "ka", "andar"]);

function stripParticiples(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t) continue;
    const next = toks[i + 1];
    if (PARTICIPLES.has(t.lower) && (next === undefined || PARTICIPLE_AUX.has(next.lower) || FILLERS.has(next.lower))) {
      if (next && PARTICIPLE_AUX.has(next.lower)) i += 1;
      continue;
    }
    if (PARTICIPLE_AUX.has(t.lower) && t.lower.startsWith("hu")) continue;
    out.push(t);
  }
  return out;
}

const ALMIRAH_SPELLINGS = new Set(["almari", "alamari", "almaari", "alamaari", "almira", "almirah"]);

function findLocationStart(toks: Tok[]): number {
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t) continue;
    let found = false;
    if (isStrongLocationNoun(t.lower)) {
      found = true;
    } else if (WEAK_SET.has(t.lower)) {
      const next = toks[i + 1];
      found = next === undefined || GENITIVE.has(next.lower) || SEGMENT_BREAKS.has(next.lower) || FILLERS.has(next.lower);
    }
    if (found) return walkBackModifiers(toks, i);
  }
  return -1;
}

function buildLocationSegments(rawToks: Tok[]): string[] {
  const toks = stripParticiples(rawToks);
  const englishMode =
    toks.some((t) => ENGLISH_SEPARATORS.has(t.lower)) && !toks.some((t) => HINDI_POSTPOSITIONS.has(t.lower));
  const segments: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.length > 0) segments.push(cur.join(" "));
    cur = [];
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t) continue;
    const next = toks[i + 1];
    const afterNext = toks[i + 2];
    if (GENITIVE.has(t.lower)) {
      if (next && cur.length > 0 && cur.every((w) => MATERIAL_DESCRIPTORS.has(w)) && isLocationNoun(next.lower)) {
        continue;
      }
      if (next && POSITIONAL.has(next.lower) && !(afterNext && ADJ_SUFFIX.has(afterNext.lower)) && cur.length > 0) {
        cur.push(t.lower, next.lower);
        flush();
        i += 1;
        continue;
      }
      flush();
      continue;
    }
    if (POSITIONAL.has(t.lower)) {
      if (next && ADJ_SUFFIX.has(next.lower)) {
        cur.push(t.lower);
        continue;
      }
      if (cur.length > 0) {
        cur.push(t.lower);
        flush();
      }
      continue;
    }
    if (ENGLISH_POSITIONAL.has(t.lower)) {
      flush();
      cur.push(t.lower);
      continue;
    }
    if (SEGMENT_BREAKS.has(t.lower) || (englishMode && ENGLISH_SEPARATORS.has(t.lower))) {
      flush();
      continue;
    }
    if (FILLERS.has(t.lower) || CORRECTION_NEGATORS.has(t.lower)) continue;
    cur.push(formatLocationToken(t.raw));
  }
  flush();
  return englishMode ? segments.reverse() : segments;
}

function stripEdges(toks: Tok[], leading: ReadonlySet<string>, trailing: ReadonlySet<string>): Tok[] {
  let start = 0;
  let end = toks.length;
  while (start < end && leading.has(toks[start]?.lower ?? "")) start++;
  while (end > start && trailing.has(toks[end - 1]?.lower ?? "")) end--;
  return toks.slice(start, end);
}

const NAME_TRAILING = new Set([...FILLERS, ...GENITIVE, ...SEGMENT_BREAKS, ...CORRECTION_NEGATORS]);

function extractOwner(toks: Tok[]): { owner: string | null; rest: Tok[] } {
  let rest = stripEdges(toks, LEADING_NAME_FILLERS, new Set());
  let owner: string | null = null;
  const first = rest[0];
  const second = rest[1];
  if (first && second && GENITIVE.has(second.lower)) {
    const rel = RELATIONS[canonicalToken(first.lower)] ?? RELATIONS[first.lower];
    if (rel !== undefined) {
      owner = rel;
      rest = rest.slice(2);
    }
  } else if (first && rest.length > 1) {
    const rel = RELATIONS[canonicalToken(first.lower)];
    if (rel !== undefined) {
      owner = rel;
      rest = rest.slice(1);
    }
  }
  rest = stripEdges(rest, LEADING_NAME_FILLERS, NAME_TRAILING);
  return { owner, rest };
}

type KeywordWeights = Record<Category, string[]>;

const CATEGORY_KEYWORDS: KeywordWeights = {
  "Tax & Banking": [
    "tax",
    "15h",
    "15g",
    "itr",
    "tds",
    "form 16",
    "pan",
    "bank",
    "passbook",
    "fd",
    "fixed deposit",
    "cheque",
    "chequebook",
    "cheque book",
    "sbi",
    "hdfc",
    "icici",
    "pnb",
    "demat",
    "mutual fund",
    "ppf",
    "pension slip",
    "income tax",
    "khata",
    "nsc",
    "kvp",
  ],
  Insurance: [
    "lic",
    "policy",
    "bima",
    "beema",
    "insurance",
    "mediclaim",
    "health card",
    "ayushman",
    "premium",
    "health insurance",
  ],
  "Identity & Welfare": [
    "aadhaar",
    "aadhar",
    "adhar",
    "voter",
    "ration",
    "rashan",
    "passport",
    "udid",
    "disability",
    "divyang",
    "viklang",
    "pension card",
    "senior citizen card",
    "driving",
    "licence",
    "license",
    "birth certificate",
    "caste certificate",
    "pan card",
    "ppo",
  ],
  "Property & Bills": [
    "bill",
    "bijli",
    "electricity",
    "bses",
    "gas",
    "water",
    "pani",
    "paani",
    "property",
    "registry",
    "rent",
    "lease",
    "house tax",
    "maintenance",
    "phone bill",
    "mobile bill",
    "light bill",
    "makaan",
    "ghar",
  ],
};

const CATEGORY_ORDER: Category[] = ["Tax & Banking", "Insurance", "Identity & Welfare", "Property & Bills"];

function scoreCategories(text: string): Record<Category, number> {
  const norm = ` ${normalizeText(text)} `;
  const scores: Record<Category, number> = {
    "Tax & Banking": 0,
    Insurance: 0,
    "Identity & Welfare": 0,
    "Property & Bills": 0,
  };
  for (const cat of CATEGORY_ORDER) {
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (norm.includes(` ${kw} `)) scores[cat] += kw.split(" ").length;
    }
  }
  return scores;
}

export function categorize(name: string, fullText = ""): Category {
  for (const source of [name, fullText]) {
    const scores = scoreCategories(source);
    let best: Category | null = null;
    let bestScore = 0;
    let tie = false;
    for (const cat of CATEGORY_ORDER) {
      const s = scores[cat];
      if (s > bestScore) {
        best = cat;
        bestScore = s;
        tie = false;
      } else if (s === bestScore && s > 0) {
        tie = true;
      }
    }
    if (best !== null && bestScore > 0) return tie ? "Identity & Welfare" : best;
  }
  return "Identity & Welfare";
}

interface AliasRule {
  test: (norm: string) => boolean;
  purpose: string;
  aliases: string[];
}

function has(norm: string, ...words: string[]): boolean {
  return words.some((w) => norm.includes(` ${w} `));
}

const ALIAS_RULES: AliasRule[] = [
  {
    test: (n) => has(n, "15h", "15g", "tds"),
    purpose: "tax",
    aliases: ["tax ke kagaz", "TDS form", "senior citizen tax exemption", "pension tax paper", "bank ka tax form"],
  },
  {
    test: (n) => has(n, "itr", "income tax", "form 16"),
    purpose: "tax",
    aliases: ["tax ke kagaz", "income tax return", "ITR ke kagaz", "tax return file", "salary tax form"],
  },
  {
    test: (n) => has(n, "lic"),
    purpose: "bima",
    aliases: ["bima ke kagaz", "insurance policy", "LIC ke kagaz", "premium wali policy", "jeevan bima"],
  },
  {
    test: (n) => has(n, "mediclaim", "ayushman", "health insurance", "health card"),
    purpose: "ilaaj",
    aliases: ["health insurance", "mediclaim card", "ilaaj wala card", "hospital card", "bima ke kagaz"],
  },
  {
    test: (n) => has(n, "policy", "bima", "beema", "insurance", "premium"),
    purpose: "bima",
    aliases: ["bima ke kagaz", "insurance policy", "policy ke kagaz", "premium wali policy"],
  },
  {
    test: (n) => has(n, "ration", "rashan"),
    purpose: "ration",
    aliases: ["ration ka card", "rashan card", "rashan ke kagaz", "sarkari card"],
  },
  {
    test: (n) => has(n, "aadhaar", "aadhar", "adhar"),
    purpose: "aadhar",
    aliases: ["aadhar card", "aadhaar card", "pehchaan patra", "UIDAI card", "sarkari pehchaan card"],
  },
  {
    test: (n) => has(n, "pan"),
    purpose: "pan",
    aliases: ["PAN card", "income tax card", "pan ka card", "tax wala card"],
  },
  {
    test: (n) => has(n, "voter"),
    purpose: "voter",
    aliases: ["voter card", "chunav card", "vote dalne wala card", "voter ID"],
  },
  {
    test: (n) => has(n, "passport"),
    purpose: "passport",
    aliases: ["passport ke kagaz", "videsh wala kagaz", "passport book", "travel ke kagaz"],
  },
  {
    test: (n) => has(n, "udid", "disability", "divyang", "viklang"),
    purpose: "divyang",
    aliases: ["divyang card", "disability certificate", "UDID card", "viklang praman patra", "sarkari pehchaan card"],
  },
  {
    test: (n) => has(n, "pension", "ppo"),
    purpose: "pension",
    aliases: ["pension ke kagaz", "pension card", "PPO kagaz", "pension wala card"],
  },
  {
    test: (n) => has(n, "driving", "licence", "license", "dl"),
    purpose: "gaadi",
    aliases: ["driving licence", "DL card", "gaadi ka licence", "license card"],
  },
  {
    test: (n) => has(n, "fd", "fixed deposit"),
    purpose: "bank",
    aliases: ["FD ke kagaz", "fixed deposit receipt", "bank FD", "bank ke kagaz"],
  },
  {
    test: (n) => has(n, "passbook", "bank", "cheque", "chequebook", "khata"),
    purpose: "bank",
    aliases: ["bank ki passbook", "bank ke kagaz", "khata book", "bank wali diary"],
  },
  {
    test: (n) => has(n, "bijli", "electricity", "bses", "light", "current"),
    purpose: "bijli",
    aliases: ["bijli ka bill", "light bill", "current ka bill", "meter ka bill"],
  },
  {
    test: (n) => has(n, "gas", "lpg", "cylinder"),
    purpose: "gas",
    aliases: ["gas ka bill", "cylinder ki parchi", "gas connection ke kagaz", "LPG ke kagaz"],
  },
  {
    test: (n) => has(n, "water", "pani", "paani", "jal"),
    purpose: "paani",
    aliases: ["paani ka bill", "water bill", "jal board ka bill", "pani ke kagaz"],
  },
  {
    test: (n) => has(n, "phone", "mobile", "landline", "broadband"),
    purpose: "phone",
    aliases: ["phone ka bill", "mobile bill", "phone ke kagaz", "internet ka bill"],
  },
  {
    test: (n) => has(n, "property", "registry", "makaan", "ghar", "house tax"),
    purpose: "ghar",
    aliases: ["ghar ke kagaz", "registry ke kagaz", "property papers", "makaan ke kagaz"],
  },
  {
    test: (n) => has(n, "rent", "lease", "kiraya", "kiraye"),
    purpose: "kiraye",
    aliases: ["kiraye ke kagaz", "rent agreement", "kirayanama", "ghar ke kagaz"],
  },
  {
    test: (n) => has(n, "bill"),
    purpose: "bill",
    aliases: ["bill ke kagaz", "bill wali file", "bhugtan ki parchi", "bill ki parchi"],
  },
  {
    test: (n) => has(n, "tax"),
    purpose: "tax",
    aliases: ["tax ke kagaz", "income tax ke kagaz", "tax wali file", "bank ka tax form"],
  },
];

const CATEGORY_ALIASES: Record<Category, string[]> = {
  "Tax & Banking": ["bank ke kagaz", "tax ke kagaz", "paise wale kagaz"],
  Insurance: ["bima ke kagaz", "insurance ke kagaz", "policy wale kagaz"],
  "Identity & Welfare": ["sarkari kagaz", "pehchaan ke kagaz", "zaroori card"],
  "Property & Bills": ["ghar ke kagaz", "bill ke kagaz", "ghar ka hisaab"],
};

const CATEGORY_PURPOSE: Record<Category, string> = {
  "Tax & Banking": "bank",
  Insurance: "bima",
  "Identity & Welfare": "sarkari",
  "Property & Bills": "ghar",
};

function dedupeAliases(list: readonly string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const a = raw.replace(/\s+/g, " ").trim().slice(0, 80).trim();
    if (!a) continue;
    const key = a.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
    if (out.length >= max) break;
  }
  return out;
}

export function buildAliases(params: {
  name: string;
  category: Category;
  owner?: string | null;
  text?: string;
  existing?: readonly string[];
}): string[] {
  const nameNorm = ` ${normalizeText(params.name)} `;
  const fullNorm = ` ${normalizeText(`${params.name} ${params.text ?? ""}`)} `;
  const matched = ALIAS_RULES.filter((r) => r.test(nameNorm));
  const rules = matched.length > 0 ? matched : ALIAS_RULES.filter((r) => r.test(fullNorm)).slice(0, 1);
  const firstNameWord = normalizeText(params.name).split(" ")[0] ?? "";
  const purpose = rules[0]?.purpose ?? (firstNameWord || CATEGORY_PURPOSE[params.category]);
  const candidates: string[] = [...(params.existing ?? [])];
  if (params.owner) {
    candidates.push(`${params.owner} ke ${purpose} ke kagaz`);
  }
  candidates.push(params.name.toLowerCase());
  for (const r of rules) candidates.push(...r.aliases);
  candidates.push(...CATEGORY_ALIASES[params.category]);
  if (params.owner) candidates.push(`${params.owner} ke kagaz`);
  candidates.push(`${params.name.toLowerCase()} ke kagaz`, "zaroori kagaz");
  return dedupeAliases(candidates, MAX_ALIASES);
}

export function keywordAliases(name: string, text = ""): string[] {
  const nameNorm = ` ${normalizeText(name)} `;
  const fullNorm = ` ${normalizeText(`${name} ${text}`)} `;
  const matched = ALIAS_RULES.filter((r) => r.test(nameNorm));
  const rules = matched.length > 0 ? matched : ALIAS_RULES.filter((r) => r.test(fullNorm)).slice(0, 1);
  return rules.flatMap((r) => r.aliases);
}

export function topUpAliases(aliases: readonly string[], extra: readonly string[]): string[] {
  const base = dedupeAliases(aliases, MAX_ALIASES);
  if (base.length >= MIN_ALIASES) return base;
  return dedupeAliases([...base, ...extra], MAX_ALIASES);
}

function titleName(toks: Tok[]): string {
  return toks
    .map((t) => formatNameToken(t.raw))
    .join(" ")
    .slice(0, 120)
    .trim();
}

export function parseLog(text: string, now: Date): ParsedLog {
  const expiry = extractExpiry(text, now);
  const withoutDate = expiry ? `${text.slice(0, expiry.start)} ${text.slice(expiry.end)}` : text;
  const corrected = resolveSelfCorrections(withoutDate);
  const toks = toToks(corrected);

  let nameToks: Tok[] = [];
  let locToks: Tok[] = [];
  const start = findLocationStart(toks);
  if (start > 0) {
    nameToks = toks.slice(0, start);
    locToks = toks.slice(start);
  } else if (start === 0) {
    let breakIdx = -1;
    for (let i = toks.length - 1; i >= 0; i--) {
      const t = toks[i];
      if (t && SEGMENT_BREAKS.has(t.lower)) {
        const tail = toks.slice(i + 1).filter((x) => !FILLERS.has(x.lower));
        if (tail.length > 0 && !tail.some((x) => isLocationNoun(x.lower))) {
          breakIdx = i;
          break;
        }
      }
    }
    if (breakIdx > 0) {
      locToks = toks.slice(0, breakIdx);
      nameToks = toks.slice(breakIdx + 1);
    } else {
      locToks = toks;
    }
  } else {
    const breakIdx = toks.findIndex((t) => SEGMENT_BREAKS.has(t.lower) || GENITIVE.has(t.lower));
    if (breakIdx > 0) {
      nameToks = toks.slice(0, breakIdx);
      locToks = toks.slice(breakIdx + 1);
    } else {
      nameToks = toks;
    }
  }

  const { owner, rest } = extractOwner(nameToks);
  let canonical = titleName(rest);
  if (!canonical) canonical = owner ? `${owner} ka kagaz` : "Kagaz";

  let location = normalizeLocation(buildLocationSegments(locToks).join(" > ")).slice(0, 200).trim();
  if (!location) location = NO_LOCATION_PLACEHOLDER;

  const category = categorize(canonical, text);
  const aliases = buildAliases({ name: canonical, category, owner, text });
  return {
    canonical_name: canonical,
    category,
    physical_location: location,
    expiry_or_renewal: expiry?.iso ?? null,
    hinglish_aliases: aliases,
    owner,
  };
}

function fieldTokens(field: string): string[] {
  return [...new Set(contentTokens(field))];
}

function tokenMatches(q: string, fieldToks: readonly string[]): boolean {
  if (fieldToks.includes(q)) return true;
  if (q.length < 3) return false;
  return fieldToks.some((f) => f.length >= 3 && trigramSimilarity(q, f) >= 0.6);
}

interface FieldScore {
  score: number;
  tokenScore: number;
}

function scoreField(qTokens: readonly string[], qJoined: Set<string>, field: string): FieldScore {
  const fToks = fieldTokens(field);
  if (fToks.length === 0 || qTokens.length === 0) return { score: 0, tokenScore: 0 };
  let matched = 0;
  for (const q of qTokens) if (tokenMatches(q, fToks)) matched++;
  const tokenScore = matched / qTokens.length;
  const ngram = jaccard(qJoined, charNgrams(fToks.join(" ")));
  return { score: 0.75 * tokenScore + 0.25 * ngram, tokenScore };
}

export const MATCH_THRESHOLD = 0.3;

interface DocScore {
  doc: DocumentRecord;
  score: number;
  bestIsCanonical: boolean;
  aliases: string[];
}

export function matchQuery(text: string, docs: readonly DocumentRecord[]): FallbackMatchResult {
  const qTokens = [...new Set(contentTokens(text))];
  if (qTokens.length === 0 || docs.length === 0) {
    return { matched_ids: [], match_type: "none", matched_aliases: {} };
  }
  const qJoined = charNgrams(qTokens.join(" "));
  const scored: DocScore[] = docs.map((doc) => {
    const nameScore = scoreField(qTokens, qJoined, doc.canonical_name);
    const aliasScores = doc.hinglish_aliases.map((a) => ({ alias: a, ...scoreField(qTokens, qJoined, a) }));
    const bestAlias = aliasScores.reduce((m, a) => Math.max(m, a.score), 0);
    const best = Math.max(nameScore.score, bestAlias);
    const bestIsCanonical = nameScore.score >= bestAlias && nameScore.tokenScore > 0;
    const aliases = aliasScores
      .filter((a) => a.tokenScore > 0 && a.score >= best - 0.05)
      .sort((a, b) => b.score - a.score)
      .map((a) => a.alias);
    return { doc, score: best, bestIsCanonical, aliases };
  });
  const top = scored.reduce((m, s) => Math.max(m, s.score), 0);
  if (top < MATCH_THRESHOLD) return { matched_ids: [], match_type: "none", matched_aliases: {} };
  const candidates = scored
    .filter((s) => s.score >= MATCH_THRESHOLD && s.score >= 0.8 * top)
    .sort((a, b) => b.score - a.score);
  const matched_aliases: Record<string, string[]> = {};
  for (const c of candidates) matched_aliases[c.doc.id] = c.aliases;
  const matched_ids = candidates.map((c) => c.doc.id);
  if (candidates.length >= 2) return { matched_ids, match_type: "ambiguous", matched_aliases };
  const only = candidates[0];
  if (!only) return { matched_ids: [], match_type: "none", matched_aliases: {} };
  const nameToks = fieldTokens(only.doc.canonical_name);
  const allNameTokensPresent = nameToks.length > 0 && nameToks.every((t) => tokenMatches(t, qTokens));
  const match_type: FallbackMatchType = only.bestIsCanonical && allNameTokensPresent ? "exact" : "semantic_alias";
  return { matched_ids, match_type, matched_aliases };
}
