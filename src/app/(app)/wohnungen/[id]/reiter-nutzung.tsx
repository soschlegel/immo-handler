// Reiter „Vermietung“ (bis 0.2.47 „Mietverhältnisse und Nutzung“) der Einheit: Zeitstrahl mit Mietverhältnissen und Selbstnutzungen.

import { KeyRound } from "lucide-react";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { SELBSTNUTZUNG_FELDER } from "@/components/stammdaten/felder";
import { selbstnutzungWerte } from "@/components/stammdaten/werte";
import { Zeitstrahl, zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { UebergabenAmMietverhaeltnis } from "@/components/uebergabe/uebergaben-am-mietverhaeltnis";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { aktuelles } from "@/lib/zeitraum";
import { darfUnterangabeLoeschen, type Akteur } from "@/server/access/regeln";
import { formularSeite } from "@/lib/formular/adresse";
import { aendereSelbstnutzungAktion, legeSelbstnutzungAnAktion, loescheSelbstnutzungAktion } from "../aktionen";
import { type Einheit, type ReiterAngaben } from "./einheit";

/** Weg zur Formularseite „Mietverhältnis anlegen“ (auch auf der Übersicht als „Jetzt vermieten“). */
export function MietverhaeltnisAnlegen({ w, knopf = "Mietverhältnis anlegen", primaer = false }: { w: Einheit; knopf?: string; primaer?: boolean }) {
  return (
    <FormularLink href={formularSeite("/mietverhaeltnisse/neu", { wohnung: w.id })} variante={primaer ? "primaer" : undefined} icon="plus">
      {knopf}
    </FormularLink>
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
  const sichtbar = sichtbarFuer(akteur);
  const mitMiete = sichtbar("mietverhaeltnisse");

  const mvAnlegen = schreiben && mitMiete ? <MietverhaeltnisAnlegen w={w} /> : null;
  const selbstAnlegen = schreiben && sichtbar("selbstnutzung") ? <SelbstnutzungEintragen w={w} /> : null;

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
    <div className="min-w-0">
      {w.mietverhaeltnisse.length === 0 && w.selbstnutzungen.length === 0 ? (
        <LeererZustand
          icon={KeyRound}
          titel={mitMiete ? "Noch kein Mietverhältnis" : "Noch keine Selbstnutzung eingetragen"}
          text={
            !mitMiete
              ? "Nutzen Sie die Einheit selbst, tragen Sie die Selbstnutzung ein."
              : sichtbar("selbstnutzung")
                ? "Vermieten Sie die Einheit, legen Sie ein Mietverhältnis an; nutzen Sie sie selbst, tragen Sie die Selbstnutzung ein."
                : "Vermieten Sie die Einheit, legen Sie ein Mietverhältnis an."
          }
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
            ohneMieter={!mitMiete}
            heute={heute}
          />
        </>
      )}
    </div>
  );
}

/**
 * Abschnitt „Übergaben“ im Reiter „Vermietung“ (Paket „navigation“): Protokolle des laufenden Mietverhältnisses, sonst
 * des nächsten bzw. zuletzt beendeten; die übrigen am jeweiligen Mietverhältnis.
 */
export async function UebergabenDerEinheit({ akteur, w, heute }: { akteur: Akteur; w: Einheit; heute: Date }) {
  const liste = w.mietverhaeltnisse;
  const mv = aktuelles(liste, heute) ?? [...liste].reverse().find((m) => m.beginn.getTime() > heute.getTime()) ?? liste[0];
  if (!mv) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-gedaempft">
        Mietverhältnis{" "}
        <Verweis imText href={`/mietverhaeltnisse/${mv.id}`}>
          {mv.mieter.map((m) => m.name).join(", ") || "ohne Mieter"} ({zeitraumText(mv.beginn, mv.ende)})
        </Verweis>
        {liste.length > 1 && " · Übergaben früherer Mietverhältnisse stehen am jeweiligen Mietverhältnis."}
      </p>
      <UebergabenAmMietverhaeltnis akteur={akteur} mietverhaeltnisId={mv.id} mietzeit={mv} />
    </div>
  );
}
