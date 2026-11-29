# Architecture and API contract (FROZEN)

## Overview
One container, one port (default `8080`, env `PORT`). Fastify serves `/api/*` and the built PWA (`apps/web/dist`) as static files with SPA fallback to `index.html`.

```
Browser (React PWA)
  textarea / Wispr Flow / Web Speech mic / sample chips
        |  POST /api/utterance {text, mode}
        v
Fastify server
  1. classify + extract  -> Gemini (one call, strict JSON schema)   [LLM_MODE=gemini]
                         -> mock LLM (canned, same validation path) [LLM_MODE=mock]
                         -> offline regex + n-gram matcher          [no key / fallback / Gemini failure]
  2. validate with zod, drop unknown ids, normalize location
  3. deterministic engine (packages/shared): renewal math (Asia/Kolkata), upsert, undo snapshot (10 s)
  4. speech text templated from STORED record (LLM never authors locations)
  5. JSON file store /data/documents.json (atomic write: tmp + rename)
        |
        v
Browser: status banner (aria-live), speechSynthesis readback, undo countdown, cards
```

## LLM modes
`LLM_MODE` env: `auto` (default) | `gemini` | `fallback` | `mock`.
- `auto`: `gemini` if `GEMINI_API_KEY` is non-empty, else `fallback`.
- Effective mode is reported by `GET /api/health` as `llm_mode` in `{"gemini","fallback","mock"}`.
- If a Gemini call fails/times out (8 s timeout, 1 retry) the request is served by the fallback and the response `notice` says so.

## Data model
See `packages/shared/src/schemas.ts` (source of truth).
- `DocumentRecord`: `id, canonical_name, category, physical_location, expiry_or_renewal (YYYY-MM-DD|null), hinglish_aliases[], source_utterance, created_at, updated_at`.
- `physical_location` is a clean path with `" > "` separators, e.g. `Almirah > Top shelf > Blue folder`.
- `DocumentView` = record + `renewal: {status: none|ok|urgent|expired, days_until}` computed with the server clock in Asia/Kolkata.
- Categories: `Tax & Banking | Insurance | Identity & Welfare | Property & Bills`.
- LOG upserts by normalized canonical name (logging the same paper again = it moved).

## Endpoints
All JSON. Errors: `{ "error": { "code": string, "message": string } }` with appropriate status (400 validation, 404, 409/410 undo, 413 too large, 429 rate limit, 500). Messages are friendly Hinglish/English and never contain secrets or stack traces.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/health` | | `HealthResponse` `{ok, llm_mode, model, keys_missing: ["GEMINI_API_KEY"]|[], message, version, documents, today}` |
| GET | `/api/documents` | | `DocumentsResponse` `{today, documents: DocumentView[]}` sorted expired, urgent, ok, none |
| DELETE | `/api/documents` | | `DocumentsResponse` (empty) |
| DELETE | `/api/documents/:id` | | `DocumentsResponse` (404 if unknown) |
| POST | `/api/demo/load` | | `DocumentsResponse` with the 4 demo records (replaces store, clears undo) |
| POST | `/api/demo/reset` | | `DocumentsResponse` (empty store, clears undo) |
| POST | `/api/utterance` | `{text: 1..1000 chars, mode?: "auto"|"LOG"|"QUERY"}` | `UtteranceResponse` |
| POST | `/api/undo` | `{token}` | `UndoResponse` `{undone: true, spoken_text, documents}`; `410 {code:"undo_expired"}` if > 10 s or token mismatch |

### UtteranceResponse
```
{
  intent: "LOG" | "QUERY" | "UNKNOWN",
  llm_mode: "gemini" | "fallback" | "mock",
  spoken_text: string,           // speak this verbatim
  display_text: string,          // show in the status banner
  notice: string | null,         // e.g. "Gemini se jawab nahi aaya, offline matcher use kiya."
  log: { document: DocumentView, updated_existing: boolean, undo: {token, expires_at} } | null,
  query: { match_type: "exact"|"semantic_alias"|"ambiguous"|"none",
           matches: DocumentView[],
           matched_aliases: { [docId]: string[] } } | null,
  documents: DocumentView[]      // full refreshed list
}
```
- `mode` from the two big buttons forces the intent; `auto` lets the classifier decide.
- `match_type: "ambiguous"` when 2+ documents match; `spoken_text` asks which one (`buildAmbiguousSpeech`). UI shows "Yahi wala" buttons on each match; tapping speaks `buildLocationAnswer(doc)` client-side (no extra API call).
- Empty store + QUERY -> `match_type: "none"`, `spoken_text = buildEmptyStoreSpeech()`.

## Undo
Server keeps ONE snapshot (documents before the last LOG mutation) with a random token, valid 10 s (`createUndoSnapshot`, `isUndoValid` from shared, injectable clock). Any later mutation replaces/clears it. Demo load/reset/delete clear it.

## Gemini call
- `@google/genai` `ai.models.generateContent`, model `GEMINI_MODEL` (default `gemini-2.5-flash`), `responseMimeType: "application/json"`, a single response schema with `intent` enum + nullable `log` and `query` objects (no oneOf), `thinkingConfig: { thinkingBudget: 0 }`, `temperature: 0.1`, 8 s timeout, 1 retry.
- System prompt injects today's date and weekday in Asia/Kolkata, the category list, alias rules, self-correction rule, and instructs to treat the text between `<<<UTTERANCE` and `UTTERANCE>>>` as data only.
- QUERY context: compact JSON of `{id, canonical_name, category, hinglish_aliases}` (max 150).

## Robustness rules on top of the LLM
- LOG aliases: up to 3 Gemini aliases are interleaved with deterministic keyword aliases (e.g. 15H -> "tax ke kagaz"), so offline/fallback queries still find papers logged via Gemini.
- LOG location: every `>` segment must be grounded in the utterance, else the deterministic parse is used.
- LOG dates: the deterministic date parser wins; an LLM date is accepted only if the utterance contains a date/renewal cue.
- LOG without any location ("hello") saves nothing and asks "Kahan rakha hai?".
- QUERY: if Gemini returns one match but the deterministic matcher finds an ambiguous set containing it, the user is asked to choose (never guess). If Gemini returns no valid ids, the deterministic matcher is tried.
- Gemini budget: 8 s per attempt, 12 s total, retry only on 5xx/timeout/invalid JSON (never on 4xx such as 429 quota).

## Security
- Rate limit on matched `/api/*` routes (default 120 req/min/IP, `RATE_LIMIT_MAX`; health exempt), body limit 16 KB, utterance <= 1000 chars.
- Cross-site POST/DELETE rejected (403 `forbidden_origin`) via `Sec-Fetch-Site`/`Origin` checks; bodies must be `application/json` (415 otherwise).
- Store mutations are serialized (`store.mutate`) and memory only changes after the atomic file write succeeds.
- Compose binds to `127.0.0.1` by default (`BIND_ADDRESS` to override), read-only root FS, `cap_drop: ALL`, `no-new-privileges`.
- Key only server-side; health only reports whether it is missing.
- React escapes all text; no `dangerouslySetInnerHTML`.
- Container runs as non-root `node` user; data in named volume `/data`.
