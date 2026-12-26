import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { ortText } from "@/components/finanzen/felder";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { vertragsOrtText } from "@/components/vertraege/felder";
import { VertragsAbzeichen, type VertragZeile } from "@/components/vertraege/vertrags-liste";
import { formatiereDatum } from "@/lib/datum";
import { AufgabenAbzeichen, type AufgabeZeile } from "./aufgaben-liste";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

/**
 * Karten der Übersicht: „Offene Aufgaben“ (fälligste und damit überfällige zuerst, höchstens 5) und „Verträge mit
 * Handlungsbedarf“ (Kündigungstermin in den nächsten 90 Tagen). Jede Karte nur, wenn sie Einträge hat.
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
  if (aufgaben.gesamt === 0 && vertraege.gesamt === 0) return null;
  return (
    <>
      {aufgaben.gesamt > 0 && (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Offene Aufgaben"
            beschreibung={`${aufgaben.gesamt} offen, fälligste zuerst`}
            aktionen={
              <Verweis href="/aufgaben" className="text-sm">Alle</Verweis>
            }
          />
          <ul className="divide-y divide-rand">
            {aufgaben.eintraege.map((a) => (
              <li key={a.id}>
                <ZeilenLink art="zeile"
                  href={a.wohnungId ? einheitAbschnittHref(a.wohnungId, "aufgaben") : objektAbschnittHref(a.wohnobjektId!, "aufgaben")}>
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
      {vertraege.gesamt > 0 && (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Verträge mit Handlungsbedarf"
            beschreibung="Kündigungstermin in den nächsten 90 Tagen"
            aktionen={
              <Verweis href="/vertraege?handeln=ja" className="text-sm">Alle</Verweis>
            }
          />
          <ul className="divide-y divide-rand">
            {vertraege.eintraege.map((v) => (
              <li key={v.id}>
                <ZeilenLink art="zeile" href="/vertraege?handeln=ja">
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
