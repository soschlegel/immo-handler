import Link from "next/link";
import { ortText } from "@/components/finanzen/felder";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { vertragsOrtText } from "@/components/vertraege/felder";
import { VertragsAbzeichen, type VertragZeile } from "@/components/vertraege/vertrags-liste";
import { formatiereDatum } from "@/lib/datum";
import { AufgabenAbzeichen, type AufgabeZeile } from "./aufgaben-liste";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

const LINK = "text-sm font-medium text-akzent underline-offset-4 hover:underline";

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
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {aufgaben.gesamt > 0 && (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Offene Aufgaben"
            beschreibung={`${aufgaben.gesamt} offen, fälligste zuerst`}
            aktionen={
              <Link href="/aufgaben" className={LINK}>
                Alle
              </Link>
            }
          />
          <ul className="divide-y divide-rand">
            {aufgaben.eintraege.map((a) => (
              <li key={a.id}>
                <Link
                  href={a.wohnungId ? einheitAbschnittHref(a.wohnungId, "aufgaben") : `/wohnobjekte/${a.wohnobjektId}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-flaeche-2/50"
                >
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
                </Link>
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
              <Link href="/vertraege?handeln=ja" className={LINK}>
                Alle
              </Link>
            }
          />
          <ul className="divide-y divide-rand">
            {vertraege.eintraege.map((v) => (
              <li key={v.id}>
                <Link href="/vertraege?handeln=ja" className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-flaeche-2/50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{v.name}</span>
                    <span className="block truncate text-xs text-gedaempft">
                      {[v.anbieter, vertragsOrtText(v)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0">
                    <VertragsAbzeichen stand={v.stand} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Karte>
      )}
    </div>
  );
}
