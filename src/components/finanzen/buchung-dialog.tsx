"use client";

// Dialog zum Anlegen oder Bearbeiten einer Buchung. Die Auswahl passt sich an: Kategorien je Art, Mietverhältnisse
// und Belege je Ort, „steuerrelevant“ folgt der Vorgabe der Kategorie, bis es von Hand geändert wird.
// Geprüft wird alles noch einmal im Dienst.

import { useId, useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import {
  ART_BEZEICHNUNG,
  BUCHUNGS_ARTEN,
  istBuchungsArt,
  istBuchungsKategorie,
  KATEGORIE_BEZEICHNUNG,
  kategorienFuerArt,
  steuerrelevantVorgabe,
  type BuchungsArt,
} from "@/lib/finanzen";
import type { BuchungsOptionen } from "./felder";

interface Props {
  optionen: BuchungsOptionen;
  /** fester Ort (Bearbeiten, Seite einer Wohnung oder eines Wohnobjekts), z. B. „wohnung:abc“ */
  ortFest?: string;
  start: Record<string, string>;
  fehler: Record<string, string>;
}

function BuchungFelder({ optionen, ortFest, start, fehler }: Props) {
  const basis = useId();
  const [ort, setOrt] = useState(ortFest ?? start.ort ?? "");
  const [art, setArt] = useState<BuchungsArt>(istBuchungsArt(start.art) ? start.art : "EINNAHME");
  const [kategorie, setKategorie] = useState(start.kategorie ?? "");
  const [steuer, setSteuer] = useState<boolean | null>(start.steuerrelevant ? start.steuerrelevant === "ja" : null);

  const kategorien: AuswahlOption[] = kategorienFuerArt(art).map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }));
  const kategoriePasst = kategorien.some((k) => k.wert === kategorie);
  const wohnungId = ort.startsWith("wohnung:") ? ort.slice("wohnung:".length) : null;
  const mvs = wohnungId ? optionen.mvs.filter((m) => m.wohnungId === wohnungId) : [];
  const belege = ort ? optionen.belege.filter((b) => b.orte.includes(ort)) : [];
  const vorgabe = istBuchungsKategorie(kategorie) ? steuerrelevantVorgabe(kategorie) : true;
  const steuerrelevant = steuer ?? vorgabe;
  const feld = (name: string) => ({ id: `${basis}-${name}`, fehler: fehler[name] });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {ortFest ? (
        <input type="hidden" name="ort" value={ortFest} />
      ) : (
        <Formularfeld {...feld("ort")} beschriftung="Ort" pflicht className="sm:col-span-2">
          <Auswahl name="ort" optionen={optionen.orte} leer="Bitte wählen" value={ort} onChange={(e) => setOrt(e.target.value)} />
        </Formularfeld>
      )}
      <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Art</legend>
        <div className="flex flex-wrap gap-4">
          {BUCHUNGS_ARTEN.map((a) => (
            <label key={a} className="inline-flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="art"
                value={a}
                checked={art === a}
                onChange={() => setArt(a)}
                className="size-4 accent-akzent"
              />
              {ART_BEZEICHNUNG[a]}
            </label>
          ))}
        </div>
        {fehler.art && (
          <p role="alert" className="text-xs font-medium text-fehler">
            {fehler.art}
          </p>
        )}
      </fieldset>
      <Formularfeld {...feld("kategorie")} beschriftung="Kategorie" pflicht>
        <Auswahl
          name="kategorie"
          optionen={kategorien}
          leer="Bitte wählen"
          value={kategoriePasst ? kategorie : ""}
          onChange={(e) => setKategorie(e.target.value)}
        />
      </Formularfeld>
      <Formularfeld {...feld("betrag")} beschriftung="Betrag" pflicht hinweis="immer positiv; die Richtung steht in „Art“">
        <Eingabefeld name="betrag" inputMode="decimal" autoComplete="off" placeholder="0,00" defaultValue={start.betrag} />
      </Formularfeld>
      <Formularfeld {...feld("datum")} beschriftung="Datum" pflicht>
        <Eingabefeld type="date" name="datum" defaultValue={start.datum} />
      </Formularfeld>
      <Formularfeld {...feld("beschreibung")} beschriftung="Beschreibung">
        <Eingabefeld name="beschreibung" autoComplete="off" defaultValue={start.beschreibung} />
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
      <Formularfeld
        {...feld("dokumentId")}
        beschriftung="Beleg"
        hinweis={ort ? undefined : "Erst einen Ort wählen."}
        className="sm:col-span-2"
      >
        <Auswahl
          name="dokumentId"
          optionen={belege.map((b) => ({ wert: b.id, text: b.text }))}
          leer={belege.length ? "kein Beleg" : "keine Dokumente an diesem Ort"}
          defaultValue={start.dokumentId}
          key={`beleg-${ort}`}
        />
      </Formularfeld>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <input type="hidden" name="steuerrelevant" value={steuerrelevant ? "ja" : "nein"} />
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={steuerrelevant}
            onChange={(e) => setSteuer(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-akzent"
          />
          <span>
            <span className="font-medium">Steuerrelevant</span>
            <span className="mt-0.5 block text-xs text-gedaempft">
              Zählt im Steuer-Report. Vorgabe: Tilgung und Nebenkosten-Vorauszahlungen nein, alles andere ja.
            </span>
          </span>
        </label>
        {fehler.steuerrelevant && (
          <p role="alert" className="text-xs font-medium text-fehler">
            {fehler.steuerrelevant}
          </p>
        )}
      </div>
    </div>
  );
}

/** Knopf mit Dialog zum Anlegen oder Bearbeiten einer Buchung. */
export function BuchungDialog({
  optionen,
  ortFest,
  werte = {},
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "werte"> & {
  optionen: BuchungsOptionen;
  ortFest?: string;
  werte?: Record<string, string>;
}) {
  return (
    <FormularDialog
      {...props}
      felder={[]}
      zusatz={(fehler) => <BuchungFelder optionen={optionen} ortFest={ortFest} start={werte} fehler={fehler} />}
    />
  );
}
