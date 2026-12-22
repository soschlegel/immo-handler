"use client";

/* eslint-disable @next/next/no-img-element -- Vorschaubilder über die Datei-Route mit Rechteprüfung, ohne Bildoptimierung. */
// Ein Bauteil in der Aufnahme der Besichtigung (Paket „kauf3“): große Tippflächen für den Zustand, Notiz, Kamera.

import { Camera, X } from "lucide-react";
import { useId } from "react";
import { GrosserText, GrossesFeld } from "@/components/uebergabe/aufnahme-teile";
import { cn } from "@/lib/cn";
import { ZUSTAENDE, ZUSTAND_TEXT, type Zustand } from "@/lib/sanierung/schaetzung";

const FARBE: Record<Zustand, string> = {
  UNBEKANNT: "bg-flaeche-2 text-text border-rand",
  GUT: "bg-erfolg text-white border-erfolg",
  MITTELFRISTIG: "bg-warnung text-white border-warnung",
  FAELLIG: "bg-fehler text-white border-fehler",
  ERNEUERT: "bg-akzent text-akzent-text border-akzent",
};

export interface BauteilPosition {
  bauteil: string;
  bezeichnung: string;
  zustand: Zustand;
  notiz: string;
  fotos: { id: string; titel: string }[];
}

export function BesichtigungBauteil({
  p,
  nummer,
  anzahl,
  laeuft,
  onZustand,
  onNotiz,
  onNotizFertig,
  onFotos,
  onFotoEntfernen,
}: {
  p: BauteilPosition;
  nummer: number;
  anzahl: number;
  laeuft: boolean;
  onZustand: (z: Zustand) => void;
  onNotiz: (t: string) => void;
  onNotizFertig: () => void;
  onFotos: (d: File[]) => void;
  onFotoEntfernen: (id: string) => void;
}) {
  const id = useId();
  return (
    <section aria-label={p.bezeichnung} className="flex flex-col gap-4 rounded-xl border border-rand bg-flaeche p-4 shadow-karte" data-bauteil={p.bauteil}>
      <p className="text-xs text-gedaempft">
        Bauteil {nummer} von {anzahl}
      </p>
      <h3 className="text-lg font-semibold tracking-tight">{p.bezeichnung}</h3>
      <div role="radiogroup" aria-label={`Zustand ${p.bezeichnung}`} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {ZUSTAENDE.map((z) => (
          <button
            key={z}
            type="button"
            role="radio"
            aria-checked={p.zustand === z}
            onClick={() => onZustand(z)}
            className={cn("min-h-12 rounded-lg border px-2 text-base font-medium", p.zustand === z ? FARBE[z] : "border-rand bg-flaeche text-gedaempft hover:text-text")}
          >
            {ZUSTAND_TEXT[z]}
          </button>
        ))}
      </div>
      <GrossesFeld id={`${id}-notiz`} beschriftung="Notiz">
        <GrosserText id={`${id}-notiz`} value={p.notiz} maxLength={2000} onChange={(e) => onNotiz(e.target.value)} onBlur={onNotizFertig} placeholder="z. B. Fliesen gesprungen, Silikon schimmelig" />
      </GrossesFeld>
      <label
        htmlFor={`${id}-foto`}
        className={cn("inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rand bg-flaeche px-4 text-base font-medium shadow-karte hover:bg-flaeche-2", laeuft && "pointer-events-none opacity-50")}
      >
        <Camera className="size-5" aria-hidden />
        Foto aufnehmen
        <input
          id={`${id}-foto`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          className="sr-only"
          disabled={laeuft}
          onChange={(e) => {
            const dateien = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (dateien.length) onFotos(dateien);
          }}
        />
      </label>
      {p.fotos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {p.fotos.map((f) => (
            <li key={f.id} className="relative">
              <img src={`/api/dokumente/${f.id}/datei?klein=1`} alt={f.titel} className="aspect-square w-full rounded-lg border border-rand bg-flaeche-2 object-cover" />
              <button
                type="button"
                aria-label="Foto entfernen"
                onClick={() => onFotoEntfernen(f.id)}
                className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
