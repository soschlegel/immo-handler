"use client";

// Dokumentauswahl (Paket „dokumente2“): der eine Baustein, mit dem man ein vorhandenes Dokument wählt, statt eines nativen
// Menüs. Verhalten wie die Ortsauswahl: am Rechner klappt die Liste unter dem Feld auf, am Handy kommt sie als Blatt von
// unten; der Wert steht in einem versteckten Feld und kommt im Formular an wie bei `Auswahl`. Oben steht, was zur Verwendung
// passt (`src/lib/dokumente/passend.ts`), alles andere hinter „Weitere Dokumente anzeigen“ nach Kategorie; ältere Fassungen
// sind eingeklappt. Hat der Server mehr Dokumente als mitgeschickt (`quelle`), sucht und blättert er dort.
// Tastatur: Pfeile, Pos1/Ende, Bild auf/ab, Eingabe, Escape; ohne Suchfeld springt ein Buchstabe zum Eintrag.

import { Camera, Check, ChevronDown, ChevronRight, FileImage, FileText, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { sucheDokumenteAktion, verknuepftesDokumentAktion } from "@/app/(app)/dokumente/auswahl-aktion";
import { istRolle, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { cn } from "@/lib/cn";
import { baueAuswahl, DOKUMENT_SUCHE_AB, DOKUMENTE_JE_SEITE, type AuswahlZeile } from "@/lib/dokumente/auswahl";
import { ortGenauigkeit, ortText, standVon, type DokumentEintrag, type OrtGenauigkeit } from "@/lib/dokumente/eintrag";
import { fassungenText } from "@/lib/dokumente/fassungen";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/dokumente/kategorien";
import type { PassendKontext, Verwendung } from "@/lib/dokumente/passend";
import { nichtInAuswahlText } from "@/lib/dokumente/verweis";
import { Abzeichen } from "./abzeichen";
import { AuswahlFenster, fensterArt, setzeFeldwert, zeigeZeile, type FensterArt } from "./auswahl-fenster";
import { FELD_KLASSEN } from "./felder";

export interface DokumentauswahlProps {
  dokumente: DokumentEintrag[];
  /** bestimmt, was unter „Passend“ steht */
  verwendung: Verwendung;
  kontext?: PassendKontext;
  /** Quelle zum Suchen und Nachladen auf dem Server (Dienst `dokument-auswahl.ts`), z. B. „vertrag:<mv>“ */
  quelle?: string;
  /** Der Server hat mehr Dokumente dieser Quelle, als in `dokumente` stehen (Vorgabe: die erste Seite ist voll). */
  mehr?: boolean;
  name?: string;
  /** Benannte Zeile ohne Wert, nur wo „nichts“ eine gültige Wahl ist, z. B. „Kein Beleg“ */
  leer?: string;
  /** Text im geschlossenen Feld, solange nichts gewählt ist; steht nie als Zeile in der Liste */
  platzhalter?: string;
  value?: string;
  defaultValue?: string;
  onWahl?: (wert: string) => void;
  /** Titel des gespeicherten Dokuments, falls es nicht mehr in der Auswahl steht */
  wertTitel?: string;
  /** „Neu hochladen oder fotografieren“ als erste Zeile, nur wo der Dialog das ohnehin kann: führt zu seinem Datei-Feld */
  onNeu?: () => void;
  /** Überschrift des Blatts am Handy */
  titel?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
}

const tag = (datum: string | null) => datum?.split("-").reverse().join(".") ?? null;

/** Bekannte Einträge ergänzen, ohne Doppelte. */
const vereint = (alt: DokumentEintrag[], neu: DokumentEintrag[]) => {
  const da = new Set(alt.map((d) => d.id));
  const dazu = neu.filter((d) => !da.has(d.id));
  return dazu.length ? [...alt, ...dazu] : alt;
};

export function Dokumentauswahl({
  dokumente,
  verwendung,
  kontext,
  quelle,
  mehr = dokumente.length >= DOKUMENTE_JE_SEITE,
  name,
  leer,
  platzhalter = "Bitte wählen",
  value,
  defaultValue = "",
  onWahl,
  wertTitel,
  onNeu,
  titel = "Dokument wählen",
  disabled,
  required,
  className,
  id,
  ...aria
}: DokumentauswahlProps) {
  const basis = useId();
  const [eigen, setEigen] = useState(defaultValue);
  const wert = value ?? eigen;
  const [offen, setOffen] = useState<FensterArt | null>(null);
  const feld = useRef<HTMLInputElement>(null);
  const knopf = useRef<HTMLButtonElement>(null);
  const [geladen, setGeladen] = useState<DokumentEintrag[]>([]);
  const alle = useMemo(() => vereint(dokumente, geladen), [dokumente, geladen]);
  const vomServer = mehr && quelle ? quelle : undefined;
  const gewaehlt = alle.find((d) => d.id === wert);
  /** gespeicherter Wert, den auch der Server für diesen Dialog nicht (mehr) kennt */
  const [unbekannt, setUnbekannt] = useState<string | null>(null);

  // Das gewählte Dokument kann älter sein als die erste Seite: nachladen. Fällt es ganz aus der Auswahl (z. B. an einen anderen
  // Ort gehängt), bleibt sein Wert trotzdem stehen: Speichern löscht den Verweis nie still, nur eine andere Wahl.
  const fehlt = wert !== "" && !gewaehlt && vomServer && unbekannt !== wert ? wert : null;
  useEffect(() => {
    if (!fehlt || !vomServer) return;
    let aktuell = true;
    void sucheDokumenteAktion(vomServer, { id: fehlt }).then((r) => {
      if (!aktuell || r.fehler) return;
      if (r.eintraege.length) setGeladen((alt) => vereint(alt, r.eintraege));
      else setUnbekannt(fehlt);
    });
    return () => {
      aktuell = false;
    };
  }, [fehlt, vomServer]);

  // Gespeichert, aber nicht wählbar: Hinweis mit Titel und Ort (nur, was die Person sehen darf).
  const fremd = wert !== "" && !gewaehlt && !fehlt ? wert : null;
  const [verknuepft, setVerknuepft] = useState<{ id: string; dokument: DokumentEintrag | null } | null>(null);
  useEffect(() => {
    if (!fremd) return;
    let aktuell = true;
    void verknuepftesDokumentAktion(fremd).then((dokument) => {
      if (aktuell) setVerknuepft({ id: fremd, dokument });
    });
    return () => {
      aktuell = false;
    };
  }, [fremd]);
  const hinweis = fremd && verknuepft?.id === fremd ? verknuepft : null;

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
    flushSync(() => setEigen(neu));
    onWahl?.(neu);
    if (feld.current) setzeFeldwert(feld.current, neu);
  };
  const datum = gewaehlt ? tag(gewaehlt.datum) : null;

  return (
    <div className="min-w-0" data-dokumentauswahl>
    <div className="relative">
      <input ref={feld} type="hidden" name={name} value={wert} disabled={disabled} />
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
        title={gewaehlt?.titel}
        onClick={() => (offen ? schliesse() : oeffne())}
        onKeyDown={(e) => {
          if (offen || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          oeffne();
        }}
        className={cn(FELD_KLASSEN, "flex items-center pr-9 text-left", className ?? "h-10")}
        {...aria}
      >
        {gewaehlt ? (
          <span className="flex min-w-0 items-baseline">
            <span className="truncate">{gewaehlt.titel}</span>
            {datum && <span className="shrink-0 whitespace-pre text-gedaempft"> · {datum}</span>}
          </span>
        ) : wert !== "" && !fehlt ? (
          <span className="truncate">{hinweis?.dokument?.titel ?? wertTitel ?? "Verknüpftes Dokument"} (nicht in der Auswahl)</span>
        ) : fehlt ? (
          <span className="truncate text-gedaempft">Verknüpftes Dokument wird geladen …</span>
        ) : (
          <span className={cn("truncate", leer === undefined && "text-gedaempft")}>{leer ?? platzhalter}</span>
        )}
      </button>
      <ChevronDown aria-hidden className={cn("pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-gedaempft transition-transform", offen && "rotate-180")} />
      {offen && (
        <Liste
          art={offen}
          id={`${basis}-liste`}
          dokumente={alle}
          verwendung={verwendung}
          kontext={kontext}
          quelle={vomServer}
          onGeladen={(neu) => setGeladen((alt) => vereint(alt, neu))}
          leer={leer}
          wert={wert}
          titel={titel}
          anker={knopf}
          onWaehle={waehle}
          onNeu={
            onNeu &&
            (() => {
              schliesse();
              onNeu();
            })
          }
          onSchliesse={schliesse}
        />
      )}
    </div>
    {hinweis && (
      <div role="note" className="mt-1.5 text-xs text-gedaempft" data-nicht-in-auswahl>
        {nichtInAuswahlText(verwendung, hinweis.dokument)} Anderen Eintrag wählen{leer !== undefined ? " oder " : "."}
        {leer !== undefined && (
          <>
            <button type="button" disabled={disabled} onClick={() => waehle("")} className="cursor-pointer font-medium text-akzent underline-offset-4 hover:underline">
              Verknüpfung lösen
            </button>
            .
          </>
        )}
        {hinweis.dokument && (
          <>
            {" "}
            {/* Eigener Tab: Der Dialog kann ungespeicherte Eingaben haben. */}
            <Link href={`/dokumente/${hinweis.dokument.id}`} target="_blank" className="font-medium text-akzent underline-offset-4 hover:underline">
              Dokument ansehen
            </Link>
          </>
        )}
      </div>
    )}
    </div>
  );
}

/** Zeilen vor und nach den Gruppen */
type Zeile = AuswahlZeile | { art: "neu" | "leer" | "laden"; schluessel: string };

function Liste({
  art,
  id,
  dokumente,
  verwendung,
  kontext,
  quelle,
  onGeladen,
  leer,
  wert,
  titel,
  anker,
  onWaehle,
  onNeu,
  onSchliesse,
}: {
  art: FensterArt;
  id: string;
  dokumente: DokumentEintrag[];
  verwendung: Verwendung;
  kontext?: PassendKontext;
  quelle?: string;
  onGeladen: (neu: DokumentEintrag[]) => void;
  leer?: string;
  wert: string;
  titel: string;
  anker: React.RefObject<HTMLButtonElement | null>;
  onWaehle: (wert: string) => void;
  onNeu?: () => void;
  onSchliesse: (fokus?: boolean) => void;
}) {
  const [suche, setSuche] = useState("");
  const [alle, setAlle] = useState(false);
  const [offen, setOffen] = useState<ReadonlySet<string>>(new Set());
  const [aktiv, setAktiv] = useState(wert || (leer !== undefined ? "leer" : ""));
  const liste = useRef<HTMLDivElement>(null);
  const sucheRef = useRef<HTMLInputElement>(null);
  const getippt = useRef({ text: "", zeit: -1000 });

  // Mehr als eine Seite: beim Öffnen die erste Seite der Quelle, danach je Suche; `naechste` für „Weitere laden“.
  const [stand, setStand] = useState<{ suche: string; naechste: number | null; fehler: boolean } | null>(null);
  const [laedt, setLaedt] = useState(quelle !== undefined);
  const lauf = useRef(0);
  const hole = useRef<(text: string, ab: number) => void>(() => {});
  useEffect(() => {
    hole.current = (text, ab) => {
      if (!quelle) return;
      const nummer = ++lauf.current;
      setLaedt(true);
      void sucheDokumenteAktion(quelle, { suche: text, ab }).then((r) => {
        if (nummer !== lauf.current) return;
        onGeladen(r.eintraege);
        setStand({ suche: text, naechste: r.naechste, fehler: r.fehler === true });
        setLaedt(false);
      });
    };
  });
  useEffect(() => {
    if (!quelle) return;
    const uhr = setTimeout(() => hole.current(suche.trim(), 0), suche.trim() ? 250 : 0);
    return () => clearTimeout(uhr);
  }, [quelle, suche]);
  useEffect(
    () => () => {
      lauf.current += 1;
    },
    [],
  );

  const genau = ortGenauigkeit(dokumente);
  const mitSuche = quelle !== undefined || dokumente.length >= DOKUMENT_SUCHE_AB;
  const baue = (text: string) => baueAuswahl({ eintraege: dokumente, verwendung, kontext, suche: text, wert, alle, offen });
  const gruppen = baue(suche);
  const gesucht = suche.trim() !== "";
  const kopf: Zeile[] = gesucht ? [] : [...(onNeu ? [{ art: "neu" as const, schluessel: "neu" }] : []), ...(leer !== undefined ? [{ art: "leer" as const, schluessel: "leer" }] : [])];
  const nachladen = quelle !== undefined && stand?.naechste != null && stand.suche === suche.trim() && !gruppen.some((g) => g.schluessel === "weitere");
  const zeilen: Zeile[] = [...kopf, ...gruppen.flatMap((g) => g.zeilen), ...(nachladen ? [{ art: "laden" as const, schluessel: "laden" }] : [])];
  const aktivIndex = Math.max(0, zeilen.findIndex((z) => z.schluessel === aktiv));
  const aktive = zeilen[aktivIndex];
  const zeilenId = (z: Zeile) => `${id}-${z.schluessel}`;

  const aktivId = aktive ? zeilenId(aktive) : undefined;
  useLayoutEffect(() => {
    zeigeZeile(liste.current, aktivId);
  }, [aktivId, suche]);

  const loese = (z: Zeile) => {
    switch (z.art) {
      case "dokument":
        return onWaehle(z.eintrag.id);
      case "leer":
        return onWaehle("");
      case "neu":
        return onNeu?.();
      case "weitere": {
        setAlle(true);
        // Weiter bei der ersten Zeile, die dazukommt.
        const erste = baueAuswahl({ eintraege: dokumente, verwendung, kontext, suche, wert, alle: true, offen }).find((g) => !["passend", "weitere"].includes(g.schluessel))?.zeilen[0];
        return setAktiv(erste?.schluessel ?? "");
      }
      case "fassungen": {
        const neu = new Set(offen);
        if (!neu.delete(z.zu)) neu.add(z.zu);
        setOffen(neu);
        return setAktiv(z.schluessel);
      }
      case "laden":
        if (!laedt && stand?.naechste != null) hole.current(stand.suche, stand.naechste);
    }
  };

  const taste = (e: KeyboardEvent) => {
    const geheZu = (i: number) => {
      e.preventDefault();
      const ziel = zeilen[Math.max(0, Math.min(zeilen.length - 1, i))];
      if (ziel) setAktiv(ziel.schluessel);
    };
    const inSuche = e.target === sucheRef.current;
    if (e.key === "Escape") {
      // Nur die Liste schließen, nicht den Dialog oder das Detailfeld darum.
      e.preventDefault();
      e.stopPropagation();
      onSchliesse();
    } else if (e.key === "ArrowDown") geheZu(aktivIndex + 1);
    else if (e.key === "ArrowUp") geheZu(aktivIndex - 1);
    else if (e.key === "PageDown") geheZu(aktivIndex + 6);
    else if (e.key === "PageUp") geheZu(aktivIndex - 6);
    else if (e.key === "Home" && !inSuche) geheZu(0);
    else if (e.key === "End" && !inSuche) geheZu(zeilen.length - 1);
    else if (e.key === "Enter" || (e.key === " " && !inSuche)) {
      // Im Kreuz des Blatts gilt die Eingabetaste dem Knopf.
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (aktive) loese(aktive);
    } else if (e.key === "Tab" && art === "klappe") {
      // Weiter in der Reihenfolge des Formulars, vom Feld aus.
      onSchliesse();
    } else if (!inSuche && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const jetzt = e.timeStamp;
      getippt.current = { text: (jetzt - getippt.current.zeit < 700 ? getippt.current.text : "") + e.key.toLowerCase(), zeit: jetzt };
      const i = zeilen.findIndex((z) => z.art === "dokument" && z.eintrag.titel.toLowerCase().startsWith(getippt.current.text));
      if (i >= 0) geheZu(i);
    }
  };

  const zeile = (z: Zeile, inhalt: ReactNode, klasse?: string) => {
    const ist = z.art === "dokument" ? z.eintrag.id === wert : z.art === "leer" && wert === "";
    return (
      <div
        key={z.schluessel}
        id={zeilenId(z)}
        role="option"
        aria-selected={ist}
        title={z.art === "dokument" ? z.eintrag.titel : undefined}
        data-zeile={z.art}
        data-dokument={z.art === "dokument" ? z.eintrag.id : undefined}
        data-aktiv={z === aktive || undefined}
        onClick={() => loese(z)}
        onPointerMove={() => z.schluessel !== aktiv && setAktiv(z.schluessel)}
        className={cn(
          "flex cursor-pointer gap-2.5 rounded-lg px-3 text-sm select-none",
          z.art === "dokument" ? "items-start" : "items-center",
          art === "blatt" ? "min-h-12 py-2.5" : "min-h-9 py-2",
          ist ? "bg-akzent-weich text-akzent-weich-text" : z === aktive && "bg-flaeche-2",
          z === aktive && "ring-1 ring-rand-stark ring-inset",
          klasse,
        )}
      >
        {inhalt}
        {ist && <Check className="mt-0.5 size-4 shrink-0" aria-hidden />}
      </div>
    );
  };

  const zeichne = (z: Zeile) => {
    switch (z.art) {
      case "neu":
        return zeile(
          z,
          <>
            <Camera className="size-4 shrink-0" aria-hidden />
            Neu hochladen oder fotografieren
          </>,
          "font-medium text-akzent",
        );
      case "leer":
        return zeile(z, <span className="min-w-0 flex-1">{leer}</span>, "font-medium");
      case "weitere":
        return zeile(
          z,
          <>
            <ChevronDown className="size-4 shrink-0" aria-hidden />
            Weitere Dokumente anzeigen{quelle ? "" : ` (${z.anzahl})`}
          </>,
          "font-medium text-akzent",
        );
      case "laden":
        return zeile(z, laedt ? "Wird geladen …" : "Weitere Dokumente laden", "font-medium text-akzent");
      case "fassungen":
        return zeile(
          z,
          <>
            <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", z.offen && "rotate-90")} aria-hidden />
            {fassungenText(z.anzahl)} {z.offen ? "ausblenden" : "anzeigen"}
          </>,
          "min-h-0! py-2 pl-9 text-xs text-gedaempft",
        );
      case "dokument":
        return zeile(z, <Eintrag d={z.eintrag} genau={genau} gewaehlt={z.eintrag.id === wert} />, z.eingerueckt ? "pl-9" : undefined);
    }
  };

  const nichts = gruppen.length === 0;
  return (
    <AuswahlFenster art={art} titel={titel} anker={anker} sucheRef={sucheRef} listeRef={liste} onTaste={taste} onSchliesse={onSchliesse} kennung="dokumentliste" mindestBreite={420} hoehe={520}>
      {mitSuche && (
        <div className={cn("relative shrink-0", art === "blatt" ? "px-4 pb-3" : "border-b border-rand p-2")}>
          <Search className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-gedaempft", art === "blatt" ? "left-7 -mt-1.5" : "left-5")} aria-hidden />
          <input
            ref={sucheRef}
            type="text"
            role="combobox"
            aria-label="Dokument suchen"
            aria-expanded
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={aktivId}
            placeholder="Titel, Kategorie oder Jahr suchen"
            autoComplete="off"
            enterKeyHint="done"
            value={suche}
            onChange={(e) => {
              // Die Suche ist keine Eingabe des Formulars.
              e.stopPropagation();
              const text = e.target.value;
              setSuche(text);
              setAktiv(text.trim() ? (baue(text)[0]?.zeilen[0]?.schluessel ?? "") : wert);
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
        aria-busy={laedt || undefined}
        aria-activedescendant={aktivId}
        tabIndex={mitSuche && art === "klappe" ? -1 : 0}
        className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none", art === "blatt" ? "px-3 pb-[max(1rem,env(safe-area-inset-bottom))]" : "p-1.5")}
      >
        {kopf.map(zeichne)}
        {gruppen.map((g) =>
          g.titel === null ? (
            g.zeilen.map(zeichne)
          ) : (
            <div key={g.schluessel} role="group" aria-label={g.titel} className="mt-1.5 border-t border-rand pt-1.5 first:mt-0 first:border-0 first:pt-0">
              <div role="presentation" className="px-3 py-1.5 text-xs font-semibold tracking-wide text-gedaempft uppercase">
                {g.titel}
              </div>
              {g.zeilen.map(zeichne)}
            </div>
          ),
        )}
        {nachladen && zeichne({ art: "laden", schluessel: "laden" })}
        {(nichts || stand?.fehler) && (
          <p role="status" className="px-3 py-4 text-sm text-gedaempft">
            {stand?.fehler ? "Die Dokumente ließen sich nicht laden. Bitte erneut versuchen." : laedt ? "Wird gesucht …" : gesucht ? "Nichts gefunden." : "Keine passenden Dokumente vorhanden."}
          </p>
        )}
      </div>
    </AuswahlFenster>
  );
}

/** An einer Abrechnung sagt die Rolle mehr als die Kategorie. */
const artText = (d: DokumentEintrag) => (istRolle(d.abrechnungsRolle) && d.abrechnungsRolle !== "SONSTIGES" ? ROLLE_BEZEICHNUNG[d.abrechnungsRolle] : (KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie));

/** Zwei Ebenen: Titel (höchstens zwei Zeilen), darunter klein Kategorie, Datum und Ort; Abzeichen für den Stand. */
function Eintrag({ d, genau, gewaehlt }: { d: DokumentEintrag; genau: OrtGenauigkeit; gewaehlt: boolean }) {
  const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
  const stand = standVon(d);
  return (
    <>
      <Icon className={cn("mt-0.5 size-4 shrink-0", !gewaehlt && "text-gedaempft")} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{d.titel}</span>
        <span className={cn("block text-xs", !gewaehlt && "text-gedaempft")}>{[artText(d), tag(d.datum), ortText(d, genau)].filter(Boolean).join(" · ")}</span>
        {stand.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {stand.map((s) => (
              <Abzeichen key={s.text} ton={s.ton}>
                {s.text}
              </Abzeichen>
            ))}
          </span>
        )}
      </span>
    </>
  );
}
