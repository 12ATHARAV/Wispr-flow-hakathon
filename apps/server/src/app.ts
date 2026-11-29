import { randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest, FastifyServerOptions } from "fastify";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { ZodError } from "zod";
import {
  UndoRequestSchema,
  UtteranceRequestSchema,
  buildDemoDocuments,
  buildUndoSpeech,
  createUndoSnapshot,
  isUndoValid,
  systemClock,
  toDocumentView,
  toDocumentViews,
  todayInZone,
} from "@kaagaz/shared";
import type {
  Clock,
  DocumentsResponse,
  HealthResponse,
  UndoResponse,
  UndoSnapshot,
  UtteranceResponse,
} from "@kaagaz/shared";
import type { AppConfig } from "./config";
import { createGeminiClient } from "./lib/gemini";
import type { LlmClient } from "./lib/gemini";
import { createMockLlm } from "./lib/mockLlm";
import { PipelineError, applyLog, processUtterance } from "./lib/pipeline";
import { DocumentStore, StoreFullError } from "./lib/store";

export interface BuildAppOptions {
  config: AppConfig;
  clock?: Clock;
  llm?: LlmClient | null;
  logger?: boolean;
}

export const BODY_LIMIT_BYTES = 16_384;

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

const HELLO_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KaagazBolo</title></head>
<body style="font-family:system-ui,sans-serif;font-size:20px;padding:24px;background:#fff;color:#111">
<h1>KaagazBolo</h1><p>KaagazBolo server is running; web build not found.</p><p>API health: <a href="/api/health">/api/health</a></p>
</body></html>`;

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

function redact(value: string | undefined, secret: string): string | undefined {
  if (value === undefined || secret.length === 0) return value;
  return value.split(secret).join("[REDACTED]");
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isApiPathname(p: string): boolean {
  return p === "/api" || p.startsWith("/api/");
}

function isApiPath(url: string): boolean {
  return isApiPathname(safeDecode(url.split("?")[0] ?? ""));
}

function isApiRequest(req: FastifyRequest): boolean {
  const route = req.routeOptions.url;
  if (route !== undefined && route !== "/*") return isApiPathname(route);
  return isApiPath(req.url);
}

function firstHeader(req: FastifyRequest, name: string): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

function tokensEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

interface LlmFailureState {
  kind: string;
  status: number | null;
}

function createLlm(config: AppConfig): LlmClient | null {
  if (config.llmMode === "mock") return createMockLlm();
  if (config.llmMode === "gemini" && config.geminiApiKey) {
    return createGeminiClient({ apiKey: config.geminiApiKey, model: config.geminiModel });
  }
  return null;
}

function cacheHeaderFor(relPath: string): string {
  const rel = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (rel.startsWith("assets/")) return "public, max-age=31536000, immutable";
  if (
    rel === "sw.js" ||
    rel === "index.html" ||
    rel === "registerSW.js" ||
    rel === "manifest.json" ||
    rel.endsWith(".webmanifest") ||
    rel.startsWith("workbox-")
  ) {
    return "no-cache";
  }
  return "public, max-age=3600";
}

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const { config } = opts;
  const clock = opts.clock ?? systemClock;
  const llm = opts.llm === undefined ? createLlm(config) : opts.llm;
  const secret = config.geminiApiKey;

  const loggerOptions: FastifyServerOptions["logger"] = opts.logger
    ? {
        level: process.env.LOG_LEVEL ?? "info",
        redact: {
          paths: ["req.headers.authorization", 'req.headers["x-goog-api-key"]', "req.headers.cookie"],
          censor: "[REDACTED]",
        },
      }
    : false;

  const app = Fastify({
    logger: loggerOptions,
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: config.trustProxy,
  });

  const defaultJsonParser = app.getDefaultJsonParser("error", "error");
  app.removeContentTypeParser(["application/json", "text/plain"]);
  app.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => {
    const text = typeof body === "string" ? body : body.toString("utf8");
    if (text.trim() === "") {
      done(null, undefined);
      return;
    }
    defaultJsonParser(req, text, done);
  });
  app.addContentTypeParser("*", { parseAs: "string" }, (_req, body, done) => {
    const text = typeof body === "string" ? body : body.toString("utf8");
    if (text.trim() === "") {
      done(null, undefined);
      return;
    }
    done(new HttpError(415, "unsupported_media_type", "JSON bhejiye (Content-Type: application/json)."), undefined);
  });

  const store = new DocumentStore(config.dataDir, {
    warn: (obj, msg) => app.log.warn(obj, msg),
    info: (obj, msg) => app.log.info(obj, msg),
  });
  await store.load();
  app.decorate("documentStore", store);

  let undo: UndoSnapshot | null = null;
  let lastLlmFailure: LlmFailureState | null = null;
  const clearUndo = () => {
    undo = null;
  };

  app.addHook("onRequest", async (req) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
    if (!isApiRequest(req)) return;
    const site = firstHeader(req, "sec-fetch-site");
    if (site !== undefined && site !== "same-origin" && site !== "none") {
      throw new HttpError(403, "forbidden_origin", "Yeh request doosri website se aayi hai, isliye roki gayi.");
    }
    const origin = firstHeader(req, "origin");
    if (origin !== undefined) {
      let originHost: string | null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      const forwarded = config.trustProxy ? firstHeader(req, "x-forwarded-host")?.split(",")[0]?.trim() : undefined;
      const expected = forwarded || firstHeader(req, "host");
      if (!originHost || !expected || originHost.toLowerCase() !== expected.toLowerCase()) {
        throw new HttpError(403, "forbidden_origin", "Yeh request doosri website se aayi hai, isliye roki gayi.");
      }
    }
  });

  app.addHook("onSend", async (req, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Permissions-Policy", "microphone=(self)");
    reply.header("Content-Security-Policy", CSP);
    if (isApiRequest(req)) reply.header("Cache-Control", "no-store");
    return payload;
  });

  app.addHook("onClose", async () => {
    await store.flush();
  });

  app.setErrorHandler((err: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) => {
    let status = 500;
    let code = "internal_error";
    let message = "Kuch gadbad ho gayi. Thodi der baad dobara koshish kijiye.";
    const statusCode = "statusCode" in err && typeof err.statusCode === "number" ? err.statusCode : undefined;
    const fastifyCode = "code" in err && typeof err.code === "string" ? err.code : undefined;

    if (err instanceof HttpError || err instanceof PipelineError) {
      status = err.statusCode;
      code = err.code;
      message = err.message;
    } else if (err instanceof ZodError) {
      status = 400;
      code = "validation_error";
      message = "Request sahi nahi hai. Kripya dobara koshish kijiye.";
    } else if (err instanceof StoreFullError) {
      status = 409;
      code = "store_full";
      message = "Bahut saare kagaz ho gaye hain. Kuch purane kagaz hataiye.";
    } else if (statusCode === 413 || fastifyCode === "FST_ERR_CTP_BODY_TOO_LARGE") {
      status = 413;
      code = "payload_too_large";
      message = "Message bahut lamba hai. Chhota karke bhejiye.";
    } else if (statusCode === 429) {
      status = 429;
      code = "rate_limited";
      message = "Bahut zyada requests aa gayi. Ek minute baad koshish kijiye.";
    } else if (statusCode === 415) {
      status = 415;
      code = "unsupported_media_type";
      message = "JSON bhejiye (Content-Type: application/json).";
    } else if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
      status = statusCode;
      code = "bad_request";
      message = "Request sahi nahi hai. Kripya dobara koshish kijiye.";
    }

    const logPayload = {
      status,
      code,
      err_name: err.name,
      err_code: fastifyCode,
      err_message: redact(err.message, secret),
      ...(status >= 500 ? { stack: redact(err.stack, secret) } : {}),
    };
    if (status >= 500) req.log.error(logPayload, "request failed");
    else req.log.warn(logPayload, "request rejected");

    return reply.status(status).type("application/json; charset=utf-8").send(errorBody(code, message));
  });

  await app.register(fastifyRateLimit, {
    global: true,
    max: config.rateLimitMax,
    timeWindow: 60_000,
    allowList: (req) => {
      const route = req.routeOptions.url ?? "";
      return !route.startsWith("/api/") || route === "/api/health";
    },
  });

  const documentsResponse = (): DocumentsResponse => {
    const now = clock();
    return { today: todayInZone(now), documents: toDocumentViews(store.getAll(), now) };
  };

  const healthMessage = (keyMissing: boolean): string => {
    if (config.llmMode === "mock") return "Mock LLM mode (tests).";
    if (keyMissing) return "Gemini key not set. Running in offline mode.";
    if (config.llmMode === "fallback") return "Offline matcher mode (LLM_MODE=fallback).";
    if (lastLlmFailure) {
      const label = lastLlmFailure.status !== null ? `HTTP ${lastLlmFailure.status}` : lastLlmFailure.kind;
      return `Gemini key set, lekin pichhli call fail hui (${label}). Offline matcher use ho raha hai.`;
    }
    return "Gemini connected.";
  };

  app.get("/api/health", async (): Promise<HealthResponse> => {
    const keyMissing = config.geminiApiKey.length === 0;
    return {
      ok: true,
      llm_mode: config.llmMode,
      model: config.llmMode === "gemini" ? config.geminiModel : null,
      keys_missing: keyMissing ? ["GEMINI_API_KEY"] : [],
      message: healthMessage(keyMissing),
      version: config.version,
      documents: store.count(),
      today: todayInZone(clock()),
    };
  });

  app.get("/api/documents", async (): Promise<DocumentsResponse> => documentsResponse());

  app.delete("/api/documents", async (): Promise<DocumentsResponse> => {
    await store.mutate(() => ({ documents: [], result: undefined, commit: clearUndo }));
    return documentsResponse();
  });

  app.delete<{ Params: { id: string } }>("/api/documents/:id", async (req): Promise<DocumentsResponse> => {
    await store.mutate((current) => {
      const next = current.filter((d) => d.id !== req.params.id);
      if (next.length === current.length) {
        throw new HttpError(404, "not_found", "Yeh kagaz nahi mila.");
      }
      return { documents: next, result: undefined, commit: clearUndo };
    });
    return documentsResponse();
  });

  app.post("/api/demo/load", async (): Promise<DocumentsResponse> => {
    await store.mutate(() => ({ documents: buildDemoDocuments(clock()), result: undefined, commit: clearUndo }));
    return documentsResponse();
  });

  app.post("/api/demo/reset", async (): Promise<DocumentsResponse> => {
    await store.mutate(() => ({ documents: [], result: undefined, commit: clearUndo }));
    return documentsResponse();
  });

  app.post("/api/utterance", async (req): Promise<UtteranceResponse> => {
    const parsed = UtteranceRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new HttpError(400, "validation_error", "Kuch likhiye ya boliye (1 se 1000 akshar tak).");
    }
    const { text, mode } = parsed.data;
    const started = Date.now();
    const result = await processUtterance({
      text,
      mode,
      documents: store.getAll(),
      now: clock(),
      llmMode: config.llmMode,
      llm: llm ?? undefined,
    });
    if (llm) {
      lastLlmFailure = result.llmError ? { kind: result.llmError.kind, status: result.llmError.status } : null;
    }

    let log: UtteranceResponse["log"] = null;
    let spoken = result.spoken_text;
    let display = result.display_text;
    if (result.log) {
      const pending = result.log.record;
      const applied = await store.mutate((current) => {
        const at = clock();
        const outcome = applyLog(current, pending, at);
        const snapshot = createUndoSnapshot({
          token: randomUUID(),
          previousDocuments: current,
          documentId: outcome.document.id,
          canonicalName: outcome.document.canonical_name,
          nowMs: at.getTime(),
        });
        return {
          documents: outcome.documents,
          result: { outcome, snapshot, at },
          commit: () => {
            undo = snapshot;
          },
        };
      });
      spoken = applied.outcome.spoken_text;
      display = applied.outcome.display_text;
      log = {
        document: toDocumentView(applied.outcome.document, applied.at),
        updated_existing: applied.outcome.updatedExisting,
        undo: { token: applied.snapshot.token, expires_at: new Date(applied.snapshot.expiresAtMs).toISOString() },
      };
    }

    req.log.info(
      {
        text_length: text.length,
        mode,
        intent: result.intent,
        llm_mode: config.llmMode,
        llm_failed: result.llmFailed,
        llm_error: result.llmError === null ? undefined : redact(result.llmError.message, secret),
        match_type: result.query?.match_type ?? null,
        latency_ms: Date.now() - started,
      },
      "utterance processed",
    );

    const now = clock();
    return {
      intent: result.intent,
      llm_mode: config.llmMode,
      spoken_text: spoken,
      display_text: display,
      notice: result.notice,
      log,
      query: result.query,
      documents: toDocumentViews(store.getAll(), now),
    };
  });

  app.post("/api/undo", async (req): Promise<UndoResponse> => {
    const parsed = UndoRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new HttpError(400, "validation_error", "Undo token chahiye.");
    }
    const token = parsed.data.token;
    const snapshot = await store.mutate(() => {
      const current = undo;
      const nowMs = clock().getTime();
      if (!current || !tokensEqual(current.token, token) || !isUndoValid(current, current.token, nowMs)) {
        throw new HttpError(410, "undo_expired", "Undo ka samay nikal gaya (10 second).");
      }
      return { documents: current.previousDocuments, result: current, commit: clearUndo };
    });
    return {
      undone: true,
      spoken_text: buildUndoSpeech(snapshot.canonicalName),
      documents: toDocumentViews(store.getAll(), clock()),
    };
  });
  const indexFile = path.join(config.webDist, "index.html");
  const hasWebBuild = existsSync(indexFile);

  if (hasWebBuild) {
    await app.register(fastifyStatic, {
      root: config.webDist,
      wildcard: true,
      cacheControl: false,
      setHeaders: (reply, filePath) => {
        reply.header("Cache-Control", cacheHeaderFor(path.relative(config.webDist, filePath)));
      },
    });
  } else {
    app.get("/", async (_req, reply) => {
      return reply.type("text/html; charset=utf-8").header("Cache-Control", "no-cache").send(HELLO_HTML);
    });
  }

  app.setNotFoundHandler(async (req, reply) => {
    if (isApiPath(req.url)) {
      return reply.status(404).send(errorBody("not_found", "Yeh API route nahi mila."));
    }
    const pathname = req.url.split("?")[0] ?? "/";
    const isPageRequest = (req.method === "GET" || req.method === "HEAD") && !/\.[a-z0-9]{1,8}$/i.test(pathname);
    if (isPageRequest && hasWebBuild) {
      return reply.status(200).sendFile("index.html");
    }
    if (isPageRequest) {
      return reply.status(200).type("text/html; charset=utf-8").header("Cache-Control", "no-cache").send(HELLO_HTML);
    }
    return reply.status(404).send(errorBody("not_found", "Yeh cheez nahi mili."));
  });

  return app;
}

declare module "fastify" {
  interface FastifyInstance {
    documentStore: DocumentStore;
  }
}
