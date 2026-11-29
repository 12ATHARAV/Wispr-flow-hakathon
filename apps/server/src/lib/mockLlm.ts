import { normalizeText } from "@kaagaz/shared";
import type { DocumentRecord, Intent } from "@kaagaz/shared";
import { classifyIntent, matchQuery, parseLog } from "./fallbackMatcher";
import type { LlmClassifyInput, LlmClient } from "./gemini";

export const MOCK_BOGUS_ID = "does-not-exist";

function docMentions(doc: DocumentRecord, words: readonly string[]): boolean {
  const hay = normalizeText([doc.canonical_name, ...doc.hinglish_aliases].join(" "));
  const tokens = new Set(hay.split(" "));
  return words.some((w) => tokens.has(w));
}

function aliasesPresent(docs: readonly DocumentRecord[], wanted: readonly string[]): string[] {
  const all = new Set(docs.flatMap((d) => d.hinglish_aliases.map((a) => a.toLowerCase())));
  return wanted.filter((w) => all.has(w.toLowerCase()));
}

function logResult(input: LlmClassifyInput, norm: string): unknown {
  if (norm.includes("15h")) {
    return {
      intent: "LOG",
      log: {
        canonical_name: "SBI Form 15H",
        category: "Tax & Banking",
        physical_location: "Almirah > Top shelf > Blue folder",
        expiry_or_renewal: null,
        hinglish_aliases: [
          "tax ke kagaz",
          "TDS form",
          "senior citizen tax exemption",
          "pension tax paper",
          "bank ka tax form",
        ],
      },
      query: null,
    };
  }
  if (norm.includes("ration")) {
    return {
      intent: "LOG",
      log: {
        canonical_name: "Ration Card",
        category: "Identity & Welfare",
        physical_location: "Kitchen > Drawer > Blue folder",
        expiry_or_renewal: null,
        hinglish_aliases: ["ration ka card", "rashan card", "rashan ke kagaz", "sarkari card"],
      },
      query: null,
    };
  }
  const parsed = parseLog(input.text, input.now);
  return {
    intent: "LOG",
    log: {
      canonical_name: parsed.canonical_name,
      category: parsed.category,
      physical_location: parsed.physical_location,
      expiry_or_renewal: parsed.expiry_or_renewal,
      hinglish_aliases: parsed.hinglish_aliases,
    },
    query: null,
  };
}

function queryResult(input: LlmClassifyInput, norm: string): unknown {
  const tokens = new Set(norm.split(" "));
  const docs = input.documents;
  if (tokens.has("papa") && tokens.has("tax")) {
    const ids = docs.filter((d) => docMentions(d, ["tax", "15h"])).map((d) => d.id);
    return {
      intent: "QUERY",
      log: null,
      query: {
        matched_ids: [...ids, MOCK_BOGUS_ID],
        match_type: "semantic_alias",
        matched_aliases: aliasesPresent(docs, ["Papa ke tax ke kagaz"]),
        spoken_reply: "Papa ke tax ke kagaz mil gaye.",
      },
    };
  }
  if (tokens.has("mummy")) {
    const matches = docs.filter((d) => d.hinglish_aliases.some((a) => normalizeText(a).split(" ").includes("mummy")));
    return {
      intent: "QUERY",
      log: null,
      query: {
        matched_ids: [...matches.map((d) => d.id), MOCK_BOGUS_ID],
        match_type: "ambiguous",
        matched_aliases: matches.flatMap((d) =>
          d.hinglish_aliases.filter((a) => normalizeText(a).split(" ").includes("mummy")),
        ),
        spoken_reply: "Mummy ke do kagaz mile hain, kaunsa chahiye?",
      },
    };
  }
  const result = matchQuery(input.text, docs);
  return {
    intent: "QUERY",
    log: null,
    query: {
      matched_ids: [...result.matched_ids, MOCK_BOGUS_ID],
      match_type: result.match_type === "none" ? "semantic_alias" : result.match_type,
      matched_aliases: Object.values(result.matched_aliases).flat(),
      spoken_reply: result.matched_ids.length > 1 ? "Kai kagaz mile hain, kaunsa chahiye?" : "Kagaz mil gaya.",
    },
  };
}

export function createMockLlm(): LlmClient {
  return {
    mode: "mock",
    async classify(input) {
      const norm = normalizeText(input.text);
      const intent: Intent = input.mode === "auto" ? classifyIntent(input.text) : input.mode;
      if (intent === "QUERY") return queryResult(input, norm);
      if (intent === "LOG") return logResult(input, norm);
      return { intent: "UNKNOWN", log: null, query: null };
    },
  };
}
