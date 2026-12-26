// Aufhebungsverträge in der Karte „Kündigung und Auszug“ (Paket „kuendigung“): Liste mit Zustand und „erstellen“.

import { KurzListe } from "@/components/ui/kurz-liste";
import { legeAufhebungsvertragAnAktion } from "@/app/(app)/aufhebungsvertraege/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { ZeilenLink } from "@/components/ui/verweis";
import { AUFHEBUNG_VORLAGE } from "@/lib/aufhebung/vorlage";
import { formatiereDatum } from "@/lib/datum";
import { ZUSTAND_TEXT } from "@/lib/mietvertrag/unterschrift";
import type { listeAufhebungsvertraege } from "@/server/dienste/aufhebungsvertraege";

export function AufhebungAmMv({ mietverhaeltnisId, eintraege, schreiben }: { mietverhaeltnisId: string; eintraege: Awaited<ReturnType<typeof listeAufhebungsvertraege>>; schreiben: boolean }) {
  const sichtbar = schreiben ? eintraege : eintraege.filter((e) => e.status === "ERZEUGT");
  return (
    <section aria-labelledby="aufhebung-titel" className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="aufhebung-titel" className="font-medium">
          Aufhebungsvertrag
        </h3>
        {schreiben && (
          <FormularDialog
            knopf="Aufhebungsvertrag erstellen"
            icon="plus"
            titel="Aufhebungsvertrag erstellen"
            aktion={legeAufhebungsvertragAnAktion}
            felder={[]}
            versteckt={{ mietverhaeltnisId }}
            absenden="Entwurf anlegen"
            vorspann={
              <div className="space-y-2 text-sm text-gedaempft">
                <p>Für ein Ende im Einvernehmen. Der Entwurf wird mit Vermieter, Mietern und Mietsache vorbelegt; Ende, Rückgabe und weitere Vereinbarungen tragen Sie danach ein.</p>
                <p className="font-medium text-text">
                  Muster ohne Rechtsberatung (Vorlage {AUFHEBUNG_VORLAGE.version}, Stand {AUFHEBUNG_VORLAGE.stand}). Bitte vor der Verwendung prüfen lassen.
                </p>
              </div>
            }
          />
        )}
      </div>
      {sichtbar.length === 0 ? (
        <p className="text-gedaempft">Keiner erstellt.</p>
      ) : (
        <KurzListe listenKlasse="flex flex-col divide-y divide-rand" knopfKlasse="pt-2">
          {sichtbar.map((e) => {
            const titel = `Aufhebungsvertrag${e.ende ? ` zum ${formatiereDatum(e.ende)}` : ""}`;
            return (
              <li key={e.id} data-linkzeile className="flex flex-wrap items-center gap-2 py-2">
                {schreiben ? (
                  <ZeilenLink href={`/aufhebungsvertraege/${e.id}`}>{titel}</ZeilenLink>
                ) : (
                  <span>{titel}</span>
                )}
                <Abzeichen ton={e.zustand === "unterschrieben" ? "erfolg" : e.zustand === "erzeugt" ? "neutral" : "warnung"}>{ZUSTAND_TEXT[e.zustand]}</Abzeichen>
                {e.zustand === "unterschrieben" && !e.gesetztesEnde && schreiben && <span className="text-xs text-gedaempft">Mietende noch nicht übernommen</span>}
              </li>
            );
          })}
        </KurzListe>
      )}
    </section>
  );
}
