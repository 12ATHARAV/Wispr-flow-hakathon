import {
  ApiErrorSchema,
  DocumentsResponseSchema,
  HealthResponseSchema,
  UndoResponseSchema,
  UtteranceResponseSchema,
} from "@kaagaz/shared";
import type {
  DocumentsResponse,
  HealthResponse,
  InputMode,
  UndoResponse,
  UtteranceResponse,
} from "@kaagaz/shared";

export const REQUEST_TIMEOUT_MS = 25_000;

export type ApiFailureKind = "network" | "timeout" | "http" | "invalid";

export interface ApiFailure {
  kind: ApiFailureKind;
  status: number | null;
  code: string;
  message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };

interface Parser<T> {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
}

export const FRIENDLY = {
  network: "Server se sampark nahi ho pa raha. Thodi der baad koshish kijiye.",
  timeout: "Server ne jawab dene mein bahut der lagayi. Dobara koshish kijiye.",
  invalid: "Server ka jawab samajh nahi aaya. Dobara koshish kijiye.",
  http: "Kuch gadbad ho gayi. Dobara koshish kijiye.",
} as const satisfies Record<ApiFailureKind, string>;

function failure(kind: ApiFailureKind, status: number | null, code: string, message?: string): ApiResult<never> {
  return { ok: false, error: { kind, status, code, message: message ?? FRIENDLY[kind] } };
}

async function request<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  parser: Parser<T>,
  body?: unknown,
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = { Accept: "application/json" };
  const init: RequestInit = {
    method,
    headers,
    signal: controller.signal,
    cache: "no-store",
    mode: "same-origin",
    credentials: "same-origin",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    clearTimeout(timer);
    return timedOut ? failure("timeout", null, "timeout") : failure("network", null, "network");
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    clearTimeout(timer);
    if (timedOut) return failure("timeout", null, "timeout");
    if (!res.ok && res.status >= 500) return failure("network", res.status, "server_unavailable");
    return failure(res.ok ? "invalid" : "http", res.status, res.ok ? "invalid_json" : `http_${res.status}`);
  }
  clearTimeout(timer);

  if (!res.ok) {
    const err = ApiErrorSchema.safeParse(json);
    if (err.success) {
      return failure("http", res.status, err.data.error.code, err.data.error.message || FRIENDLY.http);
    }
    return failure("http", res.status, `http_${res.status}`);
  }

  const parsed = parser.safeParse(json);
  if (!parsed.success) return failure("invalid", res.status, "invalid_response");
  return { ok: true, data: parsed.data };
}

export const api = {
  health: (): Promise<ApiResult<HealthResponse>> => request("GET", "/api/health", HealthResponseSchema),
  documents: (): Promise<ApiResult<DocumentsResponse>> =>
    request("GET", "/api/documents", DocumentsResponseSchema),
  deleteAll: (): Promise<ApiResult<DocumentsResponse>> =>
    request("DELETE", "/api/documents", DocumentsResponseSchema),
  deleteDocument: (id: string): Promise<ApiResult<DocumentsResponse>> =>
    request("DELETE", `/api/documents/${encodeURIComponent(id)}`, DocumentsResponseSchema),
  loadDemo: (): Promise<ApiResult<DocumentsResponse>> =>
    request("POST", "/api/demo/load", DocumentsResponseSchema),
  resetDemo: (): Promise<ApiResult<DocumentsResponse>> =>
    request("POST", "/api/demo/reset", DocumentsResponseSchema),
  utterance: (text: string, mode: InputMode): Promise<ApiResult<UtteranceResponse>> =>
    request("POST", "/api/utterance", UtteranceResponseSchema, { text, mode }),
  undo: (token: string): Promise<ApiResult<UndoResponse>> =>
    request("POST", "/api/undo", UndoResponseSchema, { token }),
};

export function isUnreachable(error: ApiFailure): boolean {
  return error.kind === "network" || error.kind === "timeout";
}
