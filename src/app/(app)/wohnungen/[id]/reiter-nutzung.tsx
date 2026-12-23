// Reiter „Vermietung“ (bis 0.2.47 „Mietverhältnisse und Nutzung“) der Einheit: Zeitstrahl mit Mietverhältnissen und Selbstnutzungen.

import { KeyRound } from "lucide-react";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MietverhaeltnisDialog } from "@/components/formular/mietverhaeltnis-dialog";
import { MIETVERHAELTNIS_FELDER, SELBSTNUTZUNG_FELDER } from "@/components/stammdaten/felder";
import { selbstnutzungWerte } from "@/components/stammdaten/werte";
import { Zeitstrahl, zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { UebergabenAmMietverhaeltnis } from "@/components/uebergabe/uebergaben-am-mietverhaeltnis";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { aktuelles } from "@/lib/zeitraum";
import { darfUnterangabeLoeschen, type Akteur } from "@/server/access/regeln";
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
        <Link href={`/mietverhaeltnisse/${mv.id}`} className="font-medium text-akzent underline-offset-4 hover:underline">
          {mv.mieter.map((m) => m.name).join(", ") || "ohne Mieter"} ({zeitraumText(mv.beginn, mv.ende)})
        </Link>
        {liste.length > 1 && " · Übergaben früherer Mietverhältnisse stehen am jeweiligen Mietverhältnis."}
      </p>
      <UebergabenAmMietverhaeltnis akteur={akteur} mietverhaeltnisId={mv.id} />
    </div>
  );
}
