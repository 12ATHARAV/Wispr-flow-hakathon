import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { docCardByName, expectSpoken, listDocuments, openApp, resetStore, waitIdle } from "./helpers";
import type { UtteranceJson } from "./helpers";

async function logViaChip(page: Page): Promise<UtteranceJson> {
  const responsePromise = page.waitForResponse(
    (r) => r.url().endsWith("/api/utterance") && r.request().method() === "POST",
  );
  await page.getByTestId("chip-log-15h").click();
  const body = (await (await responsePromise).json()) as UtteranceJson;
  expect(body.log?.undo.token).toBeTruthy();
  await expect(docCardByName(page, "SBI Form 15H")).toHaveCount(1);
  return body;
}

test.describe("E: undo within 10 seconds", () => {
  test.beforeEach(async ({ request, page }) => {
    await resetStore(request);
    await openApp(page);
  });

  test("undo removes the just-logged paper and speaks a confirmation", async ({ page, request }) => {
    await logViaChip(page);
    const undo = page.getByTestId("btn-undo");
    await expect(undo).toBeVisible();
    const countdown = page.getByTestId("undo-countdown");
    const secs = Number((await countdown.textContent())?.trim());
    expect(Number.isInteger(secs)).toBe(true);
    expect(secs).toBeGreaterThan(0);
    expect(secs).toBeLessThanOrEqual(10);

    await waitIdle(page);
    await undo.click();
    await expect(page.getByTestId("doc-card")).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await expect(undo).toBeHidden();
    await expectSpoken(page, "SBI Form 15H wali entry hata di");
    await expect(page.getByTestId("status-banner")).toContainText("wali entry hata di");
    expect(await listDocuments(request)).toHaveLength(0);
  });

  test("undo disappears after 10 s and the old token returns 410", async ({ page, request }) => {
    test.setTimeout(45_000);
    const body = await logViaChip(page);
    await expect(page.getByTestId("btn-undo")).toBeVisible();
    await page.waitForTimeout(11_000);
    await expect(page.getByTestId("btn-undo")).toBeHidden();
    await expect(page.getByTestId("undo-countdown")).toHaveCount(0);

    const res = await request.post("/api/undo", { data: { token: body.log?.undo.token ?? "" } });
    expect(res.status()).toBe(410);
    const err = (await res.json()) as { error: { code: string; message: string } };
    expect(err.error.code).toBe("undo_expired");
    expect(await listDocuments(request)).toHaveLength(1);
  });
});
