// Reiter „Vermietung“ (bis 0.2.47 „Mietverhältnisse und Nutzung“) der Einheit: Zeitstrahl mit Mietverhältnissen und Selbstnutzungen.

import { KeyRound } from "lucide-react";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MietverhaeltnisDialog } from "@/components/formular/mietverhaeltnis-dialog";
import { MIETVERHAELTNIS_FELDER, SELBSTNUTZUNG_FELDER } from "@/components/stammdaten/felder";
import { selbstnutzungWerte } from "@/components/stammdaten/werte";
import { Zeitstrahl, zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { darfUnterangabeLoeschen } from "@/server/access/regeln";
import { legeMietverhaeltnisAnAktion } from "../../mietverhaeltnisse/aktionen";
import { aendereSelbstnutzungAktion, legeSelbstnutzungAnAktion, loescheSelbstnutzungAktion } from "../aktionen";
import { wasText, type Einheit, type ReiterAngaben } from "./einheit";

/** Knopf mit Dialog „Mietverhältnis anlegen“ (auch im Überblick als „Jetzt vermieten“). */
export function MietverhaeltnisAnlegen({ w, knopf = "Mietverhältnis anlegen", primaer = false }: { w: Einheit; knopf?: string; primaer?: boolean }) {
  return (
    <MietverhaeltnisDialog
      knopf={knopf}
      knopfVariante={primaer ? "primaer" : undefined}
      icon="plus"
      titel="Mietverhältnis anlegen"
      beschreibung={`für ${wasText(w)} ${w.bezeichnung}`}
      aktion={legeMietverhaeltnisAnAktion}
      felder={MIETVERHAELTNIS_FELDER}
      versteckt={{ wohnungId: w.id }}
      mieter={[]}
      absenden="Anlegen"
    />
  );
}

/** Knopf mit Dialog „Selbstnutzung eintragen“. */
export function SelbstnutzungEintragen({ w, knopf = "Selbstnutzung eintragen" }: { w: Einheit; knopf?: string }) {
  return (
    <FormularDialog
      knopf={knopf}
      icon="plus"
      titel="Selbstnutzung eintragen"
      beschreibung={`Zeitraum, in dem Sie ${w.art === "HAUS" ? "das Haus" : w.art === "STELLPLATZ" ? "den Stellplatz" : "die Wohnung"} selbst nutzen. Er darf sich nicht mit einem Mietverhältnis überschneiden.`}
      aktion={legeSelbstnutzungAnAktion}
      felder={SELBSTNUTZUNG_FELDER}
      versteckt={{ wohnungId: w.id }}
      absenden="Eintragen"
    />
  );
}

export function ReiterNutzung({ akteur, w, rechte, heute }: ReiterAngaben) {
  const schreiben = rechte.schreiben;
  const loeschen = darfUnterangabeLoeschen(akteur);

  const mvAnlegen = schreiben ? <MietverhaeltnisAnlegen w={w} /> : null;
  const selbstAnlegen = schreiben ? <SelbstnutzungEintragen w={w} /> : null;

  const selbstAktionen = (s: { id: string }) => {
    const voll = w.selbstnutzungen.find((x) => x.id === s.id);
    if (!voll || !schreiben) return null;
    return (
      <>
        <FormularDialog
          knopf="Selbstnutzung bearbeiten"
          nurIcon
          knopfVariante="geist"
          icon="stift"
          titel="Selbstnutzung bearbeiten"
          aktion={aendereSelbstnutzungAktion}
          felder={SELBSTNUTZUNG_FELDER}
          werte={selbstnutzungWerte(voll)}
          versteckt={{ id: voll.id, baseVersion: String(voll.version) }}
        />
        {loeschen && (
          <LoeschenDialog
            knopf="Selbstnutzung löschen"
            nurIcon
            was="Selbstnutzung"
            aktion={loescheSelbstnutzungAktion}
            id={voll.id}
            text={`Die Selbstnutzung ${zeitraumText(voll.beginn, voll.ende)} wird gelöscht. Das lässt sich nicht rückgängig machen.`}
          />
        )}
      </>
    );
  };

  const knoepfe = (mvAnlegen || selbstAnlegen) && (
    <div className="flex flex-wrap justify-end gap-2">
      {selbstAnlegen}
      {mvAnlegen}
    </div>
  );

  return (
    <div className="max-w-3xl">
      {w.mietverhaeltnisse.length === 0 && w.selbstnutzungen.length === 0 ? (
        <LeererZustand
          icon={KeyRound}
          titel="Noch kein Mietverhältnis"
          text="Vermieten Sie die Einheit, legen Sie ein Mietverhältnis an; nutzen Sie sie selbst, tragen Sie die Selbstnutzung ein."
          aktion={knoepfe}
          className="py-10"
        />
      ) : (
        <>
          {knoepfe && <div className="mb-4">{knoepfe}</div>}
          <Zeitstrahl
            mietverhaeltnisse={w.mietverhaeltnisse}
            selbstnutzungen={w.selbstnutzungen}
            selbstAktionen={selbstAktionen}
            heute={heute}
          />
        </>
      )}
    </div>
  );
}
