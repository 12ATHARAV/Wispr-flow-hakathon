import { FilePlusCorner, Search } from "lucide-react";
import { SAMPLE_CHIPS } from "@kaagaz/shared";
import { focusRing } from "../ui";

export type SampleChip = (typeof SAMPLE_CHIPS)[number];

export function SampleChips({ busy, onPick }: { busy: boolean; onPick: (chip: SampleChip) => void }) {
  return (
    <section aria-labelledby="chips-heading">
      <h2 id="chips-heading" className="mb-1 font-display text-2xl font-semibold text-ink">
        Yeh bolkar dekhiye
      </h2>
      <p className="mb-4 text-lg text-muted">Kisi bhi line ko dabaiye, hum turant bhej denge.</p>
      <ul className="flex flex-wrap gap-4">
        {SAMPLE_CHIPS.map((chip) => {
          const Icon = chip.kind === "LOG" ? FilePlusCorner : Search;
          return (
            <li key={chip.id} className="max-w-full">
              <button
                type="button"
                data-testid={`chip-${chip.id}`}
                disabled={busy}
                onClick={() => onPick(chip)}
                className={`inline-flex min-h-14 min-w-14 max-w-full items-center gap-3 rounded-sm border-2 border-dashed border-ink bg-card px-4 py-3 text-left text-lg text-ink shadow-hard motion-safe:transition-[transform,box-shadow] motion-safe:duration-100 enabled:active:translate-x-1 enabled:active:translate-y-1 enabled:active:shadow-none disabled:cursor-not-allowed disabled:bg-expired-bg disabled:text-expired disabled:shadow-none cursor-pointer touch-manipulation ${focusRing}`}
              >
                <Icon aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.5} />
                <span>
                  {chip.label}
                  <span className="sr-only">{chip.kind === "LOG" ? " (log karke dekhiye)" : " (poochkar dekhiye)"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
