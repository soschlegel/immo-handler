"use client";

// „Zuschneiden“ (Paket „scan“): das Foto groß, vier ziehbare Ecken mit Lupe, Vorschau des Ergebnisses, Drehen, Aufhellen. Am
// Handy über die ganze Fläche. Tastatur: Ecke mit Tab wählen, Pfeiltasten verschieben (mit Umschalt in großen Schritten).
//
// Der Dialog hängt per Portal am Dokument, nicht im Formular des Datei-Felds: Seine Knöpfe und das Ankreuzfeld gehören nicht zu
// den Eingaben und können das Formular nicht abschicken. Ereignisse, die React trotzdem nach außen reicht (Escape, Eingaben),
// hält die Hülle an. Geändert wird erst mit „Übernehmen“ oder „Original behalten“.
//
// Ecken stehen immer relativ zum ungedrehten Foto (src/lib/scan/geometrie.ts); gezeigt und gezogen wird in der gedrehten Ansicht.

import { RotateCw, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Bildpunkte } from "@/lib/scan/entzerren";
import { abbilden, drehePunkt, dreheReihenfolge, ECKEN_NAMEN, GANZES_BILD, istBrauchbar, type Drehung, type Punkt, type Viereck } from "@/lib/scan/geometrie";
import { gleicherZuschnitt, type Wahl } from "@/lib/scan/wahl";
import { ladeAnsicht, vorschau } from "./foto-zuschneiden";

const ANSICHT_KANTE = 1600;
const VORSCHAU_KANTE = 360;
/** Platz um das Foto, damit Griffe am Bildrand ganz zu fassen sind */
const RAND = 24;
const LUPE = 120;
const LUPE_FAKTOR = 2.5;

const zurueck = (d: Drehung): Drehung => ((4 - d) % 4) as Drehung;
const begrenze = (x: number) => Math.min(1, Math.max(0, x));
const halteAn = (e: SyntheticEvent) => e.stopPropagation();

export function ZuschneidenDialog({
  original,
  titel,
  erkannt,
  wahl,
  weiter,
  offeneVorschlaege,
  onAlleVorschlaege,
  onEntscheiden,
  onSchliessen,
}: {
  original: File;
  titel: string;
  erkannt: Viereck | null;
  wahl: Wahl;
  /** Danach folgt die nächste Seite. */
  weiter: boolean;
  /** Seiten mit sicherem Vorschlag, über die noch nicht entschieden ist (nur beim Prüfen der Reihe nach) */
  offeneVorschlaege: number;
  onAlleVorschlaege: () => void;
  onEntscheiden: (w: Wahl) => void;
  onSchliessen: () => void;
}) {
  const start = wahl && wahl !== "original" ? wahl : { ecken: erkannt ?? GANZES_BILD, drehung: 0 as Drehung, papier: false };
  const dialog = useRef<HTMLDialogElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);
  const lupe = useRef<HTMLCanvasElement>(null);
  const ergebnis = useRef<HTMLCanvasElement>(null);
  const zug = useRef<{ dx: number; dy: number } | null>(null);
  const titelId = useId();
  const hinweisId = useId();
  const [ansicht, setAnsicht] = useState<{ canvas: HTMLCanvasElement; punkte: Bildpunkte } | null | "laedt">("laedt");
  const [platz, setPlatz] = useState({ breite: 0, hoehe: 0 });
  const [ecken, setEcken] = useState<Viereck>(start.ecken);
  const [drehung, setDrehung] = useState<Drehung>(start.drehung);
  const [papier, setPapier] = useState(start.papier);
  /** Ecke, die gerade bewegt wird (zeigt die Lupe) */
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [zieht, setZieht] = useState(false);

  useEffect(() => {
    const vorher = document.activeElement;
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => {
      d?.close();
      if (vorher instanceof HTMLElement && vorher.isConnected) vorher.focus();
    };
  }, []);

  useEffect(() => {
    let weg = false;
    void ladeAnsicht(original, ANSICHT_KANTE).then((a) => {
      if (!weg) setAnsicht(a);
    });
    return () => {
      weg = true;
    };
  }, [original]);

  useEffect(() => {
    const el = buehne.current;
    if (!el) return;
    const messer = new ResizeObserver(([e]) => setPlatz({ breite: e.contentRect.width, hoehe: e.contentRect.height }));
    messer.observe(el);
    return () => messer.disconnect();
  }, []);

  const bild = ansicht === "laedt" ? null : ansicht;
  const quer = drehung % 2 === 1;
  const masse = bild ? { b: quer ? bild.punkte.hoehe : bild.punkte.breite, h: quer ? bild.punkte.breite : bild.punkte.hoehe } : null;
  const massstab = masse ? Math.max(0, Math.min((platz.breite - 2 * RAND) / masse.b, (platz.hoehe - 2 * RAND) / masse.h)) : 0;
  const breite = masse ? masse.b * massstab : 0;
  const hoehe = masse ? masse.h * massstab : 0;
  /** Ecken in der gezeigten (gedrehten) Ansicht */
  const gezeigt = abbilden(ecken, (p) => drehePunkt(p, drehung));
  const brauchbar = istBrauchbar(ecken);

  useEffect(() => {
    const c = flaeche.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !bild || breite < 1) return;
    const dichte = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(breite * dichte);
    c.height = Math.round(hoehe * dichte);
    ctx.imageSmoothingQuality = "high";
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((drehung * Math.PI) / 2);
    const [b, h] = quer ? [c.height, c.width] : [c.width, c.height];
    ctx.drawImage(bild.canvas, -b / 2, -h / 2, b, h);
  }, [bild, breite, hoehe, drehung, quer]);

  useEffect(() => {
    const c = lupe.current;
    const ctx = c?.getContext("2d");
    const q = flaeche.current;
    if (!c || !ctx || !q || aktiv === null || breite < 1) return;
    const p = drehePunkt(ecken[aktiv], drehung);
    const dichte = q.width / breite;
    const seite = (LUPE / LUPE_FAKTOR) * dichte;
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(q, p.x * q.width - seite / 2, p.y * q.height - seite / 2, seite, seite, 0, 0, c.width, c.height);
    // Die beiden Blattkanten an dieser Ecke
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 3;
    const m = c.width / 2;
    for (const n of [ecken[(aktiv + 1) % 4], ecken[(aktiv + 3) % 4]]) {
      const z = drehePunkt(n, drehung);
      const w = Math.atan2((z.y - p.y) * hoehe, (z.x - p.x) * breite);
      ctx.beginPath();
      ctx.moveTo(m, m);
      ctx.lineTo(m + Math.cos(w) * c.width, m + Math.sin(w) * c.width);
      ctx.stroke();
    }
  }, [aktiv, ecken, drehung, breite, hoehe]);

  useEffect(() => {
    const c = ergebnis.current;
    if (!c || !bild || zieht || !brauchbar) return;
    const v = vorschau(bild.punkte, { ecken, drehung, papier }, VORSCHAU_KANTE);
    if (!v) return;
    c.width = v.breite;
    c.height = v.hoehe;
    const ctx = c.getContext("2d");
    const d = ctx?.createImageData(v.breite, v.hoehe);
    if (!ctx || !d) return;
    d.data.set(v.daten);
    ctx.putImageData(d, 0, 0);
  }, [bild, ecken, drehung, papier, zieht, brauchbar]);

  /** Ecke `i` an eine Stelle der gezeigten Ansicht setzen */
  function setze(i: number, p: Punkt) {
    const neu = drehePunkt({ x: begrenze(p.x), y: begrenze(p.y) }, zurueck(drehung));
    setEcken((alt) => abbilden(alt, (x, k) => (k === i ? neu : x)));
  }

  function greife(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Abstand zum Griff merken: Die Ecke springt nicht unter den Finger.
    zug.current = { dx: gezeigt[i].x * breite - e.clientX, dy: gezeigt[i].y * hoehe - e.clientY };
    setAktiv(i);
    setZieht(true);
  }
  function lasseLos() {
    if (!zug.current) return;
    zug.current = null;
    setZieht(false);
    setAktiv(null);
  }

  function taste(e: KeyboardEvent, i: number) {
    const richtung = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!richtung || breite < 1) return;
    e.preventDefault();
    const schritt = e.shiftKey ? 10 : 1;
    setze(i, { x: gezeigt[i].x + (richtung[0] * schritt) / breite, y: gezeigt[i].y + (richtung[1] * schritt) / hoehe });
    setAktiv(i);
  }

  function dreheReihenfolgeUm(v: Viereck, d: Drehung): Viereck {
    let r = v;
    for (let i = 0; i < d; i++) r = dreheReihenfolge(r);
    return r;
  }

  function uebernimm() {
    const w = { ecken, drehung, papier };
    // Ganzes Foto ohne Drehung und Aufhellen ist das Original.
    onEntscheiden(gleicherZuschnitt(w, { ecken: GANZES_BILD, drehung: 0, papier: false }) ? "original" : w);
  }

  return createPortal(
    <div onKeyDown={halteAn} onInput={halteAn} onChange={halteAn} onClick={halteAn} onSubmit={halteAn}>
      <dialog
        ref={dialog}
        aria-labelledby={titelId}
        aria-describedby={hinweisId}
        data-zuschneiden=""
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          onSchliessen();
        }}
        onCancel={(e) => {
          // „Zurück“-Geste am Handy
          e.preventDefault();
          onSchliessen();
        }}
        className={cn(
          "m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-flaeche p-0 text-text open:flex",
          "sm:m-auto sm:h-[min(calc(100dvh-2rem),56rem)] sm:w-[calc(100%-2rem)] sm:max-w-5xl sm:rounded-xl sm:border sm:border-rand sm:shadow-2xl",
          "backdrop:bg-black/50",
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-3 pb-2">
          <div className="min-w-0">
            <h2 id={titelId} className="text-base font-semibold tracking-tight">
              {titel}
            </h2>
            <p id={hinweisId} className="mt-0.5 text-xs text-gedaempft">
              {erkannt ? "Ecken bei Bedarf auf die Ecken des Blatts ziehen." : "Blatt nicht sicher erkannt – die vier Ecken selbst auf das Blatt ziehen."}
              <span className="hidden sm:inline"> Mit der Tastatur: Ecke mit Tab wählen, dann Pfeiltasten.</span>
            </p>
          </div>
          <button type="button" onClick={onSchliessen} aria-label="Schließen" className="-mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div ref={buehne} className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden bg-flaeche-2 select-none">
            {ansicht === "laedt" && <p className="absolute inset-0 flex items-center justify-center text-sm text-gedaempft">Das Foto wird geladen …</p>}
            {ansicht === null && (
              <p role="alert" className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm">
                Das Foto lässt sich in diesem Browser nicht anzeigen. Das Original bleibt.
              </p>
            )}
            {bild && breite > 0 && (
              <div className="absolute" style={{ left: (platz.breite - breite) / 2, top: (platz.hoehe - hoehe) / 2, width: breite, height: hoehe }}>
                <canvas ref={flaeche} aria-hidden className="block size-full" />
                <svg aria-hidden viewBox={`0 0 ${breite} ${hoehe}`} className="pointer-events-none absolute inset-0 size-full overflow-visible">
                  <path
                    fillRule="evenodd"
                    className="fill-black/45"
                    d={`M0 0H${breite}V${hoehe}H0Z M${gezeigt.map((p) => `${p.x * breite} ${p.y * hoehe}`).join("L")}Z`}
                  />
                  <polygon
                    points={gezeigt.map((p) => `${p.x * breite},${p.y * hoehe}`).join(" ")}
                    fill="none"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    className={brauchbar ? "stroke-akzent" : "stroke-fehler"}
                  />
                </svg>
                {gezeigt.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Ecke ${ECKEN_NAMEN[i]}: ${Math.round(p.x * 100)} % von links, ${Math.round(p.y * 100)} % von oben`}
                    onPointerDown={(e) => greife(e, i)}
                    onPointerMove={(e) => zug.current && setze(i, { x: (e.clientX + zug.current.dx) / breite, y: (e.clientY + zug.current.dy) / hoehe })}
                    onPointerUp={lasseLos}
                    onPointerCancel={lasseLos}
                    onKeyDown={(e) => taste(e, i)}
                    onBlur={() => setAktiv(null)}
                    className="group absolute flex size-12 -translate-1/2 cursor-grab touch-none items-center justify-center rounded-full outline-none active:cursor-grabbing"
                    style={{ left: p.x * breite, top: p.y * hoehe }}
                  >
                    <span className="size-6 rounded-full border-[3px] border-white bg-akzent/40 shadow-[0_0_0_1.5px_rgb(0_0_0/0.55)] group-hover:bg-akzent/70 group-focus-visible:ring-4 group-focus-visible:ring-akzent" />
                  </button>
                ))}
              </div>
            )}
            <canvas
              ref={lupe}
              width={LUPE * 2}
              height={LUPE * 2}
              aria-hidden
              data-lupe=""
              style={{ width: LUPE, height: LUPE }}
              className={cn(
                "pointer-events-none absolute top-2 rounded-full border-2 border-white shadow-lg",
                aktiv === null ? "invisible" : "",
                aktiv !== null && gezeigt[aktiv].x < 0.5 ? "right-2" : "left-2",
              )}
            />
          </div>

          <div className="flex shrink-0 gap-3 border-t border-rand px-4 py-2.5 sm:w-60 sm:flex-col sm:border-t-0 sm:border-l sm:py-4">
            <figure className="flex w-20 shrink-0 flex-col items-center gap-1 sm:w-full">
              <canvas ref={ergebnis} role="img" aria-label="Vorschau des Ergebnisses" className={cn("max-h-24 max-w-full rounded border border-rand sm:max-h-64", !(bild && brauchbar) && "invisible")} />
              <figcaption className="text-xs text-gedaempft">Ergebnis</figcaption>
            </figure>
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-none">
              <div className="flex flex-wrap gap-2">
                <Button
                  variante="sekundaer"
                  groesse="klein"
                  disabled={!bild}
                  onClick={() => {
                    setDrehung((d) => ((d + 1) % 4) as Drehung);
                    setEcken(dreheReihenfolge);
                  }}
                >
                  <RotateCw aria-hidden />
                  Drehen
                </Button>
                <Button variante="sekundaer" groesse="klein" disabled={!bild} onClick={() => setEcken(dreheReihenfolgeUm(erkannt ?? GANZES_BILD, drehung))}>
                  <Undo2 aria-hidden />
                  Ecken zurücksetzen
                </Button>
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={papier} disabled={!bild} onChange={(e) => setPapier(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                <span>
                  Papier aufhellen
                  <span className="hidden text-xs text-gedaempft sm:block">Gleicht Schatten und Farbstich aus; Farben von Stempeln und Logos bleiben.</span>
                </span>
              </label>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-rand bg-flaeche-2/50 px-4 py-3">
          {bild && !brauchbar && (
            <p role="alert" className="mb-2 text-xs font-medium text-fehler">
              Aus diesen vier Ecken wird kein Blatt. Bitte jede Ecke auf „ihre“ Ecke des Blatts ziehen oder die Ecken zurücksetzen.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {offeneVorschlaege > 0 && (
              <Button variante="geist" className="max-sm:w-full" onClick={onAlleVorschlaege}>
                Alle sicheren Vorschläge übernehmen ({offeneVorschlaege})
              </Button>
            )}
            <Button variante="sekundaer" className="max-sm:flex-auto" onClick={() => onEntscheiden("original")}>
              Original behalten
            </Button>
            <Button className="max-sm:flex-auto" disabled={!bild || !brauchbar} onClick={uebernimm}>
              {weiter ? "Übernehmen und weiter" : "Übernehmen"}
            </Button>
          </div>
        </div>
      </dialog>
    </div>,
    document.body,
  );
}
