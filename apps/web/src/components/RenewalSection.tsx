import { CalendarClock, Volume2 } from "lucide-react";
import type { DocumentView } from "@kaagaz/shared";
import { RenewalChip } from "./RenewalChip";
import { btnInk, cardBox, sectionHeading } from "../ui";
import { needsAttention } from "../lib/renewal";

export function RenewalSection({ documents, onSpeak }: { documents: DocumentView[]; onSpeak: () => void }) {
  const due = documents.filter(needsAttention);
  if (due.length === 0) return null;
  return (
    <section
      data-testid="renewal-section"
      aria-labelledby="renewal-heading"
      className={`${cardBox} border-l-[12px] border-l-urgent-edge p-4 sm:p-6`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="renewal-heading" className={`${sectionHeading} flex items-center gap-3`}>
          <CalendarClock aria-hidden="true" className="size-8 shrink-0" strokeWidth={2.5} />
          Jaldi renew karein
        </h2>
        <button type="button" data-testid="btn-renewal-speak" className={btnInk} onClick={onSpeak}>
          <Volume2 aria-hidden="true" className="size-7" strokeWidth={2.5} />
          <span>
            Sunein<span className="sr-only">: renewal ki list</span>
          </span>
        </button>
      </div>
      <ul className="flex flex-col divide-y-2 divide-dashed divide-ink">
        {due.map((doc) => (
          <li
            key={doc.id}
            data-testid="renewal-item"
            data-doc-id={doc.id}
            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-xl font-bold text-ink">{doc.canonical_name}</p>
            <RenewalChip doc={doc} />
          </li>
        ))}
      </ul>
    </section>
  );
}
