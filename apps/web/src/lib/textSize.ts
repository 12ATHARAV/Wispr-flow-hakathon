export const TEXT_SIZES = ["100", "115", "130"] as const;

export type TextSize = (typeof TEXT_SIZES)[number];

export function parseTextSize(value: string | null | undefined): TextSize {
  return TEXT_SIZES.find((s) => s === value) ?? "100";
}

export function nextTextSize(current: TextSize): TextSize {
  const idx = TEXT_SIZES.indexOf(current);
  return TEXT_SIZES[(idx + 1) % TEXT_SIZES.length] ?? "100";
}

export function applyTextSize(size: TextSize, root: HTMLElement = document.documentElement): void {
  root.dataset.textSize = size;
}
