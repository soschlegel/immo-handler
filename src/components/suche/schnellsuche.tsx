"use client";

// Suche von jeder Seite (Paket „suche“): Dialog mit Eingabe und Vorschlägen, am Handy über die ganze Fläche. Geöffnet über „Suche“ im
// Menü, die Leiste unten am Handy oder die Taste „/“. Pfeil ab und auf wählt einen Vorschlag, Pfeil rechts und links dessen
// Schnellziele, Enter öffnet ihn; ohne Wahl führt Enter zur vollen Suchseite. Esc schließt, der Fokus kehrt zurück.

import { ChevronRight, Compass, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as Taste, type ReactNode, type RefObject } from "react";
import { useWaechter } from "@/components/formular/ungespeichert";
import { zeigeZeile } from "@/components/ui/auswahl-fenster";
import { cn } from "@/lib/cn";
import { MAX_LAENGE, MIN_LAENGE } from "@/lib/suche";
import { SCHNELLZIEL_KLASSE } from "./schnellziele";
import { QUELLEN_SYMBOLE } from "./symbole";
import { useVorschlaege } from "./vorschlaege";

const Kontext = createContext<(text?: string) => void>(() => {});

/** Öffnet die Suche; mit `text` steht er schon in der Eingabe („Zählerstand eintragen“ aus „Hinzufügen“). */
export const useSchnellsuche = () => use(Kontext);

interface Zeile {
  id: string;
  symbol: typeof Search;
  titel: string;
  zusatz: string | null;
  href: string;
  ziele: { text: string; href: string }[];
  hinweis?: string;
}

/** Gewählte Zeile und Stelle (0 = der Vorschlag selbst, ab 1 seine Schnellziele); gilt nur für die Liste, in der gewählt wurde. */
interface Wahl {
  fuer: string;
  zeile: number;
  stelle: number;
}

/** Tasten der Seite nur, wenn niemand tippt und kein Dialog offen ist. */
function darfTaste(e: KeyboardEvent): boolean {
  if (e.key !== "/" || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return false;
  return document.querySelector("dialog[open], [aria-modal='true']:not([aria-hidden='true'] *)") === null;
}

export function SchnellsucheAnbieter({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const eingabe = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [wahl, setWahl] = useState<Wahl | null>(null);

  const oeffne = useCallback((vorgabe = "") => {
    const el = dialog.current;
    if (!el || el.open) return;
    setText(vorgabe);
    setWahl(null);
    // Sofort im Klick: Nur dann öffnet das iPhone mit dem Fokus auch die Tastatur.
    el.showModal();
    eingabe.current?.focus();
  }, []);
  const schliesse = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (!darfTaste(e)) return;
      e.preventDefault();
      oeffne();
    };
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, [oeffne]);

  // Am Handy so hoch wie der sichtbare Teil: Die Tastatur soll keine Vorschläge verdecken.
  useEffect(() => {
    const sicht = window.visualViewport;
    const el = dialog.current;
    if (!sicht || !el) return;
    const lege = () => {
      const schmal = window.innerWidth < 640;
      el.style.height = schmal ? `${Math.round(sicht.height)}px` : "";
      el.style.top = schmal ? `${Math.round(sicht.offsetTop)}px` : "";
    };
    lege();
    sicht.addEventListener("resize", lege);
    sicht.addEventListener("scroll", lege);
    return () => {
      sicht.removeEventListener("resize", lege);
      sicht.removeEventListener("scroll", lege);
    };
  }, []);

  return (
    <Kontext value={oeffne}>
      {children}
      <dialog
        ref={dialog}
        aria-label="Suche"
        data-schnellsuche
        onClick={(e) => {
          if (e.target === e.currentTarget) schliesse();
        }}
        className={cn(
          "m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-flaeche p-0 text-text open:flex",
          "sm:mx-auto sm:mt-[10vh] sm:h-fit sm:max-h-[min(42rem,75vh)] sm:max-w-xl sm:rounded-xl sm:border sm:border-rand sm:shadow-2xl",
          "backdrop:bg-black/40",
        )}
      >
        <Inhalt eingabe={eingabe} text={text} setText={setText} wahl={wahl} setWahl={setWahl} schliesse={schliesse} />
      </dialog>
    </Kontext>
  );
}

interface InhaltProps {
  eingabe: RefObject<HTMLInputElement | null>;
  text: string;
  setText: (t: string) => void;
  wahl: Wahl | null;
  setWahl: (w: Wahl | null) => void;
  schliesse: () => void;
}

function Inhalt({ eingabe, text, setText, wahl, setWahl, schliesse }: InhaltProps) {
  const router = useRouter();
  const waechter = useWaechter();
  const id = useId();
  const liste = useRef<HTMLDivElement>(null);
  const { daten, fuer, fehler, laedt } = useVorschlaege(text);

  // Nach dem Wechsel der Seite schließen, auch wenn vorher „Änderungen verwerfen?“ kam.
  const ort = `${usePathname()}?${useSearchParams()}`;
  const start = useRef(ort);
  useEffect(() => {
    if (start.current !== ort) schliesse();
    start.current = ort;
  }, [ort, schliesse]);

  const zeilen = useMemo<Zeile[]>(() => {
    if (!daten) return [];
    const ziele = daten.ziele.map((z): Zeile => ({ id: `${z.quelle}-${z.id}`, symbol: QUELLEN_SYMBOLE[z.quelle] ?? Search, titel: z.titel, zusatz: z.untertitel, href: z.link, ziele: z.schnellziele }));
    const funktionen = daten.funktionen.map((f): Zeile => ({
      id: `funktion-${f.id}`,
      symbol: Compass,
      titel: f.titel,
      zusatz: f.wo ? (f.orte.length > 0 ? `${f.wo} – gleich dorthin:` : f.wo) : "Funktion",
      href: f.link,
      ziele: f.orte,
      hinweis: f.weitere ? "Weitere Einheiten: Bezeichnung oder Namen dazuschreiben." : undefined,
    }));
    return daten.funktionenZuerst ? [...funktionen, ...ziele] : [...ziele, ...funktionen];
  }, [daten]);

  const q = text.trim();
  const genug = q.length >= MIN_LAENGE;
  const alles = `/suche?q=${encodeURIComponent(q)}`;
  const gewaehlt = wahl && wahl.fuer === fuer && wahl.zeile < zeilen.length ? wahl : null;
  const optionId = (zeile: number, stelle: number) => `${id}-${zeile}-${stelle}`;
  const aktivId = gewaehlt ? optionId(gewaehlt.zeile, gewaehlt.stelle) : undefined;

  const waehle = (zeile: number, stelle = 0) => {
    setWahl({ fuer, zeile, stelle });
    requestAnimationFrame(() => zeigeZeile(liste.current, optionId(zeile, stelle)));
  };
  const gehe = (href: string) => waechter.frage(() => {
    router.push(href);
    schliesse();
  });

  const taste = (e: Taste<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      const z = gewaehlt && zeilen[gewaehlt.zeile];
      if (z) gehe(gewaehlt.stelle === 0 ? z.href : z.ziele[gewaehlt.stelle - 1].href);
      else if (genug) gehe(alles);
      return;
    }
    if (zeilen.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const ab = e.key === "ArrowDown";
      const naechste = gewaehlt ? gewaehlt.zeile + (ab ? 1 : -1) : ab ? 0 : zeilen.length - 1;
      if (naechste < 0 || naechste >= zeilen.length) setWahl(null);
      else waehle(naechste);
    } else if (gewaehlt && e.key === "ArrowRight" && gewaehlt.stelle < zeilen[gewaehlt.zeile].ziele.length) {
      e.preventDefault();
      waehle(gewaehlt.zeile, gewaehlt.stelle + 1);
    } else if (gewaehlt && gewaehlt.stelle > 0 && e.key === "ArrowLeft") {
      e.preventDefault();
      waehle(gewaehlt.zeile, gewaehlt.stelle - 1);
    }
  };

  const stand = !genug ? "" : fehler ? "Vorschläge sind gerade nicht erreichbar." : laedt ? "" : zeilen.length === 0 ? "Keine Vorschläge" : zeilen.length === 1 ? "Ein Vorschlag" : `${zeilen.length} Vorschläge`;

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-rand px-3 py-2">
        <Search className="ml-1 size-5 shrink-0 text-gedaempft" aria-hidden />
        <input
          ref={eingabe}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-label="Suchen"
          aria-expanded={zeilen.length > 0}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={aktivId}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setWahl(null);
          }}
          onKeyDown={taste}
          maxLength={MAX_LAENGE}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Wohnung, Mieter, Funktion …"
          // Mindestens 16 px, sonst vergrößert das iPhone die Seite beim Antippen.
          className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-gedaempft"
        />
        <button type="button" onClick={schliesse} aria-label="Suche schließen" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text">
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div ref={liste} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div id={`${id}-liste`} role="listbox" aria-label="Vorschläge" aria-busy={laedt}>
          {zeilen.map((z, i) => {
            const an = gewaehlt?.zeile === i;
            return (
              <div key={z.id} role="group" aria-label={z.titel} className="border-b border-rand last:border-b-0" data-vorschlag={z.id}>
                <Link
                  id={optionId(i, 0)}
                  role="option"
                  aria-selected={an && gewaehlt.stelle === 0}
                  tabIndex={-1}
                  href={z.href}
                  onClick={schliesse}
                  className={cn("flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-flaeche-2", an && gewaehlt.stelle === 0 && "bg-akzent-weich text-akzent-weich-text")}
                >
                  <z.symbol className="size-4 shrink-0 text-gedaempft" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{z.titel}</span>
                    {z.zusatz && <span className="block text-xs break-words text-gedaempft">{z.zusatz}</span>}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-gedaempft" aria-hidden />
                </Link>
                {z.ziele.length > 0 && (
                  <div role="presentation" className="flex flex-wrap gap-2 pr-4 pb-3 pl-11">
                    {z.ziele.map((s, n) => (
                      <Link
                        key={s.href}
                        id={optionId(i, n + 1)}
                        role="option"
                        aria-selected={an && gewaehlt.stelle === n + 1}
                        aria-label={`${s.text}, ${z.titel}`}
                        tabIndex={-1}
                        href={s.href}
                        onClick={schliesse}
                        className={cn(SCHNELLZIEL_KLASSE, an && gewaehlt.stelle === n + 1 && "outline-2 outline-akzent")}
                      >
                        <span>{s.text}</span>
                      </Link>
                    ))}
                  </div>
                )}
                {z.hinweis && <p className="pr-4 pb-3 pl-11 text-xs text-gedaempft">{z.hinweis}</p>}
              </div>
            );
          })}
        </div>
        <p role="status" className={cn(zeilen.length > 0 ? "sr-only" : "px-4 py-4 text-sm text-gedaempft empty:hidden")}>
          {stand}
        </p>
        {genug ? (
          <Link href={alles} onClick={schliesse} className="flex min-h-12 items-center gap-3 border-t border-rand px-4 py-2.5 text-sm hover:bg-flaeche-2">
            <Search className="size-4 shrink-0 text-gedaempft" aria-hidden />
            <span className="min-w-0 flex-1 break-words">
              Überall suchen nach <strong className="font-semibold">„{q}“</strong>, auch in Dokumenten und E-Mails
            </span>
          </Link>
        ) : (
          <p className="px-4 py-4 text-sm text-gedaempft">
            Zum Beispiel <em>WE 1</em>, der Name eines Mieters oder was Sie tun möchten: <em>Schlüssel eintragen</em>, <em>Kontoauszug</em>, <em>Mietkonto Müller</em>.
          </p>
        )}
      </div>
    </>
  );
}
