"use client";

// Menü hinter drei Punkten, gemeinsam für Tabellenzeilen (`ZeilenAktionen`) und Seitenkopf (`KopfAktionen`). Die Knöpfe gibt es auf der
// Seite nur einmal: Das Menü liest beim Öffnen, welche da sind, und löst sie aus. So bleiben Dialoge, Rückfragen, Rechte und die
// Erklärung gesperrter Aktionen unverändert. Am Rechner klappt es am Knopf auf, im Seitenkopf kommt es am Handy als Blatt von unten.

import { Lock, X } from "lucide-react";
import { useEffect, useId, useRef, type KeyboardEvent, type RefObject } from "react";
import { cn } from "@/lib/cn";
import type { FensterArt } from "./auswahl-fenster";

export interface MenueEintrag {
  text: string;
  /** voller Name für Vorleseprogramme, z. B. „Buchung vom … löschen“ */
  name: string;
  gesperrt: boolean;
  loeschen: boolean;
  /** nicht auslösbar, solange die Aktion läuft */
  aus: boolean;
  symbol: Element | null;
  ausloesen: () => void;
}

/** `data-menue` am Knopf ist sein kurzer Text im Menü, sonst gilt seine Beschriftung. */
export function leseEintrag(k: HTMLElement): MenueEintrag {
  const text = k.dataset.menue ?? k.textContent?.trim() ?? "";
  return {
    text,
    name: k.getAttribute("aria-label") ?? text,
    gesperrt: "gesperrt" in k.dataset,
    loeschen: k.dataset.aktion === "loeschen" || text === "Löschen",
    aus: k instanceof HTMLButtonElement && k.disabled,
    symbol: k.querySelector("svg"),
    ausloesen: () => k.click(),
  };
}

export function AktionsMenue({
  eintraege,
  titel,
  art,
  id,
  oeffner,
  onSchliesse,
}: {
  eintraege: MenueEintrag[];
  titel: string;
  art: FensterArt;
  id: string;
  oeffner: RefObject<HTMLButtonElement | null>;
  /** `fokus`: zurück auf den Knopf. Muss das Menü sofort entfernen (`flushSync`), bevor die Aktion einen Dialog öffnet. */
  onSchliesse: (fokus: boolean) => void;
}) {
  const klappe = useRef<HTMLDivElement>(null);
  const blatt = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  const schliesse = useRef(onSchliesse);
  useEffect(() => {
    schliesse.current = onSchliesse;
  });

  useEffect(() => {
    if (art === "blatt") {
      blatt.current?.showModal();
      blatt.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true });
      return;
    }
    const el = klappe.current;
    const knopf = oeffner.current;
    if (!el || !knopf) return;
    el.showPopover();
    const r = knopf.getBoundingClientRect();
    const hoch = r.bottom + el.offsetHeight + 8 > innerHeight;
    el.style.top = `${hoch ? Math.max(8, r.top - el.offsetHeight - 4) : r.bottom + 4}px`;
    el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
    el.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true });
    const daneben = (e: Event) => {
      const ziel = e.target as Node;
      if (!el.contains(ziel) && !knopf.contains(ziel)) schliesse.current(false);
    };
    // Beim Scrollen schließen, aber erst, wenn sich der Knopf wirklich wegbewegt: Ein Nachlaufen vom Antippen zählt nicht.
    const gescrollt = () => {
      if (Math.abs(knopf.getBoundingClientRect().top - r.top) > 24) schliesse.current(false);
    };
    document.addEventListener("pointerdown", daneben, true);
    window.addEventListener("scroll", gescrollt, true);
    return () => {
      document.removeEventListener("pointerdown", daneben, true);
      window.removeEventListener("scroll", gescrollt, true);
    };
  }, [art, oeffner]);

  const taste = (e: KeyboardEvent<HTMLElement>) => {
    const alle = [...e.currentTarget.querySelectorAll<HTMLElement>("[role='menuitem']")];
    const i = alle.indexOf(document.activeElement as HTMLElement);
    const ziel = { ArrowDown: (i + 1) % alle.length, ArrowUp: (i <= 0 ? alle.length : i) - 1, Home: 0, End: alle.length - 1 }[e.key];
    if (ziel !== undefined) {
      e.preventDefault();
      alle[ziel]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onSchliesse(true);
    } else if (e.key === "Tab" && art === "klappe") onSchliesse(true);
  };

  const ersterLoescht = eintraege.findIndex((e) => e.loeschen);
  const liste = eintraege.map((x, i) => (
    <button
      key={`${x.name}-${i}`}
      type="button"
      role="menuitem"
      aria-label={x.name === x.text ? undefined : x.name}
      disabled={x.aus}
      onClick={() => {
        // Zuerst zurück auf die drei Punkte: Dorthin geht der Fokus, wenn der Dialog wieder schließt.
        onSchliesse(true);
        x.ausloesen();
      }}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium hover:bg-flaeche-2 focus-visible:bg-flaeche-2 disabled:opacity-50",
        art === "blatt" && "min-h-12",
        x.loeschen && !x.gesperrt && "text-fehler",
        // „Löschen“ steht abgesetzt unter einer Linie.
        i === ersterLoescht && i > 0 && "relative mt-2 before:absolute before:inset-x-1 before:-top-1 before:border-t before:border-rand",
      )}
    >
      {x.gesperrt ? <Lock className="size-4 shrink-0" aria-hidden /> : <Symbol vorlage={x.symbol} />}
      <span className="min-w-0 break-words">{x.text}</span>
      {x.gesperrt && <span className="font-normal text-gedaempft">(gesperrt)</span>}
    </button>
  ));

  if (art === "klappe") {
    return (
      <div
        ref={klappe}
        id={id}
        popover="manual"
        role="menu"
        aria-label={titel}
        onKeyDown={taste}
        className="fixed inset-auto m-0 min-w-48 rounded-xl border border-rand bg-flaeche p-1.5 text-left text-text shadow-2xl"
      >
        {liste}
      </div>
    );
  }
  return (
    <dialog
      ref={blatt}
      aria-labelledby={titelId}
      onKeyDown={taste}
      onCancel={(e) => {
        // „Zurück“-Geste am Handy
        e.preventDefault();
        onSchliesse(true);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSchliesse(true);
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border-t border-rand bg-flaeche p-0 text-left font-normal text-text shadow-2xl backdrop:bg-black/40 open:flex"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 id={titelId} className="text-base font-semibold tracking-tight">
          {titel}
        </h2>
        <button type="button" onClick={() => onSchliesse(true)} aria-label="Menü schließen" className="-mr-2 flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div id={id} role="menu" aria-labelledby={titelId} className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {liste}
      </div>
    </dialog>
  );
}

/** Dasselbe Symbol wie am Knopf; ohne Symbol bleibt der Platz frei, damit die Texte untereinander stehen. */
function Symbol({ vorlage }: { vorlage: Element | null }) {
  const platz = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    platz.current?.replaceChildren(...(vorlage ? [vorlage.cloneNode(true)] : []));
  }, [vorlage]);
  return <span ref={platz} aria-hidden className="size-4 shrink-0 [&>svg]:size-4" />;
}
