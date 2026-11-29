import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDemoDocuments } from "@kaagaz/shared";
import { DocumentStore } from "../src/lib/store";
import { makeTempDir, removeDir } from "./helpers";

const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await removeDir(dirs.pop() ?? "");
});

describe("DocumentStore", () => {
  it("only updates memory after the write succeeds", async () => {
    const dir = await makeTempDir();
    dirs.push(dir);
    const blocker = path.join(dir, "not-a-dir");
    await writeFile(blocker, "x", "utf8");
    const store = new DocumentStore(path.join(blocker, "data"));
    await store.load();
    await expect(store.replaceAll(buildDemoDocuments(new Date()))).rejects.toThrow();
    expect(store.getAll()).toHaveLength(0);
    await expect(store.mutate(() => ({ documents: null, result: 42 }))).resolves.toBe(42);
  });

  it("serializes mutations and reads current state inside the lock", async () => {
    const dir = await makeTempDir();
    dirs.push(dir);
    const store = new DocumentStore(dir);
    await store.load();
    const [demo] = buildDemoDocuments(new Date());
    if (!demo) throw new Error("demo missing");
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        store.mutate(async (current) => {
          await new Promise((r) => setTimeout(r, 5));
          return { documents: [...current, { ...demo, id: `d${i}`, canonical_name: `Doc ${i}` }], result: undefined };
        }),
      ),
    );
    expect(store.getAll()).toHaveLength(10);
    const reloaded = new DocumentStore(dir);
    await reloaded.load();
    expect(reloaded.count()).toBe(10);
  });

  it("does not commit when the mutation throws", async () => {
    const dir = await makeTempDir();
    dirs.push(dir);
    const store = new DocumentStore(dir);
    await store.load();
    let committed = false;
    await expect(
      store.mutate(() => {
        throw new Error("nope");
      }),
    ).rejects.toThrow("nope");
    await store.mutate(() => ({ documents: [], result: undefined, commit: () => (committed = true) }));
    expect(committed).toBe(true);
  });
});
