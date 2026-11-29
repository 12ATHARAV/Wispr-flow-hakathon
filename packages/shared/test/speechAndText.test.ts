import { describe, expect, it } from "vitest";
import {
  buildAmbiguousSpeech,
  buildLocationAnswer,
  buildLogSpeech,
  charNgrams,
  contentTokens,
  jaccard,
  normalizeText,
  renewalPhrase,
  toDocumentView,
  UtteranceRequestSchema,
  LlmResultSchema,
  type DocumentRecord,
} from "../src/index";

const now = new Date("2026-11-29T12:00:00+05:30");

const doc: DocumentRecord = {
  id: "d1",
  canonical_name: "SBI Form 15H",
  category: "Tax & Banking",
  physical_location: "Almirah > Top shelf > Blue folder",
  expiry_or_renewal: null,
  hinglish_aliases: ["tax ke kagaz"],
  source_utterance: "x",
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-01T00:00:00.000Z",
};

describe("speech templates", () => {
  it("log speech reads the location back", () => {
    const s = buildLogSpeech(toDocumentView(doc, now), false);
    expect(s).toContain("SBI Form 15H");
    expect(s).toContain("Almirah, Top shelf, Blue folder");
    expect(s).toContain("Yaad rakh liya");
  });
  it("location answer includes urgency when urgent", () => {
    const v = toDocumentView({ ...doc, expiry_or_renewal: "2026-12-05" }, now);
    const s = buildLocationAnswer(v);
    expect(s).toContain("Almirah, Top shelf, Blue folder");
    expect(s).toContain("6 din");
  });
  it("renewal phrase variants", () => {
    expect(renewalPhrase({ status: "none", days_until: null }, null)).toBe("");
    expect(renewalPhrase({ status: "urgent", days_until: 0 }, "2026-11-29")).toContain("aaj");
    expect(renewalPhrase({ status: "urgent", days_until: 1 }, "2026-11-30")).toContain("kal");
    expect(renewalPhrase({ status: "expired", days_until: -3 }, "2026-11-26")).toContain("3 din pehle");
    expect(renewalPhrase({ status: "ok", days_until: 100 }, "2027-03-09")).toContain("9 Mar 2027");
  });
  it("ambiguous speech lists options and asks", () => {
    const s = buildAmbiguousSpeech([{ canonical_name: "A" }, { canonical_name: "B" }]);
    expect(s).toContain("Do kagaz mile hain");
    expect(s).toContain("A aur B");
    expect(s).toContain("Kaunsa chahiye?");
  });
});

describe("text normalization", () => {
  it("normalizes punctuation and case", () => {
    expect(normalizeText("Papa ke TAX ke kagaz, kahan hain?")).toBe("papa ke tax ke kagaz kahan hain");
  });
  it("keeps Devanagari words intact", () => {
    expect(normalizeText("कागज़ कहाँ है?").split(" ")).toHaveLength(3);
    expect(normalizeText("पापा के कागज़").split(" ")).toHaveLength(3);
  });
  it("maps spelling variants and drops stopwords", () => {
    expect(contentTokens("Papa ke tax ke kaagaz kahaan hain?")).toEqual(["papa", "tax"]);
    expect(contentTokens("Mummy ke kagaj kidhar hai")).toEqual(["mummy"]);
  });
  it("char n-grams overlap for near spellings", () => {
    expect(jaccard(charNgrams("almirah"), charNgrams("almira"))).toBeGreaterThan(0.5);
    expect(jaccard(new Set(), new Set(["a"]))).toBe(0);
  });
});

describe("schemas", () => {
  it("utterance request defaults mode to auto and trims", () => {
    expect(UtteranceRequestSchema.parse({ text: "  hi  " })).toEqual({ text: "hi", mode: "auto" });
  });
  it("rejects empty and oversized utterances", () => {
    expect(UtteranceRequestSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(UtteranceRequestSchema.safeParse({ text: "a".repeat(1001) }).success).toBe(false);
  });
  it("llm result rejects unknown categories and bad dates", () => {
    const bad = {
      intent: "LOG",
      log: {
        canonical_name: "X",
        category: "Misc",
        physical_location: "Box",
        expiry_or_renewal: null,
        hinglish_aliases: ["a"],
      },
      query: null,
    };
    expect(LlmResultSchema.safeParse(bad).success).toBe(false);
    const badDate = {
      ...bad,
      log: { ...bad.log, category: "Insurance", expiry_or_renewal: "2027-02-30" },
    };
    expect(LlmResultSchema.safeParse(badDate).success).toBe(false);
  });
});
