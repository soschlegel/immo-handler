"use client";

// Dialog zum Anlegen oder Bearbeiten einer Aufgabe. Mietverhältnisse und zuständige Kontakte passen sich dem Ort an
// (Kontakte des Wohnobjekts, bei einer Wohnung ihres Wohnobjekts, dazu die allgemeinen). Geprüft wird alles noch einmal im Dienst.

import { useId, useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Textbereich } from "@/components/ui/textbereich";
import { formularName } from "@/lib/formular/adresse";
import { PRIORITAET_OPTIONEN, STATUS_OPTIONEN, type AufgabenOptionen } from "./felder";

interface Props {
  optionen: AufgabenOptionen;
  /** fester Ort (Bearbeiten, Seite einer Wohnung oder eines Wohnobjekts), z. B. „wohnung:abc“ */
  ortFest?: string;
  start: Record<string, string>;
  fehler: Record<string, string>;
}

function AufgabeFelder({ optionen, ortFest, start, fehler }: Props) {
  const basis = useId();
  const [ort, setOrt] = useState(ortFest ?? start.ort ?? "");
  const wohnungId = ort.startsWith("wohnung:") ? ort.slice("wohnung:".length) : null;
  const objektId = optionen.objektJeOrt[ort];
  const mvs = wohnungId ? optionen.mvs.filter((m) => m.wohnungId === wohnungId) : [];
  // Erst die Kontakte dieses Objekts, dann die übrigen allgemeinen.
  const angebote = objektId ? [...optionen.kontakte.filter((k) => k.wohnobjektIds.includes(objektId)), ...optionen.kontakte.filter((k) => k.allgemein && !k.wohnobjektIds.includes(objektId))] : [];
  // Der bisherige Kontakt bleibt wählbar, auch wenn er dem Objekt nicht mehr zugeordnet ist: Sonst löschte Speichern ihn still.
  const kontakte =
    ortFest && start.kontaktId && !angebote.some((k) => k.id === start.kontaktId) ? [{ id: start.kontaktId, text: "bisher zuständig (nicht mehr an diesem Objekt)" }, ...angebote] : angebote;
  const feld = (name: string) => ({ id: `${basis}-${name}`, fehler: fehler[name] });

  return (
    <div className="felder-raster">
      {start.emailId && <input type="hidden" name="emailId" value={start.emailId} />}
      {ortFest ? (
        <input type="hidden" name="ort" value={ortFest} />
      ) : (
        <Formularfeld {...feld("ort")} beschriftung="Ort" pflicht className="sm:col-span-2">
          <Ortsauswahl name="ort" optionen={optionen.orte} value={ort} onWahl={setOrt} />
        </Formularfeld>
      )}
      <Formularfeld {...feld("titel")} beschriftung="Titel" pflicht className="sm:col-span-2">
        <Eingabefeld name="titel" autoComplete="off" defaultValue={start.titel} />
      </Formularfeld>
      <Formularfeld {...feld("status")} beschriftung="Status">
        <Auswahl name="status" optionen={STATUS_OPTIONEN} defaultValue={start.status || "OFFEN"} />
      </Formularfeld>
      <Formularfeld {...feld("prioritaet")} beschriftung="Priorität">
        <Auswahl name="prioritaet" optionen={PRIORITAET_OPTIONEN} defaultValue={start.prioritaet || "MITTEL"} />
      </Formularfeld>
      <Formularfeld {...feld("faelligAm")} beschriftung="Fällig am">
        <Eingabefeld type="date" name="faelligAm" defaultValue={start.faelligAm} />
      </Formularfeld>
      <Formularfeld {...feld("kategorie")} beschriftung="Kategorie" hinweis="frei, z. B. Heizung, Schaden, Termin">
        <Eingabefeld name="kategorie" autoComplete="off" defaultValue={start.kategorie} />
      </Formularfeld>
      <Formularfeld
        {...feld("kontaktId")}
        beschriftung="Zuständig"
        hinweis={ort ? "Kontakte des Wohnobjekts und allgemeine, z. B. Hausmeister oder Handwerker" : "Erst einen Ort wählen."}
        className="sm:col-span-2"
      >
        <Auswahl
          name="kontaktId"
          optionen={kontakte.map((k) => ({ wert: k.id, text: k.text }))}
          leer={kontakte.length ? "niemand" : "keine Kontakte"}
          defaultValue={start.kontaktId}
          key={`kontakt-${objektId ?? ""}`}
        />
      </Formularfeld>
      {wohnungId && (
        <Formularfeld {...feld("mietverhaeltnisId")} beschriftung="Mietverhältnis" className="sm:col-span-2">
          <Auswahl
            name="mietverhaeltnisId"
            optionen={mvs.map((m) => ({ wert: m.id, text: m.text }))}
            leer={mvs.length ? "keines" : "keine Mietverhältnisse"}
            defaultValue={start.mietverhaeltnisId}
            key={`mv-${ort}`}
          />
        </Formularfeld>
      )}
      <Formularfeld {...feld("beschreibung")} beschriftung="Beschreibung" className="sm:col-span-2">
        <Textbereich name="beschreibung" rows={3} defaultValue={start.beschreibung} />
      </Formularfeld>
      {fehler.emailId && (
        <p role="alert" className="text-xs font-medium text-fehler sm:col-span-2">
          {fehler.emailId}
        </p>
      )}
    </div>
  );
}

/** Knopf zum Anlegen oder Bearbeiten einer Aufgabe (Detailfeld). */
export function AufgabeDialog({
  optionen,
  ortFest,
  werte = {},
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "werte"> & {
  optionen: AufgabenOptionen;
  ortFest?: string;
  werte?: Record<string, string>;
}) {
  return (
    <FormularDialog
      adresse={formularName("aufgabe", props.versteckt?.id)}
      feldzahl={9}
      {...props}
      felder={[]}
      werte={werte}
      zusatz={(fehler, start) => <AufgabeFelder optionen={optionen} ortFest={ortFest} start={start} fehler={fehler} />}
    />
  );
}
