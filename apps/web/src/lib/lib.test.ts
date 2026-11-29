// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { computeUndoDeadline, remainingFraction, remainingMs, secondsLeft } from "./undo";
import { pickVoice } from "./voice";
import { applyTextSize, nextTextSize, parseTextSize } from "./textSize";
import { renewalLabel } from "./renewal";
import { recordSpoken } from "./spoken";

describe("undo countdown", () => {
  const t0 = Date.parse("2026-11-29T10:00:00.000Z");

  it("uses the server deadline when it is inside the 10 s window", () => {
    const expires = new Date(t0 + 8_000).toISOString();
    expect(computeUndoDeadline(expires, t0)).toBe(t0 + 8_000);
  });

  it("caps at 10 s from receipt when the server clock is ahead", () => {
    const expires = new Date(t0 + 60_000).toISOString();
    expect(computeUndoDeadline(expires, t0)).toBe(t0 + 10_000);
  });

  it("falls back to 10 s from receipt when the server deadline is already past or invalid", () => {
    expect(computeUndoDeadline(new Date(t0 - 5_000).toISOString(), t0)).toBe(t0 + 10_000);
    expect(computeUndoDeadline("not-a-date", t0)).toBe(t0 + 10_000);
  });

  it("computes seconds and fraction remaining", () => {
    const deadline = t0 + 10_000;
    expect(secondsLeft(deadline, t0)).toBe(10);
    expect(secondsLeft(deadline, t0 + 100)).toBe(10);
    expect(secondsLeft(deadline, t0 + 9_001)).toBe(1);
    expect(secondsLeft(deadline, t0 + 10_000)).toBe(0);
    expect(remainingMs(deadline, t0 + 12_000)).toBe(0);
    expect(remainingFraction(deadline, 10_000, t0 + 2_500)).toBeCloseTo(0.75);
    expect(remainingFraction(deadline, 10_000, t0 - 1_000)).toBe(1);
  });
});

describe("pickVoice", () => {
  const v = (lang: string, name = lang, isDefault = false) => ({ lang, name, default: isDefault });

  it("prefers hi-IN, then any hi, then en-IN, then default", () => {
    expect(pickVoice([v("en-US", "a", true), v("en-IN"), v("hi"), v("hi-IN")])?.lang).toBe("hi-IN");
    expect(pickVoice([v("en-US", "a", true), v("en-IN"), v("hi_IN")])?.lang).toBe("hi_IN");
    expect(pickVoice([v("en-US", "a", true), v("en-IN"), v("hi")])?.lang).toBe("hi");
    expect(pickVoice([v("en-US", "a", true), v("en-IN")])?.lang).toBe("en-IN");
    expect(pickVoice([v("en-US"), v("fr-FR", "b", true)])?.name).toBe("b");
    expect(pickVoice([v("en-US"), v("fr-FR")])?.lang).toBe("en-US");
    expect(pickVoice([])).toBeNull();
  });
});

describe("text size", () => {
  it("cycles 100 -> 115 -> 130 -> 100", () => {
    expect(nextTextSize("100")).toBe("115");
    expect(nextTextSize("115")).toBe("130");
    expect(nextTextSize("130")).toBe("100");
  });

  it("parses unknown values to 100 and applies to the root", () => {
    expect(parseTextSize(null)).toBe("100");
    expect(parseTextSize("999")).toBe("100");
    expect(parseTextSize("130")).toBe("130");
    applyTextSize("115");
    expect(document.documentElement.dataset.textSize).toBe("115");
  });
});

describe("renewalLabel", () => {
  it("formats urgent, expired, ok and none", () => {
    expect(renewalLabel({ renewal: { status: "urgent", days_until: 12 }, expiry_or_renewal: "2026-12-11" })).toBe(
      "12 din baaki",
    );
    expect(renewalLabel({ renewal: { status: "urgent", days_until: 0 }, expiry_or_renewal: "2026-11-29" })).toBe(
      "Aaj renewal hai",
    );
    expect(renewalLabel({ renewal: { status: "expired", days_until: -3 }, expiry_or_renewal: "2026-11-26" })).toBe(
      "Expired · 3 din pehle",
    );
    expect(renewalLabel({ renewal: { status: "ok", days_until: 100 }, expiry_or_renewal: "2027-03-09" })).toBe(
      "Renewal: 9 Mar 2027",
    );
    expect(renewalLabel({ renewal: { status: "none", days_until: null }, expiry_or_renewal: null })).toBeNull();
  });
});

describe("recordSpoken", () => {
  it("exposes spoken text for e2e assertions", () => {
    window.__kaagazSpoken = [];
    recordSpoken("Namaste");
    expect(document.documentElement.dataset.lastSpoken).toBe("Namaste");
    expect(window.__kaagazSpoken).toEqual(["Namaste"]);
  });

  it("keeps only the last 20 spoken entries", () => {
    window.__kaagazSpoken = [];
    for (let i = 0; i < 25; i++) recordSpoken(`line ${i}`);
    expect(window.__kaagazSpoken).toHaveLength(20);
    expect(window.__kaagazSpoken?.[0]).toBe("line 5");
    expect(document.documentElement.dataset.lastSpoken).toBe("line 24");
  });
});
