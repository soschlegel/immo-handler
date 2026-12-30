"use client";

// Formularseite „Staffeln erfassen“ (§ 557a BGB, Paket „mieterhoehung“): mehrere vereinbarte Staffeln auf einmal; Warnungen beim
// Tippen (src/lib/mieterhoehung/staffel.ts), gespeichert als künftige Mietstufen.

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { legeStaffelnAnAktion } from "@/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { euroText, leseEuro } from "@/lib/geld";
import { MAX_STAFFELN, pruefeStaffeln } from "@/lib/mieterhoehung/staffel";
import { grundText } from "@/lib/mietkonto/stufen";
import { FormularFuss, useAbsenden } from "./schreiben-seite";
import { laufzeitAus, stufenAus, type ErhoehungsWerte } from "./werte";

export function StaffelFormular({ kopf, werte }: { kopf: FormularSeiteKopf; werte: ErhoehungsWerte }) {
  const seite = useFormularSeite(kopf.zurueck);
  const { fehler, laeuft, sende } = useAbsenden(seite);
  const [zeilen, setZeilen] = useState([{ gueltigAb: "", kaltmiete: "" }]);
  const setze = (i: number, teil: Partial<(typeof zeilen)[number]>) => setZeilen((alle) => alle.map((z, j) => (j === i ? { ...z, ...teil } : z)));

  const stufen = stufenAus(werte);
  // Gleiche Zeilen wie der Dienst: ganz leere zählen nicht. `nummern` führt die Meldungen zur Zeile zurück.
  const nummern = zeilen.flatMap((z, i) => (z.gueltigAb || z.kaltmiete.trim() ? [i] : []));
  const gefuellt = nummern.map((i) => zeilen[i]);
  const p = pruefeStaffeln(laufzeitAus(werte), stufen, gefuellt.map((z) => ({ gueltigAb: leseDatum(z.gueltigAb), kaltmieteCent: leseEuro(z.kaltmiete) })));
  // Unvollständige Zeilen meldet erst das Absenden; Unsinn in vollständigen sofort.
  const feld = (i: number, name: "gueltigAb" | "kaltmiete") => {
    const nr = nummern.indexOf(i);
    if (nr < 0) return undefined;
    const schluessel = `staffeln.${nr}.${name}`;
    return (zeilen[i][name] ? p.fehler[schluessel] : undefined) ?? fehler?.felder[schluessel];
  };

  return (
    <FormularSeitenRahmen {...kopf} breit beschreibung="Vereinbarte Staffeln aus dem Mietvertrag (§ 557a BGB). Jede wird eine künftige Mietstufe; das Mietkonto fordert die neue Miete ab ihrem Datum. Ein Schreiben ist nicht nötig. Hinweise ohne Rechtsberatung.">
      <form
        method="post"
        aria-label={kopf.titel}
        className="flex flex-col gap-6 text-sm"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          sende(() => legeStaffelnAnAktion(werte.mietverhaeltnisId, gefuellt), gefuellt.length === 1 ? "Staffel eingetragen" : "Staffeln eingetragen");
        }}
      >
        {fehler && <Meldung>{fehler.meldung}</Meldung>}
        <div className="formular-ergebnis">
          <div className="ergebnis-spalte">
            <FormularAbschnitt titel="Bisher eingetragen">
              <ul className="flex flex-col gap-1 tabular-nums">
                {stufen.map((s) => (
                  <li key={s.gueltigAb.getTime()}>
                    ab {formatiereDatum(s.gueltigAb)}: {euroText(s.kaltmieteCent)} <span className="text-gedaempft">({s.gueltigAb.getTime() === laufzeitAus(werte).beginn.getTime() ? "Mietbeginn" : grundText(s.grund)})</span>
                  </li>
                ))}
              </ul>
            </FormularAbschnitt>
          </div>
          <FormularAbschnitt titel="Neue Staffeln" beschreibung="Die Vorauszahlung bleibt je Staffel, wie sie dann gilt.">
            {zeilen.map((z, i) => (
              <fieldset key={i} className="flex items-start gap-2" data-staffel={i + 1}>
                <legend className="sr-only">Staffel {i + 1}</legend>
                <div className="@container min-w-0 flex-1">
                  <div className="felder-raster">
                    <Formularfeld id={`st-${i}-ab`} beschriftung={`Staffel ${i + 1}: gilt ab`} fehler={feld(i, "gueltigAb")}>
                      <Eingabefeld id={`st-${i}-ab`} type="date" value={z.gueltigAb} onChange={(e) => setze(i, { gueltigAb: e.target.value })} />
                    </Formularfeld>
                    <Formularfeld id={`st-${i}-kalt`} beschriftung="Neue Kaltmiete im Monat" fehler={feld(i, "kaltmiete")}>
                      <Eingabefeld id={`st-${i}-kalt`} inputMode="decimal" value={z.kaltmiete} onChange={(e) => setze(i, { kaltmiete: e.target.value })} />
                    </Formularfeld>
                  </div>
                </div>
                <div className="pt-6">
                  <Button variante="geist" groesse="icon" aria-label={`Staffel ${i + 1} entfernen`} disabled={zeilen.length === 1} onClick={() => setZeilen((alle) => alle.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </fieldset>
            ))}
            <Button variante="geist" groesse="klein" className="self-start" disabled={zeilen.length >= MAX_STAFFELN} onClick={() => setZeilen((alle) => [...alle, { gueltigAb: "", kaltmiete: "" }])}>
              <Plus aria-hidden />
              Weitere Staffel
            </Button>
            {p.warnungen.length > 0 && (
              <Meldung ton="hinweis">
                {p.warnungen.map((w) => (
                  <span key={w} className="block">
                    {w}
                  </span>
                ))}
                <span className="block font-normal">Speichern geht trotzdem; bitte mit dem Mietvertrag vergleichen.</span>
              </Meldung>
            )}
          </FormularAbschnitt>
        </div>
        <FormularFuss abbrechen={seite.abbrechen} laeuft={laeuft} gesperrt={gefuellt.length === 0} text="Staffeln eintragen" />
      </form>
    </FormularSeitenRahmen>
  );
}
