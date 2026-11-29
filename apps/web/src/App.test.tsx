// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { buildDemoDocuments, buildLogSpeech, toDocumentViews } from "@kaagaz/shared";
import type { DocumentView, HealthResponse, UtteranceResponse } from "@kaagaz/shared";
import { App } from "./App";

const NOW = new Date();
const demoViews: DocumentView[] = toDocumentViews(buildDemoDocuments(NOW), NOW);
const today = NOW.toISOString().slice(0, 10);

const health: HealthResponse = {
  ok: true,
  llm_mode: "fallback",
  model: null,
  keys_missing: ["GEMINI_API_KEY"],
  message: "offline",
  version: "0.1.0",
  documents: demoViews.length,
  today,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let routes: Record<string, (init?: RequestInit) => Response>;

beforeEach(() => {
  window.localStorage.clear();
  window.__kaagazSpoken = [];
  routes = {
    "GET /api/health": () => json(health),
    "GET /api/documents": () => json({ today, documents: demoViews }),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${String(input)}`;
      const handler = routes[key];
      if (!handler) return json({ error: { code: "not_found", message: "nahi mila" } }, 404);
      return handler(init);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("loads documents, shows the key banner and the renewal section", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByTestId("doc-card")).toHaveLength(4));
    expect(screen.getByTestId("key-banner")).toBeTruthy();
    expect(screen.getByTestId("renewal-section")).toBeTruthy();
    expect(screen.getByTestId("btn-demo-reset")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId("utterance-input"));
  });

  it("submits a chip, speaks the response and shows a counting-down undo", async () => {
    const doc = demoViews[0];
    if (!doc) throw new Error("no demo doc");
    const spoken = buildLogSpeech(doc, true);
    let sentBody: unknown = null;
    routes["POST /api/utterance"] = (init) => {
      sentBody = JSON.parse(String(init?.body));
      const body: UtteranceResponse = {
        intent: "LOG",
        llm_mode: "fallback",
        spoken_text: spoken,
        display_text: "SBI Form 15H: Almirah > Top shelf > Blue folder",
        notice: null,
        log: {
          document: doc,
          updated_existing: true,
          undo: { token: "tok-1", expires_at: new Date(Date.now() + 10_000).toISOString() },
        },
        query: null,
        documents: demoViews,
      };
      return json(body);
    };
    routes["POST /api/undo"] = () => json({ error: { code: "undo_expired", message: "expired" } }, 410);

    render(<App />);
    await waitFor(() => expect(screen.getAllByTestId("doc-card")).toHaveLength(4));
    fireEvent.click(screen.getByTestId("chip-log-15h"));

    await waitFor(() => expect(screen.getByTestId("status-banner").textContent).toContain("SBI Form 15H"));
    expect(sentBody).toEqual({
      text: "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai",
      mode: "auto",
    });
    expect(window.__kaagazSpoken).toContain(spoken);
    expect(document.documentElement.dataset.lastSpoken).toBe(spoken);
    const countdown = Number(screen.getByTestId("undo-countdown").textContent);
    expect(countdown).toBeGreaterThan(0);
    expect(countdown).toBeLessThanOrEqual(10);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 650));
    });
    fireEvent.click(screen.getByTestId("btn-undo"));
    await waitFor(() => expect(screen.getByTestId("status-banner").textContent).toContain("Undo ka samay nikal gaya"));
    expect(screen.queryByTestId("btn-undo")).toBeNull();
  });

  it("shows Yahi wala buttons for ambiguous matches and speaks the picked location", async () => {
    const [a, b] = demoViews.filter((d) => d.hinglish_aliases.some((x) => x.startsWith("Mummy")));
    if (!a || !b) throw new Error("need two mummy docs");
    routes["POST /api/utterance"] = () =>
      json({
        intent: "QUERY",
        llm_mode: "fallback",
        spoken_text: "Do kagaz mile hain.",
        display_text: "Do kagaz mile hain. Kaunsa chahiye?",
        notice: null,
        log: null,
        query: {
          match_type: "ambiguous",
          matches: [a, b],
          matched_aliases: { [a.id]: [a.hinglish_aliases[0] ?? ""], [b.id]: [b.hinglish_aliases[0] ?? ""] },
        },
        documents: demoViews,
      } satisfies UtteranceResponse);

    render(<App />);
    await waitFor(() => expect(screen.getAllByTestId("doc-card")).toHaveLength(4));
    fireEvent.change(screen.getByTestId("utterance-input"), { target: { value: "Mummy ke kagaz kahan hain?" } });
    fireEvent.keyDown(screen.getByTestId("utterance-input"), { key: "Enter" });

    await waitFor(() => expect(screen.getByTestId(`btn-pick-${b.id}`)).toBeTruthy());
    expect(screen.getAllByTestId("matched-alias").length).toBe(2);
    fireEvent.click(screen.getByTestId(`btn-pick-${b.id}`));
    expect(document.documentElement.dataset.lastSpoken).toContain(b.canonical_name);
    expect(screen.getByTestId("status-banner").textContent).toContain(b.canonical_name);
  });

  it("falls back to the cached list when the server is unreachable", async () => {
    window.localStorage.setItem("kaagazbolo:docs:v1", JSON.stringify({ today, documents: demoViews }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("offline-banner")).toBeTruthy());
    expect(screen.getByTestId("offline-banner").textContent).toContain("Purani list dikha rahe hain");
    expect(screen.getAllByTestId("doc-card")).toHaveLength(4);
    expect(screen.queryByTestId("btn-delete-doc")).toBeNull();
  });
});
