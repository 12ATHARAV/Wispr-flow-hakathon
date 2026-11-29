import { formatIsoDate, spokenLocation } from "./documentEngine";
import type { DocumentRecord, DocumentView, RenewalInfo } from "./schemas";

export function renewalPhrase(renewal: RenewalInfo, expiry: string | null): string {
  if (renewal.status === "none" || expiry === null || renewal.days_until === null) return "";
  const days = renewal.days_until;
  if (renewal.status === "expired") {
    const ago = Math.abs(days);
    return `Dhyan dijiye, yeh ${ago} din pehle expire ho chuka hai.`;
  }
  if (days === 0) return "Dhyan dijiye, iska renewal aaj hai.";
  if (days === 1) return "Dhyan dijiye, iska renewal kal hai.";
  if (renewal.status === "urgent") return `Dhyan dijiye, iska renewal ${days} din mein hai.`;
  return `Renewal ${formatIsoDate(expiry)} ko hai.`;
}

export function buildLogSpeech(doc: DocumentView, updatedExisting: boolean): string {
  const verb = updatedExisting ? "Nayi jagah yaad kar li." : "Yaad rakh liya.";
  const where = spokenLocation(doc.physical_location);
  const renewal = renewalPhrase(doc.renewal, doc.expiry_or_renewal);
  return [`Theek hai. ${doc.canonical_name}: ${where}.`, verb, renewal].filter(Boolean).join(" ");
}

export function buildLocationAnswer(doc: DocumentView): string {
  const where = spokenLocation(doc.physical_location);
  const renewal = renewalPhrase(doc.renewal, doc.expiry_or_renewal);
  return [`${doc.canonical_name} yahan rakha hai: ${where}.`, renewal].filter(Boolean).join(" ");
}

const COUNT_WORDS: Record<number, string> = { 2: "do", 3: "teen", 4: "chaar", 5: "paanch" };

export function buildAmbiguousSpeech(
  docs: readonly Pick<DocumentRecord, "canonical_name">[],
  llmPhrase?: string | null,
): string {
  const count = COUNT_WORDS[docs.length] ?? String(docs.length);
  const names = docs.map((d) => d.canonical_name);
  const list =
    names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} aur ${names[names.length - 1] ?? ""}`;
  const fallbackLead = `${count.charAt(0).toUpperCase()}${count.slice(1)} kagaz mile hain.`;
  const lead = llmPhrase && llmPhrase.trim().length > 0 ? llmPhrase.trim() : fallbackLead;
  return `${lead} ${list}. Kaunsa chahiye? Uske card par "Yahi wala" dabaiye.`;
}

export function buildNotFoundSpeech(): string {
  return "Maaf kijiye, aisa koi kagaz nahi mila. Doosre shabdon mein poochiye, ya pehle kagaz log kijiye.";
}

export function buildUnknownSpeech(): string {
  return "Samajh nahi aaya. Kagaz rakhne ke liye boliye: 'kagaz ka naam, kahan rakha hai'. Dhoondhne ke liye poochiye: 'kagaz kahan hai?'";
}

export function buildUndoSpeech(canonicalName: string): string {
  return `Theek hai, ${canonicalName} wali entry hata di.`;
}

export function buildRenewalSummarySpeech(docs: readonly DocumentView[]): string {
  const expired = docs.filter((d) => d.renewal.status === "expired");
  const urgent = docs.filter((d) => d.renewal.status === "urgent");
  if (expired.length === 0 && urgent.length === 0) {
    return "Agle 30 din mein koi renewal nahi hai. Sab theek hai.";
  }
  const parts: string[] = [];
  for (const d of expired) {
    parts.push(`${d.canonical_name} expire ho chuka hai.`);
  }
  for (const d of urgent) {
    const days = d.renewal.days_until ?? 0;
    const when = days === 0 ? "aaj" : days === 1 ? "kal" : `${days} din mein`;
    parts.push(`${d.canonical_name} ka renewal ${when} hai.`);
  }
  return parts.join(" ");
}

export function buildEmptyStoreSpeech(): string {
  return "Abhi koi kagaz save nahi hai. Pehle kagaz log kijiye, ya demo data load kijiye.";
}
