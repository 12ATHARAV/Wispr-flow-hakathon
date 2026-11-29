import { DocumentsResponseSchema } from "@kaagaz/shared";
import type { DocumentsResponse } from "@kaagaz/shared";

export const DOCS_CACHE_KEY = "kaagazbolo:docs:v1";
export const TEXT_SIZE_KEY = "kaagazbolo:text-size";
export const MIC_LANG_KEY = "kaagazbolo:mic-lang";

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export function readCachedDocuments(): DocumentsResponse | null {
  const raw = readStorage(DOCS_CACHE_KEY);
  if (!raw) return null;
  try {
    const parsed = DocumentsResponseSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeCachedDocuments(value: DocumentsResponse): void {
  writeStorage(DOCS_CACHE_KEY, JSON.stringify(value));
}
