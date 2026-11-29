export const SPOKEN_LOG_LIMIT = 20;

export function recordSpoken(text: string): void {
  document.documentElement.dataset.lastSpoken = text;
  const log = [...(window.__kaagazSpoken ?? []), text];
  window.__kaagazSpoken = log.slice(-SPOKEN_LOG_LIMIT);
}
