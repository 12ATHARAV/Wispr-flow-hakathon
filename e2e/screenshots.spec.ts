import path from "node:path";
import { expect, test } from "@playwright/test";
import { DEMO_IDS, docCard, loadDemo, openApp, resetStore } from "./helpers";

const OUT_DIR = path.join(process.cwd(), "docs", "screenshots");

test.describe("screenshots @screenshots", () => {
  test("desktop: demo loaded", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop only");
    await loadDemo(request);
    await openApp(page);
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    await page.screenshot({ path: path.join(OUT_DIR, "desktop-demo.png"), fullPage: true, animations: "disabled" });
  });

  test("desktop: Papa query with highlighted alias", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop only");
    await loadDemo(request);
    await openApp(page);
    await page.getByTestId("chip-query-papa-tax").click();
    await expect(page.getByTestId("matched-alias").first()).toBeVisible();
    await expect(docCard(page, DEMO_IDS.sbi).getByTestId("found-stamp")).toBeVisible();
    await page.screenshot({ path: path.join(OUT_DIR, "desktop-query.png"), fullPage: true, animations: "disabled" });
  });

  test("mobile 360: empty home", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "mobile only");
    await resetStore(request);
    await openApp(page);
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await page.screenshot({ path: path.join(OUT_DIR, "mobile-360-home.png"), fullPage: true, animations: "disabled" });
  });

  test("mobile 360: ambiguous Mummy query", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-360", "mobile only");
    await loadDemo(request);
    await openApp(page);
    await page.getByTestId("chip-query-mummy").click();
    await expect(page.getByTestId("match-card")).toHaveCount(2);
    await page.screenshot({
      path: path.join(OUT_DIR, "mobile-360-ambiguous.png"),
      fullPage: true,
      animations: "disabled",
    });
  });
});
