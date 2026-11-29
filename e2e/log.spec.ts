import { expect, test } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";
import {
  LOG_15H_TEXT,
  SBI_LOCATION,
  SBI_SPOKEN_LOCATION,
  docCardByName,
  expectSpoken,
  listDocuments,
  openApp,
  resetStore,
} from "./helpers";

async function assertLoggedSbi(page: Page, request: APIRequestContext) {
  const card = docCardByName(page, "SBI Form 15H");
  await expect(card).toHaveCount(1);
  await expect(page.getByTestId("doc-card")).toHaveCount(1);

  const badge = card.getByTestId("location-badge");
  await expect(badge).toContainText(/almirah/i);
  await expect(badge).toContainText(/top shelf/i);
  await expect(badge).toContainText(/blue folder/i);
  await expect(badge).toHaveText(/almirah\s*›?\s*top shelf\s*›?\s*blue folder/i);

  const pills = card.getByTestId("alias-pill");
  const pillCount = await pills.count();
  expect(pillCount).toBeGreaterThanOrEqual(4);
  expect(pillCount).toBeLessThanOrEqual(6);

  await expect(card.getByTestId("category-tab")).toContainText("Tax & Banking");
  await expect(card.getByTestId("category-tab")).toBeVisible();

  const banner = page.getByTestId("status-banner");
  await expect(banner).toContainText("SBI Form 15H");
  await expect(banner).toContainText(SBI_LOCATION);

  await expectSpoken(page, SBI_SPOKEN_LOCATION);

  const docs = await listDocuments(request);
  expect(docs).toHaveLength(1);
  const doc = docs[0];
  expect(doc).toBeDefined();
  if (!doc) return;
  expect(doc.canonical_name).toBe("SBI Form 15H");
  expect(doc.physical_location).toBe(SBI_LOCATION);
  expect(doc.category).toBe("Tax & Banking");
  expect(doc.hinglish_aliases.length).toBeGreaterThanOrEqual(4);
  expect(doc.hinglish_aliases.length).toBeLessThanOrEqual(6);
  expect(doc.expiry_or_renewal).toBeNull();
  expect(doc.renewal.status).toBe("none");
  await expect(card).toHaveAttribute("data-doc-id", doc.id);
  await expect(page.getByTestId("utterance-input")).toHaveValue("");
}

test.describe("A: log a paper by typing", () => {
  test.beforeEach(async ({ request, page }) => {
    await resetStore(request);
    await openApp(page);
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });

  test("fill + Log button saves the paper with location, aliases and category", async ({ page, request }) => {
    await page.getByTestId("utterance-input").fill(LOG_15H_TEXT);
    await page.getByTestId("btn-log").click();
    await assertLoggedSbi(page, request);
  });

  test("fill + Enter key saves the paper (auto intent)", async ({ page, request }) => {
    const input = page.getByTestId("utterance-input");
    await input.fill(LOG_15H_TEXT);
    await input.press("Enter");
    await assertLoggedSbi(page, request);
  });
});
