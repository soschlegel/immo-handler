// Karte „Mietrückstände“ der Übersicht (Paket „mietkonto“): nur was nach der Schonfrist rückständig ist, je
// Mietverhältnis Betrag und seit wann; leer „Keine Rückstände“. Server-Komponente.

import { CircleCheck } from "lucide-react";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { listeMietrueckstaende } from "@/server/dienste/mietkonto";

const HOECHSTENS = 6;

export function RueckstaendeKarte({ eintraege, className }: { eintraege: Awaited<ReturnType<typeof listeMietrueckstaende>>; className?: string }) {
  const summe = eintraege.reduce((s, e) => s + e.rueckstandCent, 0);
  return (
    <Karte className={className}>
      <KarteKopf
        titel="Mietrückstände"
        beschreibung={eintraege.length > 0 ? `${euroText(summe)} bei ${eintraege.length} ${eintraege.length === 1 ? "Mietverhältnis" : "Mietverhältnissen"}` : undefined}
        aktionen={
          eintraege.length > HOECHSTENS && (
            <Verweis href="/mieter?konto=rueckstand&status=alle" className="text-sm">Alle</Verweis>
          )
        }
      />
      {eintraege.length === 0 ? (
        <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          Keine Rückstände.
        </KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {eintraege.slice(0, HOECHSTENS).map((e) => (
            <li key={e.id}>
              <ZeilenLink art="zeile" href={mvAbschnittHref(e.id, "mietkonto")}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.mieter.join(", ")}</span>
                  <span className="block truncate text-xs text-gedaempft">
                    {e.wohnung.wohnobjekt.name} · {e.wohnung.bezeichnung} · seit {formatiereDatum(e.seit)}
                  </span>
                </span>
                <span className="shrink-0 font-medium text-fehler tabular-nums">{euroText(e.rueckstandCent)}</span>
              </ZeilenLink>
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
