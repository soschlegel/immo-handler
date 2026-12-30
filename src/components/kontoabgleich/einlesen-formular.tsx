"use client";

// Kontoauszug hochladen (Paket „konto“): Datei wählen → einlesen. Fragt die App nach Spalten oder Format, zeigt das
// Formular die Auswahl und liest dieselbe Datei mit der Wahl erneut ein (die App merkt sich die Zuordnung).

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import type { EinleseAntwort } from "./typen";

const FELD_TEXT: Record<string, string> = {
  buchungsdatum: "Buchungsdatum",
  betrag: "Betrag (mit Vorzeichen)",
  soll: "Soll (Ausgang)",
  haben: "Haben (Eingang)",
  gegenseite: "Name der Gegenseite",
  zweck: "Verwendungszweck",
  iban: "IBAN der Gegenseite",
  konto: "Eigenes Konto (IBAN)",
  wertstellung: "Wertstellung",
  sollHaben: "Kennzeichen Soll/Haben",
};

const FORMAT_TEXT: Record<string, string> = { de: "1.234,56 (Komma)", en: "1,234.56 (Punkt)" };

export function EinlesenFormular({ aktion }: { aktion: (daten: FormData) => Promise<EinleseAntwort> }) {
  const router = useRouter();
  const [antwort, setAntwort] = useState<EinleseAntwort | null>(null);
  const [laeuft, starte] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const id = useId();

  function senden(zusatz?: FormData) {
    const daten = new FormData(form.current!);
    if (zusatz) for (const [k, v] of zusatz) daten.set(k, v);
    starte(async () => {
      const r = await aktion(daten);
      if (r.status === "ok") {
        // Gibt es etwas zu prüfen, direkt dorthin (Paket „wegweiser“); sonst zum Ergebnis.
        router.push(r.pruefung > 0 ? `/kontoabgleich?import=${r.importId}` : `/kontoabgleich/import/${r.importId}`);
        return;
      }
      setAntwort(r);
    });
  }

  return (
    <form
      method="post"
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const zusatz = new FormData();
        if (antwort?.status === "spalten") zusatz.set("zuordnen", "ja");
        senden(zusatz);
      }}
    >
      {antwort?.status === "fehler" && <Meldung>{antwort.meldung}</Meldung>}
      <Formularfeld id={id} beschriftung="Kontoauszug (CSV-Datei der Bank)" hinweis="Text mit Semikolon, Komma oder Tabulator, bis 5 MB. Die Datei wird nach dem Einlesen verworfen.">
        <input
          id={id}
          type="file"
          name="datei"
          accept=".csv,text/csv,text/plain"
          required
          onChange={() => setAntwort(null)}
          className={cn(FELD_KLASSEN, "h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text")}
        />
      </Formularfeld>
      {antwort?.status === "spalten" && (
        <div className="flex flex-col gap-3 rounded-lg border border-rand p-3">
          <Meldung ton="hinweis">Diese Spalten kennt die App noch nicht. Bitte einmal zuordnen – die Zuordnung wird für diese Kopfzeile gemerkt. Fehlt: {antwort.fehlt.join(", ")}.</Meldung>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(FELD_TEXT).map(([feld, text]) => (
              <label key={feld} className="flex flex-col gap-1 text-sm">
                <span className="font-medium">{text}</span>
                <Auswahl
                  name={`spalte.${feld}`}
                  leer="– keine –"
                  defaultValue={antwort.vorschlag[feld] !== undefined ? String(antwort.vorschlag[feld]) : ""}
                  optionen={antwort.kopf.map((k, i) => ({ wert: String(i), text: `${k || `Spalte ${i + 1}`}${antwort.beispiel[i] ? ` (z. B. ${antwort.beispiel[i].slice(0, 30)})` : ""}` }))}
                />
              </label>
            ))}
          </div>
        </div>
      )}
      {antwort?.status === "format" && (
        <div className="flex flex-col gap-3 rounded-lg border border-rand p-3">
          <Meldung ton="hinweis">Das Format ist nicht eindeutig. Bitte wählen, wie die Datei Datum und Betrag schreibt.</Meldung>
          <div className="grid gap-3 sm:grid-cols-2">
            {antwort.datum && (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Datum</span>
                <Auswahl name="datumsformat" optionen={antwort.datum.map((f) => ({ wert: f, text: f }))} />
              </label>
            )}
            {antwort.betrag && (
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Betrag</span>
                <Auswahl name="betragsformat" optionen={antwort.betrag.map((f) => ({ wert: f, text: FORMAT_TEXT[f] ?? f }))} />
              </label>
            )}
          </div>
        </div>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={laeuft}>
          <Upload aria-hidden />
          {laeuft ? "Bitte warten …" : "Einlesen"}
        </Button>
      </div>
    </form>
  );
}
