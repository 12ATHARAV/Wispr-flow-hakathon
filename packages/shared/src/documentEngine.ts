import {
  LOCATION_SEPARATOR,
  TIME_ZONE,
  UNDO_WINDOW_MS,
  URGENT_WINDOW_DAYS,
} from "./constants";
import type { DocumentRecord, DocumentView, RenewalInfo } from "./schemas";

export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

const MS_PER_DAY = 86_400_000;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}

export function isValidIsoDate(value: string): boolean {
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

function isoToUtcMs(value: string): number {
  const m = ISO_DATE_RE.exec(value);
  if (!m || !isValidIsoDate(value)) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function zonedParts(now: Date, timeZone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(now)) {
    parts[p.type] = p.value;
  }
  return parts;
}

export function todayInZone(now: Date, timeZone: string = TIME_ZONE): string {
  const p = zonedParts(now, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function weekdayInZone(now: Date, timeZone: string = TIME_ZONE): string {
  return zonedParts(now, timeZone).weekday ?? "";
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(isoToUtcMs(iso) + days * MS_PER_DAY);
  return d.toISOString().slice(0, 10);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  return Math.round((isoToUtcMs(toIso) - isoToUtcMs(fromIso)) / MS_PER_DAY);
}

export function daysUntilRenewal(expiry: string | null, now: Date): number | null {
  if (expiry === null || !isValidIsoDate(expiry)) return null;
  return daysBetweenIso(todayInZone(now), expiry);
}

export function computeRenewal(expiry: string | null, now: Date): RenewalInfo {
  const days = daysUntilRenewal(expiry, now);
  if (days === null) return { status: "none", days_until: null };
  if (days < 0) return { status: "expired", days_until: days };
  if (days <= URGENT_WINDOW_DAYS) return { status: "urgent", days_until: days };
  return { status: "ok", days_until: days };
}

export function isUrgent(expiry: string | null, now: Date): boolean {
  return computeRenewal(expiry, now).status === "urgent";
}

export function isExpired(expiry: string | null, now: Date): boolean {
  return computeRenewal(expiry, now).status === "expired";
}

export function toDocumentView(doc: DocumentRecord, now: Date): DocumentView {
  return { ...doc, renewal: computeRenewal(doc.expiry_or_renewal, now) };
}

const STATUS_RANK: Record<RenewalInfo["status"], number> = {
  expired: 0,
  urgent: 1,
  ok: 2,
  none: 3,
};

export function sortDocumentViews(docs: readonly DocumentView[]): DocumentView[] {
  return [...docs].sort((a, b) => {
    const rank = STATUS_RANK[a.renewal.status] - STATUS_RANK[b.renewal.status];
    if (rank !== 0) return rank;
    if (a.renewal.days_until !== null && b.renewal.days_until !== null) {
      const d = a.renewal.days_until - b.renewal.days_until;
      if (d !== 0) return d;
    }
    return b.updated_at.localeCompare(a.updated_at);
  });
}

export function toDocumentViews(docs: readonly DocumentRecord[], now: Date): DocumentView[] {
  return sortDocumentViews(docs.map((d) => toDocumentView(d, now)));
}

export function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export interface UpsertResult {
  documents: DocumentRecord[];
  document: DocumentRecord;
  updatedExisting: boolean;
}

export function upsertDocument(
  docs: readonly DocumentRecord[],
  incoming: DocumentRecord,
): UpsertResult {
  const key = normalizeNameKey(incoming.canonical_name);
  const idx = docs.findIndex((d) => normalizeNameKey(d.canonical_name) === key);
  if (idx === -1) {
    return { documents: [...docs, incoming], document: incoming, updatedExisting: false };
  }
  const existing = docs[idx] as DocumentRecord;
  const merged: DocumentRecord = {
    ...incoming,
    id: existing.id,
    created_at: existing.created_at,
    expiry_or_renewal: incoming.expiry_or_renewal ?? existing.expiry_or_renewal,
  };
  const next = [...docs];
  next[idx] = merged;
  return { documents: next, document: merged, updatedExisting: true };
}

export interface UndoSnapshot {
  token: string;
  previousDocuments: DocumentRecord[];
  documentId: string;
  canonicalName: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export function createUndoSnapshot(params: {
  token: string;
  previousDocuments: readonly DocumentRecord[];
  documentId: string;
  canonicalName: string;
  nowMs: number;
  windowMs?: number;
}): UndoSnapshot {
  const windowMs = params.windowMs ?? UNDO_WINDOW_MS;
  return {
    token: params.token,
    previousDocuments: params.previousDocuments.map((d) => ({
      ...d,
      hinglish_aliases: [...d.hinglish_aliases],
    })),
    documentId: params.documentId,
    canonicalName: params.canonicalName,
    createdAtMs: params.nowMs,
    expiresAtMs: params.nowMs + windowMs,
  };
}

export function isUndoValid(
  snapshot: UndoSnapshot | null,
  token: string,
  nowMs: number,
): snapshot is UndoSnapshot {
  if (!snapshot) return false;
  if (snapshot.token !== token) return false;
  return nowMs < snapshot.expiresAtMs;
}

export function undoRemainingMs(snapshot: UndoSnapshot | null, nowMs: number): number {
  if (!snapshot) return 0;
  return Math.max(0, snapshot.expiresAtMs - nowMs);
}

export function locationSegments(location: string): string[] {
  return location
    .split(/\s*(?:>|\/|\||\u2192|\u00BB|\u203A|,)\s*/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function capitalizeFirst(segment: string): string {
  const s = segment.replace(/\s+/g, " ").trim();
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function normalizeLocation(location: string): string {
  return locationSegments(location).map(capitalizeFirst).join(LOCATION_SEPARATOR);
}

export function spokenLocation(location: string): string {
  return locationSegments(location).join(", ");
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatIsoDate(iso: string): string {
  const m = ISO_DATE_RE.exec(iso);
  if (!m || !isValidIsoDate(iso)) return iso;
  return `${Number(m[3])} ${MONTHS_SHORT[Number(m[2]) - 1]} ${m[1]}`;
}
