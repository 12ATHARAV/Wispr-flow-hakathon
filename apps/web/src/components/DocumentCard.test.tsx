// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { buildDemoDocuments, toDocumentViews } from "@kaagaz/shared";
import type { DocumentView } from "@kaagaz/shared";
import { DocumentCard } from "./DocumentCard";

const NOW = new Date("2026-11-29T06:00:00.000Z");

function demo(id: string): DocumentView {
  const doc = toDocumentViews(buildDemoDocuments(NOW), NOW).find((d) => d.id === id);
  if (!doc) throw new Error(`missing demo doc ${id}`);
  return doc;
}

afterEach(() => cleanup());

describe("DocumentCard", () => {
  it("renders an urgent card with days remaining and the location badge", () => {
    const doc = demo("demo-lic-jeevan-anand");
    render(<DocumentCard doc={doc} onSpeak={() => {}} onDelete={() => {}} />);
    const card = screen.getByTestId("doc-card");
    expect(card.dataset.renewalStatus).toBe("urgent");
    expect(screen.getByTestId("renewal-chip").textContent).toContain("12 din baaki");
    const badge = screen.getByTestId("location-badge");
    expect(badge.textContent).toContain("Steel almirah");
    expect(badge.textContent).toContain("Laal file");
    expect(screen.getAllByTestId("alias-pill")).toHaveLength(doc.hinglish_aliases.length);
  });

  it("renders an expired card distinctly", () => {
    const base = demo("demo-lic-jeevan-anand");
    const doc: DocumentView = {
      ...base,
      expiry_or_renewal: "2026-11-26",
      renewal: { status: "expired", days_until: -3 },
    };
    render(<DocumentCard doc={doc} onSpeak={() => {}} onDelete={() => {}} />);
    expect(screen.getByTestId("doc-card").dataset.renewalStatus).toBe("expired");
    expect(screen.getByTestId("renewal-chip").textContent).toContain("Expired · 3 din pehle");
    expect(screen.getByText("Expired")).toBeTruthy();
  });

  it("renders no renewal chip when there is no date", () => {
    render(<DocumentCard doc={demo("demo-sbi-15h")} onSpeak={() => {}} onDelete={() => {}} />);
    expect(screen.getByTestId("doc-card").dataset.renewalStatus).toBe("none");
    expect(screen.queryByTestId("renewal-chip")).toBeNull();
  });

  it("highlights matched aliases and shows the Mila stamp", () => {
    render(
      <DocumentCard
        doc={demo("demo-sbi-15h")}
        highlighted
        matchedAliases={["papa ke tax ke kagaz"]}
        onSpeak={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByTestId("found-stamp").textContent).toBe("Mila!");
    const matched = screen.getAllByTestId("alias-pill").filter((el) => el.dataset.matched === "true");
    expect(matched.map((el) => el.textContent)).toEqual(["Papa ke tax ke kagaz"]);
  });

  it("speaks and asks for confirmation before deleting", () => {
    const onSpeak = vi.fn();
    const onDelete = vi.fn();
    const doc = demo("demo-bses-bill");
    render(<DocumentCard doc={doc} onSpeak={onSpeak} onDelete={onDelete} />);
    fireEvent.click(screen.getByTestId("btn-speak-doc"));
    expect(onSpeak).toHaveBeenCalledWith(doc);
    fireEvent.click(screen.getByTestId("btn-delete-doc"));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("btn-delete-confirm"));
    expect(onDelete).toHaveBeenCalledWith(doc);
  });
});
