import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import {
  DEMO_IDS,
  LOG_15H_TEXT,
  docCardByName,
  expectSpoken,
  loadDemo,
  openApp,
  resetStore,
  waitIdle,
} from "./helpers";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag2aaa"];

async function runAxe(page: Page, label: string, testInfo: TestInfo): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const report = results.violations
    .map((v) => {
      const nodes = v.nodes
        .slice(0, 8)
        .map((n) => `    - ${n.target.join(" ")}\n      ${(n.failureSummary ?? "").replace(/\n/g, "\n      ")}`)
        .join("\n");
      return `  [${v.impact ?? "n/a"}] ${v.id}: ${v.help} (${v.nodes.length} node(s))\n${nodes}`;
    })
    .join("\n");
  await testInfo.attach(`axe-${label}.json`, {
    body: JSON.stringify(
      { violations: results.violations, passes: results.passes.length, incomplete: results.incomplete.map((i) => i.id) },
      null,
      2,
    ),
    contentType: "application/json",
  });
  console.log(
    `[axe ${testInfo.project.name} / ${label}] violations=${results.violations.length} passes=${results.passes.length} incomplete=${results.incomplete.length}`,
  );
  expect(results.violations, `axe violations (${label}):\n${report}`).toEqual([]);
}

interface TargetInfo {
  label: string;
  width: number;
  height: number;
}

async function collectTapTargets(page: Page): Promise<TargetInfo[]> {
  return page.evaluate(() => {
    const out: { label: string; width: number; height: number }[] = [];
    const nodes = document.querySelectorAll<HTMLElement>('button, a[href], textarea, input, select, [role="button"]');
    for (const el of nodes) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (r.width <= 1 && r.height <= 1) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const visuallyHidden =
        (cs.position === "absolute" && cs.clipPath.startsWith("inset(50%")) || cs.clip === "rect(0px, 0px, 0px, 0px)";
      if (visuallyHidden) continue;
      const label = el.dataset.testid ?? `${el.tagName.toLowerCase()}:${(el.textContent ?? "").trim().slice(0, 40)}`;
      out.push({ label, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 });
    }
    return out;
  });
}

async function assertTapTargets(page: Page, label: string): Promise<void> {
  const targets = await collectTapTargets(page);
  expect(targets.length, `tap targets found (${label})`).toBeGreaterThan(3);
  const small = targets.filter((t) => t.width < 56 || t.height < 56);
  expect(small, `targets smaller than 56x56 (${label}): ${JSON.stringify(small)}`).toEqual([]);
  for (const id of ["btn-log", "btn-query"]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, `${id} box`).not.toBeNull();
    expect(box?.height ?? 0, `${id} height`).toBeGreaterThanOrEqual(72);
  }
}

async function assertFontSizes(page: Page, label: string): Promise<void> {
  const offenders = await page.evaluate(() => {
    const out: { tag: string; text: string; fontSize: string }[] = [];
    const sel = "p, span, button, label, li, h1, h2, h3, h4, h5, h6, a, textarea, mark";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[aria-hidden="true"]')) continue;
      const ownText =
        el instanceof HTMLTextAreaElement
          ? "textarea"
          : Array.from(el.childNodes)
              .filter((n) => n.nodeType === Node.TEXT_NODE)
              .map((n) => n.textContent ?? "")
              .join("")
              .trim();
      if (!ownText) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (parseFloat(cs.fontSize) < 18) {
        out.push({ tag: el.tagName.toLowerCase(), text: ownText.slice(0, 50), fontSize: cs.fontSize });
      }
    }
    return out;
  });
  expect(offenders, `text below 18px (${label}): ${JSON.stringify(offenders)}`).toEqual([]);
}

async function runningAnimations(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => {
        const timing = a.effect?.getComputedTiming();
        const duration = typeof timing?.duration === "number" ? timing.duration : 0;
        return duration > 1 || timing?.iterations === Infinity;
      })
      .map((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const target = effect?.target as HTMLElement | null | undefined;
        const name =
          "animationName" in a
            ? `animation:${String((a as CSSAnimation).animationName)}`
            : "transitionProperty" in a
              ? `transition:${String((a as CSSTransition).transitionProperty)}`
              : "web-animation";
        const where = target
          ? `${target.tagName.toLowerCase()}[${target.dataset.testid ?? target.getAttribute("class")?.slice(0, 80) ?? ""}]`
          : "?";
        const duration = String(effect?.getComputedTiming().duration ?? "?");
        return `${name} on ${where} (${a.playState}, ${duration}ms)`;
      }),
  );
}

async function assertNoHorizontalScroll(page: Page, label: string): Promise<void> {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(m.scrollWidth, `horizontal overflow (${label}) ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.clientWidth);
}

async function queryPapa(page: Page): Promise<void> {
  await page.getByTestId("chip-query-papa-tax").click();
  await expect(page.getByTestId("matched-alias").first()).toBeVisible();
  await waitIdle(page);
}

async function queryMummy(page: Page): Promise<void> {
  await page.getByTestId("chip-query-mummy").click();
  await expect(page.getByTestId("match-card")).toHaveCount(2);
  await waitIdle(page);
}

test.describe("G: accessibility", () => {
  test.describe("axe-core WCAG 2.x A/AA/AAA", () => {
    test("empty state", async ({ page, request }, testInfo) => {
      await resetStore(request);
      await openApp(page);
      await runAxe(page, "empty", testInfo);
    });

    test("demo loaded", async ({ page, request }, testInfo) => {
      await loadDemo(request);
      await openApp(page);
      await expect(page.getByTestId("doc-card")).toHaveCount(4);
      await runAxe(page, "demo", testInfo);
    });

    test("after a query (Papa) with highlighted alias", async ({ page, request }, testInfo) => {
      await loadDemo(request);
      await openApp(page);
      await queryPapa(page);
      await runAxe(page, "query", testInfo);
    });

    test("after an ambiguous query (Mummy)", async ({ page, request }, testInfo) => {
      await loadDemo(request);
      await openApp(page);
      await queryMummy(page);
      await runAxe(page, "ambiguous", testInfo);
    });

    test("with undo bar and expired card visible", async ({ page, request }, testInfo) => {
      await loadDemo(request);
      await request.post("/api/utterance", {
        data: { text: "Purana passport trunk mein rakha hai, expiry 1 January 2020", mode: "LOG" },
      });
      await openApp(page);
      await page.getByTestId("chip-log-15h").click();
      await expect(page.getByTestId("btn-undo")).toBeVisible();
      await runAxe(page, "undo-expired", testInfo);
    });
  });

  test("text-size button accessible name contains its visible label (WCAG 2.5.3)", async ({
    page,
    request,
  }) => {
    await resetStore(request);
    await openApp(page);
    const results = await new AxeBuilder({ page })
      .include('[data-testid="btn-text-size"]')
      .withRules(["label-content-name-mismatch"])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test("skip link is a large target when focused", async ({ page, request }) => {
    await resetStore(request);
    await openApp(page);
    await expect(page.getByTestId("utterance-input")).toBeFocused();
    const skip = page.getByRole("link", { name: "Seedha kaam par jaayein" });
    for (let i = 0; i < 10; i++) {
      if (await skip.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Shift+Tab");
    }
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    const padding = await skip.evaluate((el) => getComputedStyle(el).padding);
    test.info().annotations.push({ type: "skip-link-padding", description: padding });
    const box = await skip.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(56);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(56);
  });

  test("tap targets >= 56px (primary >= 72px) across states", async ({ page, request }) => {
    await resetStore(request);
    await openApp(page);
    await assertTapTargets(page, "empty");

    await page.getByTestId("utterance-input").fill(LOG_15H_TEXT);
    await page.getByTestId("btn-log").click();
    await expect(page.getByTestId("btn-undo")).toBeVisible();
    await assertTapTargets(page, "undo bar");
    await waitIdle(page);

    await request.post("/api/demo/load");
    await openApp(page);
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    await assertTapTargets(page, "demo");

    await queryMummy(page);
    await assertTapTargets(page, "ambiguous");

    await page.getByTestId("btn-demo-reset").click();
    await expect(page.getByTestId("btn-demo-reset-confirm")).toBeVisible();
    await page.locator('[data-testid="btn-delete-doc"]').first().click();
    await expect(page.getByTestId("btn-delete-confirm")).toBeVisible();
    await assertTapTargets(page, "confirm dialogs");
  });

  test("all visible text is >= 18px across states", async ({ page, request }) => {
    await resetStore(request);
    await openApp(page);
    await assertFontSizes(page, "empty");

    await request.post("/api/demo/load");
    await request.post("/api/utterance", {
      data: { text: "Purana passport trunk mein rakha hai, expiry 1 January 2020", mode: "LOG" },
    });
    await openApp(page);
    await page.getByTestId("chip-log-15h").click();
    await expect(page.getByTestId("btn-undo")).toBeVisible();
    await assertFontSizes(page, "demo + undo + expired");
    await waitIdle(page);

    await queryMummy(page);
    await assertFontSizes(page, "ambiguous");
  });

  test("no horizontal scroll at 360px", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "360px viewport only");
    await resetStore(request);
    await openApp(page);
    await assertNoHorizontalScroll(page, "empty");

    await request.post("/api/demo/load");
    await request.post("/api/utterance", {
      data: { text: "Purana passport trunk mein rakha hai, expiry 1 January 2020", mode: "LOG" },
    });
    await openApp(page);
    await assertNoHorizontalScroll(page, "demo + expired");

    await page.getByTestId("chip-log-15h").click();
    await expect(page.getByTestId("btn-undo")).toBeVisible();
    await assertNoHorizontalScroll(page, "undo");
    await waitIdle(page);

    await queryMummy(page);
    await assertNoHorizontalScroll(page, "ambiguous");

    await page.getByTestId("btn-demo-reset").click();
    await expect(page.getByTestId("btn-demo-reset-confirm")).toBeVisible();
    await assertNoHorizontalScroll(page, "reset confirm");

    await page.getByTestId("btn-text-size").click();
    await page.getByTestId("btn-text-size").click();
    await assertNoHorizontalScroll(page, "largest text size");
  });

  test("zero-keyboard flow with taps only: demo -> chip query -> pick -> replay", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "touch project only");
    await resetStore(request);
    await openApp(page);

    await page.getByTestId("btn-demo-load-empty").tap();
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    await waitIdle(page);

    await page.getByTestId("chip-query-mummy").tap();
    await expect(page.getByTestId("match-card")).toHaveCount(2);
    await expectSpoken(page, "Kaunsa chahiye");

    await page.getByTestId(`btn-pick-${DEMO_IDS.lic}`).tap();
    await expectSpoken(page, "Steel almirah, Locker, Laal file");
    const countBefore = await page.evaluate(() => window.__kaagazSpoken?.length ?? 0);

    await page.getByTestId("btn-replay").tap();
    await expect
      .poll(() => page.evaluate(() => window.__kaagazSpoken?.length ?? 0))
      .toBe(countBefore + 1);
    const spoken = await page.evaluate(() => window.__kaagazSpoken ?? []);
    expect(spoken[spoken.length - 1]).toContain("Steel almirah, Locker, Laal file");
    expect(spoken[spoken.length - 1]).toBe(spoken[spoken.length - 2]);
  });

  test("keyboard focus is clearly visible on every tab stop (incl. btn-log)", async ({ page, request }) => {
    await loadDemo(request);
    await openApp(page);
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    const stops: { id: string; outlineStyle: string; outlineWidth: string; boxShadow: string }[] = [];
    let reachedLog = false;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        return {
          id: el.dataset.testid ?? `${el.tagName.toLowerCase()}:${(el.textContent ?? "").trim().slice(0, 30)}`,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          boxShadow: cs.boxShadow,
        };
      });
      if (!info) continue;
      stops.push(info);
      if (info.id === "btn-log") reachedLog = true;
    }
    expect(reachedLog, `btn-log reachable by Tab; stops: ${stops.map((s) => s.id).join(", ")}`).toBe(true);
    const log = stops.find((s) => s.id === "btn-log");
    expect(log?.outlineStyle).not.toBe("none");
    expect(parseFloat(log?.outlineWidth ?? "0")).toBeGreaterThanOrEqual(2);
    const invisible = stops.filter((s) => s.outlineStyle === "none" || parseFloat(s.outlineWidth) === 0);
    expect(invisible, `tab stops without a visible focus outline: ${JSON.stringify(invisible)}`).toEqual([]);
  });

  test.describe("reduced motion", () => {
    test("no perceptible (>1ms) animations with prefers-reduced-motion: reduce, even while busy", async ({ page, request }) => {
      await resetStore(request);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("**/api/utterance", async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.continue();
      });
      await openApp(page);
      expect(await runningAnimations(page), "after load").toEqual([]);

      await page.getByTestId("utterance-input").fill(LOG_15H_TEXT);
      await page.getByTestId("btn-log").click();
      await expect(page.getByTestId("btn-log")).toHaveAttribute("aria-busy", "true");
      await expect(page.getByTestId("btn-log")).toContainText("Soch rahe hain");
      expect(await runningAnimations(page), "while busy").toEqual([]);
      const spinnerVisible = await page.getByTestId("btn-log").locator("svg").first().isVisible();
      expect(spinnerVisible).toBe(false);

      await expect(docCardByName(page, "SBI Form 15H")).toHaveCount(1);
      expect(await runningAnimations(page), "right after the card appears").toEqual([]);
      await expect(page.getByTestId("btn-undo")).toBeVisible();
      await page.waitForTimeout(500);
      expect(await runningAnimations(page), "after log with undo countdown").toEqual([]);
    });

    test("sanity: spinner does animate without reduced motion", async ({ page, request }) => {
      await resetStore(request);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.route("**/api/utterance", async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.continue();
      });
      await openApp(page);
      await page.getByTestId("utterance-input").fill(LOG_15H_TEXT);
      await page.getByTestId("btn-log").click();
      await expect(page.getByTestId("btn-log")).toHaveAttribute("aria-busy", "true");
      expect((await runningAnimations(page)).length).toBeGreaterThan(0);
      await expect(docCardByName(page, "SBI Form 15H")).toHaveCount(1);
    });
  });
});
