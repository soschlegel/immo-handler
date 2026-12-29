import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { ortText } from "@/components/finanzen/felder";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { AlleLink, KURZE_KARTE } from "@/components/uebersicht/kurze-karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { vertragsOrtText } from "@/components/vertraege/felder";
import { VertragsAbzeichen, type VertragZeile } from "@/components/vertraege/vertrags-liste";
import { formatiereDatum } from "@/lib/datum";
import { AufgabenAbzeichen, type AufgabeZeile } from "./aufgaben-liste";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

/**
 * Karten der Übersicht: „Offene Aufgaben“ (fälligste zuerst) und „Versorger & Wartung“ (Kündigungstermin in den nächsten 90 Tagen; der
 * Bereich heißt so seit 0.2.121). `eintraege` ohne das, was schon unter „Als Nächstes“ steht; jede Karte nur, wenn sie Einträge hat.
 */
export function AufgabenVertraegeKarten({
  aufgaben,
  vertraege,
  heute,
}: {
  aufgaben: { eintraege: AufgabeZeile[]; gesamt: number };
  vertraege: { eintraege: VertragZeile[]; gesamt: number };
  heute: Date;
}) {
  return (
    <>
      {aufgaben.eintraege.length > 0 && (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Offene Aufgaben"
            beschreibung={`${aufgaben.gesamt} weitere, fälligste zuerst`}
            aktionen={<AlleLink href="/aufgaben" />}
          />
          <ul className={KURZE_KARTE}>
            {aufgaben.eintraege.map((a) => (
              <li key={a.id}>
                <ZeilenLink art="zeile"
                  href={`${(a.wohnungId ? einheitAbschnittHref(a.wohnungId, "aufgaben") : objektAbschnittHref(a.wohnobjektId!, "aufgaben")).replace(/#.*$/, "")}#aufgabe-${a.id}`}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.titel}</span>
                    <span className="block truncate text-xs text-gedaempft">
                      {ortText(a)}
                      {a.faelligAm && ` · fällig ${formatiereDatum(a.faelligAm)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
                    <AufgabenAbzeichen a={a} heute={heute} />
                  </span>
                </ZeilenLink>
              </li>
            ))}
          </ul>
        </Karte>
      )}
      {vertraege.eintraege.length > 0 && (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Versorger &amp; Wartung"
            beschreibung="Kündigungstermin in den nächsten 90 Tagen"
            aktionen={<AlleLink href="/vertraege?handeln=ja" />}
          />
          <ul className={KURZE_KARTE}>
            {vertraege.eintraege.map((v) => (
              <li key={v.id}>
                <ZeilenLink art="zeile" href={`/vertraege?handeln=ja#vertrag-${v.id}`}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{v.name}</span>
                    <span className="block truncate text-xs text-gedaempft">
                      {[v.anbieter, vertragsOrtText(v)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0">
                    <VertragsAbzeichen stand={v.stand} />
                  </span>
                </ZeilenLink>
              </li>
            ))}
          </ul>
        </Karte>
      )}
    </>
  );
}
