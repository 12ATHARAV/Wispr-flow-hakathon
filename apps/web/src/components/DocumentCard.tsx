import { useState } from "react";
import { Trash, Volume2, X } from "lucide-react";
import type { DocumentView } from "@kaagaz/shared";
import { CategoryTab } from "./CategoryTab";
import { LocationBadge } from "./LocationBadge";
import { HATCH, RenewalChip } from "./RenewalChip";
import { btnSecondary, btnUrgent } from "../ui";

export interface DocumentCardProps {
  doc: DocumentView;
  highlighted?: boolean;
  matchedAliases?: readonly string[];
  busy?: boolean;
  readOnly?: boolean;
  onSpeak: (doc: DocumentView) => void;
  onDelete: (doc: DocumentView) => void;
}

function sameAlias(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function DocumentCard({
  doc,
  highlighted = false,
  matchedAliases = [],
  busy = false,
  readOnly = false,
  onSpeak,
  onDelete,
}: DocumentCardProps) {
  const [confirming, setConfirming] = useState(false);
  const status = doc.renewal.status;
  const titleId = `doc-title-${doc.id}`;

  const stripe =
    status === "urgent" ? (
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-3 bg-urgent-edge" />
    ) : status === "expired" ? (
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-3 border-r-2 border-expired ${HATCH}`} />
    ) : null;

  return (
    <article
      data-testid="doc-card"
      data-doc-id={doc.id}
      data-renewal-status={status}
      data-highlighted={highlighted ? "true" : "false"}
      aria-labelledby={titleId}
      className="relative pt-1"
    >
      <CategoryTab category={doc.category} />
      <div
        className={`relative overflow-hidden rounded-sm rounded-tl-none bg-card shadow-hard-lg ${
          highlighted ? "border-[5px] border-accent" : "border-2 border-ink"
        } ${stripe ? "pl-8" : "pl-5"} pr-5 pb-5 pt-5 sm:pr-6`}
      >
        {stripe}
        {highlighted && (
          <p
            data-testid="found-stamp"
            className="absolute right-3 top-3 rotate-6 rounded-sm border-2 border-ink bg-accent-tint px-3 py-1 font-display text-2xl font-bold italic text-ink"
          >
            Mila!
          </p>
        )}
        <div className="flex flex-col gap-4">
          <div className={highlighted ? "pr-24" : ""}>
            <h3 id={titleId} className="font-display text-3xl font-semibold leading-tight text-ink">
              {doc.canonical_name}
            </h3>
            {status === "expired" && (
              <p className="mt-2 inline-block -rotate-2 border-[3px] border-expired px-3 text-xl font-bold uppercase tracking-[0.2em] text-expired">
                Expired
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-2">
            <p className="text-lg text-muted">Kahan rakha hai</p>
            <LocationBadge location={doc.physical_location} />
          </div>

          <RenewalChip doc={doc} />

          {doc.hinglish_aliases.length > 0 && (
            <div>
              <p className="mb-2 text-lg text-muted">Aur naam se bhi milega</p>
              <ul className="flex flex-wrap gap-3" aria-label="Aur naam">
                {doc.hinglish_aliases.map((alias) => {
                  const hit = matchedAliases.some((m) => sameAlias(m, alias));
                  return (
                    <li
                      key={alias}
                      data-testid="alias-pill"
                      data-matched={hit ? "true" : "false"}
                      className={`rounded-sm border-2 border-dashed border-ink px-3 py-1 font-display text-lg italic text-ink odd:-rotate-1 even:rotate-1 ${
                        hit ? "bg-accent-tint underline decoration-2 underline-offset-4" : "bg-paper"
                      }`}
                    >
                      {alias}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-3 border-t-2 border-dashed border-ink pt-4">
            <button
              type="button"
              data-testid="btn-speak-doc"
              className={`${btnSecondary} flex-1 sm:flex-none`}
              onClick={() => onSpeak(doc)}
            >
              <Volume2 aria-hidden="true" className="size-6" strokeWidth={2.5} />
              <span>
                Sunein<span className="sr-only">: {doc.canonical_name} kahan hai</span>
              </span>
            </button>
            {!readOnly && !confirming && (
              <button
                type="button"
                data-testid="btn-delete-doc"
                className={`${btnSecondary} flex-1 sm:flex-none`}
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                <Trash aria-hidden="true" className="size-6" strokeWidth={2.5} />
                <span>
                  Hatayein<span className="sr-only">: {doc.canonical_name}</span>
                </span>
              </button>
            )}
          </div>

          {!readOnly && confirming && (
            <div
              role="group"
              aria-label={`${doc.canonical_name} hatane ki pushti`}
              className="flex flex-col gap-3 rounded-sm border-2 border-urgent-edge bg-urgent-bg p-4"
            >
              <p className="text-xl font-bold text-urgent">Pakka hatayein? Yeh kagaz list se chala jayega.</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  data-testid="btn-delete-confirm"
                  className={`${btnUrgent} flex-1`}
                  disabled={busy}
                  onClick={() => {
                    setConfirming(false);
                    onDelete(doc);
                  }}
                >
                  <Trash aria-hidden="true" className="size-6" strokeWidth={2.5} />
                  <span>Haan, hatao</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-delete-cancel"
                  className={`${btnSecondary} flex-1`}
                  onClick={() => setConfirming(false)}
                >
                  <X aria-hidden="true" className="size-6" strokeWidth={2.5} />
                  <span>Nahi</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
