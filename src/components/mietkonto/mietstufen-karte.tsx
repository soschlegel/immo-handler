// Karte „Miete“ am Mietverhältnis (Paket „mietkonto“): Verlauf der Mietstufen, neueste zuerst, mit „Miete ändern ab …“,
// Korrigieren und Löschen (außer der ersten Stufe). Server-Komponente; an Dialoge gehen nur einfache Werte.

import { KurzListe } from "@/components/ui/kurz-liste";
import { aendereMietstufeAktion, legeMietstufeAnAktion, loescheMietstufeAktion } from "@/app/(app)/mietverhaeltnisse/mietkonto-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { stichtagBisEnde } from "@/lib/mieterhoehung/mietende";
import { grundText, stufeAm } from "@/lib/mietkonto/stufen";
import { ERSTE_STUFE_FELDER, STUFE_FELDER } from "./felder";

export interface StufeAnzeige {
  id: string;
  version: number;
  gueltigAb: Date;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
  grund: string;
  notiz: string | null;
}

export function MietstufenKarte({
  mietverhaeltnisId,
  beginn,
  ende,
  stufen,
  schreiben,
  loeschen,
}: {
  mietverhaeltnisId: string;
  beginn: Date;
  /** Mietende; Stufen danach wirken nicht */
  ende: Date | null;
  stufen: StufeAnzeige[];
  schreiben: boolean;
  loeschen: boolean;
}) {
  const heutige = stufeAm(stufen, stichtagBisEnde(heute(), ende));
  const beendet = ende !== null && ende.getTime() < heute().getTime();
  const neueste = [...stufen].reverse();
  const letzte = stufen.at(-1);
  return (
    <Karte>
      <KarteKopf
        titel="Miete"
        beschreibung="Verlauf: jede Stufe gilt ab ihrem Datum bis zur nächsten."
        aktionen={
          schreiben && (
            <FormularDialog
              adresse="mietstufe-neu" mindestens="mittel"
              knopf="Miete ändern ab …"
              icon="plus"
              titel="Miete ändern ab …"
              beschreibung="Neue Stufe, z. B. nach einer Mieterhöhung. Die bisherige Miete bleibt für die Zeit davor erhalten."
              aktion={legeMietstufeAnAktion}
              felder={STUFE_FELDER}
              werte={{
                grund: "VEREINBARUNG",
                kaltmiete: centZuEingabe(letzte?.kaltmieteCent),
                nebenkostenVorauszahlung: centZuEingabe(letzte?.nebenkostenVorauszahlungCent),
              }}
              versteckt={{ mietverhaeltnisId }}
              absenden="Anlegen"
            />
          )
        }
      />
      <KurzListe>
        {neueste.map((stufe) => {
          const erste = stufe.gueltigAb.getTime() === beginn.getTime();
          return (
            <li key={stufe.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  ab {formatiereDatum(stufe.gueltigAb)}
                  {heutige?.id === stufe.id && <Abzeichen ton="akzent">{beendet ? "zuletzt gültig" : "heute gültig"}</Abzeichen>}
                  {ende && stufe.gueltigAb.getTime() > ende.getTime() ? <Abzeichen>nach dem Mietende</Abzeichen> : stufe.gueltigAb.getTime() > heute().getTime() && <Abzeichen>künftig</Abzeichen>}
                </p>
                <p className="mt-0.5 tabular-nums">
                  {euroText(stufe.kaltmieteCent)} kalt
                  {stufe.nebenkostenVorauszahlungCent ? ` · ${euroText(stufe.nebenkostenVorauszahlungCent)} Vorauszahlung` : ""}
                  {" · "}
                  <span className="font-medium">{euroText(stufe.kaltmieteCent + (stufe.nebenkostenVorauszahlungCent ?? 0))} warm</span>
                </p>
                <p className="text-gedaempft">{erste ? "Mietbeginn" : grundText(stufe.grund)}</p>
                {stufe.notiz && <Klapptext text={stufe.notiz} className="mt-1 text-gedaempft" />}
              </div>
              {schreiben && (
                <div className="flex shrink-0 items-center gap-1">
                  <FormularDialog
                    adresse={formularName("mietstufe", stufe.id)} mindestens="mittel"
                    knopf="Stufe korrigieren"
                    nurIcon
                    icon="stift"
                    knopfVariante="geist"
                    titel={`Stufe ab ${formatiereDatum(stufe.gueltigAb)} korrigieren`}
                    beschreibung={erste ? "Die erste Stufe beginnt mit dem Mietverhältnis." : "Für Tippfehler. Für eine neue Miete „Miete ändern ab …“."}
                    aktion={aendereMietstufeAktion}
                    felder={erste ? ERSTE_STUFE_FELDER : STUFE_FELDER}
                    werte={{
                      gueltigAb: datumZuEingabe(stufe.gueltigAb),
                      kaltmiete: centZuEingabe(stufe.kaltmieteCent),
                      nebenkostenVorauszahlung: centZuEingabe(stufe.nebenkostenVorauszahlungCent),
                      grund: stufe.grund,
                      notiz: stufe.notiz ?? "",
                    }}
                    versteckt={{ id: stufe.id, baseVersion: String(stufe.version), ...(erste ? { gueltigAb: datumZuEingabe(stufe.gueltigAb) } : {}) }}
                  />
                  {loeschen && !erste && (
                    <LoeschenDialog
                      aktion={loescheMietstufeAktion}
                      id={stufe.id}
                      was="Stufe"
                      nurIcon
                      knopf="Stufe löschen"
                      text="Für diese Zeit gilt dann wieder die vorherige Stufe; das Mietkonto rechnet neu."
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </KurzListe>
    </Karte>
  );
}
