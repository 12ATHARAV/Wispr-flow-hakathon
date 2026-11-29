import { expect, test } from "@playwright/test";
import { DEMO_IDS, docCard, docCardByName, expectSpoken, loadDemo, openApp, postUtterance } from "./helpers";

test.describe("D: renewal status", () => {
  test("demo data: LIC urgent with chip, SBI none without chip, UDID ok", async ({ page, request }) => {
    const docs = await loadDemo(request);
    const lic = docs.find((d) => d.id === DEMO_IDS.lic);
    expect(lic?.renewal.status).toBe("urgent");
    expect(lic?.renewal.days_until).toBe(12);

    await openApp(page);
    const licCard = docCard(page, DEMO_IDS.lic);
    await expect(licCard).toHaveAttribute("data-renewal-status", "urgent");
    const licChip = licCard.getByTestId("renewal-chip");
    await expect(licChip).toBeVisible();
    await expect(licChip).toHaveAttribute("data-status", "urgent");
    await expect(licChip).toContainText("12 din baaki");

    const sbiCard = docCard(page, DEMO_IDS.sbi);
    await expect(sbiCard).toHaveAttribute("data-renewal-status", "none");
    await expect(sbiCard.getByTestId("renewal-chip")).toHaveCount(0);

    await expect(docCard(page, DEMO_IDS.bses)).toHaveAttribute("data-renewal-status", "none");
    await expect(docCard(page, DEMO_IDS.bses).getByTestId("renewal-chip")).toHaveCount(0);

    const udidCard = docCard(page, DEMO_IDS.udid);
    await expect(udidCard).toHaveAttribute("data-renewal-status", "ok");
    await expect(udidCard.getByTestId("renewal-chip")).toHaveAttribute("data-status", "ok");

    const section = page.getByTestId("renewal-section");
    await expect(section).toBeVisible();
    await expect(section.getByTestId("renewal-item")).toHaveCount(1);
    await expect(section.locator(`[data-testid="renewal-item"][data-doc-id="${DEMO_IDS.lic}"]`)).toBeVisible();

    await page.getByTestId("btn-renewal-speak").click();
    await expectSpoken(page, "LIC Jeevan Anand Policy ka renewal 12 din mein hai");
  });

  test("an expired paper (past date) is marked expired with distinct visible text", async ({ page, request }) => {
    await loadDemo(request);
    const res = await postUtterance(request, "Purana passport trunk mein rakha hai, expiry 1 January 2020", "LOG");
    expect(res.intent).toBe("LOG");
    const doc = res.log?.document;
    expect(doc?.expiry_or_renewal).toBe("2020-01-01");
    expect(doc?.renewal.status).toBe("expired");
    expect(doc?.physical_location).toBe("Trunk");
    expect(res.spoken_text).toContain("expire ho chuka hai");

    await openApp(page);
    const card = docCardByName(page, "Purana Passport");
    await expect(card).toHaveAttribute("data-renewal-status", "expired");
    await expect(card.getByText("Expired", { exact: true })).toBeVisible();
    const chip = card.getByTestId("renewal-chip");
    await expect(chip).toHaveAttribute("data-status", "expired");
    await expect(chip).toContainText(/Expired · \d+ din pehle/);

    await expect(page.getByTestId("doc-card").first()).toHaveAttribute("data-renewal-status", "expired");
    await expect(page.getByTestId("doc-card").nth(1)).toHaveAttribute("data-renewal-status", "urgent");

    const section = page.getByTestId("renewal-section");
    await expect(section).toBeVisible();
    await expect(section.getByTestId("renewal-item")).toHaveCount(2);
    await expect(section.locator(`[data-testid="renewal-item"][data-doc-id="${DEMO_IDS.lic}"]`)).toBeVisible();
    await expect(section.locator(`[data-testid="renewal-item"][data-doc-id="${doc?.id ?? ""}"]`)).toContainText(
      "Expired",
    );
  });

  test("numeric date format 1/1/2020 is also parsed as expired", async ({ request }) => {
    await loadDemo(request);
    const res = await postUtterance(request, "Voter card dabbe mein rakha hai, expiry 1/1/2020", "LOG");
    expect(res.log?.document.expiry_or_renewal).toBe("2020-01-01");
    expect(res.log?.document.renewal.status).toBe("expired");
  });
});
