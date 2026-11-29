// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

function lastInit(mock: ReturnType<typeof vi.fn>): RequestInit {
  const call = mock.mock.calls.at(-1);
  const init: unknown = call?.[1];
  if (!init || typeof init !== "object") throw new Error("fetch not called with init");
  return init as RequestInit;
}

function headersOf(init: RequestInit): Record<string, string> {
  return Object.fromEntries(new Headers(init.headers).entries());
}

afterEach(() => vi.unstubAllGlobals());

describe("api request shape", () => {
  const ok = () =>
    new Response(JSON.stringify({ today: "2026-11-29", documents: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  it("sends JSON content-type only when there is a body", async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal("fetch", fetchMock);

    await api.utterance("Aadhaar kahan hai?", "QUERY");
    const utter = lastInit(fetchMock);
    expect(utter.method).toBe("POST");
    expect(headersOf(utter)["content-type"]).toBe("application/json");
    expect(JSON.parse(String(utter.body))).toEqual({ text: "Aadhaar kahan hai?", mode: "QUERY" });
    expect(utter.mode).toBe("same-origin");

    await api.undo("tok");
    expect(headersOf(lastInit(fetchMock))["content-type"]).toBe("application/json");

    for (const call of [api.loadDemo, api.resetDemo, api.deleteAll, () => api.deleteDocument("x")]) {
      await call();
      const init = lastInit(fetchMock);
      expect(init.body).toBeUndefined();
      expect(headersOf(init)["content-type"]).toBeUndefined();
    }
  });

  it("maps the error envelope and 410 status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: "undo_expired", message: "Der ho gayi" } }), { status: 410 }),
      ),
    );
    const res = await api.undo("tok");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.status).toBe(410);
      expect(res.error.code).toBe("undo_expired");
      expect(res.error.message).toBe("Der ho gayi");
    }
  });
});
