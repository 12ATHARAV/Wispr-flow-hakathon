import { UNDO_WINDOW_MS } from "@kaagaz/shared";

export function computeUndoDeadline(
  expiresAt: string,
  receivedAtMs: number,
  windowMs: number = UNDO_WINDOW_MS,
): number {
  const cap = receivedAtMs + windowMs;
  const serverDeadline = Date.parse(expiresAt);
  if (!Number.isFinite(serverDeadline) || serverDeadline <= receivedAtMs) return cap;
  return Math.min(serverDeadline, cap);
}

export function remainingMs(deadlineMs: number, nowMs: number): number {
  return Math.max(0, deadlineMs - nowMs);
}

export function secondsLeft(deadlineMs: number, nowMs: number): number {
  return Math.ceil(remainingMs(deadlineMs, nowMs) / 1000);
}

export function remainingFraction(deadlineMs: number, totalMs: number, nowMs: number): number {
  if (totalMs <= 0) return 0;
  return Math.min(1, remainingMs(deadlineMs, nowMs) / totalMs);
}
