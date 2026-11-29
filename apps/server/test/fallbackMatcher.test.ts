import { describe, expect, it } from "vitest";
import { LlmLogFieldsSchema, buildDemoDocuments } from "@kaagaz/shared";
import {
  buildAliases,
  categorize,
  classifyIntent,
  extractExpiry,
  matchQuery,
  parseLog,
  resolveSelfCorrections,
} from "../src/lib/fallbackMatcher";
import { ACCEPTANCE_A, ACCEPTANCE_B, ACCEPTANCE_C, RATION_CORRECTION } from "./helpers";

const NOW = new Date("2026-11-29T06:30:00.000Z");

describe("classifyIntent", () => {
  it.each([
    [ACCEPTANCE_A, "LOG"],
    [RATION_CORRECTION, "LOG"],
    [ACCEPTANCE_B, "QUERY"],
    [ACCEPTANCE_C, "QUERY"],
    ["kahan rakha hai?", "QUERY"],
    ["passport kidhar hai", "QUERY"],
    ["bijli ka bill dhoondo", "QUERY"],
    ["ration card mila nahi", "QUERY"],
    ["Where is my PAN card", "QUERY"],
    ["Aadhaar card almari mein hai", "LOG"],
    ["I kept the passport in the steel box", "LOG"],
    ["namaste", "UNKNOWN"],
    ["", "UNKNOWN"],
  ])("%s -> %s", (text, expected) => {
    expect(classifyIntent(text)).toBe(expected);
  });
});

describe("resolveSelfCorrections", () => {
  it("keeps the corrected word", () => {
    expect(resolveSelfCorrections("red nahi blue folder")).toBe("blue folder");
    expect(resolveSelfCorrections("doosri nahin teesri shelf")).toBe("teesri shelf");
    expect(resolveSelfCorrections("red, sorry blue folder")).toBe("blue folder");
  });
  it("does not treat verb negation as a correction", () => {
    expect(resolveSelfCorrections("rakha nahi hai")).toBe("rakha nahi hai");
    expect(resolveSelfCorrections("policy no 12345")).toBe("policy no 12345");
  });
  it("handles matlab corrections", () => {
    expect(resolveSelfCorrections("almirah ke top shelf matlab neeche wala shelf pe")).toBe(
      "almirah ke neeche wala shelf pe",
    );
  });
});

describe("parseLog", () => {
  it("parses the Acceptance A sentence", () => {
    const r = parseLog(ACCEPTANCE_A, NOW);
    expect(r.canonical_name).toBe("SBI Form 15H");
    expect(r.physical_location).toBe("Almirah > Top shelf > Blue folder");
    expect(r.category).toBe("Tax & Banking");
    expect(r.expiry_or_renewal).toBeNull();
    expect(r.hinglish_aliases.length).toBeGreaterThanOrEqual(4);
    expect(r.hinglish_aliases.length).toBeLessThanOrEqual(6);
    expect(r.hinglish_aliases).toContain("tax ke kagaz");
    expect(LlmLogFieldsSchema.safeParse(r).success).toBe(true);
  });

  it("resolves the ration card self-correction", () => {
    const r = parseLog(RATION_CORRECTION, NOW);
    expect(r.canonical_name).toBe("Ration Card");
    expect(r.physical_location).toBe("Kitchen > Drawer > Blue folder");
    expect(r.category).toBe("Identity & Welfare");
  });

  it("strips the owner from the name and uses it in aliases", () => {
    const r = parseLog("Papa ka SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai", NOW);
    expect(r.canonical_name).toBe("SBI Form 15H");
    expect(r.owner).toBe("Papa");
    expect(r.hinglish_aliases).toContain("Papa ke tax ke kagaz");
  });

  it("keeps positional phrases and material modifiers", () => {
    expect(parseLog("BSES ka bijli bill fridge ke upar bill wali file mein rakha hai", NOW).physical_location).toBe(
      "Fridge ke upar > Bill wali file",
    );
    expect(parseLog("LIC policy steel almari ke locker mein hai", NOW).physical_location).toBe(
      "Steel almirah > Locker",
    );
  });

  it("parses an explicit renewal date", () => {
    const r = parseLog("LIC policy almirah ke locker mein hai, renewal 15 March 2027", NOW);
    expect(r.expiry_or_renewal).toBe("2027-03-15");
    expect(r.physical_location).toBe("Almirah > Locker");
    expect(r.category).toBe("Insurance");
  });

  it("rolls a missing year forward to the next occurrence", () => {
    expect(extractExpiry("renewal 15 march", NOW)?.iso).toBe("2027-03-15");
    expect(extractExpiry("renewal 30 disambar", NOW)?.iso).toBe("2026-12-30");
    expect(extractExpiry("expiry 29 november", NOW)?.iso).toBe("2026-11-29");
    expect(extractExpiry("validity 28 nov", NOW)?.iso).toBe("2027-11-28");
  });

  it("parses numeric and Hindi month formats", () => {
    expect(extractExpiry("valid till 15/03/2027", NOW)?.iso).toBe("2027-03-15");
    expect(extractExpiry("expiry 15-03-2027", NOW)?.iso).toBe("2027-03-15");
    expect(extractExpiry("due 2027-03-15", NOW)?.iso).toBe("2027-03-15");
    expect(extractExpiry("10 janvari 2028 tak valid", NOW)?.iso).toBe("2028-01-10");
    expect(extractExpiry("renewal agast 5 2027", NOW)?.iso).toBe("2027-08-05");
  });

  it("ignores dates without a renewal keyword and invalid dates", () => {
    expect(extractExpiry("15 March 2027 almirah", NOW)).toBeNull();
    expect(extractExpiry("renewal 31 feb 2027", NOW)).toBeNull();
  });
});

describe("parseLog name/location splitting", () => {
  it.each([
    [
      "Ghar ki registry ke kagaz loha wale trunk mein laal kapde mein lipte hue hain",
      "Ghar ki Registry ke Kagaz",
      "Loha wale trunk > Laal kapde",
    ],
    ["Maine pension ki file study table ke drawer mein rakhi hai", "Pension ki File", "Study table > Drawer"],
    ["I kept my PAN card in the first drawer of the wardrobe", "PAN Card", "Wardrobe > First drawer"],
    ["Aadhaar card almari ke pehle shelf mein rakha hai", "Aadhaar Card", "Almirah > Pehle shelf"],
    [
      "Passport bedroom ki almari mein neeche wale drawer mein rakha hai",
      "Passport",
      "Bedroom > Almirah > Neeche wale drawer",
    ],
    [ACCEPTANCE_A, "SBI Form 15H", "Almirah > Top shelf > Blue folder"],
    [RATION_CORRECTION, "Ration Card", "Kitchen > Drawer > Blue folder"],
    ["I have kept the passport under the bed", "Passport", "Under bed"],
    ["Voter card steel ki almari mein rakha hai", "Voter Card", "Steel almirah"],
    ["Bima ki policy dabbe mein bandhi hui hai", "Bima ki Policy", "Dabbe"],
  ])("%s", (text, name, location) => {
    const r = parseLog(text, NOW);
    expect(r.canonical_name).toBe(name);
    expect(r.physical_location).toBe(location);
  });
});

describe("categorize and aliases", () => {
  it.each([
    ["SBI Form 15H", "Tax & Banking"],
    ["LIC Jeevan Anand Policy", "Insurance"],
    ["Ration Card", "Identity & Welfare"],
    ["PAN Card", "Identity & Welfare"],
    ["BSES Electricity Bill", "Property & Bills"],
    ["Something Random", "Identity & Welfare"],
  ])("%s -> %s", (name, cat) => {
    expect(categorize(name)).toBe(cat);
  });

  it("always yields 4 to 6 unique aliases", () => {
    for (const [name, cat] of [
      ["Gas Connection", "Property & Bills"],
      ["X", "Identity & Welfare"],
      ["LIC Policy", "Insurance"],
    ] as const) {
      const aliases = buildAliases({ name, category: cat, owner: "Mummy" });
      expect(aliases.length).toBeGreaterThanOrEqual(4);
      expect(aliases.length).toBeLessThanOrEqual(6);
      expect(new Set(aliases.map((a) => a.toLowerCase())).size).toBe(aliases.length);
      expect(aliases.every((a) => a.length <= 80)).toBe(true);
    }
  });
});

describe("matchQuery with demo data", () => {
  const docs = buildDemoDocuments(NOW);

  it("Papa's tax papers -> SBI Form 15H via alias", () => {
    const r = matchQuery(ACCEPTANCE_B, docs);
    expect(r.matched_ids).toEqual(["demo-sbi-15h"]);
    expect(r.match_type).toBe("semantic_alias");
    expect(r.matched_aliases["demo-sbi-15h"]).toContain("Papa ke tax ke kagaz");
  });

  it("Mummy's papers -> ambiguous LIC + UDID", () => {
    const r = matchQuery(ACCEPTANCE_C, docs);
    expect(r.match_type).toBe("ambiguous");
    expect([...r.matched_ids].sort()).toEqual(["demo-lic-jeevan-anand", "demo-udid-card"]);
  });

  it("bijli ka bill -> BSES", () => {
    expect(matchQuery("bijli ka bill kahan hai", docs).matched_ids).toEqual(["demo-bses-bill"]);
  });

  it("LIC policy -> LIC", () => {
    expect(matchQuery("LIC policy kahan hai", docs).matched_ids).toEqual(["demo-lic-jeevan-anand"]);
  });

  it("exact canonical name -> exact", () => {
    const r = matchQuery("SBI Form 15H kahan hai", docs);
    expect(r.matched_ids).toEqual(["demo-sbi-15h"]);
    expect(r.match_type).toBe("exact");
  });

  it("tolerates misspellings", () => {
    expect(matchQuery("bijlee ka bil kahaan hai", docs).matched_ids).toEqual(["demo-bses-bill"]);
  });

  it("passport -> none", () => {
    const r = matchQuery("passport kahan hai", docs);
    expect(r.match_type).toBe("none");
    expect(r.matched_ids).toEqual([]);
  });

  it("finds a freshly logged Acceptance A record by Papa's tax query", () => {
    const parsed = parseLog(ACCEPTANCE_A, NOW);
    const record = {
      id: "x1",
      canonical_name: parsed.canonical_name,
      category: parsed.category,
      physical_location: parsed.physical_location,
      expiry_or_renewal: parsed.expiry_or_renewal,
      hinglish_aliases: parsed.hinglish_aliases,
      source_utterance: ACCEPTANCE_A,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
    };
    expect(matchQuery(ACCEPTANCE_B, [record]).matched_ids).toEqual(["x1"]);
  });
});
