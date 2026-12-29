"use client";

// Bausteine des Mietvertragsformulars: Zustand über einen Kontext (Angaben, Setzen per Pfad, Hinweise je Feld),
// Felder mit Fehlern und Warnungen direkt am Feld.

import { AlertTriangle } from "lucide-react";
import { createContext, use, useEffect, useId, type ReactNode } from "react";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Textbereich } from "@/components/ui/textbereich";
import { cn } from "@/lib/cn";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { FELD_ANKER } from "@/lib/neuvermietung/weg";

export interface FeldMeldungen {
  fehler?: string;
  warnungen: string[];
}

export interface FormularKontext {
  a: Angaben;
  setze: (pfad: string, wert: unknown) => void;
  meldungen: (pfad: string) => FeldMeldungen;
  gesperrt: boolean;
  /** Konten der Einheit, des Wohnobjekts und der Vermieter mit IBAN zur Wahl für die Mietzahlung (Paket „eigentuemer“) */
  konten?: KontoVorschlag[];
  /** Paket „bedingungen“: Formular der Vertragsbedingungen an der Neuvermietung – ohne Parteien, Anschrift und Beträge aus dem Angebot */
  bedingungen?: boolean;
  /** Nur Vertragsbedingungen: wie das Angebot die Heizkosten führt (Wert für „wie im Angebot“) */
  heizungImAngebot?: "IN_BETRIEBSKOSTEN" | "GETRENNT";
  /** Vorschlag für sonstige Betriebskosten aus der letzten Abrechnung */
  sonstige?: { jahr: number; abrechnungId: string; text: string } | null;
  /** An der Einheit gepflegte Schlüssel (Pakete „schluessel“, „vertragrest“); leer = nichts gepflegt */
  schluesselDerEinheit?: Angaben["mietsache"]["schluessel"];
  /** Pfade, an denen der Mietvertrag von den Vertragsbedingungen der Neuvermietung abweicht */
  abweichend?: ReadonlySet<string>;
}

export interface KontoVorschlag {
  name: string;
  iban: string;
  inhaber: string;
  bank: string;
  /** Paket „nacharbeit3“: das Konto, das alle Schreiben an diese Mieter nennen (steht vorn) */
  gilt: boolean;
}

export const Kontext = createContext<FormularKontext | null>(null);

export function useFormular(): FormularKontext {
  const k = use(Kontext);
  if (!k) throw new Error("Mietvertragsformular: Kontext fehlt.");
  return k;
}

/** Bringt das Feld zum Pfad ins Bild und setzt den Fokus hinein; gibt es kein eigenes Feld, das nächste umfassende (Liste, Bereich). */
export function springeZuFeld(pfad: string): void {
  for (let teile = pfad.split("."); teile.length > 0; teile = teile.slice(0, -1)) {
    const name = teile.join(".");
    const ziel = document.querySelector<HTMLElement>(`[data-feld="${name}"]`) ?? document.querySelector<HTMLElement>(`[data-feld^="${name}."]`);
    if (!ziel) continue;
    ziel.scrollIntoView({ block: "center" });
    ziel.querySelector<HTMLElement>("input, select, textarea, button")?.focus({ preventScroll: true });
    return;
  }
}

/** Öffnet jemand das Formular mit `#feld-<pfad>` (Schrittleiste der Neuvermietung), steht das Feld gleich im Bild. */
export function useFeldAusAdresse(): void {
  useEffect(() => {
    const anker = decodeURIComponent(window.location.hash.slice(1));
    if (anker.startsWith(FELD_ANKER)) springeZuFeld(anker.slice(FELD_ANKER.length));
  }, []);
}

/** Wert an einem Pfad wie „miete.staffeln.0.ab“. */
export function lies(a: unknown, pfad: string): unknown {
  return pfad.split(".").reduce<unknown>((o, teil) => (o === null || o === undefined ? undefined : (o as Record<string, unknown>)[teil]), a);
}

/** Kopie mit gesetztem Wert an einem Pfad. */
export function mitWert<T>(a: T, pfad: string, wert: unknown): T {
  const kopie = structuredClone(a);
  const teile = pfad.split(".");
  let o = kopie as Record<string, unknown>;
  for (const teil of teile.slice(0, -1)) o = o[teil] as Record<string, unknown>;
  o[teile.at(-1)!] = wert;
  return kopie;
}

export function Meldungen({ m, id }: { m: FeldMeldungen; id?: string }) {
  if (!m.fehler && m.warnungen.length === 0) return null;
  return (
    <div id={id} className="flex flex-col gap-1">
      {m.fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {m.fehler}
        </p>
      )}
      {m.warnungen.map((w, i) => (
        <p key={i} className="flex items-start gap-1.5 rounded-md bg-warnung-weich px-2 py-1 text-xs text-warnung">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{w}</span>
        </p>
      ))}
    </div>
  );
}

/** Dezenter Hinweis am Feld: anders als in den Vertragsbedingungen der Neuvermietung. */
export function Abweichung({ pfad }: { pfad: string }) {
  const { abweichend } = useFormular();
  return abweichend?.has(pfad) ? <p className="text-xs text-gedaempft italic">weicht von den Vertragsbedingungen ab</p> : null;
}

interface FeldProps {
  pfad: string;
  beschriftung: string;
  typ?: "text" | "betrag" | "datum" | "textbereich" | "auswahl" | "email" | "tel" | "zahl";
  hinweis?: ReactNode;
  pflicht?: boolean;
  breit?: boolean;
  platzhalter?: string;
  optionen?: AuswahlOption[];
  leer?: string;
  zeilen?: number;
  className?: string;
}

/** Ein Eingabefeld, gebunden an einen Pfad der Angaben. */
export function Feld({ pfad, beschriftung, typ = "text", hinweis, pflicht, breit, platzhalter, optionen, leer, zeilen, className }: FeldProps) {
  const { a, setze, meldungen, gesperrt, bedingungen } = useFormular();
  const id = `${useId()}-${pfad}`;
  const wert = String(lies(a, pfad) ?? "");
  const m = meldungen(pfad);
  const hinweisId = hinweis ? `${id}-hinweis` : undefined;
  const meldungId = m.fehler || m.warnungen.length ? `${id}-meldung` : undefined;
  const gemeinsam = {
    id,
    disabled: gesperrt,
    "aria-invalid": m.fehler ? true : undefined,
    "aria-describedby": [hinweisId, meldungId].filter(Boolean).join(" ") || undefined,
  };
  let eingabe: ReactNode;
  if (typ === "textbereich") {
    eingabe = <Textbereich {...gemeinsam} rows={zeilen ?? 3} value={wert} placeholder={platzhalter} onChange={(e) => setze(pfad, e.target.value)} />;
  } else if (typ === "auswahl") {
    eingabe = <Auswahl {...gemeinsam} optionen={optionen ?? []} leer={leer} value={wert} onChange={(e) => setze(pfad, e.target.value)} />;
  } else {
    eingabe = (
      <Eingabefeld
        {...gemeinsam}
        type={typ === "datum" ? "date" : typ === "email" ? "email" : typ === "tel" ? "tel" : "text"}
        inputMode={typ === "betrag" || typ === "zahl" ? "decimal" : undefined}
        autoComplete="off"
        placeholder={platzhalter ?? (typ === "betrag" ? "0,00" : undefined)}
        value={wert}
        onChange={(e) => setze(pfad, e.target.value)}
      />
    );
  }
  return (
    <div data-feld={pfad} className={cn("flex min-w-0 flex-col gap-1.5", breit && "sm:col-span-2", className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {beschriftung}
        {/* In den Vertragsbedingungen darf alles offen bleiben. */}
        {pflicht && !bedingungen && (
          <span className="ml-0.5 text-fehler" aria-hidden>
            *
          </span>
        )}
      </label>
      {eingabe}
      {hinweis && (
        <p id={hinweisId} className="text-xs text-gedaempft">
          {hinweis}
        </p>
      )}
      <Abweichung pfad={pfad} />
      <Meldungen m={m} id={meldungId} />
    </div>
  );
}

/** Ankreuzfeld für einen Schalter (true/false). */
export function Haken({ pfad, beschriftung, hinweis, breit, deaktiviert }: { pfad: string; beschriftung: string; hinweis?: ReactNode; breit?: boolean; deaktiviert?: boolean }) {
  const { a, setze, meldungen, gesperrt } = useFormular();
  const m = meldungen(pfad);
  return (
    <div data-feld={pfad} className={cn("flex flex-col gap-1", breit && "sm:col-span-2")}>
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={lies(a, pfad) === true}
          disabled={gesperrt || deaktiviert}
          onChange={(e) => setze(pfad, e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-akzent"
        />
        <span>
          <span className="font-medium">{beschriftung}</span>
          {hinweis && <span className="mt-0.5 block text-xs text-gedaempft">{hinweis}</span>}
        </span>
      </label>
      <Abweichung pfad={pfad} />
      <Meldungen m={m} />
    </div>
  );
}

/** Auswahl als Optionsfelder (für wenige, wichtige Wahlmöglichkeiten). */
export function Wahl({
  pfad,
  beschriftung,
  optionen,
  breit = true,
}: {
  pfad: string;
  beschriftung: string;
  optionen: (AuswahlOption & { hinweis?: string; deaktiviert?: boolean })[];
  breit?: boolean;
}) {
  const { a, setze, meldungen, gesperrt } = useFormular();
  const name = useId();
  const wert = lies(a, pfad);
  const m = meldungen(pfad);
  return (
    <fieldset data-feld={pfad} className={cn("flex min-w-0 flex-col gap-1.5", breit && "sm:col-span-2")}>
      <legend className="mb-1.5 text-sm font-medium text-text">{beschriftung}</legend>
      <div className="flex flex-col gap-2">
        {optionen.map((o) => (
          <label key={o.wert} className={cn("flex items-start gap-2.5 text-sm", o.deaktiviert && "opacity-60")}>
            <input
              type="radio"
              name={name}
              value={o.wert}
              checked={wert === o.wert}
              disabled={gesperrt || o.deaktiviert}
              onChange={() => setze(pfad, o.wert)}
              className="mt-0.5 size-4 shrink-0 accent-akzent"
            />
            <span>
              <span className="font-medium">{o.text}</span>
              {o.hinweis && <span className="mt-0.5 block text-xs text-gedaempft">{o.hinweis}</span>}
            </span>
          </label>
        ))}
      </div>
      <Abweichung pfad={pfad} />
      <Meldungen m={m} />
    </fieldset>
  );
}

/** Karte eines Formularabschnitts mit Feldern in zwei Spalten (am Handy eine). */
export function Abschnitt({ id, titel, beschreibung, children }: { id: string; titel: string; beschreibung?: ReactNode; children: ReactNode }) {
  const { bedingungen } = useFormular();
  return (
    <Karte id={id} className="scroll-mt-6">
      {/* Die Nummern folgen dem Mietvertrag; ohne dessen erste Abschnitte sagen sie nichts. */}
      <KarteKopf titel={bedingungen ? titel.replace(/^\d+\. /, "") : titel} beschreibung={beschreibung} />
      <KarteInhalt className="grid gap-4 sm:grid-cols-2">{children}</KarteInhalt>
    </Karte>
  );
}

/** Unterüberschrift innerhalb eines Abschnitts (über die ganze Breite). */
export function Zwischentitel({ children }: { children: ReactNode }) {
  return <h3 className="border-t border-rand pt-4 text-sm font-semibold first:border-t-0 first:pt-0 sm:col-span-2">{children}</h3>;
}
