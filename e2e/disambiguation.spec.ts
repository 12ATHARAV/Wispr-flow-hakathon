import { expect, test } from "@playwright/test";
import { DEMO_IDS, docCard, expectSpoken, loadDemo, openApp } from "./helpers";

test.describe("C: ambiguous query asks which one", () => {
  test.beforeEach(async ({ request, page }) => {
    await loadDemo(request);
    await openApp(page);
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    await page.getByTestId("chip-query-mummy").click();
    await expectSpoken(page, "Kaunsa chahiye");
  });

  test("shows LIC and UDID match cards with pick buttons", async ({ page }) => {
    const cards = page.getByTestId("match-card");
    await expect(cards).toHaveCount(2);
    const ids = await cards.evaluateAll((els) => els.map((e) => e.getAttribute("data-doc-id")));
    expect(ids.sort()).toEqual([DEMO_IDS.lic, DEMO_IDS.udid].sort());
    await expect(page.getByTestId(`btn-pick-${DEMO_IDS.lic}`)).toBeVisible();
    await expect(page.getByTestId(`btn-pick-${DEMO_IDS.udid}`)).toBeVisible();
    await expect(page.getByTestId("status-banner")).toHaveAttribute("data-tone", "warn");
    await expect(page.getByTestId("status-banner")).toContainText("Kaunsa chahiye");
    await expect(docCard(page, DEMO_IDS.lic)).toHaveAttribute("data-highlighted", "true");
    await expect(docCard(page, DEMO_IDS.udid)).toHaveAttribute("data-highlighted", "true");
    await expect(docCard(page, DEMO_IDS.sbi)).toHaveAttribute("data-highlighted", "false");
  });

  test("picking LIC speaks its location", async ({ page }) => {
    const pick = page.getByTestId(`btn-pick-${DEMO_IDS.lic}`);
    await pick.click();
    await expectSpoken(page, "LIC Jeevan Anand Policy yahan rakha hai");
    await expectSpoken(page, "Steel almirah, Locker, Laal file");
    await expect(pick).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("status-banner")).toContainText("Steel almirah");
    await expect(docCard(page, DEMO_IDS.lic)).toHaveAttribute("data-highlighted", "true");
    await expect(docCard(page, DEMO_IDS.udid)).toHaveAttribute("data-highlighted", "false");
  });

  test("picking UDID speaks its location", async ({ page }) => {
    await page.getByTestId(`btn-pick-${DEMO_IDS.udid}`).click();
    await expectSpoken(page, "UDID Disability Card yahan rakha hai");
    await expectSpoken(page, "Pooja ghar ke paas drawer, Plastic cover");
  });
});
