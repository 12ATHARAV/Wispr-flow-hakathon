import { randomUUID } from "node:crypto";
import {
  DocumentRecordSchema,
  LlmResultSchema,
  MAX_ALIASES,
  MAX_DOCUMENTS,
  MAX_DOCUMENTS_IN_PROMPT,
  buildAmbiguousSpeech,
  buildEmptyStoreSpeech,
  buildLocationAnswer,
  buildLogSpeech,
  buildNotFoundSpeech,
  buildUnknownSpeech,
  canonicalToken,
  charNgrams,
  jaccard,
  locationSegments,
  normalizeLocation,
  normalizeNameKey,
  normalizeText,
  toDocumentView,
  upsertDocument,
} from "@kaagaz/shared";
import type {
  DocumentRecord,
  DocumentView,
  InputMode,
  Intent,
  LlmLogFields,
  LlmMode,
  LlmQueryFields,
  LlmResult,
  MatchType,
} from "@kaagaz/shared";
import {
  LOCATION_NOUNS,
  NO_LOCATION_PLACEHOLDER,
  buildAliases,
  classifyIntent,
  extractExpiry,
  matchQuery,
  parseLog,
  topUpAliases,
  keywordAliases,
} from "./fallbackMatcher";
import { LlmError, toLlmError } from "./gemini";
import type { LlmClient } from "./gemini";

export const LLM_FAILURE_NOTICE = "Gemini se jawab nahi mila, offline matcher se dhoondha.";

export class PipelineError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PipelineError";
  }
}

export interface PipelineInput {
  text: string;
  mode: InputMode;
  documents: readonly DocumentRecord[];
  now: Date;
  llmMode: LlmMode;
  llm?: LlmClient | undefined;
  idFactory?: () => string;
}

export interface PendingLog {
  record: DocumentRecord;
}

export interface AppliedLog {
  documents: DocumentRecord[];
  document: DocumentRecord;
  updatedExisting: boolean;
  spoken_text: string;
  display_text: string;
}

export interface PipelineQueryOutcome {
  match_type: MatchType;
  matches: DocumentView[];
  matched_aliases: Record<string, string[]>;
}

export interface LlmFailureInfo {
  kind: string;
  status: number | null;
  message: string;
}

export interface PipelineResult {
  intent: Intent;
  notice: string | null;
  spoken_text: string;
  display_text: string;
  log: PendingLog | null;
  query: PipelineQueryOutcome | null;
  llmFailed: boolean;
  llmError: LlmFailureInfo | null;
}

export const MISSING_LOCATION_SPEECH = "Kahan rakha hai, yeh bhi boliye. Jaise: 'Ration card almirah mein rakha hai'.";

const LOCATION_IGNORE = new Set([
  "ke",
  "ki",
  "ka",
  "mein",
  "me",
  "main",
  "pe",
  "par",
  "andar",
  "wala",
  "wali",
  "wale",
  "the",
  "a",
  "an",
  "in",
  "on",
  "of",
  "hai",
  "rakha",
]);

const DATE_HINT_WORDS =
  /\b(kal|parso|parson|agle|agla|agli|next|mahine|mahina|saal|hafte|hafta|week|month|year|tomorrow|tak|till|until|renewal|renew|expiry|expire|expires|valid|validity|due)\b/i;
const MONTH_WORDS =
  /\b(jan|january|janvari|feb|february|farvari|mar|march|apr|april|aprail|may|june?|joon|july?|julai|aug|august|agast|sept?|september|sitambar|oct|october|aktubar|nov|november|navambar|dec|december|disambar)\b/i;
const DATE_PATTERN = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{1,2}-\d{1,2}\b/;

function utteranceTokens(utterance: string): string[] {
  return normalizeText(utterance)
    .split(" ")
    .filter((w) => w.length > 0)
    .map(canonicalToken);
}

function wordGrounded(word: string, uttTokens: readonly string[], uttSet: ReadonlySet<string>): boolean {
  if (uttSet.has(word)) return true;
  if (word.length < 3) return false;
  return uttTokens.some((uw) => uw.length >= 3 && jaccard(charNgrams(word), charNgrams(uw)) >= 0.6);
}

export function locationGroundedInUtterance(location: string, utterance: string): boolean {
  const segments = locationSegments(location);
  if (segments.length === 0) return false;
  const uttTokens = utteranceTokens(utterance);
  const uttSet = new Set(uttTokens);
  return segments.every((segment) => {
    const words = normalizeText(segment)
      .split(" ")
      .filter((w) => w.length > 0 && !LOCATION_IGNORE.has(w))
      .map(canonicalToken);
    return words.some((w) => wordGrounded(w, uttTokens, uttSet));
  });
}

export function resolveExpiry(text: string, llmExpiry: string | null, now: Date): string | null {
  const deterministic = extractExpiry(text, now);
  if (deterministic) return deterministic.iso;
  if (llmExpiry === null) return null;
  const hinted = DATE_HINT_WORDS.test(text) || MONTH_WORDS.test(text) || DATE_PATTERN.test(text);
  return hinted ? llmExpiry : null;
}

export function sanitizeLlmSpokenReply(reply: string | null | undefined): string | null {
  if (!reply) return null;
  const clean = reply.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 200) return null;
  if (clean.includes(">")) return null;
  const words = normalizeText(clean).split(" ");
  if (words.some((w) => LOCATION_NOUNS.has(w) || canonicalToken(w) === "almirah")) return null;
  const lead = clean
    .replace(/[,;:\s-]*\b(kaunsa|kaun sa|konsa|kon sa|kaun si|kaunsi|which)\b[^.!?]*[.!?]*\s*$/i, "")
    .trim()
    .replace(/[,;:\s-]+$/, "");
  if (!lead) return null;
  return /[.!?]$/.test(lead) ? lead : `${lead}.`;
}

function dedupeAliasList(aliases: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of aliases) {
    const a = raw.replace(/\s+/g, " ").trim().slice(0, 80).trim();
    if (!a || seen.has(a.toLowerCase())) continue;
    seen.add(a.toLowerCase());
    out.push(a);
    if (out.length >= MAX_ALIASES) break;
  }
  return out;
}

function baseResult(intent: Intent, spoken: string): PipelineResult {
  return {
    intent,
    notice: null,
    spoken_text: spoken,
    display_text: spoken,
    log: null,
    query: null,
    llmFailed: false,
    llmError: null,
  };
}

function missingLocationOutcome(): PipelineResult {
  return baseResult("UNKNOWN", MISSING_LOCATION_SPEECH);
}

function buildPendingLog(text: string, fields: LlmLogFields, fromLlm: boolean, input: PipelineInput): PipelineResult {
  const fallback = fromLlm ? parseLog(text, input.now) : null;
  let location = normalizeLocation(fields.physical_location);
  if (fallback && (!location || !locationGroundedInUtterance(location, text))) {
    location = fallback.physical_location;
  }
  location = location.slice(0, 200).trim();
  if (!location || location === NO_LOCATION_PLACEHOLDER) return missingLocationOutcome();

  const name = fields.canonical_name.replace(/\s+/g, " ").trim().slice(0, 120);
  const expiry = fromLlm ? resolveExpiry(text, fields.expiry_or_renewal, input.now) : fields.expiry_or_renewal;

  const llmAliases = dedupeAliasList(fields.hinglish_aliases);
  const kwAliases = fromLlm ? keywordAliases(name, text) : [];
  const merged = dedupeAliasList([
    ...llmAliases.slice(0, 3),
    ...kwAliases.slice(0, 3),
    ...llmAliases.slice(3),
    ...kwAliases.slice(3),
  ]);
  const aliases = topUpAliases(merged, [
    ...(fallback?.hinglish_aliases ?? []),
    ...buildAliases({ name, category: fields.category, owner: fallback?.owner ?? null, text }),
  ]);

  const stamp = input.now.toISOString();
  const record = DocumentRecordSchema.parse({
    id: (input.idFactory ?? randomUUID)(),
    canonical_name: name,
    category: fields.category,
    physical_location: location,
    expiry_or_renewal: expiry,
    hinglish_aliases: aliases,
    source_utterance: text,
    created_at: stamp,
    updated_at: stamp,
  });
  return { ...baseResult("LOG", ""), log: { record } };
}

export function applyLog(current: readonly DocumentRecord[], record: DocumentRecord, now: Date): AppliedLog {
  const key = normalizeNameKey(record.canonical_name);
  const existing = current.find((d) => normalizeNameKey(d.canonical_name) === key);
  const incoming: DocumentRecord = existing
    ? { ...record, hinglish_aliases: dedupeAliasList([...existing.hinglish_aliases, ...record.hinglish_aliases]) }
    : record;
  const result = upsertDocument(current, incoming);
  if (!result.updatedExisting && result.documents.length > MAX_DOCUMENTS) {
    throw new PipelineError(409, "store_full", `Zyada se zyada ${MAX_DOCUMENTS} kagaz yaad rakh sakte hain. Purane kagaz hataiye.`);
  }
  const view = toDocumentView(result.document, now);
  const verb = result.updatedExisting ? "Nayi jagah yaad kar li" : "Yaad rakh liya";
  return {
    documents: result.documents,
    document: result.document,
    updatedExisting: result.updatedExisting,
    spoken_text: buildLogSpeech(view, result.updatedExisting),
    display_text: `${verb}: ${view.canonical_name} - ${view.physical_location}`,
  };
}

function queryOutcome(
  matchType: MatchType,
  docs: DocumentRecord[],
  aliasMap: Record<string, string[]>,
  now: Date,
  llmPhrase: string | null,
): PipelineResult {
  const views = docs.map((d) => toDocumentView(d, now));
  let spoken: string;
  let display: string;
  if (matchType === "none" || views.length === 0) {
    spoken = buildNotFoundSpeech();
    display = spoken;
    matchType = "none";
  } else if (matchType === "ambiguous") {
    spoken = buildAmbiguousSpeech(views, llmPhrase);
    display = spoken;
  } else {
    const only = views[0] as DocumentView;
    spoken = buildLocationAnswer(only);
    display = `${only.canonical_name} - ${only.physical_location}`;
  }
  const matched_aliases: Record<string, string[]> = {};
  for (const v of views) matched_aliases[v.id] = aliasMap[v.id] ?? [];
  return {
    ...baseResult("QUERY", spoken),
    display_text: display,
    query: { match_type: matchType, matches: matchType === "none" ? [] : views, matched_aliases },
  };
}

function resolveFallbackDocs(text: string, documents: readonly DocumentRecord[]) {
  const result = matchQuery(text, documents);
  const byId = new Map(documents.map((d) => [d.id, d]));
  const docs = result.matched_ids.map((id) => byId.get(id)).filter((d): d is DocumentRecord => d !== undefined);
  return { result, docs };
}

function fallbackQuery(text: string, input: PipelineInput): PipelineResult {
  const { result, docs } = resolveFallbackDocs(text, input.documents);
  return queryOutcome(result.match_type, docs, result.matched_aliases, input.now, null);
}

function llmQuery(text: string, q: LlmQueryFields, input: PipelineInput): PipelineResult {
  const byId = new Map(input.documents.map((d) => [d.id, d]));
  const seen = new Set<string>();
  const docs: DocumentRecord[] = [];
  for (const id of q.matched_ids) {
    const doc = byId.get(id);
    if (doc && !seen.has(id)) {
      seen.add(id);
      docs.push(doc);
    }
  }
  if (docs.length === 0 || input.documents.length > MAX_DOCUMENTS_IN_PROMPT) {
    const fb = resolveFallbackDocs(text, input.documents);
    if (fb.docs.length > 0) {
      return queryOutcome(fb.result.match_type, fb.docs, fb.result.matched_aliases, input.now, null);
    }
  }
  if (docs.length === 1 && q.match_type !== "exact") {
    const fb = resolveFallbackDocs(text, input.documents);
    if (fb.result.match_type === "ambiguous" && fb.docs.some((d) => seen.has(d.id))) {
      const union = [...docs, ...fb.docs.filter((d) => !seen.has(d.id))];
      return queryOutcome("ambiguous", union, fb.result.matched_aliases, input.now, null);
    }
  }
  const wanted = new Set(q.matched_aliases.map((a) => a.trim().toLowerCase()));
  const fallbackAliases = docs.length > 0 ? matchQuery(text, docs).matched_aliases : {};
  const aliasMap: Record<string, string[]> = {};
  for (const d of docs) {
    const fromLlm = d.hinglish_aliases.filter((a) => wanted.has(a.trim().toLowerCase()));
    aliasMap[d.id] = fromLlm.length > 0 ? fromLlm : (fallbackAliases[d.id] ?? []);
  }
  let matchType: MatchType;
  if (docs.length === 0) matchType = "none";
  else if (docs.length >= 2) matchType = "ambiguous";
  else matchType = q.match_type === "exact" ? "exact" : "semantic_alias";
  const phrase = matchType === "ambiguous" ? sanitizeLlmSpokenReply(q.spoken_reply) : null;
  return queryOutcome(matchType, docs, aliasMap, input.now, phrase);
}

function emptyStoreOutcome(): PipelineResult {
  return {
    ...baseResult("QUERY", buildEmptyStoreSpeech()),
    query: { match_type: "none", matches: [], matched_aliases: {} },
  };
}

async function callLlm(input: PipelineInput): Promise<{ result: LlmResult | null; error: LlmFailureInfo | null }> {
  if (!input.llm) return { result: null, error: null };
  try {
    const raw = await input.llm.classify({
      text: input.text,
      mode: input.mode,
      documents: input.documents,
      now: input.now,
    });
    const parsed = LlmResultSchema.safeParse(raw);
    return parsed.success
      ? { result: parsed.data, error: null }
      : {
          result: null,
          error: { kind: "invalid_output", status: null, message: "LLM output failed schema validation" },
        };
  } catch (err) {
    const e = err instanceof LlmError ? err : toLlmError(err);
    return { result: null, error: { kind: e.kind, status: e.status, message: e.message } };
  }
}

export async function processUtterance(input: PipelineInput): Promise<PipelineResult> {
  const text = input.text.trim();
  const forced: Intent | null = input.mode === "auto" ? null : input.mode;
  const llmCall = await callLlm(input);
  const llmResult = llmCall.result;
  const llmFailed = Boolean(input.llm) && llmResult === null;

  let intent: Intent;
  if (forced) intent = forced;
  else if (llmResult) intent = llmResult.intent;
  else intent = classifyIntent(text);

  let result: PipelineResult;
  if (intent === "LOG") {
    if (llmResult && llmResult.log) {
      result = buildPendingLog(text, llmResult.log, true, input);
    } else {
      result = buildPendingLog(text, parseLog(text, input.now), false, input);
    }
  } else if (intent === "QUERY") {
    if (input.documents.length === 0) result = emptyStoreOutcome();
    else if (llmResult && llmResult.query) result = llmQuery(text, llmResult.query, input);
    else result = fallbackQuery(text, input);
  } else {
    result = baseResult("UNKNOWN", buildUnknownSpeech());
  }

  if (llmFailed) {
    result.notice = LLM_FAILURE_NOTICE;
    result.llmFailed = true;
    result.llmError = llmCall.error;
  }
  return result;
}