// Karte „Miete“ am Mietverhältnis (Paket „mietkonto“): Verlauf der Mietstufen, neueste zuerst, mit „Miete ändern ab …“,
// Korrigieren und Löschen (außer der ersten Stufe). Server-Komponente; an Dialoge gehen nur einfache Werte.

import { aendereMietstufeAktion, legeMietstufeAnAktion, loescheMietstufeAktion } from "@/app/(app)/mietverhaeltnisse/mietkonto-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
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
  stufen,
  schreiben,
  loeschen,
}: {
  mietverhaeltnisId: string;
  beginn: Date;
  stufen: StufeAnzeige[];
  schreiben: boolean;
  loeschen: boolean;
}) {
  const heutige = stufeAm(stufen, heute());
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
      <ul className="divide-y divide-rand">
        {neueste.map((s) => {
          const erste = s.gueltigAb.getTime() === beginn.getTime();
          return (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  ab {formatiereDatum(s.gueltigAb)}
                  {heutige?.id === s.id && <Abzeichen ton="akzent">heute gültig</Abzeichen>}
                  {s.gueltigAb.getTime() > heute().getTime() && <Abzeichen>künftig</Abzeichen>}
                </p>
                <p className="mt-0.5 tabular-nums">
                  {euroText(s.kaltmieteCent)} kalt
                  {s.nebenkostenVorauszahlungCent ? ` · ${euroText(s.nebenkostenVorauszahlungCent)} Vorauszahlung` : ""}
                  {" · "}
                  <span className="font-medium">{euroText(s.kaltmieteCent + (s.nebenkostenVorauszahlungCent ?? 0))} warm</span>
                </p>
                <p className="text-gedaempft">{erste ? "Mietbeginn" : grundText(s.grund)}</p>
                {s.notiz && <Klapptext text={s.notiz} className="mt-1 text-gedaempft" />}
              </div>
              {schreiben && (
                <div className="flex shrink-0 items-center gap-1">
                  <FormularDialog
                    knopf="Stufe korrigieren"
                    nurIcon
                    icon="stift"
                    knopfVariante="geist"
                    titel={`Stufe ab ${formatiereDatum(s.gueltigAb)} korrigieren`}
                    beschreibung={erste ? "Die erste Stufe beginnt mit dem Mietverhältnis." : "Für Tippfehler. Für eine neue Miete „Miete ändern ab …“."}
                    aktion={aendereMietstufeAktion}
                    felder={erste ? ERSTE_STUFE_FELDER : STUFE_FELDER}
                    werte={{
                      gueltigAb: datumZuEingabe(s.gueltigAb),
                      kaltmiete: centZuEingabe(s.kaltmieteCent),
                      nebenkostenVorauszahlung: centZuEingabe(s.nebenkostenVorauszahlungCent),
                      grund: s.grund,
                      notiz: s.notiz ?? "",
                    }}
                    versteckt={{ id: s.id, baseVersion: String(s.version), ...(erste ? { gueltigAb: datumZuEingabe(s.gueltigAb) } : {}) }}
                  />
                  {loeschen && !erste && (
                    <LoeschenDialog
                      aktion={loescheMietstufeAktion}
                      id={s.id}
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
      </ul>
    </Karte>
  );
}
