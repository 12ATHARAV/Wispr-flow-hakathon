import { House, IdCard, Landmark, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Category } from "@kaagaz/shared";

const STYLES: Record<Category, { bg: string; icon: LucideIcon; label: string }> = {
  "Tax & Banking": { bg: "bg-accent-tint", icon: Landmark, label: "Tax & Bank" },
  Insurance: { bg: "bg-ok-bg", icon: ShieldCheck, label: "Bima" },
  "Identity & Welfare": { bg: "bg-warn-bg", icon: IdCard, label: "Pehchaan" },
  "Property & Bills": { bg: "bg-tab-blue", icon: House, label: "Ghar & Bill" },
};

export function categoryLabel(category: Category): string {
  return STYLES[category].label;
}

export function CategoryTab({ category }: { category: Category }) {
  const { bg, icon: Icon, label } = STYLES[category];
  return (
    <p
      data-testid="category-tab"
      className={`relative z-10 -mb-0.5 inline-flex min-h-11 items-center gap-2 rounded-t-md border-2 border-b-0 border-ink px-4 pt-1 text-lg font-bold uppercase tracking-wider text-ink ${bg}`}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.5} />
      <span>{label}</span>
      <span className="sr-only">({category})</span>
    </p>
  );
}
