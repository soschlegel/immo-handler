"use client";

// Gemeinsames der Formularseiten „Mieterhöhung prüfen“ und „Indexanpassung prüfen“: Datum des Schreibens mit angenommenem Zugang
// (Vorgabe drei Tage später, bis man ihn selbst ändert), Absenden mit Feldfehlern, Fußleiste.

import { useState, useTransition } from "react";
import type { SeitenErgebnis } from "@/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen";
import type { useFormularSeite } from "@/components/formular/formular-seite";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { datumZuEingabe, leseDatum, plusTage } from "@/lib/datum";
import { ZUGANG_TAGE } from "@/lib/mieterhoehung/arten";

export interface Fehler {
  meldung: string;
  felder: Record<string, string>;
}

export function useDatumUndZugang(heute: string) {
  const [datum, setDatum] = useState(heute);
  const [eigenerZugang, setEigenerZugang] = useState<string | null>(null);
  const d = leseDatum(datum);
  const zugang = eigenerZugang ?? (d ? datumZuEingabe(plusTage(d, ZUGANG_TAGE)) : "");
  return { datum, setDatum, zugang, setZugang: setEigenerZugang, zugangTag: leseDatum(zugang) };
}

export function useAbsenden(seite: ReturnType<typeof useFormularSeite>) {
  const [fehler, setFehler] = useState<Fehler | null>(null);
  const [laeuft, starte] = useTransition();
  const sende = (aktion: () => Promise<SeitenErgebnis>, rueckmeldung: string) =>
    starte(async () => {
      const r = await aktion();
      if (!r.ok) {
        setFehler({ meldung: r.meldung || "Bitte die Angaben prüfen.", felder: r.feldFehler });
        return;
      }
      zeigeRueckmeldung(r.hinweise.length > 0 ? `${rueckmeldung}. ${r.hinweise.join(" ")}` : rueckmeldung);
      seite.fertig();
    });
  return { fehler, laeuft, sende };
}

export function DatumFelder({ d, fehler }: { d: ReturnType<typeof useDatumUndZugang>; fehler: Fehler | null }) {
  return (
    <>
      <Formularfeld id="me-datum" beschriftung="Datum des Schreibens" pflicht fehler={fehler?.felder.datum}>
        <Eingabefeld id="me-datum" type="date" value={d.datum} onChange={(e) => d.setDatum(e.target.value)} />
      </Formularfeld>
      <Formularfeld
        id="me-zugang"
        beschriftung="Zugang beim Mieter (Annahme)"
        pflicht
        fehler={fehler?.felder.zugang}
        hinweis={`Vorgabe: ${ZUGANG_TAGE} Tage nach dem Datum. Die Fristen richten sich nach dem tatsächlichen Zugang.`}
      >
        <Eingabefeld id="me-zugang" type="date" value={d.zugang} onChange={(e) => d.setZugang(e.target.value)} />
      </Formularfeld>
    </>
  );
}

export function FormularFuss({ abbrechen, laeuft, gesperrt, text }: { abbrechen: () => void; laeuft: boolean; gesperrt?: boolean; text: string }) {
  return (
    <div className="formular-knoepfe flex justify-end gap-2">
      <Button variante="sekundaer" onClick={abbrechen}>
        Abbrechen
      </Button>
      <Button type="submit" disabled={laeuft || gesperrt}>
        {laeuft ? "Bitte warten …" : text}
      </Button>
    </div>
  );
}
