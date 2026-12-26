"use client";

// Rechenweg „Nebenkosten aus der letzten Abrechnung“ (Paket „neuvermietung“): je Posten seine Gruppe zum Umschieben, je Gruppe die Rechnung und
// – mit `felder` – die Beträge fürs Angebot. Gerechnet wird im Browser mit derselben Funktion wie im Test.

import { useId, useState } from "react";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { centZuEingabe, euroText, leseEuro } from "@/lib/geld";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import { ermittleNebenkosten, GRUPPE_TEXT, GRUPPEN, OHNE_TEXT, type ErmittlungsEingabe, type Gruppe, type Wahl } from "@/lib/neuvermietung/nebenkosten-ermittlung";

const FELD: Record<Gruppe, string> = { KALT: "kalteNebenkosten", HEIZUNG: "heizkosten", STROM: "haushaltsstrom" };

export interface BisherigeWerte {
  kaltmieteCent: number | null;
  KALT: number | null;
  HEIZUNG: number | null;
  STROM: number | null;
}

export function ErmittlungAnsicht({ eingabe, bisher, felder, fehler = {} }: { eingabe: ErmittlungsEingabe; bisher: BisherigeWerte; /** Beträge zum Übernehmen zeigen */ felder: boolean; fehler?: Record<string, string> }) {
  const basis = useId();
  const [wahl, setWahl] = useState<Record<string, Wahl>>({});
  const [eigene, setEigene] = useState<Partial<Record<Gruppe, string>>>({});
  const e = ermittleNebenkosten(eingabe, wahl);
  const monate = e.volleMonate ? `${e.monate} Monate` : `${e.monate.toFixed(2).replace(".", ",")} Monate`;
  // Leere Gruppen behalten den bisherigen Wert: Nichts wird still gelöscht.
  const wert = (g: Gruppe) => eigene[g] ?? centZuEingabe(e.gruppen[g].vorschlagCent ?? bisher[g]);
  const cent = (g: Gruppe) => leseEuro(wert(g));
  const kalt = cent("KALT");
  const summe = GRUPPEN.reduce((s, g) => s + (cent(g) ?? 0), 0);
  return (
    <>
      <FormularAbschnitt titel="Posten der Abrechnung">
        <p className="lesebreite text-sm text-gedaempft">Kosten der Einheit im ganzen Abrechnungszeitraum. Stimmt eine Zuordnung nicht, schieben Sie den Posten in eine andere Gruppe.</p>
        <ul className="divide-y divide-rand rounded-lg border border-rand" data-testid="ermittlung-posten">
          {e.zeilen.map((z) => (
            <li key={z.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
              <span className="min-w-0 flex-1 basis-48">
                <span className="block font-medium break-words">{z.bezeichnung}</span>
                <span className="block text-xs text-gedaempft">
                  {[
                    kostenartText(z.kostenart) || "ohne Kostenart",
                    z.entfaellt && z.verschoben ? "von Ihnen angesetzt" : z.verschoben ? "von Ihnen verschoben" : !z.sicher && !z.entfaellt && "nur nach der Bezeichnung zugeordnet, bitte prüfen",
                    z.nachTagen && "nach Tagen hochgerechnet",
                    z.vermerk,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {z.entfaellt && (
                  <span className="lesebreite block text-xs text-warnung">
                    {z.entfaellt}
                    {z.gruppe === "OHNE" ? "; nicht im Vorschlag. Ist es nur Betriebsstrom o. Ä., wählen Sie eine Gruppe." : ". Setzen Sie nur an, was umlagefähig bleibt, z. B. Betriebsstrom."}
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">{euroText(z.einheitCent)}</span>
              <span className="w-full sm:w-56">
                <Auswahl aria-label={`Gruppe für ${z.bezeichnung}`} value={z.gruppe} onChange={(x) => setWahl((alt) => ({ ...alt, [z.id]: x.target.value as Wahl }))} optionen={[...(z.entfaellt ? [{ wert: "OHNE", text: OHNE_TEXT }] : []), ...GRUPPEN.map((g) => ({ wert: g, text: GRUPPE_TEXT[g] }))]} />
              </span>
            </li>
          ))}
        </ul>
        {e.ohneCent > 0 && <p className="text-sm text-gedaempft">Nicht angesetzt: {euroText(e.ohneCent)}, heute nicht mehr umlagefähig.</p>}
        {e.nichtUmlagefaehigCent > 0 && <p className="text-sm text-gedaempft">Nicht umlagefähige Kosten von {euroText(e.nichtUmlagefaehigCent)} bleiben außen vor.</p>}
      </FormularAbschnitt>
      <FormularAbschnitt titel="So gerechnet">
        <dl className="flex flex-col gap-3 text-sm" data-testid="ermittlung-rechnung">
          {GRUPPEN.map((g) => {
            const r = e.gruppen[g];
            if (r.zeitraumCent === 0 && g !== "KALT") return null;
            return (
              <div key={g}>
                <dt className="font-medium">{GRUPPE_TEXT[g]}</dt>
                <dd className="text-gedaempft tabular-nums">
                  {euroText(r.zeitraumCent)}
                  {r.co2Cent > 0 && ` − CO2-Anteil des Vermieters ${euroText(r.co2Cent)} = ${euroText(r.nettoCent)}`}
                  {r.vorschlagCent !== null && ` ÷ ${monate} = ${euroText(r.monatCent)}, aufgerundet ${euroText(r.vorschlagCent)}`}
                </dd>
              </div>
            );
          })}
        </dl>
        {e.co2OhneHeizung && <p className="text-sm text-gedaempft">Die Abrechnung nennt einen CO2-Anteil des Vermieters. Ohne Posten unter „Heizung und Warmwasser“ ist er nicht abgezogen.</p>}
      </FormularAbschnitt>
      {felder && (
        <FormularAbschnitt titel="Fürs Angebot übernehmen">
          <div className="felder-raster">
            {GRUPPEN.map((g) => (
              <Formularfeld key={g} id={`${basis}-${g}`} beschriftung={`${GRUPPE_TEXT[g]} (€ im Monat)`} fehler={fehler[FELD[g]]} hinweis={`Im Angebot bisher: ${bisher[g] === null ? "nichts" : euroText(bisher[g])}`}>
                <Eingabefeld name={FELD[g]} inputMode="decimal" value={wert(g)} onChange={(x) => setEigene((alt) => ({ ...alt, [g]: x.target.value }))} />
              </Formularfeld>
            ))}
          </div>
          <p className="text-sm tabular-nums" data-testid="ermittlung-summe">
            {bisher.kaltmieteCent === null
              ? `Vorauszahlung ${euroText(summe)}. Für Bruttokaltmiete und Gesamtmiete fehlt im Angebot die Kaltmiete.`
              : `Bruttokaltmiete ${euroText(bisher.kaltmieteCent)} + ${euroText(kalt ?? 0)} = ${euroText(bisher.kaltmieteCent + (kalt ?? 0))}. Vorauszahlung ${euroText(summe)}, Gesamtmiete ${euroText(bisher.kaltmieteCent + summe)}.`}
          </p>
        </FormularAbschnitt>
      )}
    </>
  );
}
