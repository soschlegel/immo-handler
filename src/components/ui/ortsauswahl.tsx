"use client";

// Ortsauswahl (Paket „optik“, Entwurf Abschnitt 6 „Ortsauswahl“): eigenes Auswahlfeld für Wohnobjekt und Einheit statt
// eines nativen Menüs. Je Wohnobjekt eine (meist wählbare) Überschrift, darunter eingerückt die Einheiten mit Kurznamen;
// Suche ab acht Einträgen. Am Rechner klappt die Liste unter dem Feld auf, am Handy kommt sie als Blatt von unten.
// Der Wert steht in einem versteckten Feld und kommt im Formular an wie bei `Auswahl`; jede Wahl löst dort „input“ und
// „change“ aus (Schutz ungespeicherter Eingaben, `useFeldWert`). Die Suche selbst zählt nicht als Eingabe.
// Tastatur: Pfeile, Pos1/Ende, Bild auf/ab, Eingabe, Escape; ohne Suchfeld springt ein Buchstabe zum Eintrag.

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useWaechter } from "@/components/formular/ungespeichert";
import { cn } from "@/lib/cn";
import { gruppiere, SUCHE_AB, sucheOrte, waehlbare, type OrtsGruppe, type OrtsOption } from "@/lib/orts-optionen";
import { FELD_KLASSEN } from "./felder";

/** Schmaler als so breit ist die Liste ein Blatt von unten (Tailwind `sm`). */
const HANDY = "(width < 40rem)";

export interface OrtsauswahlProps {
  optionen: OrtsOption[];
  name?: string;
  /** Benannte erste Zeile ohne Wert, nur wo „nichts“ eine gültige Wahl ist, z. B. „Alle Objekte“ oder „Keine Zuordnung“ */
  leer?: string;
  /** Text im geschlossenen Feld, solange nichts gewählt ist (Pflichtfelder); steht nie als Zeile in der Liste */
  platzhalter?: string;
  value?: string;
  defaultValue?: string;
  onWahl?: (wert: string) => void;
  /** Filter: Die Wahl gilt sofort, ohne Neuladen; alle anderen Felder des Formulars gehen unverändert mit. */
  sofort?: boolean;
  /** Überschrift des Blatts am Handy, je Verwendung ausgeschrieben („Bereich wählen“), nie aus der Beschriftung gebaut */
  titel?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
}

export function Ortsauswahl({
  optionen,
  name,
  leer,
  platzhalter = "Bitte wählen",
  value,
  defaultValue = "",
  onWahl,
  sofort = false,
  titel = "Ort wählen",
  disabled,
  required,
  className,
  id,
  ...aria
}: OrtsauswahlProps) {
  const basis = useId();
  const router = useRouter();
  const waechter = useWaechter();
  const [eigen, setEigen] = useState(defaultValue);
  // Neue Vorgabe (z. B. „Filter zurücksetzen“ lädt dieselbe Seite ohne Filter): übernehmen.
  const [vorgabe, setVorgabe] = useState(defaultValue);
  if (vorgabe !== defaultValue) {
    setVorgabe(defaultValue);
    setEigen(defaultValue);
  }
  const wert = value ?? eigen;
  const [offen, setOffen] = useState<"klappe" | "blatt" | null>(null);
  const feld = useRef<HTMLInputElement>(null);
  const knopf = useRef<HTMLButtonElement>(null);
  const alle = useMemo(() => (leer === undefined ? optionen : [{ wert: "", text: leer }, ...optionen]), [optionen, leer]);
  const gruppen = useMemo(() => gruppiere(alle), [alle]);
  const gewaehlt = alle.find((o) => o.wert === wert);

  const oeffne = () => {
    if (!disabled) setOffen(window.matchMedia(HANDY).matches ? "blatt" : "klappe");
  };
  const schliesse = (fokus = true) => {
    // Erst die Liste entfernen, dann der Fokus: Das Blatt sperrt sonst die Seite dahinter.
    flushSync(() => setOffen(null));
    if (fokus) knopf.current?.focus();
  };
  const waehle = (neu: string) => {
    schliesse();
    if (neu === wert) return;
    // Filter: erst fragen, dann ändern – wer weiter bearbeitet, behält auch den alten Filter.
    if (sofort) waechter.frage(() => uebernimm(neu));
    else uebernimm(neu);
  };
  const uebernimm = (neu: string) => {
    flushSync(() => setEigen(neu));
    onWahl?.(neu);
    const el = feld.current;
    if (!el) return;
    el.value = neu;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    const form = sofort ? el.closest("form") : null;
    if (!form) return;
    const p = new URLSearchParams();
    for (const [n, w] of new FormData(form)) if (typeof w === "string") p.append(n, w);
    router.push(`${new URL(form.action).pathname}?${p.toString()}`, { scroll: false });
  };

  return (
    <div className="relative min-w-0" data-ortsauswahl>
      <input ref={feld} type="hidden" name={name} value={gewaehlt?.wert ?? ""} disabled={disabled} />
      <button
        ref={knopf}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup={offen === "blatt" ? "dialog" : "listbox"}
        aria-expanded={offen !== null}
        aria-controls={offen ? `${basis}-liste` : undefined}
        aria-required={required || undefined}
        disabled={disabled}
        title={gewaehlt?.ort ? gewaehlt.text : undefined}
        onClick={() => (offen ? schliesse() : oeffne())}
        onKeyDown={(e) => {
          if (offen || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          oeffne();
        }}
        className={cn(FELD_KLASSEN, "flex h-10 items-center pr-9 text-left", className)}
        {...aria}
      >
        {gewaehlt ? <Gewaehlt option={gewaehlt} /> : <span className="truncate text-gedaempft">{platzhalter}</span>}
      </button>
      <ChevronDown aria-hidden className={cn("pointer-events-none absolute top-5 right-3 size-4 -translate-y-1/2 text-gedaempft transition-transform", offen && "rotate-180")} />
      {offen && (
        <Liste
          art={offen}
          id={`${basis}-liste`}
          gruppen={gruppen}
          mitSuche={alle.length >= SUCHE_AB}
          wert={gewaehlt?.wert ?? ""}
          titel={titel}
          anker={knopf}
          onWaehle={waehle}
          onSchliesse={schliesse}
        />
      )}
    </div>
  );
}

/** Text im geschlossenen Feld: Der Kurzname steht immer ganz da, gekürzt wird der Name des Wohnobjekts. */
function Gewaehlt({ option }: { option: OrtsOption }) {
  const ort = option.ort;
  if (!ort || ort.kopf) return <span className="truncate">{ort?.titel ?? option.text}</span>;
  return (
    <span className="flex min-w-0 items-baseline">
      <span className="max-w-full shrink-0 truncate">{ort.kurz}</span>
      <span className="truncate whitespace-pre text-gedaempft"> · {ort.titel}</span>
    </span>
  );
}

function Liste({
  art,
  id,
  gruppen,
  mitSuche,
  wert,
  titel,
  anker,
  onWaehle,
  onSchliesse,
}: {
  art: "klappe" | "blatt";
  id: string;
  gruppen: OrtsGruppe[];
  mitSuche: boolean;
  wert: string;
  titel: string;
  anker: React.RefObject<HTMLButtonElement | null>;
  onWaehle: (wert: string) => void;
  onSchliesse: (fokus?: boolean) => void;
}) {
  const [suche, setSuche] = useState("");
  const [aktiv, setAktiv] = useState(wert);
  const huelle = useRef<HTMLDivElement>(null);
  const blatt = useRef<HTMLDialogElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const sucheRef = useRef<HTMLInputElement>(null);
  const getippt = useRef({ text: "", zeit: -1000 });
  const treffer = sucheOrte(gruppen, suche);
  const eintraege = waehlbare(treffer);
  const aktivIndex = Math.max(0, eintraege.findIndex((e) => e.wert === aktiv));
  const aktiver = eintraege[aktivIndex];
  const optionId = (w: string) => `${id}-${w || "leer"}`;

  // Aufklappfeld: über allem (auch über Dialog und Detailfeld), am Feld ausgerichtet, nach oben, wenn unten kein Platz ist.
  useLayoutEffect(() => {
    if (art === "blatt") {
      blatt.current?.showModal();
      // Nicht das Suchfeld: Sonst verdeckt die Bildschirmtastatur gleich das halbe Blatt.
      liste.current?.focus({ preventScroll: true });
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
      const breite = Math.min(Math.max(r.width, 320), innerWidth - 16);
      el.style.width = `${breite}px`;
      el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - breite - 8))}px`;
      el.style.top = hoch ? "auto" : `${r.bottom + 4}px`;
      el.style.bottom = hoch ? `${innerHeight - r.top + 4}px` : "auto";
      el.style.maxHeight = `${Math.min(420, Math.max(160, hoch ? r.top - 12 : unten))}px`;
    };
    lege();
    (sucheRef.current ?? liste.current)?.focus({ preventScroll: true });
    window.addEventListener("resize", lege);
    window.addEventListener("scroll", lege, true);
    return () => {
      window.removeEventListener("resize", lege);
      window.removeEventListener("scroll", lege, true);
    };
  }, [art, anker]);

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

  // Aktiven Eintrag sichtbar halten, nur in der Liste scrollen.
  const aktivId = aktiver ? optionId(aktiver.wert) : undefined;
  useLayoutEffect(() => {
    const el = liste.current;
    const zeile = aktivId ? document.getElementById(aktivId) : null;
    if (!el || !zeile) return;
    const l = el.getBoundingClientRect();
    const z = zeile.getBoundingClientRect();
    if (z.top < l.top) el.scrollTop -= l.top - z.top + 8;
    else if (z.bottom > l.bottom) el.scrollTop += z.bottom - l.bottom + 8;
  }, [aktivId, suche]);

  const taste = (e: KeyboardEvent) => {
    const geheZu = (i: number) => {
      e.preventDefault();
      const ziel = eintraege[Math.max(0, Math.min(eintraege.length - 1, i))];
      if (ziel) setAktiv(ziel.wert);
    };
    const inSuche = e.target === sucheRef.current;
    if (e.key === "Escape") {
      // Nur die Liste schließen, nicht den Dialog oder das Detailfeld darum.
      e.preventDefault();
      e.stopPropagation();
      onSchliesse();
    } else if (e.key === "ArrowDown") geheZu(aktivIndex + 1);
    else if (e.key === "ArrowUp") geheZu(aktivIndex - 1);
    else if (e.key === "PageDown") geheZu(aktivIndex + 8);
    else if (e.key === "PageUp") geheZu(aktivIndex - 8);
    else if (e.key === "Home" && !inSuche) geheZu(0);
    else if (e.key === "End" && !inSuche) geheZu(eintraege.length - 1);
    else if (e.key === "Enter" || (e.key === " " && !inSuche)) {
      // Im Kreuz des Blatts gilt die Eingabetaste dem Knopf.
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (aktiver) onWaehle(aktiver.wert);
    } else if (e.key === "Tab" && art === "klappe") {
      // Weiter in der Reihenfolge des Formulars, vom Feld aus.
      onSchliesse();
    } else if (!inSuche && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const jetzt = e.timeStamp;
      getippt.current = { text: (jetzt - getippt.current.zeit < 700 ? getippt.current.text : "") + e.key.toLowerCase(), zeit: jetzt };
      const i = eintraege.findIndex((x) => (x.ort?.kurz ?? x.text).toLowerCase().startsWith(getippt.current.text));
      if (i >= 0) geheZu(i);
    }
  };

  const eintrag = (o: OrtsOption, klasse: string) => {
    const ist = o.wert === wert;
    return (
      <div
        key={o.wert}
        id={optionId(o.wert)}
        role="option"
        aria-selected={ist}
        data-wert={o.wert}
        data-aktiv={o === aktiver || undefined}
        onClick={() => onWaehle(o.wert)}
        onPointerMove={() => o.wert !== aktiv && setAktiv(o.wert)}
        className={cn(
          "flex cursor-pointer items-center gap-2 rounded-lg px-3 text-sm select-none",
          art === "blatt" ? "min-h-12 py-2" : "min-h-9 py-1.5",
          ist ? "bg-akzent-weich text-akzent-weich-text" : o === aktiver && "bg-flaeche-2",
          o === aktiver && "ring-1 ring-rand-stark ring-inset",
          klasse,
        )}
      >
        <span className="min-w-0 flex-1 break-words">
          {o.ort?.kurz ?? o.text}
          {o.ort?.zusatz && <span className={cn("block text-xs font-normal", ist ? "text-akzent-weich-text" : "text-gedaempft")}>{o.ort.zusatz}</span>}
        </span>
        {ist && <Check className="size-4 shrink-0" aria-hidden />}
      </div>
    );
  };

  const inhalt = (
    <>
      {mitSuche && (
        <div className={cn("relative shrink-0", art === "blatt" ? "px-4 pb-3" : "border-b border-rand p-2")}>
          <Search className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-gedaempft", art === "blatt" ? "left-7 -mt-1.5" : "left-5")} aria-hidden />
          <input
            ref={sucheRef}
            type="text"
            role="combobox"
            aria-label="Objekt oder Einheit suchen"
            aria-expanded
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={aktivId}
            placeholder="Objekt oder Einheit suchen"
            autoComplete="off"
            enterKeyHint="done"
            value={suche}
            onChange={(e) => {
              // Die Suche ist keine Eingabe des Formulars.
              e.stopPropagation();
              const text = e.target.value;
              setSuche(text);
              const neu = sucheOrte(gruppen, text);
              // Erster echter Treffer: die Einheit, wenn nur sie passt, nicht ihre Überschrift.
              const g = neu[0];
              setAktiv(text.trim() ? ((g && g.eintraege.length === 1 ? g.eintraege[0] : waehlbare(neu)[0])?.wert ?? "") : wert);
            }}
            onInput={(e) => e.stopPropagation()}
            className={cn(FELD_KLASSEN, "h-10 pl-9 max-sm:text-base")}
          />
        </div>
      )}
      <div
        ref={liste}
        id={id}
        role="listbox"
        aria-label={titel}
        aria-activedescendant={aktivId}
        tabIndex={mitSuche && art === "klappe" ? -1 : 0}
        className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none", art === "blatt" ? "px-3 pb-[max(1rem,env(safe-area-inset-bottom))]" : "p-1.5")}
      >
        {treffer.map((g) =>
          g.titel === null ? (
            g.eintraege.map((o) => eintrag(o, "font-medium"))
          ) : (
            <div key={g.schluessel} role="group" aria-label={g.titel} className="mt-1.5 border-t border-rand pt-1.5 first:mt-0 first:border-0 first:pt-0">
              {g.kopf ? (
                eintrag(g.kopf, "font-semibold")
              ) : (
                <div role="presentation" className="px-3 py-1.5 text-sm font-semibold break-words text-gedaempft">
                  {g.titel}
                </div>
              )}
              {g.eintraege.map((o) => eintrag(o, "pl-8"))}
            </div>
          ),
        )}
        {eintraege.length === 0 && (
          <p role="status" className="px-3 py-4 text-sm text-gedaempft">
            Nichts gefunden.
          </p>
        )}
      </div>
    </>
  );

  if (art === "klappe") {
    return (
      <div
        ref={huelle}
        popover="manual"
        data-ortsliste="klappe"
        onKeyDown={taste}
        className="fixed inset-auto m-0 flex-col overflow-hidden rounded-xl border border-rand bg-flaeche p-0 text-left font-normal text-text shadow-2xl [&:popover-open]:flex"
      >
        {inhalt}
      </div>
    );
  }
  return (
    <dialog
      ref={blatt}
      aria-label={titel}
      data-ortsliste="blatt"
      onKeyDown={taste}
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
      {inhalt}
    </dialog>
  );
}

/** Ortsauswahl mit Beschriftung für Filterleisten (Formulare: `Formularfeld` bzw. Felddefinition mit `typ: "ort"`). */
export function OrtsFeld({ beschriftung, className, ...rest }: Omit<OrtsauswahlProps, "id"> & { beschriftung: string }) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {beschriftung}
      </label>
      <Ortsauswahl id={id} {...rest} />
    </div>
  );
}
