"use client";

// Datei-Feld für ein Dokument (Paket „fotos“): eine Datei wie bisher oder mehrere Fotos, die der Server zu einem PDF
// zusammenfügt (je Foto eine Seite). Kind eines `Formularfeld`s; ersetzt dort ein `<input type="file">`.
//
// In sich geschlossen: Das umgebende Formular merkt nichts davon. Die Auswahl steht immer im gewöhnlichen Datei-Feld
// `name` (Reihenfolge und verkleinerte Fotos über `DataTransfer`), also genau das, was abgeschickt wird. Solange Fotos
// verkleinert werden oder die Auswahl nicht geht, hält ein Ereignis am Formular das Abschicken an und zeigt den Grund.
//
// `wahlFeld` (nur Eingang): Dort sind mehrere Dateien mehrere Einträge; bei mehreren Fotos kommt die Wahl „Als ein
// Dokument (PDF) ablegen“ dazu und geht als `<wahlFeld>=ja` mit.
//
// Am Handy bietet das Feld (ohne `capture`) Kamera und Dateien an; „Foto aufnehmen“ öffnet direkt die Kamera und hängt
// das Bild als nächste Seite an.

import { Camera, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";
import { ergebnisText, FOTO_ACCEPT, istFoto, pruefeAuswahl, verschiebe, type AuswahlDatei } from "@/lib/fotos-dokument";
import { verkleinereFoto } from "./foto-verkleinern";
import { SeitenListe } from "./seiten-liste";

interface Seite {
  schluessel: string;
  original: File;
}

/** Ergebnis des Verkleinerns je Seite */
interface Fertig {
  datei: File;
  kachel: string | null;
}

const angaben = (d: File): AuswahlDatei => ({ name: d.name, typ: d.type, groesse: d.size });

let zaehler = 0;

export function DateiOderFotos({
  name,
  accept = UPLOAD_ACCEPT,
  wahlFeld,
  onAnzahl,
  ...verknuepfung
}: {
  name: string;
  accept?: string;
  wahlFeld?: string;
  /** Zahl der gewählten Dateien nach jeder Änderung */
  onAnzahl?: (anzahl: number) => void;
  // Vom Formularfeld:
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
  disabled?: boolean;
}) {
  const feld = useRef<HTMLInputElement>(null);
  const mehrFeld = useRef<HTMLInputElement>(null);
  const kameraFeld = useRef<HTMLInputElement>(null);
  const [seiten, setSeiten] = useState<Seite[]>([]);
  const [fertig, setFertig] = useState<Record<string, Fertig>>({});
  const [alsEines, setAlsEines] = useState(!wahlFeld);
  const [arbeit, setArbeit] = useState<number | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  /** Laufnummer: Ein neuer Stand löst das Verkleinern des vorigen ab. */
  const lauf = useRef(0);
  const ergebnisse = useRef(new Map<string, Fertig>());
  /** Grund, aus dem gerade nicht abgeschickt werden darf */
  const sperre = useRef<string | null>(null);

  useEffect(() => {
    const form = feld.current?.form;
    if (!form) return;
    const halteAn = (e: Event) => {
      if (!sperre.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMeldung(sperre.current);
      feld.current?.focus();
    };
    form.addEventListener("submit", halteAn, true);
    return () => form.removeEventListener("submit", halteAn, true);
  }, []);

  useEffect(() => {
    const alle = ergebnisse.current;
    return () => {
      lauf.current += 1; // laufendes Verkleinern abbrechen
      for (const f of alle.values()) if (f.kachel) URL.revokeObjectURL(f.kachel);
      alle.clear();
    };
  }, []);

  /** Was im Datei-Feld steht, wird abgeschickt. */
  function schreibeFeld(dateien: File[]) {
    if (!feld.current) return;
    const d = new DataTransfer();
    for (const x of dateien) d.items.add(x);
    feld.current.files = d.files;
  }

  async function uebernimm(neu: Seite[], eines: boolean) {
    const nummer = ++lauf.current;
    const bleibt = new Set(neu.map((x) => x.schluessel));
    for (const [k, f] of ergebnisse.current) {
      if (bleibt.has(k)) continue;
      if (f.kachel) URL.revokeObjectURL(f.kachel);
      ergebnisse.current.delete(k);
    }
    setSeiten(neu);
    setArbeit(null);
    onAnzahl?.(neu.length);
    const originale = neu.map((x) => x.original);
    schreibeFeld(originale);

    const fotos = eines && originale.every((d) => istFoto(angaben(d)));
    const mehrere = fotos && neu.length > 1;
    // Größe erst nach dem Verkleinern beurteilen; Anzahl und Art sofort.
    const vorab = eines ? pruefeAuswahl(originale.map((d) => ({ ...angaben(d), ...(mehrere ? { groesse: 0 } : {}) }))) : null;
    const fehler = vorab?.art === "fehler" ? vorab.meldung : null;
    setMeldung(fehler);
    sperre.current = fehler;
    if (fehler || !fotos) return;

    if (mehrere) sperre.current = "Die Fotos werden noch vorbereitet. Bitte einen Moment warten.";
    for (const [i, x] of neu.entries()) {
      if (ergebnisse.current.has(x.schluessel)) continue;
      if (mehrere) setArbeit(i + 1);
      const r = await verkleinereFoto(x.original); // nacheinander: am Handy ist der Speicher knapp
      if (nummer !== lauf.current) return;
      ergebnisse.current.set(x.schluessel, { datei: r.datei, kachel: r.kachel ? URL.createObjectURL(r.kachel) : null });
      setFertig(Object.fromEntries(ergebnisse.current));
    }
    setArbeit(null);
    if (!mehrere) return; // Ein einzelnes Foto bleibt das Original.
    const kleine = neu.map((x) => ergebnisse.current.get(x.schluessel)!.datei);
    schreibeFeld(kleine);
    const e = pruefeAuswahl(kleine.map(angaben));
    sperre.current = e.art === "fehler" ? e.meldung : null;
    setMeldung(sperre.current);
  }

  const alsSeiten = (dateien: FileList | null): Seite[] => [...(dateien ?? [])].map((original) => ({ schluessel: `s${++zaehler}`, original }));

  function haengeAn(ziel: HTMLInputElement) {
    const neue = alsSeiten(ziel.files);
    ziel.value = "";
    if (neue.length > 0) void uebernimm([...seiten, ...neue], alsEines);
  }

  const alleFotos = seiten.length > 0 && seiten.every((x) => istFoto(angaben(x.original)));
  const zeigeSeiten = alsEines && alleFotos;
  const mb = seiten.length > 1 && arbeit === null ? seiten.reduce((n, x) => n + (fertig[x.schluessel]?.datei.size ?? 0), 0) / 1024 / 1024 : 0;

  return (
    <>
      <input
        ref={feld}
        type="file"
        name={name}
        multiple
        accept={accept}
        {...verknuepfung}
        onChange={(e) => void uebernimm(alsSeiten(e.target.files), alsEines)}
        className={cn(
          FELD_KLASSEN,
          "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
        )}
      />
      {wahlFeld && alleFotos && seiten.length > 1 && (
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name={wahlFeld}
            value="ja"
            checked={alsEines}
            onChange={(e) => {
              setAlsEines(e.target.checked);
              void uebernimm(seiten, e.target.checked);
            }}
            className="mt-0.5 size-4 shrink-0 accent-akzent"
          />
          <span>
            <span className="font-medium">Als ein Dokument (PDF) ablegen</span>
            <span className="mt-0.5 block text-xs text-gedaempft">Für mehrere Seiten desselben Schreibens. Ohne Haken wird jedes Foto ein eigener Eintrag.</span>
          </span>
        </label>
      )}
      {zeigeSeiten && (
        <SeitenListe
          seiten={seiten.map((x) => ({ schluessel: x.schluessel, name: x.original.name, bild: fertig[x.schluessel]?.kachel ?? null }))}
          onVerschieben={(von, nach) => void uebernimm(verschiebe(seiten, von, nach), alsEines)}
          onEntfernen={(i) => {
            const rest = seiten.filter((_, k) => k !== i);
            void uebernimm(rest, alsEines);
            if (rest.length === 0) feld.current?.focus();
          }}
        />
      )}
      {meldung && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {meldung}
        </p>
      )}
      {zeigeSeiten && !meldung && (
        <p role="status" className="text-sm">
          {arbeit !== null
            ? `Foto ${arbeit} von ${seiten.length} wird vorbereitet …`
            : seiten.length > 1
              ? `${ergebnisText(seiten.length)}${mb >= 0.1 ? ` Zum Hochladen: ${mb.toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB.` : ""}`
              : "Ein Foto bleibt ein Bild. Weitere Seiten hinzufügen macht daraus ein PDF."}
        </p>
      )}
      {seiten.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {zeigeSeiten && (
            <>
              <Button variante="sekundaer" groesse="klein" onClick={() => mehrFeld.current?.click()}>
                <Plus aria-hidden />
                Seite hinzufügen
              </Button>
              {/* Nur an Geräten mit Tippfläche: Am Computer öffnete der Knopf dieselbe Dateiauswahl. */}
              <span className="hidden pointer-coarse:inline-flex">
                <Button variante="sekundaer" groesse="klein" onClick={() => kameraFeld.current?.click()}>
                  <Camera aria-hidden />
                  Foto aufnehmen
                </Button>
              </span>
            </>
          )}
          <Button
            variante="geist"
            groesse="klein"
            onClick={() => {
              void uebernimm([], alsEines);
              feld.current?.focus();
            }}
          >
            <X aria-hidden />
            {seiten.length > 1 ? "Auswahl entfernen" : "Datei wieder entfernen"}
          </Button>
        </div>
      )}
      {zeigeSeiten && (
        // Ohne `name`: gehen nicht mit dem Formular mit.
        <>
          <input ref={mehrFeld} type="file" multiple accept={FOTO_ACCEPT} aria-label="Weitere Seiten" className="hidden" onChange={(e) => haengeAn(e.currentTarget)} />
          <input ref={kameraFeld} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Kamera" className="hidden" onChange={(e) => haengeAn(e.currentTarget)} />
        </>
      )}
    </>
  );
}
