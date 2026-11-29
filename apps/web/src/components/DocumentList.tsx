import { Database, FolderOpen } from "lucide-react";
import type { DocumentView } from "@kaagaz/shared";
import { DocumentCard } from "./DocumentCard";
import { btnPrimary, sectionHeading } from "../ui";

export interface DocumentListProps {
  documents: DocumentView[];
  loading: boolean;
  busy: boolean;
  readOnly: boolean;
  highlightIds: ReadonlySet<string>;
  matchedAliases: Record<string, string[]>;
  onSpeak: (doc: DocumentView) => void;
  onDelete: (doc: DocumentView) => void;
  onLoadDemo: () => void;
}

export function DocumentList({
  documents,
  loading,
  busy,
  readOnly,
  highlightIds,
  matchedAliases,
  onSpeak,
  onDelete,
  onLoadDemo,
}: DocumentListProps) {
  return (
    <section aria-labelledby="docs-heading" data-testid="doc-list" data-count={documents.length}>
      <h2 id="docs-heading" className={`${sectionHeading} mb-5 flex items-center gap-3`}>
        <FolderOpen aria-hidden="true" className="size-8 shrink-0" strokeWidth={2.5} />
        <span>
          Aapke kagaz <span className="text-muted">({documents.length})</span>
        </span>
      </h2>
      {loading && documents.length === 0 ? (
        <p className="rounded-sm border-2 border-dashed border-ink bg-card p-5 text-xl text-muted">
          List la rahe hain...
        </p>
      ) : documents.length === 0 ? (
        <div data-testid="empty-state" className="flex flex-col gap-4 rounded-sm border-2 border-dashed border-ink bg-card p-6">
          <p className="font-display text-2xl font-semibold text-ink">Abhi koi kagaz yaad nahi rakha.</p>
          <p className="text-xl text-ink">
            Upar boliye ki kaunsa kagaz kahan rakha hai. Ya ek click mein 4 namoone ke kagaz load karke dekhiye.
          </p>
          {!readOnly && (
            <button type="button" data-testid="btn-demo-load-empty" className={btnPrimary} disabled={busy} onClick={onLoadDemo}>
              <Database aria-hidden="true" className="size-8" strokeWidth={2.5} />
              <span>Demo Data Load Karein</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-8">
          {documents.map((doc) => (
            <li key={doc.id}>
              <DocumentCard
                doc={doc}
                highlighted={highlightIds.has(doc.id)}
                matchedAliases={matchedAliases[doc.id] ?? []}
                busy={busy}
                readOnly={readOnly}
                onSpeak={onSpeak}
                onDelete={onDelete}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
