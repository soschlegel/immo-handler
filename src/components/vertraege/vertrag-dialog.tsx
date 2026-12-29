"use client";

// Dialog zum Anlegen oder Bearbeiten eines Vertrags. Belege passen sich dem Ort an (Dokumente dieses Orts; ohne Ort
// alle). Geprüft wird alles noch einmal im Dienst.

import { useId, useState } from "react";
import { belegWahl, type BuchungsOptionen } from "@/components/finanzen/felder";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Auswahl } from "@/components/ui/auswahl";
import { Dokumentauswahl } from "@/components/ui/dokumentauswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Textbereich } from "@/components/ui/textbereich";
import { formularName } from "@/lib/formular/adresse";
import { KATEGORIE_OPTIONEN } from "./felder";

interface Props {
  optionen: Pick<BuchungsOptionen, "orte" | "belege" | "weitereBelege">;
  /** fester Ort (Bearbeiten, Seite einer Wohnung oder eines Wohnobjekts); "" = übergreifend */
  ortFest?: string;
  start: Record<string, string>;
  fehler: Record<string, string>;
}

function VertragFelder({ optionen, ortFest, start, fehler }: Props) {
  const basis = useId();
  const [ort, setOrt] = useState(ortFest ?? start.ort ?? "");
  const [umlage, setUmlage] = useState(start.umlagefaehig === "ja");
  const [weiter, setWeiter] = useState(start.sollWeiterlaufen === "ja");
  const belege = belegWahl(optionen, ort);
  const feld = (name: string) => ({ id: `${basis}-${name}`, fehler: fehler[name] });

  return (
    <div className="felder-raster">
      {ortFest !== undefined ? (
        <input type="hidden" name="ort" value={ortFest} />
      ) : (
        <Formularfeld {...feld("ort")} beschriftung="Ort" hinweis="ohne Ort z. B. Rechtsschutz für den ganzen Bestand" className="sm:col-span-2">
          <Ortsauswahl name="ort" optionen={optionen.orte} leer="übergreifend (ohne Ort)" value={ort} onWahl={setOrt} />
        </Formularfeld>
      )}
      <Formularfeld {...feld("kategorie")} beschriftung="Kategorie" pflicht>
        <Auswahl name="kategorie" optionen={KATEGORIE_OPTIONEN} leer="Bitte wählen" defaultValue={start.kategorie} />
      </Formularfeld>
      <Formularfeld {...feld("name")} beschriftung="Bezeichnung" pflicht>
        <Eingabefeld name="name" autoComplete="off" placeholder="z. B. Wohngebäudeversicherung" defaultValue={start.name} />
      </Formularfeld>
      <Formularfeld {...feld("anbieter")} beschriftung="Anbieter">
        <Eingabefeld name="anbieter" autoComplete="off" defaultValue={start.anbieter} />
      </Formularfeld>
      <Formularfeld {...feld("vertragsnummer")} beschriftung="Vertragsnummer">
        <Eingabefeld name="vertragsnummer" autoComplete="off" defaultValue={start.vertragsnummer} />
      </Formularfeld>
      <Formularfeld {...feld("beginn")} beschriftung="Beginn">
        <Eingabefeld type="date" name="beginn" defaultValue={start.beginn} />
      </Formularfeld>
      <Formularfeld {...feld("ende")} beschriftung="Ende" hinweis="bei Verlängerung: das erste vereinbarte Ende">
        <Eingabefeld type="date" name="ende" defaultValue={start.ende} />
      </Formularfeld>
      <Formularfeld {...feld("kuendigungsfristMonate")} beschriftung="Kündigungsfrist (Monate)" hinweis="vor dem Ende">
        <Eingabefeld name="kuendigungsfristMonate" inputMode="numeric" autoComplete="off" defaultValue={start.kuendigungsfristMonate} />
      </Formularfeld>
      <Formularfeld {...feld("verlaengerungMonate")} beschriftung="Verlängert sich um (Monate)" hinweis="leer = keine automatische Verlängerung">
        <Eingabefeld name="verlaengerungMonate" inputMode="numeric" autoComplete="off" defaultValue={start.verlaengerungMonate} />
      </Formularfeld>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <input type="hidden" name="sollWeiterlaufen" value={weiter ? "ja" : "nein"} />
        <label className="flex min-h-10 items-start gap-2.5 text-sm">
          <input type="checkbox" checked={weiter} onChange={(e) => setWeiter(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
          <span>
            <span className="font-medium">Soll weiterlaufen</span>
            <span className="mt-0.5 block text-xs text-gedaempft">keine Hinweise auf Kündigungstermine dieses Vertrags</span>
          </span>
        </label>
      </div>
      <Formularfeld {...feld("jahreskosten")} beschriftung="Jahreskosten">
        <Eingabefeld name="jahreskosten" inputMode="decimal" autoComplete="off" placeholder="0,00" defaultValue={start.jahreskosten} />
      </Formularfeld>
      <div className="flex flex-col justify-end gap-1.5">
        <input type="hidden" name="umlagefaehig" value={umlage ? "ja" : "nein"} />
        <label className="flex items-start gap-2.5 text-sm sm:pb-2.5">
          <input type="checkbox" checked={umlage} onChange={(e) => setUmlage(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
          <span>
            <span className="font-medium">Umlagefähig</span>
            <span className="mt-0.5 block text-xs text-gedaempft">nur Angabe, keine Übernahme in Abrechnungen</span>
          </span>
        </label>
      </div>
      <Formularfeld {...feld("dokumentId")} beschriftung="Beleg" hinweis="z. B. Police oder Vertrag aus den Dokumenten" className="sm:col-span-2">
        <Dokumentauswahl
          name="dokumentId"
          {...belege}
          verwendung="vertragsbeleg"
          titel="Beleg wählen"
          leer={belege.dokumente.length || belege.mehr ? "kein Beleg" : "keine Dokumente an diesem Ort"}
          defaultValue={start.dokumentId}
          key={`beleg-${ort}`}
        />
      </Formularfeld>
      <Formularfeld {...feld("notiz")} beschriftung="Notiz" className="sm:col-span-2">
        <Textbereich name="notiz" rows={2} defaultValue={start.notiz} />
      </Formularfeld>
    </div>
  );
}

/** Knopf zum Anlegen oder Bearbeiten eines Vertrags (Detailfeld). */
export function VertragDialog({
  optionen,
  ortFest,
  werte = {},
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "werte"> & {
  optionen: Pick<BuchungsOptionen, "orte" | "belege" | "weitereBelege">;
  ortFest?: string;
  werte?: Record<string, string>;
}) {
  return (
    <FormularDialog
      adresse={formularName("vertrag", props.versteckt?.id)}
      feldzahl={14}
      {...props}
      felder={[]}
      werte={werte}
      zusatz={(fehler, start) => <VertragFelder optionen={optionen} ortFest={ortFest} start={start} fehler={fehler} />}
    />
  );
}
