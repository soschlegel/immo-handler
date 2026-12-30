"use client";

// Ortsauswahl (Paket „optik“, Entwurf Abschnitt 6 „Ortsauswahl“): eigenes Auswahlfeld für Wohnobjekt und Einheit statt
// eines nativen Menüs. Je Wohnobjekt eine (meist wählbare) Überschrift, darunter eingerückt die Einheiten mit Kurznamen,
// darunter wo nötig noch eine Stufe tiefer ihre Mietverhältnisse (Paket „dokumente“); Suche ab acht Einträgen. `vorschlaege` stehen als
// Knöpfe über dem Feld; gewählt wird nur, was jemand antippt. Am Rechner klappt die Liste unter dem Feld auf, am Handy kommt sie als Blatt von unten.
// Der Wert steht in einem versteckten Feld und kommt im Formular an wie bei `Auswahl`; jede Wahl löst dort „input“ und
// „change“ aus (Schutz ungespeicherter Eingaben, `useFeldWert`). Die Suche selbst zählt nicht als Eingabe.
// Tastatur: Pfeile, Pos1/Ende, Bild auf/ab, Eingabe, Escape; ohne Suchfeld springt ein Buchstabe zum Eintrag.

import { Check, ChevronDown, Search, Sparkles, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useWaechter } from "@/components/formular/ungespeichert";
import { cn } from "@/lib/cn";
import { ersterTreffer, gruppiere, SUCHE_AB, sucheOrte, waehlbare, type OrtsGruppe, type OrtsOption, type OrtsVorschlag } from "@/lib/orts-optionen";
import { AuswahlFenster, fensterArt, setzeFeldwert, zeigeZeile, type FensterArt } from "./auswahl-fenster";
import { FELD_KLASSEN } from "./felder";

export interface OrtsauswahlProps {
  optionen: OrtsOption[];
  /** Vorschläge über dem Feld („Vorschlag: …“); Werte, die nicht unter `optionen` stehen, erscheinen nicht */
  vorschlaege?: readonly OrtsVorschlag[];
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
  /** Name der Gruppe mit den Vorschlägen für Vorleseprogramme */
  vorschlaegeName?: string;
  /** Text im Suchfeld; Vorgabe für Orte */
  suchtext?: string;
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
  vorschlaege = [],
  vorschlaegeName = "Vorschläge",
  name,
  leer,
  platzhalter = "Bitte wählen",
  value,
  defaultValue = "",
  onWahl,
  sofort = false,
  titel = "Ort wählen",
  suchtext,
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
  const [offen, setOffen] = useState<FensterArt | null>(null);
  const feld = useRef<HTMLInputElement>(null);
  const knopf = useRef<HTMLButtonElement>(null);
  const alle = useMemo(() => (leer === undefined ? optionen : [{ wert: "", text: leer }, ...optionen]), [optionen, leer]);
  const gruppen = useMemo(() => gruppiere(alle), [alle]);
  const gewaehlt = alle.find((o) => o.wert === wert);

  const oeffne = () => {
    if (!disabled) setOffen(fensterArt());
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
    setzeFeldwert(el, neu);
    const form = sofort ? el.closest("form") : null;
    if (!form) return;
    const p = new URLSearchParams();
    for (const [n, w] of new FormData(form)) if (typeof w === "string") p.append(n, w);
    router.push(`${new URL(form.action).pathname}?${p.toString()}`, { scroll: false });
  };

  const angeboten = vorschlaege.flatMap((v) => {
    const option = optionen.find((o) => o.wert === v.wert);
    return option ? [{ option, grund: v.grund }] : [];
  });

  const auswahlfeld = (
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
          suchtext={suchtext}
          anker={knopf}
          onWaehle={waehle}
          onSchliesse={schliesse}
        />
      )}
    </div>
  );
  if (angeboten.length === 0) return auswahlfeld;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div role="group" aria-label={vorschlaegeName} className="flex flex-col gap-2" data-ortsvorschlaege>
        {angeboten.map(({ option, grund }) => (
          <button
            key={option.wert}
            type="button"
            disabled={disabled}
            aria-pressed={option.wert === wert}
            onClick={() => option.wert !== wert && uebernimm(option.wert)}
            className={cn(
              "flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm",
              option.wert === wert ? "border-akzent bg-akzent-weich text-akzent-weich-text" : "border-rand-stark bg-flaeche hover:bg-flaeche-2",
            )}
          >
            <Sparkles className="size-4 shrink-0 text-akzent" aria-hidden />
            <span className="min-w-0 flex-1 break-words">
              <span className="font-medium">Vorschlag: {vorschlagText(option)}</span>
              <span className={cn("block text-xs", option.wert === wert ? "text-akzent-weich-text" : "text-gedaempft")}>{grund}</span>
            </span>
            {option.wert === wert && <Check className="size-4 shrink-0" aria-hidden />}
          </button>
        ))}
      </div>
      {auswahlfeld}
    </div>
  );
}

/** „Erika Mustermann · WE 1 · Lindenhof“, „WE 1 · Lindenhof“, „Lindenhof“ */
function vorschlagText({ ort, text }: OrtsOption): string {
  if (!ort) return text;
  return [ort.kurz, ort.unter?.kurz, ort.kopf ? null : (ort.einzahl ?? ort.titel)].filter(Boolean).join(" · ");
}

/** Text im geschlossenen Feld: Der Kurzname steht immer ganz da, gekürzt wird der Name des Wohnobjekts. */
function Gewaehlt({ option }: { option: OrtsOption }) {
  const ort = option.ort;
  if (!ort || ort.kopf) return <span className="truncate">{ort?.titel ?? option.text}</span>;
  return (
    <span className="flex min-w-0 items-baseline">
      <span className="max-w-full shrink-0 truncate">{ort.kurz}</span>
      <span className="truncate whitespace-pre text-gedaempft"> · {ort.unter && `${ort.unter.kurz} · `}{ort.einzahl ?? ort.titel}</span>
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
  suchtext: eigenerSuchtext,
  anker,
  onWaehle,
  onSchliesse,
}: {
  art: FensterArt;
  id: string;
  gruppen: OrtsGruppe[];
  mitSuche: boolean;
  wert: string;
  titel: string;
  suchtext?: string;
  anker: React.RefObject<HTMLButtonElement | null>;
  onWaehle: (wert: string) => void;
  onSchliesse: (fokus?: boolean) => void;
}) {
  const [suche, setSuche] = useState("");
  const [aktiv, setAktiv] = useState(wert);
  const liste = useRef<HTMLDivElement>(null);
  const sucheRef = useRef<HTMLInputElement>(null);
  const getippt = useRef({ text: "", zeit: -1000 });
  const treffer = sucheOrte(gruppen, suche);
  const eintraege = waehlbare(treffer);
  const aktivIndex = Math.max(0, eintraege.findIndex((e) => e.wert === aktiv));
  const aktiver = eintraege[aktivIndex];
  const suchtext = eigenerSuchtext ?? (gruppen.some((g) => g.eintraege.some((x) => x.ort?.unter)) ? "Objekt, Einheit oder Mieter suchen" : "Objekt oder Einheit suchen");
  const optionId = (w: string) => `${id}-${w || "leer"}`;

  // Aktiven Eintrag sichtbar halten, nur in der Liste scrollen.
  const aktivId = aktiver ? optionId(aktiver.wert) : undefined;
  useLayoutEffect(() => {
    zeigeZeile(liste.current, aktivId);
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
        {o.ort?.unter && <UserRound className={cn("size-4 shrink-0", ist ? "text-akzent-weich-text" : "text-gedaempft")} aria-hidden />}
        <span className="min-w-0 flex-1 break-words">
          {o.ort?.kurz ?? o.text}
          {o.ort?.zusatz && <span className={cn("block text-xs font-normal", ist ? "text-akzent-weich-text" : "text-gedaempft")}>{o.ort.zusatz}</span>}
        </span>
        {ist && <Check className="size-4 shrink-0" aria-hidden />}
      </div>
    );
  };

  return (
    <AuswahlFenster art={art} titel={titel} anker={anker} sucheRef={sucheRef} listeRef={liste} onTaste={taste} onSchliesse={onSchliesse} kennung="ortsliste">
      {mitSuche && (
        <div className={cn("relative shrink-0", art === "blatt" ? "px-4 pb-3" : "border-b border-rand p-2")}>
          <Search className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-gedaempft", art === "blatt" ? "left-7 -mt-1.5" : "left-5")} aria-hidden />
          <input
            ref={sucheRef}
            type="text"
            role="combobox"
            aria-label={suchtext}
            aria-expanded
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={aktivId}
            placeholder={suchtext}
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
              setAktiv(text.trim() ? (ersterTreffer(neu, text)?.wert ?? "") : wert);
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
              {g.eintraege.map((o) => eintrag(o, o.ort?.unter ? "pl-13" : "pl-8"))}
            </div>
          ),
        )}
        {eintraege.length === 0 && (
          <p role="status" className="px-3 py-4 text-sm text-gedaempft">
            Nichts gefunden.
          </p>
        )}
      </div>
    </AuswahlFenster>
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
