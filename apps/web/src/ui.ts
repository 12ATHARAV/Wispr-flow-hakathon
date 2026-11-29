export const focusRing =
  "focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-accent focus-visible:outline-solid";

const pressable =
  "shadow-hard motion-safe:transition-[transform,box-shadow] motion-safe:duration-100 enabled:active:translate-x-1 enabled:active:translate-y-1 enabled:active:shadow-none";

const disabledLook =
  "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-expired-bg disabled:text-expired disabled:shadow-none";

export const btnBase = [
  "inline-flex items-center justify-center gap-3 min-h-14 min-w-14 px-5 py-3",
  "border-2 border-ink rounded-sm font-bold text-xl leading-tight text-center",
  "select-none touch-manipulation cursor-pointer [&_svg]:shrink-0",
  pressable,
  disabledLook,
  focusRing,
].join(" ");

export const btnPrimary = `${btnBase} min-h-[72px] bg-accent-deep text-paper text-2xl`;

export const btnSecondary = `${btnBase} bg-card text-ink`;

export const btnInk = `${btnBase} bg-ink text-paper`;

export const btnUrgent = `${btnBase} bg-urgent text-card`;

export const cardBox = "border-2 border-ink bg-card rounded-sm shadow-hard-lg";

export const sectionHeading = "font-display text-3xl font-semibold leading-tight text-ink";
