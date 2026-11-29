import { randomUUID } from "node:crypto";
import {
  DocumentRecordSchema,
  LlmResultSchema,
  MAX_ALIASES,
  MAX_DOCUMENTS,
  buildAmbiguousSpeech,
  buildEmptyStoreSpeech,
  buildLocationAnswer,
  buildLogSpeech,
  buildNotFoundSpeech,
  buildUnknownSpeech,
  canonicalToken,
  charNgrams,
  jaccard,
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
import { LOCATION_NOUNS, buildAliases, classifyIntent, matchQuery, parseLog, topUpAliases } from "./fallbackMatcher";
import { LlmError } from "./gemini";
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

export interface PipelineLogOutcome {
  document: DocumentRecord;
  updatedExisting: boolean;
  documents: DocumentRecord[];
}

export interface PipelineQueryOutcome {
  match_type: MatchType;
  matches: DocumentView[];
  matched_aliases: Record<string, string[]>;
}

export interface PipelineResult {
  intent: Intent;
  notice: string | null;
  spoken_text: string;
  display_text: string;
  log: PipelineLogOutcome | null;
  query: PipelineQueryOutcome | null;
  llmFailed: boolean;
  llmError: string | null;
}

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
  "upar",
  "neeche",
  "wala",
  "wali",
  "wale",
  "the",
  "a",
  "in",
  "on",
  "of",
  "hai",
  "rakha",
]);

const DATE_HINT_WORDS =
  /\b(kal|parso|parson|agle|agla|agli|next|mahine|mahina|saal|hafte|hafta|week|month|year|tomorrow|tak|till|until|renewal|renew|expiry|expire|expires|valid|validity|due)\b/i;
const DATE_PATTERN =
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}\s*(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|mai|jun|joon|jul|aug|agast|sep|sit|oct|akt|nov|nav|dec|dis)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b/i;

function locationWords(location: string): string[] {
  return normalizeText(location)
    .split(" ")
    .filter((w) => w.length > 0 && !LOCATION_IGNORE.has(w))
    .map(canonicalToken);
}

export function locationGroundedInUtterance(location: string, utterance: string): boolean {
  const locWords = locationWords(location);
  if (locWords.length === 0) return false;
  const uttWords = normalizeText(utterance)
    .split(" ")
    .filter((w) => w.length > 0)
    .map(canonicalToken);
  const uttSet = new Set(uttWords);
  return locWords.some(
    (lw) =>
      uttSet.has(lw) || (lw.length >= 4 && uttWords.some((uw) => uw.length >= 4 && jaccard(charNgrams(lw), charNgrams(uw)) >= 0.5)),
  );
}

function expiryPlausible(utterance: string): boolean {
  return DATE_HINT_WORDS.test(utterance) || DATE_PATTERN.test(utterance);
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

function buildLogOutcome(
  text: string,
  fields: LlmLogFields,
  fromLlm: boolean,
  input: PipelineInput,
): PipelineResult {
  const fallback = fromLlm ? parseLog(text, input.now) : null;
  let location = normalizeLocation(fields.physical_location);
  if (fallback && (!location || !locationGroundedInUtterance(location, text))) {
    location = fallback.physical_location;
  }
  if (!location) location = "Jagah nahi batayi";
  location = location.slice(0, 200).trim();

  const name = fields.canonical_name.replace(/\s+/g, " ").trim().slice(0, 120);
  let expiry = fields.expiry_or_renewal;
  if (fromLlm && expiry !== null && !expiryPlausible(text)) expiry = null;

  const existing = input.documents.find((d) => normalizeNameKey(d.canonical_name) === normalizeNameKey(name));
  let aliases = dedupeAliasList([...(existing?.hinglish_aliases ?? []), ...fields.hinglish_aliases]);
  aliases = topUpAliases(aliases, [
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

  const result = upsertDocument(input.documents, record);
  if (!result.updatedExisting && result.documents.length > MAX_DOCUMENTS) {
    throw new PipelineError(409, "store_full", `Zyada se zyada ${MAX_DOCUMENTS} kagaz yaad rakh sakte hain. Purane kagaz hataiye.`);
  }
  const view = toDocumentView(result.document, input.now);
  const spoken = buildLogSpeech(view, result.updatedExisting);
  const verb = result.updatedExisting ? "Nayi jagah yaad kar li" : "Yaad rakh liya";
  return {
    intent: "LOG",
    notice: null,
    spoken_text: spoken,
    display_text: `${verb}: ${view.canonical_name} - ${view.physical_location}`,
    log: { document: result.document, updatedExisting: result.updatedExisting, documents: result.documents },
    query: null,
    llmFailed: false,
    llmError: null,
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
    intent: "QUERY",
    notice: null,
    spoken_text: spoken,
    display_text: display,
    log: null,
    query: { match_type: matchType, matches: matchType === "none" ? [] : views, matched_aliases },
    llmFailed: false,
    llmError: null,
  };
}

function fallbackQuery(text: string, input: PipelineInput): PipelineResult {
  const result = matchQuery(text, input.documents);
  const byId = new Map(input.documents.map((d) => [d.id, d]));
  const docs = result.matched_ids.map((id) => byId.get(id)).filter((d): d is DocumentRecord => d !== undefined);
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

function unknownOutcome(): PipelineResult {
  const spoken = buildUnknownSpeech();
  return {
    intent: "UNKNOWN",
    notice: null,
    spoken_text: spoken,
    display_text: spoken,
    log: null,
    query: null,
    llmFailed: false,
    llmError: null,
  };
}

function emptyStoreOutcome(): PipelineResult {
  const spoken = buildEmptyStoreSpeech();
  return {
    intent: "QUERY",
    notice: null,
    spoken_text: spoken,
    display_text: spoken,
    log: null,
    query: { match_type: "none", matches: [], matched_aliases: {} },
    llmFailed: false,
    llmError: null,
  };
}

async function callLlm(input: PipelineInput): Promise<{ result: LlmResult | null; error: string | null }> {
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
      : { result: null, error: "LLM output failed schema validation" };
  } catch (err) {
    return { result: null, error: err instanceof LlmError ? err.message : "LLM call failed" };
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
      result = buildLogOutcome(text, llmResult.log, true, input);
    } else {
      const parsed = parseLog(text, input.now);
      result = buildLogOutcome(text, parsed, false, input);
    }
  } else if (intent === "QUERY") {
    if (input.documents.length === 0) result = emptyStoreOutcome();
    else if (llmResult && llmResult.query) result = llmQuery(text, llmResult.query, input);
    else result = fallbackQuery(text, input);
  } else {
    result = unknownOutcome();
  }

  if (llmFailed) {
    result.notice = LLM_FAILURE_NOTICE;
    result.llmFailed = true;
    result.llmError = llmCall.error;
  }
  return result;
}
