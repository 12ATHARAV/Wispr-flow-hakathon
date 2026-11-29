import { expect } from "@playwright/test";
import type { APIRequestContext, Locator, Page } from "@playwright/test";

export const LOG_15H_TEXT = "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai";
export const SBI_LOCATION = "Almirah > Top shelf > Blue folder";
export const SBI_SPOKEN_LOCATION = "Almirah, Top shelf, Blue folder";

export const DEMO_IDS = {
  sbi: "demo-sbi-15h",
  lic: "demo-lic-jeevan-anand",
  udid: "demo-udid-card",
  bses: "demo-bses-bill",
} as const;

export const DOUBLE_TAP_GUARD_WAIT_MS = 700;

export type RenewalStatus = "none" | "ok" | "urgent" | "expired";

export interface DocView {
  id: string;
  canonical_name: string;
  category: string;
  physical_location: string;
  expiry_or_renewal: string | null;
  hinglish_aliases: string[];
  renewal: { status: RenewalStatus; days_until: number | null };
}

export interface UtteranceJson {
  intent: "LOG" | "QUERY" | "UNKNOWN";
  llm_mode: string;
  spoken_text: string;
  display_text: string;
  log: { document: DocView; updated_existing: boolean; undo: { token: string; expires_at: string } } | null;
  query: { match_type: string; matches: DocView[]; matched_aliases: Record<string, string[]> } | null;
  documents: DocView[];
}

export async function resetStore(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/demo/reset");
  expect(res.status(), "POST /api/demo/reset").toBe(200);
}

export async function loadDemo(request: APIRequestContext): Promise<DocView[]> {
  const res = await request.post("/api/demo/load");
  expect(res.status(), "POST /api/demo/load").toBe(200);
  const body = (await res.json()) as { documents: DocView[] };
  expect(body.documents).toHaveLength(4);
  return body.documents;
}

export async function listDocuments(request: APIRequestContext): Promise<DocView[]> {
  const res = await request.get("/api/documents");
  expect(res.status(), "GET /api/documents").toBe(200);
  return ((await res.json()) as { documents: DocView[] }).documents;
}

export async function postUtterance(
  request: APIRequestContext,
  text: string,
  mode: "auto" | "LOG" | "QUERY" = "auto",
): Promise<UtteranceJson> {
  const res = await request.post("/api/utterance", { data: { text, mode } });
  expect(res.status(), `POST /api/utterance ${text}`).toBe(200);
  return (await res.json()) as UtteranceJson;
}

export async function openApp(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("doc-list")).toBeVisible();
  await expect(page.getByText("List la rahe hain...")).toHaveCount(0);
}

export async function waitIdle(page: Page): Promise<void> {
  await expect(page.getByTestId("btn-log")).not.toHaveAttribute("aria-busy", "true");
  await page.waitForTimeout(DOUBLE_TAP_GUARD_WAIT_MS);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function expectSpoken(page: Page, fragment: string): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-last-spoken", new RegExp(escapeRegExp(fragment)));
}

export async function lastSpoken(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.dataset.lastSpoken ?? "");
}

export function docCard(page: Page, id: string): Locator {
  return page.locator(`[data-testid="doc-card"][data-doc-id="${id}"]`);
}

export function docCardByName(page: Page, name: string): Locator {
  return page.getByTestId("doc-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
}
