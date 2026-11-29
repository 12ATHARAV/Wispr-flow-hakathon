import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { MAX_DOCUMENTS, StoreFileSchema } from "@kaagaz/shared";
import type { DocumentRecord, StoreFile } from "@kaagaz/shared";

export interface StoreLogger {
  warn(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
}

const RETRYABLE_RENAME_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

function errorCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cloneDocs(docs: readonly DocumentRecord[]): DocumentRecord[] {
  return docs.map((d) => ({ ...d, hinglish_aliases: [...d.hinglish_aliases] }));
}

export interface MutationResult<T> {
  documents: DocumentRecord[] | null;
  result: T;
  commit?: () => void;
}

export class StoreFullError extends Error {
  constructor() {
    super(`Store is limited to ${MAX_DOCUMENTS} documents`);
    this.name = "StoreFullError";
  }
}

export class DocumentStore {
  readonly file: string;
  private docs: DocumentRecord[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly dataDir: string,
    private readonly logger?: StoreLogger,
  ) {
    this.file = path.join(dataDir, "documents.json");
  }

  async load(): Promise<void> {
    let raw: string;
    try {
      raw = await fs.readFile(this.file, "utf8");
    } catch (err) {
      if (errorCode(err) === "ENOENT") {
        this.docs = [];
        return;
      }
      throw err;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = undefined;
    }
    const result = StoreFileSchema.safeParse(parsed);
    if (!result.success) {
      const target = `${this.file}.corrupt-${Date.now()}`;
      try {
        await fs.rename(this.file, target);
      } catch {
        // best effort: if rename fails we still start empty and overwrite on next write
      }
      this.logger?.warn({ moved_to: path.basename(target) }, "documents.json was invalid; starting with an empty store");
      this.docs = [];
      return;
    }
    this.docs = result.data.documents.slice(0, MAX_DOCUMENTS);
    this.logger?.info({ documents: this.docs.length }, "store loaded");
  }

  getAll(): DocumentRecord[] {
    return cloneDocs(this.docs);
  }

  count(): number {
    return this.docs.length;
  }

  async mutate<T>(fn: (current: DocumentRecord[]) => MutationResult<T> | Promise<MutationResult<T>>): Promise<T> {
    const run = this.queue.then(async () => {
      const outcome = await fn(cloneDocs(this.docs));
      if (outcome.documents !== null) {
        if (outcome.documents.length > MAX_DOCUMENTS) throw new StoreFullError();
        const next = cloneDocs(outcome.documents);
        const payload: StoreFile = { version: 1, documents: next };
        await this.writeAtomic(`${JSON.stringify(payload, null, 2)}\n`);
        this.docs = next;
      }
      outcome.commit?.();
      return outcome.result;
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async replaceAll(docs: readonly DocumentRecord[]): Promise<void> {
    await this.mutate(() => ({ documents: [...docs], result: undefined }));
  }

  async flush(): Promise<void> {
    await this.queue;
  }

  private async writeAtomic(json: string): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const tmp = `${this.file}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tmp, json, "utf8");
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.rename(tmp, this.file);
        return;
      } catch (err) {
        const code = errorCode(err);
        if (attempt < 5 && code !== undefined && RETRYABLE_RENAME_CODES.has(code)) {
          await delay(25 * (attempt + 1));
          continue;
        }
        await fs.rm(tmp, { force: true }).catch(() => undefined);
        throw err;
      }
    }
  }
}
