import { addDaysIso, todayInZone } from "./documentEngine";
import type { DocumentRecord } from "./schemas";

export const DEMO_URGENT_DAYS = 12;
export const DEMO_OK_DAYS = 240;

export function buildDemoDocuments(now: Date): DocumentRecord[] {
  const today = todayInZone(now);
  const stamp = now.toISOString();
  return [
    {
      id: "demo-sbi-15h",
      canonical_name: "SBI Form 15H",
      category: "Tax & Banking",
      physical_location: "Almirah > Top shelf > Blue folder",
      expiry_or_renewal: null,
      hinglish_aliases: [
        "Papa ke tax ke kagaz",
        "TDS form",
        "senior citizen tax exemption",
        "pension tax paper",
        "bank ka tax form",
      ],
      source_utterance: "Papa ka SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai",
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: "demo-lic-jeevan-anand",
      canonical_name: "LIC Jeevan Anand Policy",
      category: "Insurance",
      physical_location: "Steel almirah > Locker > Laal file",
      expiry_or_renewal: addDaysIso(today, DEMO_URGENT_DAYS),
      hinglish_aliases: [
        "Mummy ki LIC policy",
        "bima ke kagaz",
        "jeevan bima",
        "insurance policy bond",
        "premium wali policy",
      ],
      source_utterance: "Mummy ki LIC Jeevan Anand policy steel almirah ke locker mein laal file mein hai",
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: "demo-udid-card",
      canonical_name: "UDID Disability Card",
      category: "Identity & Welfare",
      physical_location: "Pooja ghar ke paas drawer > Plastic cover",
      expiry_or_renewal: addDaysIso(today, DEMO_OK_DAYS),
      hinglish_aliases: [
        "Mummy ka divyang card",
        "disability certificate",
        "UDID card",
        "sarkari pehchaan card",
        "pension wala card",
      ],
      source_utterance: "Mummy ka UDID card pooja ghar ke paas drawer mein plastic cover mein hai",
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: "demo-bses-bill",
      canonical_name: "BSES Electricity Bill",
      category: "Property & Bills",
      physical_location: "Fridge ke upar > Bill wali file",
      expiry_or_renewal: null,
      hinglish_aliases: [
        "bijli ka bill",
        "light bill",
        "current ka bill",
        "meter ka bill",
        "BSES wala bill",
      ],
      source_utterance: "BSES ka bijli bill fridge ke upar bill wali file mein rakha hai",
      created_at: stamp,
      updated_at: stamp,
    },
  ];
}
