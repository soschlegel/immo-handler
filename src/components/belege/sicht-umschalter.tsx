// Umschalter der Sicht der Jahresmappe (Paket „sichten“): zwei Segmente als Links (ohne JavaScript nutzbar), je
// mit Kurzbeschreibung; darunter der Satz zur gewählten Sicht.

import Link from "next/link";
import { SICHTEN, type Sicht } from "@/lib/belege/jahr";
import { SICHT_ERKLAERUNG, SICHT_TITEL } from "@/lib/belege/typen";
import { cn } from "@/lib/cn";

const KURZ: Record<Sicht, string> = {
  steuerlich: "nach Zahlung – für die Steuererklärung",
  angefallen: "nach Belegdatum und Abrechnungsjahr",
};

export function SichtUmschalter({ sicht, link }: { sicht: Sicht; link: (s: Sicht) => string }) {
  return (
    <section aria-label="Sicht der Mappe" className="mb-5 flex flex-col gap-2" data-testid="sicht-umschalter">
      <div data-druck-text={SICHT_TITEL[sicht]} />
      <div data-nicht-drucken className="grid grid-cols-2 gap-1 rounded-xl border border-rand bg-flaeche-2 p-1">
        {SICHTEN.map((s) => {
          const aktiv = s === sicht;
          return (
            <Link
              key={s}
              href={link(s)}
              aria-current={aktiv ? "page" : undefined}
              title={SICHT_ERKLAERUNG[s]}
              className={cn(
                "flex min-h-11 min-w-0 flex-col justify-center rounded-lg px-3 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-akzent",
                aktiv ? "bg-flaeche shadow-karte ring-1 ring-rand" : "text-gedaempft hover:bg-flaeche/60 hover:text-text",
              )}
            >
              <span className="text-sm font-semibold">{SICHT_TITEL[s]}</span>
              <span className="text-xs leading-snug">{KURZ[s]}</span>
            </Link>
          );
        })}
      </div>
      <p className="text-sm text-gedaempft">{SICHT_ERKLAERUNG[sicht]}</p>
    </section>
  );
}
