"use client";

// Posten der Hauskosten hinzufügen oder ändern (Paket „nebenkosten“) mit der Auswahl der beteiligten Einheiten. Paket
// „nacharbeit3“: Nimmt die Auswahl (oder ein Betrag unter 1,00 € beim Schlüssel „direkt“) eine Einheit aus, deren Abrechnung schon versendet oder
// erledigt ist, fragt der Dialog nach der Begründung (Regel 3 in src/lib/abrechnung-sperre.ts, dieselbe Funktion wie im
// Dienst). Wohnungen/Häuser und Stellplätze zählen getrennt.
//
// Gesendet wird „einheit_<Id>=ja“ je beteiligter Einheit. Sind genau alle Wohnungen und Häuser gewählt, geht nichts mit:
// Das heißt „alle“ und schließt später angelegte Einheiten ein.

import { useEffect, useId, useRef, useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Textbereich } from "@/components/ui/textbereich";
import { leseEuroMitVorzeichen } from "@/lib/abrechnung";
import { ausgenommeneEinheiten, BAGATELLE_CENT, BEGRUENDUNG_MAX } from "@/lib/abrechnung-sperre";
import { leseEuro } from "@/lib/geld";
import { hauspostenFelder } from "./felder";

export interface HauspostenEinheit {
  id: string;
  bezeichnung: string;
  art: string;
  /** Abrechnung im Jahr schon versendet oder erledigt; Ausnehmen braucht eine Begründung */
  fest: boolean;
}

/** Beträge je Einheit aus dem Formular (nur Schlüssel „direkt“): leer = 0; nicht lesbar zählt als Betrag (den Fehler meldet der Dienst). */
function direktBetraege(form: HTMLFormElement, einheiten: HauspostenEinheit[]): Record<string, number> | null {
  const daten = new FormData(form);
  if (daten.get("umlageschluessel") !== "DIREKT") return null;
  return Object.fromEntries(
    einheiten.map((e) => {
      const text = String(daten.get(`einzel_${e.id}`) ?? "").trim();
      return [e.id, text === "" ? 0 : (leseEuroMitVorzeichen(text, leseEuro) ?? BAGATELLE_CENT)];
    }),
  );
}

function Beteiligte({ einheiten, start, begruendung, fehler }: { einheiten: HauspostenEinheit[]; start: string[]; begruendung: string; fehler?: string }) {
  const mitFesten = einheiten.some((e) => e.fest);
  const wohnungen = einheiten.filter((e) => e.art !== "STELLPLATZ");
  // Ohne feste Einheiten wie bisher: nichts angekreuzt = alle. Mit festen sind „alle“ ausdrücklich angekreuzt.
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(() => new Set(start.length > 0 ? start : mitFesten ? wohnungen.map((e) => e.id) : []));
  const [text, setText] = useState(begruendung);
  const [einzel, setEinzel] = useState<Record<string, number> | null>(null);
  const ref = useRef<HTMLFieldSetElement>(null);
  const id = useId();

  // Schlüssel und Beträge stehen in den Feldern darüber; die Betragsfelder erscheinen erst mit „direkt“, deshalb nach jedem
  // Zeichnen des Formulars lesen (gesetzt wird nur bei einer Änderung).
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form || !mitFesten) return;
    const lies = () => {
      const neu = direktBetraege(form, einheiten);
      setEinzel((alt) => (JSON.stringify(alt) === JSON.stringify(neu) ? alt : neu));
    };
    lies();
    form.addEventListener("input", lies);
    return () => form.removeEventListener("input", lies);
  });

  const schalte = (einheit: string) => {
    const neu = new Set(gewaehlt);
    if (!neu.delete(einheit)) neu.add(einheit);
    setGewaehlt(neu);
  };
  const alle = gewaehlt.size === wohnungen.length && wohnungen.every((e) => gewaehlt.has(e.id));
  const ohne = ausgenommeneEinheiten(einheiten, { einheitIds: [...gewaehlt], einzelbetraege: einzel }).filter((e) => e.fest);
  return (
    <>
      <fieldset ref={ref} className="flex flex-col gap-2.5 text-sm" data-beteiligte>
        <legend className="font-medium">Beteiligte Einheiten</legend>
        <p className="text-xs text-gedaempft">
          {mitFesten
            ? "Einheiten, deren Abrechnung schon versendet ist, bleiben beteiligt: Ihr Anteil bleibt beim Vermieter, statt die übrigen Mieter zu belasten. Betrifft der Posten eine davon wirklich nicht, lässt sie sich mit einer Begründung ausnehmen. Keine angekreuzt = alle Wohnungen und Häuser."
            : "Keine Einheit angekreuzt = alle Wohnungen und Häuser (ohne Stellplätze)."}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {einheiten.map((e) => {
            const an = gewaehlt.has(e.id);
            return (
              <label key={e.id} className="flex items-start gap-2.5">
                <input type="checkbox" checked={an} onChange={() => schalte(e.id)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                <span className="min-w-0">
                  <span className="font-medium break-words">beteiligt: {e.bezeichnung}</span>
                  {e.fest && <span className="block text-xs text-gedaempft">schon abgerechnet</span>}
                </span>
                {an && !alle && <input type="hidden" name={`einheit_${e.id}`} value="ja" />}
              </label>
            );
          })}
        </div>
      </fieldset>
      {ohne.length > 0 && (
        <Formularfeld
          id={id}
          beschriftung="Begründung der Ausnahme"
          pflicht
          fehler={fehler}
          hinweis={`${ohne.map((e) => `„${e.bezeichnung}“`).join(", ")}: schon abgerechnet und hier ohne Anteil${einzel ? " (abgewählt oder unter 1,00 €)" : ""}. Warum betrifft der Posten die Einheit nicht? Die Begründung steht danach beim Posten.`}
        >
          <Textbereich name="ausnahmeBegruendung" rows={2} maxLength={BEGRUENDUNG_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Aufzug nur für OG und DG" />
        </Formularfeld>
      )}
    </>
  );
}

export function HauspostenDialog({
  einheiten,
  start,
  begruendung = "",
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "feldzahl" | "mindestens"> & {
  einheiten: HauspostenEinheit[];
  /** bisherige Auswahl (leer = alle) */
  start: string[];
  /** gespeicherte Begründung einer Ausnahme */
  begruendung?: string;
}) {
  return (
    <FormularDialog
      {...props}
      mindestens="mittel"
      felder={hauspostenFelder(einheiten)}
      zusatz={(feldFehler) => <Beteiligte einheiten={einheiten} start={start} begruendung={begruendung} fehler={feldFehler.ausnahmeBegruendung} />}
    />
  );
}
