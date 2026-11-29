export function recordSpoken(text: string): void {
  document.documentElement.dataset.lastSpoken = text;
  const log = window.__kaagazSpoken ?? [];
  log.push(text);
  window.__kaagazSpoken = log;
}
