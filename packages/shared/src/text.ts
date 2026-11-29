const VARIANT_MAP: Record<string, string> = {
  kaagaz: "kagaz",
  kagaj: "kagaz",
  kaagaj: "kagaz",
  kagzat: "kagaz",
  kaagzaat: "kagaz",
  kagzaat: "kagaz",
  kagaaz: "kagaz",
  papers: "kagaz",
  paper: "kagaz",
  documents: "kagaz",
  document: "kagaz",
  dastavez: "kagaz",
  dastavej: "kagaz",
  kahaan: "kahan",
  kaha: "kahan",
  kahan: "kahan",
  kidhar: "kahan",
  almari: "almirah",
  almaari: "almirah",
  alamari: "almirah",
  alamaari: "almirah",
  almira: "almirah",
  almirah: "almirah",
  cupboard: "almirah",
  wardrobe: "almirah",
  mummy: "mummy",
  mumma: "mummy",
  mammi: "mummy",
  mammy: "mummy",
  mom: "mummy",
  maa: "mummy",
  mata: "mummy",
  mataji: "mummy",
  papa: "papa",
  pappa: "papa",
  dad: "papa",
  daddy: "papa",
  pitaji: "papa",
  bauji: "papa",
  babuji: "papa",
  bijli: "bijli",
  bijlee: "bijli",
  electricity: "bijli",
  light: "bijli",
  bima: "bima",
  beema: "bima",
  insurance: "bima",
  taxes: "tax",
  tax: "tax",
  tds: "tax",
  itr: "tax",
  folder: "folder",
  file: "folder",
  faail: "folder",
  pension: "pension",
  penshun: "pension",
  sarkari: "sarkari",
  government: "sarkari",
  govt: "sarkari",
  divyang: "disability",
  viklang: "disability",
  handicap: "disability",
  disability: "disability",
  udid: "disability",
};

export const QUERY_STOPWORDS = new Set([
  "ke",
  "ki",
  "ka",
  "ko",
  "se",
  "hai",
  "hain",
  "he",
  "h",
  "kahan",
  "mera",
  "meri",
  "mere",
  "hamara",
  "hamari",
  "hamare",
  "wala",
  "wali",
  "wale",
  "vala",
  "vali",
  "vale",
  "kagaz",
  "rakha",
  "rakhi",
  "rakhe",
  "mein",
  "me",
  "main",
  "pe",
  "par",
  "batao",
  "bataiye",
  "bataye",
  "dhundo",
  "dhoondo",
  "dhoondho",
  "dhundho",
  "chahiye",
  "the",
  "a",
  "an",
  "of",
  "is",
  "are",
  "where",
  "my",
  "please",
  "plz",
  "kripya",
  "zara",
  "jara",
  "kya",
  "koi",
  "sab",
  "saare",
  "sare",
  "aur",
  "ya",
  "to",
  "toh",
  "ji",
  "gaya",
  "gayi",
  "gaye",
  "tha",
  "thi",
  "the",
  "kar",
  "do",
  "dijiye",
  "hua",
  "huye",
  "hue",
]);

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalToken(token: string): string {
  const direct = VARIANT_MAP[token];
  if (direct) return direct;
  if (token.length > 4 && token.endsWith("s")) {
    const singular = token.slice(0, -1);
    const mapped = VARIANT_MAP[singular];
    if (mapped) return mapped;
  }
  return token;
}

export function tokenize(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  return norm.split(" ").map(canonicalToken);
}

export function contentTokens(input: string): string[] {
  return tokenize(input).filter((t) => !QUERY_STOPWORDS.has(t));
}

export function charNgrams(input: string, n = 3): Set<string> {
  const s = ` ${normalizeText(input)} `;
  const grams = new Set<string>();
  if (s.trim().length === 0) return grams;
  for (let i = 0; i + n <= s.length; i++) {
    grams.add(s.slice(i, i + n));
  }
  return grams;
}

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
