// Karte „Mietrückstände“ der Übersicht (Paket „mietkonto“): nur was nach der Schonfrist rückständig ist, je
// Mietverhältnis Betrag und seit wann. Paket „startseite“: ohne die Mieter, die schon einzeln unter „Als Nächstes“ stehen;
// bleibt niemand übrig, entfällt die Karte. Server-Komponente.

import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { AlleLink, KARTEN_ZEILEN, KURZE_KARTE } from "@/components/uebersicht/kurze-karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { listeMietrueckstaende } from "@/server/dienste/mietkonto";


type Rueckstand = Awaited<ReturnType<typeof listeMietrueckstaende>>[number];

export function RueckstaendeKarte({ eintraege, ohne, className }: { eintraege: Rueckstand[]; /** Mietverhältnisse, die schon oben stehen */ ohne?: ReadonlySet<string>; className?: string }) {
  const summe = eintraege.reduce((s, e) => s + e.rueckstandCent, 0);
  const weitere = eintraege.filter((e) => !ohne?.has(e.id));
  if (weitere.length === 0) return null;
  return (
    <Karte className={className}>
      <KarteKopf
        titel="Mietrückstände"
        beschreibung={`${euroText(summe)} bei ${eintraege.length} ${eintraege.length === 1 ? "Mietverhältnis" : "Mietverhältnissen"}`}
        aktionen={<AlleLink href="/mieter?konto=rueckstand&status=alle" />}
      />
      <ul className={KURZE_KARTE}>
        {weitere.slice(0, KARTEN_ZEILEN).map((e) => (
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
    </Karte>
  );
}
