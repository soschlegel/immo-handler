"use client";

// Fenster einer eigenen Auswahl (Ortsauswahl, Dokumentauswahl): am Rechner ein Aufklappfeld über allem, am Feld ausgerichtet,
// am Handy ein Blatt von unten über die ganze Breite. Aus der Ortsauswahl gelöst (Paket „dokumente2“); Suche, Liste und Tasten
// bringt der Aufrufer mit.

import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";

/** Schmaler als so breit ist die Liste ein Blatt von unten (Tailwind `sm`). */
const HANDY = "(width < 40rem)";

export type FensterArt = "klappe" | "blatt";

export const fensterArt = (): FensterArt => (window.matchMedia(HANDY).matches ? "blatt" : "klappe");

export function AuswahlFenster({
  art,
  titel,
  anker,
  sucheRef,
  listeRef,
  onTaste,
  onSchliesse,
  kennung,
  mindestBreite = 320,
  hoehe = 420,
  children,
}: {
  art: FensterArt;
  titel: string;
  /** das geschlossene Feld */
  anker: RefObject<HTMLButtonElement | null>;
  sucheRef: RefObject<HTMLInputElement | null>;
  listeRef: RefObject<HTMLDivElement | null>;
  onTaste: (e: KeyboardEvent) => void;
  onSchliesse: (fokus?: boolean) => void;
  /** Kennung für Tests: `data-<kennung>="klappe|blatt"` */
  kennung: "ortsliste" | "dokumentliste";
  /** Aufklappfeld: mindestens so breit, höchstens so hoch (px) */
  mindestBreite?: number;
  hoehe?: number;
  children: ReactNode;
}) {
  const huelle = useRef<HTMLDivElement>(null);
  const blatt = useRef<HTMLDialogElement>(null);

  // Aufklappfeld: über allem (auch über Dialog und Detailfeld), am Feld ausgerichtet, nach oben, wenn unten kein Platz ist.
  useLayoutEffect(() => {
    if (art === "blatt") {
      blatt.current?.showModal();
      // Nicht das Suchfeld: Sonst verdeckt die Bildschirmtastatur gleich das halbe Blatt.
      listeRef.current?.focus({ preventScroll: true });
      // Die Bildschirmtastatur verkleinert nur den sichtbaren Ausschnitt: Das Blatt sitzt an dessen Unterkante, nicht dahinter.
      const sicht = window.visualViewport;
      const lege = () => {
        const el = blatt.current;
        if (!el || !sicht) return;
        el.style.bottom = `${Math.max(0, innerHeight - sicht.offsetTop - sicht.height)}px`;
        el.style.maxHeight = `${Math.round(sicht.height * 0.85)}px`;
        // Beim Suchen soll das Blatt nicht mit jedem Buchstaben springen.
        if (sucheRef.current) el.style.minHeight = `${Math.round(sicht.height * 0.6)}px`;
      };
      lege();
      sicht?.addEventListener("resize", lege);
      sicht?.addEventListener("scroll", lege);
      return () => {
        sicht?.removeEventListener("resize", lege);
        sicht?.removeEventListener("scroll", lege);
      };
    }
    const el = huelle.current;
    if (!el) return;
    el.showPopover();
    const lege = () => {
      const r = anker.current?.getBoundingClientRect();
      if (!r) return;
      const unten = innerHeight - r.bottom - 12;
      const hoch = unten < 240 && r.top > unten;
      const breite = Math.min(Math.max(r.width, mindestBreite), innerWidth - 16);
      el.style.width = `${breite}px`;
      el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - breite - 8))}px`;
      // Nie über den Rand des Fensters hinaus: Bei wenig Platz rückt das Feld vom Anker weg, statt Einträge unerreichbar zu lassen.
      const max = Math.min(hoehe, Math.max(160, hoch ? r.top - 12 : unten), innerHeight - 16);
      const rand = Math.max(8, innerHeight - max - 8);
      el.style.top = hoch ? "auto" : `${Math.max(8, Math.min(r.bottom + 4, rand))}px`;
      el.style.bottom = hoch ? `${Math.max(8, Math.min(innerHeight - r.top + 4, rand))}px` : "auto";
      el.style.maxHeight = `${max}px`;
    };
    lege();
    (sucheRef.current ?? listeRef.current)?.focus({ preventScroll: true });
    window.addEventListener("resize", lege);
    window.addEventListener("scroll", lege, true);
    return () => {
      window.removeEventListener("resize", lege);
      window.removeEventListener("scroll", lege, true);
    };
  }, [art, anker, sucheRef, listeRef, mindestBreite, hoehe]);

  // Klick daneben schließt das Aufklappfeld; das Feld selbst schaltet über seinen eigenen Klick.
  const schliesseRef = useRef(onSchliesse);
  useEffect(() => {
    schliesseRef.current = onSchliesse;
  });
  useEffect(() => {
    if (art === "blatt") return;
    const daneben = (e: PointerEvent) => {
      const ziel = e.target as Node;
      if (!huelle.current?.contains(ziel) && !anker.current?.contains(ziel)) schliesseRef.current(false);
    };
    document.addEventListener("pointerdown", daneben, true);
    return () => document.removeEventListener("pointerdown", daneben, true);
  }, [art, anker]);

  const marke = { [`data-${kennung}`]: art };
  if (art === "klappe") {
    return (
      <div
        ref={huelle}
        popover="manual"
        {...marke}
        onKeyDown={onTaste}
        className="fixed inset-auto m-0 flex-col overflow-hidden rounded-xl border border-rand bg-flaeche p-0 text-left font-normal text-text shadow-2xl [&:popover-open]:flex"
      >
        {children}
      </div>
    );
  }
  return (
    <dialog
      ref={blatt}
      aria-label={titel}
      {...marke}
      onKeyDown={onTaste}
      onCancel={(e) => {
        // „Zurück“-Geste am Handy
        e.preventDefault();
        onSchliesse();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSchliesse();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border-t border-rand bg-flaeche p-0 text-left font-normal text-text shadow-2xl backdrop:bg-black/40 open:flex"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
        <button type="button" onClick={() => onSchliesse()} aria-label="Auswahl schließen" className="-mr-2 flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** Hält die Zeile mit dieser Id sichtbar, scrollt dabei nur in der Liste. */
export function zeigeZeile(liste: HTMLElement | null, id: string | undefined): void {
  const zeile = id ? document.getElementById(id) : null;
  if (!liste || !zeile) return;
  const l = liste.getBoundingClientRect();
  const z = zeile.getBoundingClientRect();
  if (z.top < l.top) liste.scrollTop -= l.top - z.top + 8;
  else if (z.bottom > l.bottom) liste.scrollTop += z.bottom - l.bottom + 8;
}

/** Setzt den Wert des versteckten Felds und meldet ihn wie eine Eingabe (Schutz ungespeicherter Eingaben, `useFeldWert`). */
export function setzeFeldwert(el: HTMLInputElement, wert: string): void {
  el.value = wert;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
