// Karte „Als Nächstes“ ganz oben auf der Startseite (Paket „startseite“): höchstens fünf Punkte, das Dringendste zuerst
// (Regel: src/lib/als-naechstes/dringlichkeit.ts), darunter der Weg zur ganzen Liste.

import { CircleCheck } from "lucide-react";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { umsaetzeTitel, ZIEL_ALLE } from "@/lib/als-naechstes/texte";
import type { NaechstesAnzeige } from "@/server/dienste/als-naechstes";
import { AlleLink } from "./kurze-karte";
import { NaechstesZeilen } from "./naechstes-zeilen";

export function AlsNaechstesKarte({ zeilen, gesamt, umsaetze }: { zeilen: readonly NaechstesAnzeige[]; gesamt: number; /** offene Kontoumsätze, die oben keinen Platz hatten */ umsaetze: number }) {
  return (
    <Karte className="mb-6" data-als-naechstes>
      <KarteKopf titel="Als Nächstes" aktionen={<AlleLink href={ZIEL_ALLE} text={gesamt > 0 ? `Alle anzeigen (${gesamt})` : "Was steht an"} />} />
      {zeilen.length > 0 ? (
        <NaechstesZeilen zeilen={zeilen} />
      ) : (
        <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
          <CircleCheck className="size-4 shrink-0 text-erfolg" aria-hidden />
          Nichts Dringendes – alles auf dem Laufenden.
        </KarteInhalt>
      )}
      {umsaetze > 0 && (
        <p className="border-t border-rand px-5 py-1 text-sm" data-umsaetze>
          <Verweis href="/kontoabgleich" className="inline-flex min-h-10 items-center">{umsaetzeTitel(umsaetze)}</Verweis>
        </p>
      )}
    </Karte>
  );
}
