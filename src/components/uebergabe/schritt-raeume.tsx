"use client";

/* eslint-disable @next/next/no-img-element -- Vorschaubilder über die Datei-Route mit Rechteprüfung, ohne Bildoptimierung. */
import { Camera, Plus, Trash2, X } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { MAX_FOTOS, MAX_RAEUME, RAUM_ZUSTAENDE, ZUSTAND_BEZEICHNUNG, type RaumZustand } from "@/lib/uebergabe";
import { GROSS, GrosseEingabe, GrosserText, GrossesFeld, SchrittTitel } from "./aufnahme-teile";
import type { AufnahmeFoto } from "./typen";

export interface RaumZeile {
  name: string;
  zustand: RaumZustand;
  beschreibung: string;
  /** Index beim letzten Speichern (null = neu) */
  herkunft: number | null;
}

const ZUSTAND_FARBE: Record<RaumZustand, string> = {
  IN_ORDNUNG: "bg-erfolg text-white border-erfolg",
  GEBRAUCHSSPUREN: "bg-warnung text-white border-warnung",
  MANGEL: "bg-fehler text-white border-fehler",
};

function FotoKnopf({ beschriftung, onDateien, deaktiviert }: { beschriftung: string; onDateien: (d: File[]) => void; deaktiviert: boolean }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-rand bg-flaeche px-4 text-base font-medium shadow-karte hover:bg-flaeche-2",
        deaktiviert && "pointer-events-none opacity-50",
      )}
    >
      <Camera className="size-5" aria-hidden />
      {beschriftung}
      <input
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="sr-only"
        disabled={deaktiviert}
        onChange={(e) => {
          const dateien = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (dateien.length) onDateien(dateien);
        }}
      />
    </label>
  );
}

function Vorschau({ fotos, protokollId, onEntfernen }: { fotos: AufnahmeFoto[]; protokollId: string; onEntfernen: (id: string) => void }) {
  if (fotos.length === 0) return null;
  return (
    <ul className="grid grid-cols-3 gap-2">
      {fotos.map((f) => (
        <li key={f.id} className="relative">
          <img
            src={`/api/uebergaben/${protokollId}/fotos/${f.id}?klein=1`}
            alt={f.beschriftung ?? "Foto"}
            className="aspect-square w-full rounded-lg border border-rand bg-flaeche-2 object-cover"
          />
          <button
            type="button"
            aria-label="Foto entfernen"
            onClick={() => onEntfernen(f.id)}
            className="absolute top-1 right-1 flex size-9 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Schritt „Räume“: Zustand, Mängel, Fotos (Kamera) je Raum; dazu allgemeine Fotos. */
export function SchrittRaeume({
  protokollId,
  raeume,
  setRaeume,
  fotos,
  feldFehler,
  hochladen,
  laedtHoch,
  onFotoEntfernen,
}: {
  protokollId: string;
  raeume: RaumZeile[];
  setRaeume: (f: (r: RaumZeile[]) => RaumZeile[]) => void;
  fotos: AufnahmeFoto[];
  feldFehler: Record<string, string>;
  hochladen: (raumIndex: number | null, dateien: File[]) => void;
  laedtHoch: string | null;
  onFotoEntfernen: (id: string) => void;
}) {
  const id = useId();
  const setze = (i: number, teil: Partial<RaumZeile>) => setRaeume((alt) => alt.map((r, j) => (j === i ? { ...r, ...teil } : r)));
  const voll = fotos.length >= MAX_FOTOS;
  // Fotos hängen am gespeicherten Index; neue Räume haben noch keine.
  const fotosVon = (r: RaumZeile) => (r.herkunft === null ? [] : fotos.filter((f) => f.raumIndex === r.herkunft));
  const allgemein = fotos.filter((f) => f.raumIndex === null || !raeume.some((r) => r.herkunft === f.raumIndex));

  return (
    <div>
      <SchrittTitel titel="Räume" text={`Zustand je Raum, Mängel beschreiben und fotografieren (höchstens ${MAX_FOTOS} Fotos).`} />
      {laedtHoch && (
        <p role="status" className="mb-3 rounded-lg bg-akzent-weich px-3 py-2 text-sm text-akzent-weich-text">
          {laedtHoch}
        </p>
      )}
      <ul className="flex flex-col gap-4">
        {raeume.map((r, i) => {
          const eigene = fotosVon(r);
          return (
            <li key={i} className="rounded-xl border border-rand bg-flaeche p-4">
              <div className="flex items-end gap-2">
                <GrossesFeld id={`${id}-${i}-name`} beschriftung="Raum" className="min-w-0 flex-1" fehler={feldFehler[`raeume.${i}.name`]}>
                  <GrosseEingabe id={`${id}-${i}-name`} value={r.name} onChange={(e) => setze(i, { name: e.target.value })} className="font-medium" />
                </GrossesFeld>
                <Button
                  variante="geist"
                  className={cn(GROSS, "w-12 shrink-0")}
                  aria-label={`${r.name || "Raum"} entfernen`}
                  title={eigene.length ? "Erst die Fotos des Raums entfernen" : undefined}
                  disabled={eigene.length > 0}
                  onClick={() => setRaeume((alt) => alt.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <fieldset className="mt-3">
                <legend className="mb-1.5 text-sm font-medium">Zustand</legend>
                <div className="grid grid-cols-3 gap-2">
                  {RAUM_ZUSTAENDE.map((z) => (
                    <button
                      key={z}
                      type="button"
                      aria-pressed={r.zustand === z}
                      onClick={() => setze(i, { zustand: z })}
                      className={cn(
                        "min-h-12 rounded-lg border px-1 text-sm leading-tight font-medium transition-colors",
                        r.zustand === z ? ZUSTAND_FARBE[z] : "border-rand bg-flaeche hover:bg-flaeche-2",
                      )}
                    >
                      {ZUSTAND_BEZEICHNUNG[z].replace("Gebrauchsspuren", "Gebrauchs\u00adspuren")}
                    </button>
                  ))}
                </div>
              </fieldset>
              <GrossesFeld
                id={`${id}-${i}-text`}
                className="mt-3"
                beschriftung={r.zustand === "MANGEL" ? "Mängel" : "Beschreibung (optional)"}
                fehler={feldFehler[`raeume.${i}.beschreibung`]}
              >
                <GrosserText
                  id={`${id}-${i}-text`}
                  rows={2}
                  value={r.beschreibung}
                  onChange={(e) => setze(i, { beschreibung: e.target.value })}
                  placeholder={r.zustand === "MANGEL" ? "Was ist beschädigt? Wo genau?" : "z. B. frisch gestrichen"}
                />
              </GrossesFeld>
              <div className="mt-3 flex flex-col gap-2">
                <Vorschau fotos={eigene} protokollId={protokollId} onEntfernen={onFotoEntfernen} />
                <FotoKnopf beschriftung="Foto aufnehmen" deaktiviert={voll || !!laedtHoch} onDateien={(d) => hochladen(i, d)} />
              </div>
            </li>
          );
        })}
      </ul>
      {raeume.length < MAX_RAEUME && (
        <Button
          variante="sekundaer"
          className={cn(GROSS, "mt-3 w-full")}
          onClick={() => setRaeume((alt) => [...alt, { name: "", zustand: "IN_ORDNUNG", beschreibung: "", herkunft: null }])}
        >
          <Plus aria-hidden /> Raum hinzufügen
        </Button>
      )}
      <div className="mt-6 rounded-xl border border-rand bg-flaeche p-4">
        <p className="mb-2 text-sm font-medium">Weitere Fotos (allgemein)</p>
        <div className="flex flex-col gap-2">
          <Vorschau fotos={allgemein} protokollId={protokollId} onEntfernen={onFotoEntfernen} />
          <FotoKnopf beschriftung="Foto aufnehmen" deaktiviert={voll || !!laedtHoch} onDateien={(d) => hochladen(null, d)} />
        </div>
      </div>
    </div>
  );
}
