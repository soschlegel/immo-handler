"use client";

// Datei-Feld für mehrere einzelne Fotos (Paket „schaeden“): Jedes Foto bleibt ein eigenes Bild (anders als `DateiOderFotos`,
// das ein Dokument daraus macht). Vor dem Hochladen verkleinert der Browser die Fotos (`verkleinereFoto`), damit auch sechs
// Handyfotos in eine Anfrage passen; maßgeblich prüft und kodiert der Server jedes Bild neu. Solange verkleinert wird oder
// zu viele gewählt sind, hält das Feld das Abschicken an und nennt den Grund. Kind eines `Formularfeld`s.

import { Camera, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { verkleinereFoto } from "@/components/dokumente/foto-verkleinern";
import { Button } from "@/components/ui/button";
import { FOTO_ACCEPT, istFoto, MAX_FOTOS_EINGABE, meldungFotosZuGross } from "@/lib/fotos-dokument";

interface Foto {
  schluessel: number;
  datei: File;
  kachel: string | null;
}

const MELDUNG_TYP = "Nur Fotos als JPEG, PNG oder WebP sind möglich.";
const WARTEN = "Die Fotos werden noch vorbereitet. Bitte einen Moment warten.";

export function FotosFeld({ name, max, id, ...aria }: { name: string; max: number; id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) {
  const feld = useRef<HTMLInputElement>(null);
  const wahl = useRef<HTMLInputElement>(null);
  const kamera = useRef<HTMLInputElement>(null);
  const sperre = useRef<string | null>(null);
  const zaehler = useRef(0);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [arbeit, setArbeit] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  useEffect(() => {
    const form = feld.current?.form;
    if (!form) return;
    const halteAn = (e: Event) => {
      if (!sperre.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMeldung(sperre.current);
    };
    form.addEventListener("submit", halteAn, true);
    return () => form.removeEventListener("submit", halteAn, true);
  }, []);

  function uebernimm(liste: Foto[]) {
    setFotos(liste);
    const d = new DataTransfer();
    for (const f of liste) d.items.add(f.datei);
    if (feld.current) feld.current.files = d.files;
    const summe = liste.reduce((n, f) => n + f.datei.size, 0);
    sperre.current = summe > MAX_FOTOS_EINGABE ? meldungFotosZuGross(summe) : null;
    setMeldung(sperre.current);
  }

  async function fuegeHinzu(ziel: HTMLInputElement) {
    const neu = [...(ziel.files ?? [])];
    ziel.value = "";
    if (neu.length === 0) return;
    if (!neu.every((d) => istFoto({ name: d.name, typ: d.type }))) return setMeldung(MELDUNG_TYP);
    if (fotos.length + neu.length > max) return setMeldung(`Höchstens ${max} Fotos. Bitte weniger auswählen.`);
    sperre.current = WARTEN;
    setMeldung(null);
    setArbeit(true);
    const fertig: Foto[] = [];
    for (const d of neu) {
      const r = await verkleinereFoto(d); // nacheinander: am Handy ist der Speicher knapp
      fertig.push({ schluessel: ++zaehler.current, datei: r.datei, kachel: r.kachel ? URL.createObjectURL(r.kachel) : null });
    }
    setArbeit(false);
    uebernimm([...fotos, ...fertig]);
  }

  return (
    <div className="flex flex-col gap-3">
      <input ref={feld} type="file" name={name} multiple tabIndex={-1} aria-hidden className="hidden" />
      {fotos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {fotos.map((f, i) => (
            <li key={f.schluessel} className="relative">
              {f.kachel ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.kachel} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg border border-rand bg-flaeche-2 object-cover" />
              ) : (
                <span className="flex aspect-square w-full items-center justify-center rounded-lg border border-rand bg-flaeche-2 text-xs text-gedaempft">Foto {i + 1}</span>
              )}
              <button
                type="button"
                aria-label={`Foto ${i + 1} entfernen`}
                onClick={() => {
                  if (f.kachel) URL.revokeObjectURL(f.kachel);
                  uebernimm(fotos.filter((x) => x !== f));
                }}
                className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full border border-rand bg-flaeche text-text shadow-karte"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button id={id} {...aria} variante="sekundaer" groesse="klein" disabled={arbeit || fotos.length >= max} onClick={() => wahl.current?.click()}>
          <Plus aria-hidden />
          Fotos auswählen
        </Button>
        {/* Nur an Geräten mit Tippfläche: Am Computer öffnete der Knopf dieselbe Dateiauswahl. */}
        <span className="hidden pointer-coarse:inline-flex">
          <Button variante="sekundaer" groesse="klein" disabled={arbeit || fotos.length >= max} onClick={() => kamera.current?.click()}>
            <Camera aria-hidden />
            Foto aufnehmen
          </Button>
        </span>
        <span role="status" className="text-xs text-gedaempft">
          {arbeit ? "Fotos werden vorbereitet …" : `${fotos.length} von höchstens ${max}`}
        </span>
      </div>
      {meldung && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {meldung}
        </p>
      )}
      <input ref={wahl} type="file" multiple accept={FOTO_ACCEPT} aria-label="Fotos vom Gerät" className="hidden" onChange={(e) => void fuegeHinzu(e.currentTarget)} />
      <input ref={kamera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Kamera" className="hidden" onChange={(e) => void fuegeHinzu(e.currentTarget)} />
    </div>
  );
}
