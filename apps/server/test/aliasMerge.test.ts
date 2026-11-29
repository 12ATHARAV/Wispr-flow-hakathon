import { describe, expect, it } from "vitest";
import { buildDemoDocuments } from "@kaagaz/shared";
import type { DocumentRecord } from "@kaagaz/shared";
import { keywordAliases, matchQuery } from "../src/lib/fallbackMatcher";
import { processUtterance } from "../src/lib/pipeline";
import type { LlmClient } from "../src/lib/gemini";

const NOW = new Date("2026-11-29T12:00:00+05:30");

describe("LLM under-matching", () => {
  it("widens a single LLM match to the deterministic ambiguous set", async () => {
    const docs = buildDemoDocuments(NOW);
    const llm: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "QUERY",
        log: null,
        query: {
          matched_ids: ["demo-lic-jeevan-anand"],
          match_type: "semantic_alias",
          matched_aliases: ["Mummy ki LIC policy"],
          spoken_reply: "Mil gaya.",
        },
      }),
    };
    const result = await processUtterance({
      text: "Mummy ke kagaz kahan hain?",
      mode: "auto",
      documents: docs,
      now: NOW,
      llmMode: "gemini",
      llm,
    });
    expect(result.query?.match_type).toBe("ambiguous");
    expect(result.query?.matches.map((d) => d.id).sort()).toEqual(["demo-lic-jeevan-anand", "demo-udid-card"]);
    expect(result.spoken_text).toContain("Kaunsa chahiye");
  });

  it("keeps a single LLM match when the deterministic matcher is not ambiguous", async () => {
    const docs = buildDemoDocuments(NOW);
    const llm: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "QUERY",
        log: null,
        query: { matched_ids: ["demo-sbi-15h"], match_type: "semantic_alias", matched_aliases: [], spoken_reply: "" },
      }),
    };
    const result = await processUtterance({
      text: "Papa ke tax ke kagaz kahan hain?",
      mode: "auto",
      documents: docs,
      now: NOW,
      llmMode: "gemini",
      llm,
    });
    expect(result.query?.match_type).toBe("semantic_alias");
    expect(result.query?.matches.map((d) => d.id)).toEqual(["demo-sbi-15h"]);
  });
});

describe("LLM alias merge", () => {
  it("keyword aliases cover tax forms", () => {
    expect(keywordAliases("SBI Form 15H")).toContain("tax ke kagaz");
  });

  it("weak LLM aliases are merged with keyword aliases so offline queries still match", async () => {
    const llm: LlmClient = {
      mode: "gemini",
      classify: async () => ({
        intent: "LOG",
        log: {
          canonical_name: "SBI Form 15H",
          category: "Tax & Banking",
          physical_location: "Almirah > Top shelf > Blue folder",
          expiry_or_renewal: null,
          hinglish_aliases: ["SBI Form 15H", "Bank Form 15H", "SBI ke kagaz", "15H form", "SBI 15H"],
        },
        query: null,
      }),
    };
    const result = await processUtterance({
      text: "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai",
      mode: "auto",
      documents: [],
      now: NOW,
      llmMode: "gemini",
      llm,
      idFactory: () => "x",
    });
    const record: DocumentRecord | undefined = result.log?.record;
    expect(record).toBeDefined();
    const aliases = record?.hinglish_aliases ?? [];
    expect(aliases.length).toBeGreaterThanOrEqual(4);
    expect(aliases.length).toBeLessThanOrEqual(6);
    expect(aliases).toContain("tax ke kagaz");
    expect(aliases).toContain("SBI Form 15H");
    if (!record) return;
    expect(matchQuery("Papa ke tax ke kagaz kahan hain?", [record]).matched_ids).toEqual(["x"]);
  });
});
