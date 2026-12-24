"use client";

// Dialog „Eigentümer bearbeiten“ an Wohnobjekt bzw. Einheit (Paket „eigentuemer“): alle Anteile des Ortes zusammen,
// laufende Summe, Speichern nur bei genau 100 % (oder leer). Rechnet mit denselben reinen Funktionen wie der Dienst.

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { setzeEigentumsanteileAktion } from "@/app/(app)/eigentuemer/aktionen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { formularName } from "@/lib/formular/adresse";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { formatiereAnteil, GANZ, leseProzent } from "@/lib/eigentum";

interface Zeile {
  eigentuemerId: string;
  anteil: string;
}

export interface AnteileDialogProps {
  ort: { wohnobjektId: string } | { wohnungId: string };
  stand: string;
  start: Zeile[];
  eigentuemer: { id: string; name: string }[];
  /** an der Einheit mit eigenen Anteilen: Knopf „auf Objekt zurücksetzen“ */
  zuruecksetzen?: boolean;
  knopf?: string;
}

/** Vorschlag für eine neue Zeile: der Rest bis 100 %. */
function rest(zeilen: Zeile[]): string {
  const summe = zeilen.reduce((s, z) => s + (leseProzent(z.anteil) ?? 0), 0);
  return summe < GANZ ? formatiereAnteil(GANZ - summe).replace(/\s%$/, "") : "";
}

export function AnteileDialog({ ort, stand, start, eigentuemer, zuruecksetzen, knopf = "Bearbeiten" }: AnteileDialogProps) {
  const router = useRouter();
  const [zeilen, setZeilen] = useState<Zeile[]>(start);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const id = useId();
  // Beliebig viele Zeilen: Detailfeld (Stufe „mittel“).
  const fenster = useFormularFenster(formularName("anteile", "wohnungId" in ort ? ort.wohnungId : ort.wohnobjektId), () => {
    setZeilen(start);
    setFehler(null);
  });

  const gelesen = zeilen.map((z) => leseProzent(z.anteil));
  const summe = gelesen.reduce<number>((s, bp) => s + (bp ?? 0), 0);
  const ungueltig = gelesen.some((bp) => bp === null);
  const fehlt = zeilen.some((z) => !z.eigentuemerId);
  const doppelt = new Set(zeilen.map((z) => z.eigentuemerId)).size !== zeilen.length;
  const ok = zeilen.length === 0 || (summe === GANZ && !ungueltig && !fehlt && !doppelt);

  function speichere(liste: Zeile[]) {
    setFehler(null);
    starte(async () => {
      const e = await setzeEigentumsanteileAktion({ ...ort, stand, anteile: liste });
      if (e.status === "fehler") {
        setFehler(e.meldung);
        return;
      }
      fenster.fertig();
      router.refresh();
    });
  }

  const aendere = (i: number, teil: Partial<Zeile>) => setZeilen(zeilen.map((z, j) => (j === i ? { ...z, ...teil } : z)));

  return (
    <>
      <Button
        variante="sekundaer"
        groesse="klein"
        {...fenster.knopf}
      >
        <Pencil aria-hidden />
        {knopf}
      </Button>
      <FormularFenster
        fenster={fenster}
        titel="Eigentümer und Anteile"
        beschreibung="Alle Anteile dieses Ortes zusammen; sie müssen genau 100 % ergeben (z. B. 33,33 + 33,33 + 33,34)."
        aktionen={
          <>
            <Button variante="geist" onClick={fenster.schliessen} disabled={laeuft}>
              Abbrechen
            </Button>
            <Button onClick={() => speichere(zeilen)} disabled={laeuft || !ok}>
              Speichern
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 pb-5">
          {eigentuemer.length === 0 && <Meldung ton="hinweis">Bitte zuerst unter „Eigentümer“ einen Eigentümer anlegen.</Meldung>}
          {zeilen.map((z, i) => (
            <div key={i} className="grid grid-cols-[1fr_6.5rem_auto] items-end gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={`${id}-e${i}`} className="text-sm font-medium">
                  Eigentümer {i + 1}
                </label>
                <Auswahl
                  id={`${id}-e${i}`}
                  value={z.eigentuemerId}
                  leer="Bitte wählen"
                  optionen={eigentuemer.map((e) => ({ wert: e.id, text: e.name }))}
                  onChange={(ev) => aendere(i, { eigentuemerId: ev.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-a${i}`} className="text-sm font-medium">
                  Anteil in %
                </label>
                <Eingabefeld
                  id={`${id}-a${i}`}
                  inputMode="decimal"
                  value={z.anteil}
                  aria-invalid={gelesen[i] === null}
                  onChange={(ev) => aendere(i, { anteil: ev.target.value })}
                />
              </div>
              <Button
                variante="geist"
                groesse="icon"
                aria-label={`Eigentümer ${i + 1} entfernen`}
                title="Entfernen"
                onClick={() => setZeilen(zeilen.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <div>
            <Button
              variante="sekundaer"
              groesse="klein"
              disabled={eigentuemer.length === 0}
              onClick={() => setZeilen([...zeilen, { eigentuemerId: "", anteil: zeilen.length === 0 ? "100" : rest(zeilen) }])}
            >
              <Plus aria-hidden />
              Eigentümer hinzufügen
            </Button>
          </div>
          <p role="status" className={summe === GANZ || zeilen.length === 0 ? "text-sm text-gedaempft" : "text-sm font-medium text-warnung"}>
            {zeilen.length === 0
              ? "Ohne Eigentümer: Es gelten die Angaben des Betreibers bzw. die des Wohnobjekts."
              : `Summe: ${formatiereAnteil(summe)}${summe === GANZ ? "" : " – nötig sind genau 100 %"}`}
            {ungueltig && " · Anteile größer 0 und höchstens 100 mit höchstens zwei Nachkommastellen."}
            {doppelt && " · Jeder Eigentümer nur einmal."}
          </p>
          {fehler && <Meldung ton="fehler">{fehler}</Meldung>}
          {zuruecksetzen && (
            <div className="border-t border-rand pt-3">
              <Button variante="geist" groesse="klein" disabled={laeuft} onClick={() => speichere([])}>
                Auf Objekt zurücksetzen
              </Button>
              <p className="mt-1 text-xs text-gedaempft">Entfernt die eigenen Anteile der Einheit; dann gelten die des Wohnobjekts.</p>
            </div>
          )}
        </div>
      </FormularFenster>
    </>
  );
}
