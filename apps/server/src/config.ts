import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LlmMode } from "@kaagaz/shared";

export type RequestedLlmMode = "auto" | "gemini" | "fallback" | "mock";

export interface AppConfig {
  port: number;
  host: string;
  dataDir: string;
  webDist: string;
  geminiApiKey: string;
  geminiModel: string;
  requestedLlmMode: RequestedLlmMode;
  llmMode: LlmMode;
  rateLimitMax: number;
  trustProxy: boolean;
  version: string;
}

const DEFAULT_PORT = 8080;
const DEFAULT_RATE_LIMIT = 120;

function moduleDir(): string {
  return path.dirname(fileURLToPath(import.meta.url));
}

function parsePositiveInt(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) return fallback;
  return n;
}

function parseRequestedMode(value: string | undefined): RequestedLlmMode {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "gemini" || v === "fallback" || v === "mock" || v === "auto") return v;
  return "auto";
}

export function resolveLlmMode(requested: RequestedLlmMode, apiKey: string): LlmMode {
  if (requested === "mock") return "mock";
  if (requested === "fallback") return "fallback";
  return apiKey.length > 0 ? "gemini" : "fallback";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const geminiApiKey = (env.GEMINI_API_KEY ?? "").trim();
  const requestedLlmMode = parseRequestedMode(env.LLM_MODE);
  return {
    port: parsePositiveInt(env.PORT, DEFAULT_PORT, 65535),
    host: (env.HOST ?? "").trim() || "0.0.0.0",
    dataDir: env.DATA_DIR?.trim() ? path.resolve(env.DATA_DIR.trim()) : path.resolve(process.cwd(), "data"),
    webDist: env.WEB_DIST?.trim()
      ? path.resolve(env.WEB_DIST.trim())
      : path.resolve(moduleDir(), "../../web/dist"),
    geminiApiKey,
    geminiModel: (env.GEMINI_MODEL ?? "").trim() || "gemini-2.5-flash",
    requestedLlmMode,
    llmMode: resolveLlmMode(requestedLlmMode, geminiApiKey),
    rateLimitMax: parsePositiveInt(env.RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT, 1_000_000),
    trustProxy: env.TRUST_PROXY === "1" || env.TRUST_PROXY?.toLowerCase() === "true",
    version: (env.APP_VERSION ?? "").trim() || "1.0.0",
  };
}
