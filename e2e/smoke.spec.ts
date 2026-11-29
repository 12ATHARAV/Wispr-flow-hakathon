import { expect, test } from "@playwright/test";
import { docCardByName, listDocuments, openApp, resetStore } from "./helpers";

test.describe("smoke", () => {
  test.beforeEach(async ({ request }) => {
    await resetStore(request);
  });

  test("textarea is auto-focused on load", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId("utterance-input")).toBeFocused();
    const active = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid ?? null);
    expect(active).toBe("utterance-input");
  });

  test("Shift+Enter inserts a newline, Enter submits", async ({ page, request }) => {
    await openApp(page);
    const input = page.getByTestId("utterance-input");
    await input.click();
    await page.keyboard.type("SBI Form 15H almirah ke top shelf pe");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("blue folder mein rakha hai");
    await expect(input).toHaveValue("SBI Form 15H almirah ke top shelf pe\nblue folder mein rakha hai");
    expect(await listDocuments(request)).toHaveLength(0);

    await page.keyboard.press("Enter");
    await expect(docCardByName(page, "SBI Form 15H")).toHaveCount(1);
    await expect(input).toHaveValue("");
    const docs = await listDocuments(request);
    expect(docs).toHaveLength(1);
    expect(docs[0]?.physical_location).toBe("Almirah > Top shelf > Blue folder");
    await expect(input).toBeFocused();
  });

  test("empty submit gives a spoken hint and does not call the API", async ({ page }) => {
    await openApp(page);
    let calls = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/utterance")) calls++;
    });
    await page.getByTestId("btn-query").click();
    await expect(page.getByTestId("status-banner")).toContainText("Pehle kuch boliye ya likhiye");
    await expect(page.locator("html")).toHaveAttribute("data-last-spoken", /Pehle kuch boliye/);
    expect(calls).toBe(0);
  });

  test("mic button exists and explains when speech recognition is unsupported", async ({ page }) => {
    await openApp(page);
    const mic = page.getByTestId("btn-mic");
    await expect(mic).toBeVisible();
    const supported = await page.evaluate(() => "SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    test.info().annotations.push({ type: "speech-recognition", description: supported ? "supported" : "unsupported" });
    if (supported) {
      await expect(mic).toBeEnabled();
      await expect(mic).toContainText("Mic se boliye");
      await expect(page.getByTestId("mic-unsupported")).toHaveCount(0);
    } else {
      await expect(mic).toBeDisabled();
      await expect(mic).toContainText("Mic nahi chalega");
      const msg = page.getByTestId("mic-unsupported");
      await expect(msg).toBeVisible();
      await expect(msg).toContainText("mic support nahi hai");
      await expect(mic).toHaveAttribute("aria-describedby", "mic-unsupported");
    }
  });

  test("mic button explains when SpeechRecognition is forcibly removed", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      delete w.SpeechRecognition;
      delete w.webkitSpeechRecognition;
      Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
      Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
    });
    await openApp(page);
    await expect(page.getByTestId("btn-mic")).toBeDisabled();
    await expect(page.getByTestId("mic-unsupported")).toBeVisible();
  });

  test("PWA manifest and service worker are served", async ({ request }) => {
    const m = await request.get("/manifest.webmanifest");
    expect(m.status()).toBe(200);
    const manifest = (await m.json()) as { name: string; icons: { src: string; sizes: string }[]; start_url: string };
    expect(manifest.name).toBe("KaagazBolo");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    expect(manifest.icons.some((i) => i.sizes === "512x512")).toBe(true);
    for (const icon of manifest.icons) {
      const res = await request.get(`/${icon.src.replace(/^\//, "")}`);
      expect(res.status(), `icon ${icon.src}`).toBe(200);
    }

    const sw = await request.get("/sw.js");
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toContain("javascript");
  });

  test("deep non-api path serves the SPA, unknown api path is JSON 404", async ({ request, page }) => {
    const deep = await request.get("/some/path");
    expect(deep.status()).toBe(200);
    expect(deep.headers()["content-type"]).toContain("text/html");
    expect(await deep.text()).toContain('<div id="root"');

    const nope = await request.get("/api/nope");
    expect(nope.status()).toBe(404);
    expect(nope.headers()["content-type"]).toContain("application/json");
    const body = (await nope.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("not_found");
    expect(typeof body.error.message).toBe("string");

    await page.goto("/some/path");
    await expect(page.getByTestId("utterance-input")).toBeVisible();
  });

  test("utterance validation errors are friendly JSON", async ({ request }) => {
    const empty = await request.post("/api/utterance", { data: { text: "" } });
    expect(empty.status()).toBe(400);
    expect(((await empty.json()) as { error: { code: string } }).error.code).toBe("validation_error");

    const long = await request.post("/api/utterance", { data: { text: "a".repeat(1001) } });
    expect(long.status()).toBe(400);
  });
});
