import { ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-12 border-t-2 border-ink bg-paper">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 sm:px-6">
        <p className="flex items-start gap-3 text-lg font-bold text-ink">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={2.5} />
          <span>Bina key ke bhi chalta hai · Aapka data sirf is device ke server par</span>
        </p>
        <p className="text-lg text-muted">
          Koi account nahi, koi tracking nahi. Kagazon ki list sirf aapke apne server par save hoti hai. Gemini key lagi
          ho to sirf likha hua vakya samajhne ke liye Gemini ko jata hai.
        </p>
      </div>
    </footer>
  );
}
