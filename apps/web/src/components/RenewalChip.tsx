import { CircleCheck, Clock, TriangleExclamationPoint } from "lucide-react";
import type { DocumentView } from "@kaagaz/shared";
import { renewalLabel } from "../lib/renewal";

export const HATCH =
  "bg-[repeating-linear-gradient(135deg,var(--color-expired-bg)_0_10px,var(--color-expired-hatch)_10px_20px)]";

export function RenewalChip({ doc }: { doc: Pick<DocumentView, "renewal" | "expiry_or_renewal"> }) {
  const label = renewalLabel(doc);
  if (label === null) return null;
  const status = doc.renewal.status;
  if (status === "expired") {
    return (
      <p
        data-testid="renewal-chip"
        data-status="expired"
        className={`inline-flex w-fit max-w-full items-center rounded-sm border-2 border-expired p-1.5 ${HATCH}`}
      >
        <span className="inline-flex items-center gap-2 bg-expired-bg px-3 py-1 text-xl font-bold text-expired">
          <TriangleExclamationPoint aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.5} />
          <span>{label}</span>
        </span>
      </p>
    );
  }
  if (status === "urgent") {
    return (
      <p
        data-testid="renewal-chip"
        data-status="urgent"
        className="inline-flex w-fit max-w-full items-center gap-2 rounded-sm border-2 border-urgent-edge bg-urgent-bg px-3 py-2 text-xl font-bold text-urgent"
      >
        <Clock aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.5} />
        <span>{label}</span>
      </p>
    );
  }
  return (
    <p
      data-testid="renewal-chip"
      data-status="ok"
      className="inline-flex w-fit max-w-full items-center gap-2 rounded-sm border-2 border-ok bg-ok-bg px-3 py-2 text-lg font-bold text-ok"
    >
      <CircleCheck aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.5} />
      <span>{label}</span>
    </p>
  );
}
