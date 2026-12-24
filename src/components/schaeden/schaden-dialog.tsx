"use client";

// Schaden anlegen oder bearbeiten (Detailfeld, Paket „schaeden“). Die Mietverhältnisse passen sich dem Ort an; an einer
// Einheit ist beim Anlegen das heute laufende vorbelegt. Geprüft wird alles noch einmal im Dienst.

import { useId, useState } from "react";
import type { AufgabenOptionen } from "@/components/aufgaben/felder";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Textbereich } from "@/components/ui/textbereich";
import { formularName } from "@/lib/formular/adresse";
import { DRINGLICHKEIT_OPTIONEN, KATEGORIE_OPTIONEN, MELDER_OPTIONEN } from "./felder";
import { RaumVorschlaege } from "./raum-vorschlaege";

export interface SchadenOptionen extends Pick<AufgabenOptionen, "orte" | "mvs"> {
  /** Heute laufendes Mietverhältnis je Einheit (Id der Einheit → Id des Mietverhältnisses) */
  laufend: Record<string, string>;
}

function Felder({ optionen, ortFest, start, fehler, neu }: { optionen: SchadenOptionen; ortFest?: string; start: Record<string, string>; fehler: Record<string, string>; neu: boolean }) {
  const basis = useId();
  const [ort, setOrt] = useState(ortFest ?? start.ort ?? "");
  const wohnungId = ort.startsWith("wohnung:") ? ort.slice("wohnung:".length) : null;
  const mvs = wohnungId ? optionen.mvs.filter((m) => m.wohnungId === wohnungId) : [];
  const feld = (name: string) => ({ id: `${basis}-${name}`, fehler: fehler[name] });
  return (
    <div className="felder-raster">
      {ortFest ? (
        <input type="hidden" name="ort" value={ortFest} />
      ) : (
        <Formularfeld {...feld("ort")} beschriftung="Ort" pflicht className="sm:col-span-2">
          <Ortsauswahl name="ort" titel="Wo ist der Schaden?" optionen={optionen.orte} value={ort} onWahl={setOrt} />
        </Formularfeld>
      )}
      <Formularfeld {...feld("titel")} beschriftung="Was ist beschädigt?" pflicht className="sm:col-span-2">
        <Eingabefeld name="titel" autoComplete="off" defaultValue={start.titel} placeholder="z. B. Wasserhahn tropft" />
      </Formularfeld>
      <Formularfeld {...feld("beschreibung")} beschriftung="Beschreibung" className="sm:col-span-2">
        <Textbereich name="beschreibung" rows={4} defaultValue={start.beschreibung} />
      </Formularfeld>
      <Formularfeld {...feld("raum")} beschriftung="Raum oder Bereich">
        <Eingabefeld name="raum" autoComplete="off" list={`${basis}-raeume`} defaultValue={start.raum} />
      </Formularfeld>
      <RaumVorschlaege id={`${basis}-raeume`} />
      <Formularfeld {...feld("kategorie")} beschriftung="Kategorie">
        <Auswahl name="kategorie" optionen={KATEGORIE_OPTIONEN} defaultValue={start.kategorie || "SONSTIGES"} />
      </Formularfeld>
      <Formularfeld {...feld("dringlichkeit")} beschriftung="Dringlichkeit">
        <Auswahl name="dringlichkeit" optionen={DRINGLICHKEIT_OPTIONEN} defaultValue={start.dringlichkeit || "NORMAL"} />
      </Formularfeld>
      <Formularfeld {...feld("gemeldetAm")} beschriftung="Gemeldet am">
        <Eingabefeld type="date" name="gemeldetAm" defaultValue={start.gemeldetAm} />
      </Formularfeld>
      <Formularfeld {...feld("gemeldetVon")} beschriftung="Gemeldet von" className="sm:col-span-2">
        <Auswahl name="gemeldetVon" optionen={MELDER_OPTIONEN} defaultValue={start.gemeldetVon || "VERMIETER"} />
      </Formularfeld>
      {wohnungId && (
        <Formularfeld {...feld("mietverhaeltnisId")} beschriftung="Mietverhältnis" className="sm:col-span-2">
          <Auswahl
            name="mietverhaeltnisId"
            optionen={mvs.map((m) => ({ wert: m.id, text: m.text }))}
            leer={mvs.length ? "keines" : "keine Mietverhältnisse"}
            defaultValue={start.mietverhaeltnisId ?? (neu ? optionen.laufend[wohnungId] : "")}
            key={ort}
          />
        </Formularfeld>
      )}
    </div>
  );
}

export function SchadenDialog({
  optionen,
  ortFest,
  werte = {},
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "werte"> & { optionen: SchadenOptionen; ortFest?: string; werte?: Record<string, string> }) {
  return (
    <FormularDialog
      adresse={formularName("schaden", props.versteckt?.id)}
      feldzahl={9}
      {...props}
      felder={[]}
      werte={werte}
      zusatz={(fehler, start) => <Felder optionen={optionen} ortFest={ortFest} start={start} fehler={fehler} neu={!props.versteckt?.id} />}
    />
  );
}
