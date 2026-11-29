import { expect, test } from "@playwright/test";
import { expectSpoken, listDocuments, openApp, resetStore, waitIdle } from "./helpers";

test.describe("F: demo load / reset and key-less health", () => {
  test.beforeEach(async ({ request }) => {
    await resetStore(request);
  });

  test("demo loads 4 cards quickly via top bar, reset with confirm empties the list", async ({ page, request }) => {
    const started = Date.now();
    await openApp(page);
    await page.getByTestId("btn-demo-load").click();
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(30_000);
    await expect(page.getByTestId("doc-list")).toHaveAttribute("data-count", "4");
    await expectSpoken(page, "Demo ke 4 kagaz load ho gaye");
    expect(await listDocuments(request)).toHaveLength(4);

    await waitIdle(page);
    await page.getByTestId("btn-demo-reset").click();
    const confirm = page.getByTestId("btn-demo-reset-confirm");
    await expect(confirm).toBeVisible();
    await confirm.click();
    await expect(page.getByTestId("doc-card")).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await expect(page.getByTestId("btn-demo-load")).toBeVisible();
    await expectSpoken(page, "Sab kagaz hata diye");
    expect(await listDocuments(request)).toHaveLength(0);
  });

  test("empty-state demo button also loads 4 cards", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("btn-demo-load-empty").click();
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
    await expect(page.getByTestId("empty-state")).toHaveCount(0);
  });

  test("reset can be cancelled", async ({ page, request }) => {
    await request.post("/api/demo/load");
    await openApp(page);
    await page.getByTestId("btn-demo-reset").click();
    await page.getByTestId("btn-demo-reset-cancel").click();
    await expect(page.getByTestId("btn-demo-reset-confirm")).toHaveCount(0);
    await expect(page.getByTestId("doc-card")).toHaveCount(4);
  });

  test("health reports missing key and UI shows key banner", async ({ page, request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const health = (await res.json()) as { ok: boolean; llm_mode: string; keys_missing: string[]; message: string };
    expect(health.ok).toBe(true);
    expect(health.keys_missing).toContain("GEMINI_API_KEY");
    expect(health.llm_mode).toBe("fallback");
    expect(JSON.stringify(health)).not.toMatch(/AIza/);

    await openApp(page);
    const banner = page.getByTestId("key-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Gemini key not set");
  });
});
