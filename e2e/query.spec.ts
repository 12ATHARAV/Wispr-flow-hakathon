import { expect, test } from "@playwright/test";
import {
  DEMO_IDS,
  SBI_SPOKEN_LOCATION,
  docCard,
  docCardByName,
  expectSpoken,
  listDocuments,
  loadDemo,
  openApp,
  resetStore,
  waitIdle,
} from "./helpers";

test.describe("B: query by colloquial description", () => {
  test("log via chip, then 'Papa ke tax ke kagaz' chip finds SBI Form 15H", async ({ page, request }) => {
    await resetStore(request);
    await openApp(page);

    await page.getByTestId("chip-log-15h").click();
    await expect(docCardByName(page, "SBI Form 15H")).toHaveCount(1);
    await waitIdle(page);

    await page.getByTestId("chip-query-papa-tax").click();
    const banner = page.getByTestId("status-banner");
    await expect(banner).toContainText("SBI Form 15H");
    await expect(banner).toHaveAttribute("data-tone", "ok");

    const matched = page.getByTestId("matched-alias");
    await expect(matched.first()).toBeVisible();
    expect(await matched.count()).toBeGreaterThanOrEqual(1);

    const card = docCardByName(page, "SBI Form 15H");
    await expect(card).toHaveAttribute("data-highlighted", "true");
    await expect(card.getByTestId("found-stamp")).toBeVisible();
    await expect(card.locator('[data-testid="alias-pill"][data-matched="true"]').first()).toBeVisible();

    await expectSpoken(page, "SBI Form 15H");
    await expectSpoken(page, SBI_SPOKEN_LOCATION);
    expect(await listDocuments(request)).toHaveLength(1);
  });

  test("on demo data the matched alias is 'Papa ke tax ke kagaz'", async ({ page, request }) => {
    await loadDemo(request);
    await openApp(page);
    await expect(page.getByTestId("doc-card")).toHaveCount(4);

    await page.getByTestId("chip-query-papa-tax").click();
    const banner = page.getByTestId("status-banner");
    await expect(banner).toContainText("SBI Form 15H");
    await expect(page.getByTestId("matched-alias")).toHaveText(["Papa ke tax ke kagaz"]);

    const sbi = docCard(page, DEMO_IDS.sbi);
    await expect(sbi).toHaveAttribute("data-highlighted", "true");
    await expect(sbi.getByTestId("found-stamp")).toBeVisible();
    await expect(sbi.locator('[data-testid="alias-pill"][data-matched="true"]')).toHaveText(["Papa ke tax ke kagaz"]);
    for (const other of [DEMO_IDS.lic, DEMO_IDS.udid, DEMO_IDS.bses]) {
      await expect(docCard(page, other)).toHaveAttribute("data-highlighted", "false");
    }

    await expect(page.getByTestId("match-card")).toHaveCount(1);
    await expectSpoken(page, SBI_SPOKEN_LOCATION);
  });
});
