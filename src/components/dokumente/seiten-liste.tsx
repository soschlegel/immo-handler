"use client";

/* eslint-disable @next/next/no-img-element -- Kacheln aus dem Speicher des Browsers bzw. über die Datei-Route mit Rechteprüfung. */
// Seiten eines Dokuments aus Fotos (Paket „fotos“): Kachel, Nummer, Name, hoch/runter und entfernen – alles mit Knöpfen,
// also auch mit Tastatur und Vorleseprogramm. Nach dem Verschieben bleibt der Fokus bei derselben Seite.

import { ArrowDown, ArrowUp, ImageIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export interface SeitenEintrag {
  schluessel: string;
  name: string;
  /** Adresse der Kachel; null, solange sie fehlt */
  bild: string | null;
}

type Richtung = "hoch" | "runter";

export function SeitenListe({
  seiten,
  onVerschieben,
  onEntfernen,
}: {
  seiten: SeitenEintrag[];
  onVerschieben: (von: number, nach: number) => void;
  onEntfernen: (index: number) => void;
}) {
  const liste = useRef<HTMLOListElement>(null);
  const [ansage, setAnsage] = useState("");
  const fokus = useRef<{ schluessel: string; richtung: Richtung } | null>(null);

  useEffect(() => {
    const f = fokus.current;
    if (!f) return;
    fokus.current = null;
    const zeile = [...(liste.current?.children ?? [])].find((z) => (z as HTMLElement).dataset.schluessel === f.schluessel);
    const knopf = (r: Richtung) => zeile?.querySelector<HTMLButtonElement>(`button[data-richtung="${r}"]:not(:disabled)`);
    // Ganz oben bzw. unten ist der benutzte Knopf ausgegraut – dann der andere.
    (knopf(f.richtung) ?? knopf(f.richtung === "hoch" ? "runter" : "hoch"))?.focus();
  }, [seiten]);

  const verschiebe = (von: number, richtung: Richtung) => {
    const nach = richtung === "hoch" ? von - 1 : von + 1;
    fokus.current = { schluessel: seiten[von].schluessel, richtung };
    setAnsage(`Seite ${von + 1} ist jetzt Seite ${nach + 1} von ${seiten.length}.`);
    onVerschieben(von, nach);
  };

  return (
    <>
      <ol ref={liste} aria-label="Seiten" className="divide-y divide-rand rounded-lg border border-rand">
        {seiten.map((s, i) => (
          <li key={s.schluessel} data-schluessel={s.schluessel} className="flex items-center gap-2 px-2 py-2 sm:gap-3 sm:px-3">
            <span className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-rand bg-flaeche-2 text-gedaempft">
              {s.bild ? <img src={s.bild} alt="" loading="lazy" decoding="async" className="size-full object-contain" /> : <ImageIcon className="size-4" aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Seite {i + 1}</span>
              <span className="block truncate text-xs text-gedaempft">{s.name}</span>
            </span>
            <span className="flex shrink-0 items-center">
              <Button variante="geist" groesse="icon" data-richtung="hoch" disabled={i === 0} aria-label={`Seite ${i + 1} nach oben`} title="Nach oben" onClick={() => verschiebe(i, "hoch")}>
                <ArrowUp aria-hidden />
              </Button>
              <Button variante="geist" groesse="icon" data-richtung="runter" disabled={i === seiten.length - 1} aria-label={`Seite ${i + 1} nach unten`} title="Nach unten" onClick={() => verschiebe(i, "runter")}>
                <ArrowDown aria-hidden />
              </Button>
              <Button variante="geist" groesse="icon" aria-label={`Seite ${i + 1} entfernen`} title="Entfernen" onClick={() => onEntfernen(i)}>
                <X aria-hidden />
              </Button>
            </span>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {ansage}
      </p>
    </>
  );
}
