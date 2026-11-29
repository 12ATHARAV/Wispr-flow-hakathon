import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  buildDemoDocuments,
  computeRenewal,
  createUndoSnapshot,
  daysBetweenIso,
  daysUntilRenewal,
  formatIsoDate,
  isExpired,
  isUndoValid,
  isUrgent,
  isValidIsoDate,
  locationSegments,
  normalizeLocation,
  spokenLocation,
  todayInZone,
  toDocumentViews,
  undoRemainingMs,
  upsertDocument,
  weekdayInZone,
  type DocumentRecord,
} from "../src/index";

const istNoon = (iso: string) => new Date(`${iso}T12:00:00+05:30`);

function makeDoc(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  return {
    id: "d1",
    canonical_name: "SBI Form 15H",
    category: "Tax & Banking",
    physical_location: "Almirah > Top shelf > Blue folder",
    expiry_or_renewal: null,
    hinglish_aliases: ["tax ke kagaz"],
    source_utterance: "x",
    created_at: "2026-11-01T00:00:00.000Z",
    updated_at: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("isValidIsoDate", () => {
  it("accepts real dates including leap day", () => {
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2000-02-29")).toBe(true);
    expect(isValidIsoDate("2026-12-31")).toBe(true);
  });
  it("rejects impossible dates", () => {
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("1900-02-29")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-04-31")).toBe(false);
    expect(isValidIsoDate("26-04-01")).toBe(false);
    expect(isValidIsoDate("tomorrow")).toBe(false);
  });
});

describe("IST day boundaries", () => {
  it("uses Asia/Kolkata date, not UTC, just after IST midnight", () => {
    const justAfterMidnightIst = new Date("2026-11-29T18:31:00.000Z");
    expect(todayInZone(justAfterMidnightIst)).toBe("2026-11-30");
  });
  it("uses Asia/Kolkata date just before IST midnight", () => {
    const justBeforeMidnightIst = new Date("2026-11-29T18:29:00.000Z");
    expect(todayInZone(justBeforeMidnightIst)).toBe("2026-11-29");
  });
  it("reports the IST weekday", () => {
    expect(weekdayInZone(istNoon("2026-11-29"))).toBe("Sunday");
  });
  it("renewal count flips at IST midnight", () => {
    const before = new Date("2026-11-29T18:29:00.000Z");
    const after = new Date("2026-11-29T18:31:00.000Z");
    expect(daysUntilRenewal("2026-12-01", before)).toBe(2);
    expect(daysUntilRenewal("2026-12-01", after)).toBe(1);
  });
});

describe("date math", () => {
  it("adds days across leap years and month ends", () => {
    expect(addDaysIso("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysIso("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDaysIso("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("counts days across a leap year", () => {
    expect(daysBetweenIso("2028-01-01", "2029-01-01")).toBe(366);
    expect(daysBetweenIso("2027-01-01", "2028-01-01")).toBe(365);
    expect(daysBetweenIso("2026-12-10", "2026-12-01")).toBe(-9);
  });
  it("throws on invalid ISO input", () => {
    expect(() => addDaysIso("2027-02-29", 1)).toThrow();
  });
  it("formats dates for display", () => {
    expect(formatIsoDate("2026-03-05")).toBe("5 Mar 2026");
    expect(formatIsoDate("garbage")).toBe("garbage");
  });
});

describe("computeRenewal", () => {
  const now = istNoon("2026-11-29");
  it("null expiry -> none", () => {
    expect(computeRenewal(null, now)).toEqual({ status: "none", days_until: null });
  });
  it("invalid expiry -> none", () => {
    expect(computeRenewal("2026-02-30", now)).toEqual({ status: "none", days_until: null });
  });
  it("today -> urgent with 0 days", () => {
    expect(computeRenewal("2026-11-29", now)).toEqual({ status: "urgent", days_until: 0 });
  });
  it("30 days -> urgent (inclusive boundary)", () => {
    expect(computeRenewal("2026-12-29", now)).toEqual({ status: "urgent", days_until: 30 });
  });
  it("31 days -> ok", () => {
    expect(computeRenewal("2026-12-30", now)).toEqual({ status: "ok", days_until: 31 });
  });
  it("yesterday -> expired", () => {
    expect(computeRenewal("2026-11-28", now)).toEqual({ status: "expired", days_until: -1 });
  });
  it("long past -> expired", () => {
    expect(isExpired("2020-01-01", now)).toBe(true);
    expect(isUrgent("2020-01-01", now)).toBe(false);
  });
  it("leap-day expiry is handled", () => {
    const feb = istNoon("2028-02-01");
    expect(computeRenewal("2028-02-29", feb)).toEqual({ status: "urgent", days_until: 28 });
  });
});

describe("toDocumentViews ordering", () => {
  it("puts expired, then urgent, then ok, then none", () => {
    const now = istNoon("2026-11-29");
    const docs = [
      makeDoc({ id: "none", canonical_name: "A" }),
      makeDoc({ id: "ok", canonical_name: "B", expiry_or_renewal: "2027-06-01" }),
      makeDoc({ id: "urgent", canonical_name: "C", expiry_or_renewal: "2026-12-05" }),
      makeDoc({ id: "expired", canonical_name: "D", expiry_or_renewal: "2026-01-01" }),
    ];
    expect(toDocumentViews(docs, now).map((d) => d.id)).toEqual(["expired", "urgent", "ok", "none"]);
  });
});

describe("upsertDocument", () => {
  it("appends a new document", () => {
    const res = upsertDocument([], makeDoc());
    expect(res.updatedExisting).toBe(false);
    expect(res.documents).toHaveLength(1);
  });
  it("updates by normalized canonical name, keeping id and created_at", () => {
    const existing = makeDoc({ id: "keep", expiry_or_renewal: "2027-01-01" });
    const incoming = makeDoc({
      id: "new",
      canonical_name: "sbi form-15h",
      physical_location: "Trunk",
      created_at: "2026-11-29T00:00:00.000Z",
    });
    const res = upsertDocument([existing], incoming);
    expect(res.updatedExisting).toBe(true);
    expect(res.documents).toHaveLength(1);
    expect(res.document.id).toBe("keep");
    expect(res.document.physical_location).toBe("Trunk");
    expect(res.document.created_at).toBe(existing.created_at);
    expect(res.document.expiry_or_renewal).toBe("2027-01-01");
  });
});

describe("undo snapshot", () => {
  const base = 1_000_000;
  const snap = createUndoSnapshot({
    token: "tok",
    previousDocuments: [makeDoc()],
    documentId: "d1",
    canonicalName: "SBI Form 15H",
    nowMs: base,
  });

  it("is valid immediately and just before 10s", () => {
    expect(isUndoValid(snap, "tok", base)).toBe(true);
    expect(isUndoValid(snap, "tok", base + 9_999)).toBe(true);
  });
  it("expires at exactly 10s and after", () => {
    expect(isUndoValid(snap, "tok", base + 10_000)).toBe(false);
    expect(isUndoValid(snap, "tok", base + 60_000)).toBe(false);
  });
  it("rejects wrong token and null snapshot", () => {
    expect(isUndoValid(snap, "other", base)).toBe(false);
    expect(isUndoValid(null, "tok", base)).toBe(false);
  });
  it("reports remaining time", () => {
    expect(undoRemainingMs(snap, base + 4_000)).toBe(6_000);
    expect(undoRemainingMs(snap, base + 20_000)).toBe(0);
    expect(undoRemainingMs(null, base)).toBe(0);
  });
  it("deep-copies previous documents", () => {
    const docs = [makeDoc()];
    const s = createUndoSnapshot({
      token: "t",
      previousDocuments: docs,
      documentId: "d1",
      canonicalName: "x",
      nowMs: 0,
    });
    docs[0]?.hinglish_aliases.push("mutated");
    expect(s.previousDocuments[0]?.hinglish_aliases).toEqual(["tax ke kagaz"]);
  });
});

describe("location helpers", () => {
  it("normalizes separators and capitalization", () => {
    expect(normalizeLocation("almirah > top shelf>  blue folder")).toBe(
      "Almirah > Top shelf > Blue folder",
    );
    expect(normalizeLocation("almirah / top shelf, blue folder")).toBe(
      "Almirah > Top shelf > Blue folder",
    );
    expect(normalizeLocation("almirah \u2192 top shelf \u203A blue folder")).toBe(
      "Almirah > Top shelf > Blue folder",
    );
  });
  it("splits and speaks segments", () => {
    expect(locationSegments("Almirah > Top shelf > Blue folder")).toEqual([
      "Almirah",
      "Top shelf",
      "Blue folder",
    ]);
    expect(spokenLocation("Almirah > Top shelf > Blue folder")).toBe("Almirah, Top shelf, Blue folder");
  });
});

describe("demo data", () => {
  it("has 4 records, one urgent, one ok, two without expiry", () => {
    const now = istNoon("2026-11-29");
    const views = toDocumentViews(buildDemoDocuments(now), now);
    expect(views).toHaveLength(4);
    const statuses = views.map((v) => v.renewal.status).sort();
    expect(statuses).toEqual(["none", "none", "ok", "urgent"]);
    for (const v of views) {
      expect(v.hinglish_aliases.length).toBeGreaterThanOrEqual(4);
      expect(v.hinglish_aliases.length).toBeLessThanOrEqual(6);
    }
  });
});
