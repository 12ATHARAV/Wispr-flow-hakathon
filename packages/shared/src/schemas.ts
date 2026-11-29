import { z } from "zod";
import { CATEGORIES, LLM_MODES, MAX_UTTERANCE_CHARS } from "./constants";
import { isValidIsoDate } from "./documentEngine";

export const CategorySchema = z.enum(CATEGORIES);

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine(isValidIsoDate, "Not a real calendar date");

export const DocumentRecordSchema = z.object({
  id: z.string().min(1).max(64),
  canonical_name: z.string().trim().min(1).max(120),
  category: CategorySchema,
  physical_location: z.string().trim().min(1).max(200),
  expiry_or_renewal: IsoDateSchema.nullable(),
  hinglish_aliases: z.array(z.string().trim().min(1).max(80)).max(8),
  source_utterance: z.string().max(MAX_UTTERANCE_CHARS),
  created_at: z.string(),
  updated_at: z.string(),
});
export type DocumentRecord = z.infer<typeof DocumentRecordSchema>;

export const RenewalStatusSchema = z.enum(["none", "ok", "urgent", "expired"]);
export type RenewalStatus = z.infer<typeof RenewalStatusSchema>;

export const RenewalInfoSchema = z.object({
  status: RenewalStatusSchema,
  days_until: z.number().int().nullable(),
});
export type RenewalInfo = z.infer<typeof RenewalInfoSchema>;

export const DocumentViewSchema = DocumentRecordSchema.extend({
  renewal: RenewalInfoSchema,
});
export type DocumentView = z.infer<typeof DocumentViewSchema>;

export const StoreFileSchema = z.object({
  version: z.literal(1),
  documents: z.array(DocumentRecordSchema),
});
export type StoreFile = z.infer<typeof StoreFileSchema>;

export const LlmModeSchema = z.enum(LLM_MODES);

export const IntentSchema = z.enum(["LOG", "QUERY", "UNKNOWN"]);
export type Intent = z.infer<typeof IntentSchema>;

export const InputModeSchema = z.enum(["auto", "LOG", "QUERY"]);
export type InputMode = z.infer<typeof InputModeSchema>;

export const MatchTypeSchema = z.enum(["exact", "semantic_alias", "ambiguous", "none"]);
export type MatchType = z.infer<typeof MatchTypeSchema>;

export const LlmLogFieldsSchema = z.object({
  canonical_name: z.string().trim().min(1).max(120),
  category: CategorySchema,
  physical_location: z.string().trim().min(1).max(200),
  expiry_or_renewal: IsoDateSchema.nullable(),
  hinglish_aliases: z.array(z.string().trim().min(1).max(80)).min(1).max(8),
});
export type LlmLogFields = z.infer<typeof LlmLogFieldsSchema>;

export const LlmQueryFieldsSchema = z.object({
  matched_ids: z.array(z.string()).max(20),
  match_type: z.enum(["exact", "semantic_alias", "ambiguous"]),
  matched_aliases: z.array(z.string()).max(20),
  spoken_reply: z.string().max(400),
});
export type LlmQueryFields = z.infer<typeof LlmQueryFieldsSchema>;

export const LlmResultSchema = z.object({
  intent: IntentSchema,
  log: LlmLogFieldsSchema.nullable(),
  query: LlmQueryFieldsSchema.nullable(),
});
export type LlmResult = z.infer<typeof LlmResultSchema>;

export const UtteranceRequestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_UTTERANCE_CHARS),
  mode: InputModeSchema.default("auto"),
});
export type UtteranceRequest = z.input<typeof UtteranceRequestSchema>;

export const UndoTicketSchema = z.object({
  token: z.string(),
  expires_at: z.string(),
});
export type UndoTicket = z.infer<typeof UndoTicketSchema>;

export const UtteranceResponseSchema = z.object({
  intent: IntentSchema,
  llm_mode: LlmModeSchema,
  spoken_text: z.string(),
  display_text: z.string(),
  notice: z.string().nullable(),
  log: z
    .object({
      document: DocumentViewSchema,
      updated_existing: z.boolean(),
      undo: UndoTicketSchema,
    })
    .nullable(),
  query: z
    .object({
      match_type: MatchTypeSchema,
      matches: z.array(DocumentViewSchema),
      matched_aliases: z.record(z.string(), z.array(z.string())),
    })
    .nullable(),
  documents: z.array(DocumentViewSchema),
});
export type UtteranceResponse = z.infer<typeof UtteranceResponseSchema>;

export const DocumentsResponseSchema = z.object({
  today: IsoDateSchema,
  documents: z.array(DocumentViewSchema),
});
export type DocumentsResponse = z.infer<typeof DocumentsResponseSchema>;

export const UndoRequestSchema = z.object({
  token: z.string().min(1).max(100),
});
export type UndoRequest = z.infer<typeof UndoRequestSchema>;

export const UndoResponseSchema = z.object({
  undone: z.literal(true),
  spoken_text: z.string(),
  documents: z.array(DocumentViewSchema),
});
export type UndoResponse = z.infer<typeof UndoResponseSchema>;

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  llm_mode: LlmModeSchema,
  model: z.string().nullable(),
  keys_missing: z.array(z.string()),
  message: z.string(),
  version: z.string(),
  documents: z.number().int(),
  today: IsoDateSchema,
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
