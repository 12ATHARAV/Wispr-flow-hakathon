import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ApiErrorSchema,
  DocumentsResponseSchema,
  HealthResponseSchema,
  UndoResponseSchema,
  UtteranceResponseSchema,
} from "@kaagaz/shared";
import type { LlmMode, UtteranceResponse } from "@kaagaz/shared";
import type { LlmClient } from "../src/lib/gemini";
import { LlmError } from "../src/lib/gemini";
import { LLM_FAILURE_NOTICE, locationGroundedInUtterance, sanitizeLlmSpokenReply } from "../src/lib/pipeline";
import {
  ACCEPTANCE_A,
  ACCEPTANCE_B,
  ACCEPTANCE_C,
  FAKE_KEY,
  FakeClock,
  RATION_CORRECTION,
  createTestApp,
  makeTempDir,
  postUtterance,
  removeDir,
} from "./helpers";
import type { TestContext } from "./helpers";

const contexts: TestContext[] = [];
const extraDirs: string[] = [];

afterEach(async () => {
  while (contexts.length) await contexts.pop()?.close();
  while (extraDirs.length) await removeDir(extraDirs.pop() ?? "");
});

async function setup(options: Parameters<typeof createTestApp>[0] = {}): Promise<TestContext> {
  const ctx = await createTestApp(options);
  contexts.push(ctx);
  return ctx;
}

function parseUtterance(body: string): UtteranceResponse {
  return UtteranceResponseSchema.parse(JSON.parse(body));
}

describe("health", () => {
  it("reports fallback mode with missing key", async () => {
    const { app } = await setup();
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    const body = HealthResponseSchema.parse(res.json());
    expect(body.llm_mode).toBe("fallback");
    expect(body.model).toBeNull();
    expect(body.keys_missing).toEqual(["GEMINI_API_KEY"]);
    expect(body.message).toBe("Gemini key not set. Running in offline mode.");
    expect(body.today).toBe("2026-11-29");
    expect(body.documents).toBe(0);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers["permissions-policy"]).toBe("microphone=(self)");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("reports mock mode", async () => {
    const { app } = await setup({ llmMode: "mock" });
    const body = HealthResponseSchema.parse((await app.inject({ method: "GET", url: "/api/health" })).json());
    expect(body.llm_mode).toBe("mock");
    expect(body.model).toBeNull();
    expect(body.message).toBe("Mock LLM mode (tests).");
  });

  it("reports gemini mode with key present but never leaks it", async () => {
    const fake: LlmClient = { mode: "gemini", classify: async () => ({}) };
    const { app } = await setup({ llmMode: "gemini", llm: fake, config: { geminiApiKey: FAKE_KEY } });
    const res = await app.inject({ method: "GET", url: "/api/health" });
    const body = HealthResponseSchema.parse(res.json());
    expect(body.llm_mode).toBe("gemini");
    expect(body.model).toBe("gemini-2.5-flash");
    expect(body.keys_missing).toEqual([]);
    expect(body.message).toBe("Gemini connected.");
    expect(res.body).not.toContain(FAKE_KEY);
  });
});

describe("demo data", () => {
  it("loads and resets", async () => {
    const { app } = await setup();
    const load = await app.inject({ method: "POST", url: "/api/demo/load" });
    const loaded = DocumentsResponseSchema.parse(load.json());
    expect(loaded.documents).toHaveLength(4);
    expect(loaded.documents[0]?.renewal.status).toBe("urgent");
    const list = DocumentsResponseSchema.parse((await app.inject({ method: "GET", url: "/api/documents" })).json());
    expect(list.documents).toHaveLength(4);
    const reset = DocumentsResponseSchema.parse((await app.inject({ method: "POST", url: "/api/demo/reset" })).json());
    expect(reset.documents).toHaveLength(0);
  });

  it("deletes one and all documents", async () => {
    const { app } = await setup();
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const del = await app.inject({ method: "DELETE", url: "/api/documents/demo-bses-bill" });
    expect(DocumentsResponseSchema.parse(del.json()).documents).toHaveLength(3);
    const missing = await app.inject({ method: "DELETE", url: "/api/documents/nope" });
    expect(missing.statusCode).toBe(404);
    expect(ApiErrorSchema.parse(missing.json()).error.code).toBe("not_found");
    const all = await app.inject({ method: "DELETE", url: "/api/documents" });
    expect(DocumentsResponseSchema.parse(all.json()).documents).toHaveLength(0);
  });
});

describe.each<LlmMode>(["fallback", "mock"])("acceptance flows (%s)", (llmMode) => {
  it("A: logs the 15H sentence with a clean location", async () => {
    const { app } = await setup({ llmMode });
    const res = await postUtterance(app, ACCEPTANCE_A);
    expect(res.statusCode).toBe(200);
    const body = parseUtterance(res.body);
    expect(body.intent).toBe("LOG");
    expect(body.llm_mode).toBe(llmMode);
    expect(body.notice).toBeNull();
    const doc = body.log?.document;
    expect(doc?.canonical_name).toBe("SBI Form 15H");
    expect(doc?.physical_location).toBe("Almirah > Top shelf > Blue folder");
    expect(doc?.category).toBe("Tax & Banking");
    expect(doc?.hinglish_aliases.length).toBeGreaterThanOrEqual(4);
    expect(doc?.hinglish_aliases.length).toBeLessThanOrEqual(6);
    expect(doc?.source_utterance).toBe(ACCEPTANCE_A);
    expect(body.spoken_text).toContain("Almirah, Top shelf, Blue folder");
    expect(body.log?.updated_existing).toBe(false);
    expect(body.log?.undo.token).toBeTruthy();
    expect(body.documents).toHaveLength(1);

    const query = parseUtterance((await postUtterance(app, ACCEPTANCE_B)).body);
    expect(query.intent).toBe("QUERY");
    expect(query.query?.matches.map((m) => m.id)).toEqual([doc?.id]);
    expect(query.spoken_text).toContain("Almirah, Top shelf, Blue folder");
  });

  it("B: finds Papa's tax papers via alias", async () => {
    const { app } = await setup({ llmMode });
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_B)).body);
    expect(body.intent).toBe("QUERY");
    expect(body.query?.match_type).toBe("semantic_alias");
    expect(body.query?.matches.map((m) => m.id)).toEqual(["demo-sbi-15h"]);
    expect(body.query?.matched_aliases["demo-sbi-15h"]).toContain("Papa ke tax ke kagaz");
    expect(body.spoken_text).toBe("SBI Form 15H yahan rakha hai: Almirah, Top shelf, Blue folder.");
    expect(body.log).toBeNull();
  });

  it("C: Mummy's papers are ambiguous", async () => {
    const { app } = await setup({ llmMode });
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_C)).body);
    expect(body.query?.match_type).toBe("ambiguous");
    expect(body.query?.matches.map((m) => m.id).sort()).toEqual(["demo-lic-jeevan-anand", "demo-udid-card"]);
    expect(body.spoken_text).toContain("Kaunsa chahiye?");
    expect(body.spoken_text).not.toMatch(/almirah|drawer|locker/i);
  });

  it("self-correction: ration card goes to the blue folder", async () => {
    const { app } = await setup({ llmMode });
    const body = parseUtterance((await postUtterance(app, RATION_CORRECTION)).body);
    expect(body.log?.document.canonical_name).toBe("Ration Card");
    expect(body.log?.document.physical_location).toBe("Kitchen > Drawer > Blue folder");
    expect(body.log?.document.category).toBe("Identity & Welfare");
  });

  it("empty store query speaks the empty-store message", async () => {
    const { app } = await setup({ llmMode });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_B)).body);
    expect(body.query?.match_type).toBe("none");
    expect(body.spoken_text).toContain("Abhi koi kagaz save nahi hai");
  });
});

describe("mock LLM id hygiene", () => {
  it("drops bogus ids returned by the LLM", async () => {
    const { app } = await setup({ llmMode: "mock" });
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_C)).body);
    const ids = body.query?.matches.map((m) => m.id) ?? [];
    expect(ids).not.toContain("does-not-exist");
    expect(Object.keys(body.query?.matched_aliases ?? {})).not.toContain("does-not-exist");
    expect(body.query?.matched_aliases["demo-lic-jeevan-anand"]).toEqual(["Mummy ki LIC policy"]);
  });
});

describe("undo (Acceptance E)", () => {
  it("undoes within 10 seconds", async () => {
    const { app, clock } = await setup();
    const log = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    clock.advance(9_000);
    const res = await app.inject({ method: "POST", url: "/api/undo", payload: { token: log.log?.undo.token } });
    expect(res.statusCode).toBe(200);
    const body = UndoResponseSchema.parse(res.json());
    expect(body.documents).toHaveLength(0);
    expect(body.spoken_text).toContain("SBI Form 15H");
    const again = await app.inject({ method: "POST", url: "/api/undo", payload: { token: log.log?.undo.token } });
    expect(again.statusCode).toBe(410);
  });

  it("expires at exactly 10 seconds", async () => {
    const { app, clock } = await setup();
    const log = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    clock.advance(10_000);
    const res = await app.inject({ method: "POST", url: "/api/undo", payload: { token: log.log?.undo.token } });
    expect(res.statusCode).toBe(410);
    const err = ApiErrorSchema.parse(res.json());
    expect(err.error.code).toBe("undo_expired");
    expect(err.error.message).toBe("Undo ka samay nikal gaya (10 second).");
    const docs = DocumentsResponseSchema.parse((await app.inject({ method: "GET", url: "/api/documents" })).json());
    expect(docs.documents).toHaveLength(1);
  });

  it("rejects a mismatched token", async () => {
    const { app } = await setup();
    await postUtterance(app, ACCEPTANCE_A);
    const res = await app.inject({ method: "POST", url: "/api/undo", payload: { token: "wrong-token" } });
    expect(res.statusCode).toBe(410);
  });

  it("is cleared by demo load", async () => {
    const { app } = await setup();
    const log = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const res = await app.inject({ method: "POST", url: "/api/undo", payload: { token: log.log?.undo.token } });
    expect(res.statusCode).toBe(410);
  });

  it("upsert over demo data keeps existing aliases", async () => {
    const { app } = await setup();
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const log = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    expect(log.log?.updated_existing).toBe(true);
    expect(log.log?.document.id).toBe("demo-sbi-15h");
    expect(log.log?.document.hinglish_aliases).toContain("Papa ke tax ke kagaz");
    const q = parseUtterance((await postUtterance(app, ACCEPTANCE_B)).body);
    expect(q.query?.matched_aliases["demo-sbi-15h"]).toContain("Papa ke tax ke kagaz");
  });

  it("upsert: same paper logged twice updates one record and undo restores the old location", async () => {
    const { app } = await setup();
    const first = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    const second = parseUtterance(
      (await postUtterance(app, "SBI Form 15H steel almirah ke locker mein laal file mein rakha hai")).body,
    );
    expect(second.log?.updated_existing).toBe(true);
    expect(second.log?.document.id).toBe(first.log?.document.id);
    expect(second.log?.document.physical_location).toBe("Steel almirah > Locker > Laal file");
    expect(second.spoken_text).toContain("Nayi jagah yaad kar li.");
    expect(second.documents).toHaveLength(1);
    const undo = await app.inject({ method: "POST", url: "/api/undo", payload: { token: second.log?.undo.token } });
    const body = UndoResponseSchema.parse(undo.json());
    expect(body.documents).toHaveLength(1);
    expect(body.documents[0]?.physical_location).toBe("Almirah > Top shelf > Blue folder");
  });
});

describe("LLM failure and guards", () => {
  const throwing: LlmClient = {
    mode: "gemini",
    classify: async () => {
      throw new Error(`network down ${FAKE_KEY}`);
    },
  };
  const invalid: LlmClient = { mode: "gemini", classify: async () => ({ intent: "LOG", log: { nope: true } }) };

  it.each([
    ["throws", throwing],
    ["returns invalid JSON", invalid],
  ])("falls back when the LLM %s", async (_label, llm) => {
    const { app } = await setup({ llmMode: "gemini", llm, config: { geminiApiKey: FAKE_KEY } });
    const res = await postUtterance(app, ACCEPTANCE_A);
    expect(res.statusCode).toBe(200);
    const body = parseUtterance(res.body);
    expect(body.notice).toBe(LLM_FAILURE_NOTICE);
    expect(body.llm_mode).toBe("gemini");
    expect(body.log?.document.physical_location).toBe("Almirah > Top shelf > Blue folder");
    expect(res.body).not.toContain(FAKE_KEY);

    await app.inject({ method: "POST", url: "/api/demo/load" });
    const q = await postUtterance(app, ACCEPTANCE_B);
    const qb = parseUtterance(q.body);
    expect(qb.notice).toBe(LLM_FAILURE_NOTICE);
    expect(qb.query?.matches.map((m) => m.id)).toEqual(["demo-sbi-15h"]);
    expect(q.body).not.toContain(FAKE_KEY);
  });

  it("replaces an LLM location that is not grounded in the utterance", async () => {
    const hallucinating: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "LOG",
        log: {
          canonical_name: "SBI Form 15H",
          category: "Tax & Banking",
          physical_location: "Garage > Toolbox",
          expiry_or_renewal: "2030-01-01",
          hinglish_aliases: ["tax ke kagaz"],
        },
        query: null,
      }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: hallucinating, config: { geminiApiKey: FAKE_KEY } });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    expect(body.notice).toBeNull();
    expect(body.log?.document.physical_location).toBe("Almirah > Top shelf > Blue folder");
    expect(body.log?.document.expiry_or_renewal).toBeNull();
    expect(body.log?.document.hinglish_aliases.length).toBeGreaterThanOrEqual(4);
    expect(body.log?.document.hinglish_aliases[0]).toBe("tax ke kagaz");
  });

  it("forces the button intent even if the LLM disagrees", async () => {
    const wrongIntent: LlmClient = {
      mode: "gemini",
      classify: async () => ({ intent: "UNKNOWN", log: null, query: null }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: wrongIntent, config: { geminiApiKey: FAKE_KEY } });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_A, "LOG")).body);
    expect(body.intent).toBe("LOG");
    expect(body.log?.document.canonical_name).toBe("SBI Form 15H");
  });

  it("drops LLM spoken replies that mention a location", async () => {
    const leaky: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "QUERY",
        log: null,
        query: {
          matched_ids: ["demo-lic-jeevan-anand", "demo-udid-card"],
          match_type: "ambiguous",
          matched_aliases: [],
          spoken_reply: "Dono almirah mein hain",
        },
      }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: leaky, config: { geminiApiKey: FAKE_KEY } });
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_C)).body);
    expect(body.query?.match_type).toBe("ambiguous");
    expect(body.spoken_text.startsWith("Do kagaz mile hain.")).toBe(true);
    expect(body.spoken_text).not.toContain("almirah");
  });
});

describe("concurrency and robustness", () => {
  it("two concurrent LOGs of different papers both persist", async () => {
    const slow: LlmClient = {
      mode: "gemini",
      classify: async (input) => {
        const isRation = input.text.toLowerCase().includes("ration");
        await new Promise((r) => setTimeout(r, isRation ? 10 : 60));
        return isRation
          ? {
              intent: "LOG",
              log: {
                canonical_name: "Ration Card",
                category: "Identity & Welfare",
                physical_location: "Kitchen > Drawer > Blue folder",
                expiry_or_renewal: null,
                hinglish_aliases: ["ration ka card", "rashan card", "sarkari card", "rashan ke kagaz"],
              },
              query: null,
            }
          : {
              intent: "LOG",
              log: {
                canonical_name: "SBI Form 15H",
                category: "Tax & Banking",
                physical_location: "Almirah > Top shelf > Blue folder",
                expiry_or_renewal: null,
                hinglish_aliases: ["tax ke kagaz", "TDS form", "bank ka tax form", "pension tax paper"],
              },
              query: null,
            };
      },
    };
    const { app, dir } = await setup({ llmMode: "gemini", llm: slow, config: { geminiApiKey: FAKE_KEY } });
    const [a, b] = await Promise.all([postUtterance(app, ACCEPTANCE_A), postUtterance(app, RATION_CORRECTION)]);
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    const docs = DocumentsResponseSchema.parse((await app.inject({ method: "GET", url: "/api/documents" })).json());
    expect(docs.documents.map((d) => d.canonical_name).sort()).toEqual(["Ration Card", "SBI Form 15H"]);
    const onDisk = JSON.parse(await readFile(path.join(dir, "documents.json"), "utf8")) as { documents: unknown[] };
    expect(onDisk.documents).toHaveLength(2);
  });

  it.each(["hello", "!!!"])("forced LOG on junk (%s) saves nothing", async (text) => {
    const { app } = await setup();
    const res = await postUtterance(app, text, "LOG");
    expect(res.statusCode).toBe(200);
    const body = parseUtterance(res.body);
    expect(body.intent).toBe("UNKNOWN");
    expect(body.log).toBeNull();
    expect(body.spoken_text).toBe("Kahan rakha hai, yeh bhi boliye. Jaise: 'Ration card almirah mein rakha hai'.");
    expect(body.documents).toHaveLength(0);
  });

  it("prefers the deterministic date over the LLM date", async () => {
    const llmDate: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "LOG",
        log: {
          canonical_name: "LIC Policy",
          category: "Insurance",
          physical_location: "Almirah > Locker",
          expiry_or_renewal: "2031-01-01",
          hinglish_aliases: ["bima ke kagaz", "LIC ke kagaz", "insurance policy", "premium wali policy"],
        },
        query: null,
      }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: llmDate, config: { geminiApiKey: FAKE_KEY } });
    const body = parseUtterance(
      (await postUtterance(app, "LIC policy almirah ke locker mein hai, renewal 15 March 2027")).body,
    );
    expect(body.log?.document.expiry_or_renewal).toBe("2027-03-15");
  });

  it("uses the fallback matcher when the LLM returns no valid ids", async () => {
    const empty: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "QUERY",
        log: null,
        query: { matched_ids: ["ghost"], match_type: "semantic_alias", matched_aliases: [], spoken_reply: "" },
      }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: empty, config: { geminiApiKey: FAKE_KEY } });
    await app.inject({ method: "POST", url: "/api/demo/load" });
    const body = parseUtterance((await postUtterance(app, "bijli ka bill kahan hai")).body);
    expect(body.query?.matches.map((m) => m.id)).toEqual(["demo-bses-bill"]);
    expect(body.notice).toBeNull();
  });

  it("health reports the last Gemini failure without message text", async () => {
    let fail = true;
    const flaky: LlmClient = {
      mode: "gemini",
      classify: async () => {
        if (fail) throw new LlmError("Gemini request failed (HTTP 429)", "http", 429);
        return { intent: "UNKNOWN", log: null, query: null };
      },
    };
    const { app } = await setup({ llmMode: "gemini", llm: flaky, config: { geminiApiKey: FAKE_KEY } });
    await postUtterance(app, ACCEPTANCE_B);
    let health = HealthResponseSchema.parse((await app.inject({ method: "GET", url: "/api/health" })).json());
    expect(health.message).toBe(
      "Gemini key set, lekin pichhli call fail hui (HTTP 429). Offline matcher use ho raha hai.",
    );
    fail = false;
    await postUtterance(app, "namaste");
    health = HealthResponseSchema.parse((await app.inject({ method: "GET", url: "/api/health" })).json());
    expect(health.message).toBe("Gemini connected.");
  });

  it("undo tokens of different length are rejected", async () => {
    const { app } = await setup();
    const log = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    const token = log.log?.undo.token ?? "";
    const res = await app.inject({ method: "POST", url: "/api/undo", payload: { token: `${token}x` } });
    expect(res.statusCode).toBe(410);
    const ok = await app.inject({ method: "POST", url: "/api/undo", payload: { token } });
    expect(ok.statusCode).toBe(200);
  });
});

describe("offline log then natural query (years later)", () => {
  it("finds each logged paper and speaks its stored location", async () => {
    const { app } = await setup();
    const cases: [string, string, string][] = [
      [
        "Ghar ki registry ke kagaz loha wale trunk mein laal kapde mein lipte hue hain",
        "ghar ke kagaz kahan hain",
        "Loha wale trunk, Laal kapde",
      ],
      ["Maine pension ki file study table ke drawer mein rakhi hai", "pension wali file kahan hai", "Study table, Drawer"],
      ["I kept my PAN card in the first drawer of the wardrobe", "PAN card kahan hai", "Wardrobe, First drawer"],
      ["Aadhaar card almari ke pehle shelf mein rakha hai", "Aadhar kahan rakha hai?", "Almirah, Pehle shelf"],
      [
        "Passport bedroom ki almari mein neeche wale drawer mein rakha hai",
        "mera passport kidhar hai",
        "Bedroom, Almirah, Neeche wale drawer",
      ],
    ];
    const ids: string[] = [];
    for (const [logText] of cases) {
      const body = parseUtterance((await postUtterance(app, logText)).body);
      expect(body.intent).toBe("LOG");
      ids.push(body.log?.document.id ?? "");
    }
    for (const [i, [, query, spoken]] of cases.entries()) {
      const body = parseUtterance((await postUtterance(app, query)).body);
      expect(body.intent).toBe("QUERY");
      expect(body.query?.matches.map((m) => m.id)).toEqual([ids[i]]);
      expect(body.spoken_text).toContain(spoken);
    }
  });
});

describe("location grounding", () => {
  it("requires every segment to be grounded", () => {
    const utt = "SBI Form 15H almari ke top shelf pe blue folder mein rakha hai";
    expect(locationGroundedInUtterance("Almirah > Top shelf > Blue folder", utt)).toBe(true);
    expect(locationGroundedInUtterance("Almirah > Top shelf > Red box", utt)).toBe(false);
    expect(locationGroundedInUtterance("Garage", utt)).toBe(false);
  });

  it("replaces a partially invented LLM location with the fallback parse", async () => {
    const partial: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "LOG",
        log: {
          canonical_name: "SBI Form 15H",
          category: "Tax & Banking",
          physical_location: "Almirah > Locker > Red box",
          expiry_or_renewal: null,
          hinglish_aliases: ["tax ke kagaz", "TDS form", "bank ka tax form", "pension tax paper"],
        },
        query: null,
      }),
    };
    const { app } = await setup({ llmMode: "gemini", llm: partial, config: { geminiApiKey: FAKE_KEY } });
    const body = parseUtterance((await postUtterance(app, ACCEPTANCE_A)).body);
    expect(body.log?.document.physical_location).toBe("Almirah > Top shelf > Blue folder");
  });
});

describe("sanitizeLlmSpokenReply", () => {
  it("keeps the lead phrase without duplicating the question", () => {
    expect(sanitizeLlmSpokenReply("Mummy ke do kagaz mile hain, kaunsa chahiye?")).toBe("Mummy ke do kagaz mile hain.");
    expect(sanitizeLlmSpokenReply("Bank ke do kagaz mile hain")).toBe("Bank ke do kagaz mile hain.");
    expect(sanitizeLlmSpokenReply("Kaunsa chahiye?")).toBeNull();
    expect(sanitizeLlmSpokenReply("Locker > file")).toBeNull();
    expect(sanitizeLlmSpokenReply("x".repeat(201))).toBeNull();
    expect(sanitizeLlmSpokenReply("Do kagaz\nmile hain")).toBe("Do kagaz mile hain.");
  });
});

describe("persistence", () => {
  it("keeps data across app restarts", async () => {
    const dir = await makeTempDir();
    extraDirs.push(dir);
    const first = await createTestApp({ dir });
    await postUtterance(first.app, ACCEPTANCE_A);
    await first.close();
    const raw = JSON.parse(await readFile(path.join(dir, "documents.json"), "utf8")) as { version: number };
    expect(raw.version).toBe(1);
    const second = await createTestApp({ dir });
    contexts.push(second);
    const docs = DocumentsResponseSchema.parse((await second.app.inject({ method: "GET", url: "/api/documents" })).json());
    expect(docs.documents.map((d) => d.canonical_name)).toEqual(["SBI Form 15H"]);
  });

  it("recovers from a corrupt store file", async () => {
    const dir = await makeTempDir();
    extraDirs.push(dir);
    await writeFile(path.join(dir, "documents.json"), "{ not json", "utf8");
    const ctx = await createTestApp({ dir });
    contexts.push(ctx);
    const docs = DocumentsResponseSchema.parse((await ctx.app.inject({ method: "GET", url: "/api/documents" })).json());
    expect(docs.documents).toHaveLength(0);
    const files = await readdir(dir);
    expect(files.some((f) => f.startsWith("documents.json.corrupt-"))).toBe(true);
    const log = await postUtterance(ctx.app, ACCEPTANCE_A);
    expect(log.statusCode).toBe(200);
  });

  it("treats schema-invalid store content as corrupt", async () => {
    const dir = await makeTempDir();
    extraDirs.push(dir);
    await writeFile(path.join(dir, "documents.json"), JSON.stringify({ version: 2, documents: [] }), "utf8");
    const ctx = await createTestApp({ dir });
    contexts.push(ctx);
    expect((await readdir(dir)).some((f) => f.startsWith("documents.json.corrupt-"))).toBe(true);
  });
});

describe("request validation and errors", () => {
  it("413 on a huge body", async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: "POST",
      url: "/api/utterance",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ text: "a".repeat(20_000) }),
    });
    expect(res.statusCode).toBe(413);
    expect(ApiErrorSchema.parse(res.json()).error.code).toBe("payload_too_large");
  });

  it("400 on empty text", async () => {
    const { app } = await setup();
    const res = await postUtterance(app, "   ");
    expect(res.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(res.json()).error.code).toBe("validation_error");
  });

  it("400 on text over 1000 chars", async () => {
    const { app } = await setup();
    const res = await postUtterance(app, "b".repeat(1001));
    expect(res.statusCode).toBe(400);
  });

  it("400 on malformed JSON", async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: "POST",
      url: "/api/utterance",
      headers: { "content-type": "application/json" },
      payload: "{bad",
    });
    expect(res.statusCode).toBe(400);
    expect(ApiErrorSchema.safeParse(res.json()).success).toBe(true);
  });

  it("accepts body-less POSTs regardless of content type", async () => {
    const { app } = await setup();
    const emptyJson = await app.inject({
      method: "POST",
      url: "/api/demo/load",
      headers: { "content-type": "application/json" },
      payload: "",
    });
    expect(emptyJson.statusCode).toBe(200);
    const form = await app.inject({
      method: "POST",
      url: "/api/demo/reset",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "",
    });
    expect(form.statusCode).toBe(200);
    const textPlain = await app.inject({
      method: "POST",
      url: "/api/utterance",
      headers: { "content-type": "text/plain" },
      payload: "hello",
    });
    expect(textPlain.statusCode).toBe(415);
    expect(ApiErrorSchema.parse(textPlain.json()).error.code).toBe("unsupported_media_type");
    const formUndo = await app.inject({
      method: "POST",
      url: "/api/undo",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "token=abc",
    });
    expect(formUndo.statusCode).toBe(415);
    const noBody = await app.inject({ method: "POST", url: "/api/demo/load" });
    expect(noBody.statusCode).toBe(200);
  });

  it("blocks cross-site mutations (CSRF)", async () => {
    const { app } = await setup();
    const crossSite = await app.inject({
      method: "POST",
      url: "/api/demo/reset",
      headers: { "sec-fetch-site": "cross-site", "content-type": "application/x-www-form-urlencoded" },
      payload: "",
    });
    expect(crossSite.statusCode).toBe(403);
    expect(ApiErrorSchema.parse(crossSite.json()).error.code).toBe("forbidden_origin");
    const badOrigin = await app.inject({
      method: "POST",
      url: "/api/demo/load",
      headers: { origin: "https://evil.example", host: "localhost:8080" },
    });
    expect(badOrigin.statusCode).toBe(403);
    const nullOrigin = await app.inject({
      method: "DELETE",
      url: "/api/documents",
      headers: { origin: "null", host: "localhost:8080" },
    });
    expect(nullOrigin.statusCode).toBe(403);
    const sameOrigin = await app.inject({
      method: "POST",
      url: "/api/utterance",
      headers: {
        origin: "http://localhost:8080",
        host: "localhost:8080",
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
      payload: JSON.stringify({ text: ACCEPTANCE_A }),
    });
    expect(sameOrigin.statusCode).toBe(200);
    const crossSiteGet = await app.inject({
      method: "GET",
      url: "/api/documents",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(crossSiteGet.statusCode).toBe(200);
  });

  it("rate limits percent-encoded API paths and marks them no-store", async () => {
    const { app } = await setup({ config: { rateLimitMax: 2 } });
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await app.inject({ method: "GET", url: "/%61pi/documents" });
      statuses.push(res.statusCode);
      if (res.statusCode === 200) expect(res.headers["cache-control"]).toBe("no-store");
    }
    expect(statuses[2] === 429 || statuses.every((s) => s === 404)).toBe(true);
    const plain = await app.inject({ method: "GET", url: "/api/documents" });
    expect([429, 200]).toContain(plain.statusCode);
    if (statuses[0] === 200) expect(plain.statusCode).toBe(429);
  });

  it("rejects prototype poisoning payloads", async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: "POST",
      url: "/api/utterance",
      headers: { "content-type": "application/json" },
      payload: '{"text":"hi","__proto__":{"x":1}}',
    });
    expect(res.statusCode).toBe(400);
  });

  it("unknown /api route returns 404 JSON", async () => {
    const { app } = await setup();
    const res = await app.inject({ method: "GET", url: "/api/nope" });
    expect(res.statusCode).toBe(404);
    expect(ApiErrorSchema.parse(res.json()).error.code).toBe("not_found");
  });

  it("serves an inline hello page when the web build is missing", async () => {
    const { app } = await setup();
    const res = await app.inject({ method: "GET", url: "/" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.body).toContain("web build not found");
  });

  it("rate limits /api routes but not health", async () => {
    const { app } = await setup({ config: { rateLimitMax: 2 } });
    for (let i = 0; i < 2; i++) {
      expect((await app.inject({ method: "GET", url: "/api/documents" })).statusCode).toBe(200);
    }
    const limited = await app.inject({ method: "GET", url: "/api/documents" });
    expect(limited.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(limited.json()).error.code).toBe("rate_limited");
    expect((await app.inject({ method: "GET", url: "/api/health" })).statusCode).toBe(200);
  });

  it("never includes the API key in any response", async () => {
    const throwing: LlmClient = {
      mode: "gemini",
      classify: async () => {
        throw new Error(`boom ${FAKE_KEY}`);
      },
    };
    const { app } = await setup({ llmMode: "gemini", llm: throwing, config: { geminiApiKey: FAKE_KEY } });
    const responses = await Promise.all([
      app.inject({ method: "GET", url: "/api/health" }),
      app.inject({ method: "GET", url: "/api/documents" }),
      app.inject({ method: "POST", url: "/api/demo/load" }),
      app.inject({ method: "POST", url: "/api/undo", payload: { token: "x" } }),
      app.inject({ method: "GET", url: "/api/missing" }),
      app.inject({ method: "POST", url: "/api/utterance", payload: { text: "" } }),
      app.inject({ method: "POST", url: "/api/utterance", payload: { text: ACCEPTANCE_B } }),
      app.inject({ method: "POST", url: "/api/utterance", payload: { text: "x".repeat(20_000) } }),
    ]);
    for (const res of responses) {
      expect(res.body).not.toContain(FAKE_KEY);
      expect(JSON.stringify(res.headers)).not.toContain(FAKE_KEY);
      expect(res.body).not.toMatch(/at .+\.ts:\d+/);
    }
  });
});

describe("static web build", () => {
  it("serves index.html for SPA routes and caches assets immutably", async () => {
    const dir = await makeTempDir();
    extraDirs.push(dir);
    const webDist = path.join(dir, "web");
    await mkdir(path.join(webDist, "assets"), { recursive: true });
    await writeFile(path.join(webDist, "index.html"), "<!doctype html><title>KB</title><div id=root></div>", "utf8");
    await writeFile(path.join(webDist, "assets", "app-abc123.js"), "console.log(1)", "utf8");
    await writeFile(path.join(webDist, "sw.js"), "self.addEventListener('fetch',()=>{})", "utf8");
    const ctx = await createTestApp({ config: { webDist }, clock: new FakeClock() });
    contexts.push(ctx);
    const { app } = ctx;

    const root = await app.inject({ method: "GET", url: "/" });
    expect(root.statusCode).toBe(200);
    expect(root.body).toContain("<div id=root>");
    expect(root.headers["cache-control"]).toBe("no-cache");

    const spa = await app.inject({ method: "GET", url: "/some/client/route" });
    expect(spa.statusCode).toBe(200);
    expect(spa.headers["content-type"]).toContain("text/html");
    expect(spa.body).toContain("<div id=root>");

    const asset = await app.inject({ method: "GET", url: "/assets/app-abc123.js" });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable");

    const sw = await app.inject({ method: "GET", url: "/sw.js" });
    expect(sw.headers["cache-control"]).toBe("no-cache");

    const missingAsset = await app.inject({ method: "GET", url: "/assets/missing.js" });
    expect(missingAsset.statusCode).toBe(404);

    const api = await app.inject({ method: "GET", url: "/api/unknown" });
    expect(api.statusCode).toBe(404);
    expect(ApiErrorSchema.safeParse(api.json()).success).toBe(true);
  });
});
