import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import type { LlmMode } from "@kaagaz/shared";
import { buildApp } from "../src/app";
import type { AppConfig } from "../src/config";
import type { LlmClient } from "../src/lib/gemini";

export const ACCEPTANCE_A = "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai";
export const ACCEPTANCE_B = "Papa ke tax ke kagaz kahan hain?";
export const ACCEPTANCE_C = "Mummy ke kagaz kahan hain?";
export const RATION_CORRECTION = "Ration card kitchen ke drawer mein red nahi blue folder mein rakha hai";
export const FAKE_KEY = "AIzaFAKE-test-key-0123456789abcdefXYZ";

export class FakeClock {
  current: Date;
  constructor(iso = "2026-11-29T06:30:00.000Z") {
    this.current = new Date(iso);
  }
  now = (): Date => new Date(this.current.getTime());
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export async function makeTempDir(prefix = "kb-test-"): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function removeDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

export function testConfig(dataDir: string, overrides: Partial<AppConfig> = {}): AppConfig {
  const llmMode: LlmMode = overrides.llmMode ?? "fallback";
  return {
    port: 0,
    host: "127.0.0.1",
    dataDir,
    webDist: path.join(dataDir, "no-web-dist"),
    geminiApiKey: "",
    geminiModel: "gemini-2.5-flash",
    requestedLlmMode: llmMode === "gemini" ? "gemini" : llmMode,
    rateLimitMax: 10_000,
    trustProxy: false,
    version: "test",
    ...overrides,
    llmMode,
  };
}

export interface TestContext {
  app: FastifyInstance;
  dir: string;
  clock: FakeClock;
  close: () => Promise<void>;
}

export async function createTestApp(
  options: {
    llmMode?: LlmMode;
    llm?: LlmClient | null;
    config?: Partial<AppConfig>;
    dir?: string;
    clock?: FakeClock;
  } = {},
): Promise<TestContext> {
  const dir = options.dir ?? (await makeTempDir());
  const clock = options.clock ?? new FakeClock();
  const config = testConfig(dir, { llmMode: options.llmMode ?? "fallback", ...options.config });
  const app = await buildApp({
    config,
    clock: clock.now,
    ...(options.llm !== undefined ? { llm: options.llm } : {}),
  });
  await app.ready();
  return {
    app,
    dir,
    clock,
    close: async () => {
      await app.close();
      if (!options.dir) await removeDir(dir);
    },
  };
}

export async function postUtterance(app: FastifyInstance, text: string, mode: "auto" | "LOG" | "QUERY" = "auto") {
  return app.inject({ method: "POST", url: "/api/utterance", payload: { text, mode } });
}
