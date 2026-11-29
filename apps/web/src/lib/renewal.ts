import { formatIsoDate } from "@kaagaz/shared";
import type { DocumentView } from "@kaagaz/shared";

export function renewalLabel(doc: Pick<DocumentView, "renewal" | "expiry_or_renewal">): string | null {
  const { status, days_until: days } = doc.renewal;
  if (status === "none" || days === null || doc.expiry_or_renewal === null) return null;
  if (status === "expired") {
    const ago = Math.abs(days);
    return `Expired · ${ago} din pehle`;
  }
  if (status === "urgent") {
    if (days === 0) return "Aaj renewal hai";
    if (days === 1) return "Kal renewal hai";
    return `${days} din baaki`;
  }
  return `Renewal: ${formatIsoDate(doc.expiry_or_renewal)}`;
}

export function needsAttention(doc: DocumentView): boolean {
  return doc.renewal.status === "urgent" || doc.renewal.status === "expired";
}
