"use client";

// Rückfrage beim Ändern der Mietzeit (Paket „kaution2“): erscheint, sobald Beginn oder Ende im Formular die Mietzeit einer
// versendeten oder erledigten Nebenkostenabrechnung ändern (Regel 8 in src/lib/buchung-sperre.ts, dieselbe Funktion wie im
// Dienst). Für „Mietverhältnis bearbeiten“ und „Beenden“ (dort fehlt das Feld „beginn“, es gilt der gespeicherte).

import { mietzeitRueckfrage } from "@/lib/buchung-sperre";
import { leseDatum } from "@/lib/datum";
import { useFeldWert } from "./feld-wert";

/** Einfache Werte für die Client-Komponente (Tage als JJJJ-MM-TT). */
export interface MietzeitFrageDaten {
  beginn: string;
  ende: string;
  abrechnungen: { jahr: number; status: string; zeitraumVon: string; zeitraumBis: string; versandMietzeitVon: string; versandMietzeitBis: string; vorauszahlungGrundlage: string | null }[];
}

/** `offenErlaubt` (Paket „kuendigung“): Ein leeres Feld „ende“ heißt „kein Ende mehr“, nicht „noch nicht ausgefüllt“. */
export function MietzeitFrage({ daten, mitBeginn, offenErlaubt = mitBeginn }: { daten: MietzeitFrageDaten; mitBeginn: boolean; offenErlaubt?: boolean }) {
  const [ref, endeText] = useFeldWert<HTMLDivElement>("ende");
  const [beginnRef, beginnFeld] = useFeldWert<HTMLSpanElement>("beginn");
  const beginn = leseDatum(mitBeginn ? beginnFeld : daten.beginn);
  const altBeginn = leseDatum(daten.beginn);
  const ende = endeText ? leseDatum(endeText) : null;
  const unvollstaendig = !beginn || !altBeginn || (endeText !== "" && !ende) || (!offenErlaubt && !ende);
  const frage = unvollstaendig
    ? null
    : mietzeitRueckfrage(
        daten.abrechnungen.map((a) => ({
          ...a,
          zeitraumVon: leseDatum(a.zeitraumVon)!,
          zeitraumBis: leseDatum(a.zeitraumBis)!,
          versandMietzeitVon: leseDatum(a.versandMietzeitVon),
          versandMietzeitBis: leseDatum(a.versandMietzeitBis),
        })),
        { beginn: altBeginn, ende: daten.ende ? leseDatum(daten.ende) : null },
        { beginn, ende },
      );
  return (
    <div ref={ref} className={frage ? undefined : "hidden"}>
      <span ref={beginnRef} hidden />
      {frage && (
        <div className="flex flex-col gap-2 rounded-lg border border-warnung/40 bg-warnung-weich px-3.5 py-3 text-sm" data-mietzeit-rueckfrage>
          <p className="text-warnung">{frage}</p>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="mietzeitBestaetigt" value="ja" className="mt-0.5 size-4 shrink-0 accent-akzent" />
            <span className="font-medium">Mietzeit trotzdem ändern</span>
          </label>
        </div>
      )}
    </div>
  );
}
