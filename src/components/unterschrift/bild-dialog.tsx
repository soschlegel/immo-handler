"use client";

// Unterschriftsbild hinterlegen oder ersetzen (Paket „unterschrift“): Bild wählen, Vorschau vom Server ansehen (so wird es gespeichert),
// speichern. Das Entfernen des Hintergrunds lässt sich abschalten; dann bleibt das Bild, wie es ist.

import { useId, useRef, useState, useTransition } from "react";
import { hinterlegeUnterschriftAktion, zeigeUnterschriftAktion } from "@/app/(app)/eigentuemer/unterschrift-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";
import { MAX_FOTOS_EINGABE } from "@/lib/fotos-dokument";
import { UnterschriftAnzeige } from "./anzeige";

type Vorschau = { bild: string; breite: number; hoehe: number; gezeigt: string };

function BildWahl({ eigentuemerId, fehler }: { eigentuemerId: string; fehler?: string }) {
  const id = useId();
  const datei = useRef<File | null>(null);
  const [ohneHintergrund, setOhneHintergrund] = useState(true);
  const [vorschau, setVorschau] = useState<Vorschau | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  /** Nummer der letzten Anfrage: Eine überholte Antwort zählt nicht mehr. */
  const nr = useRef(0);

  const zeige = (ohne: boolean) => {
    const f = datei.current;
    const meine = ++nr.current;
    setVorschau(null);
    setMeldung(null);
    if (!f) return;
    // Mehr nimmt der Server nicht an; ohne diese Prüfung bräche die Anfrage ohne verständliche Meldung ab.
    if (f.size > MAX_FOTOS_EINGABE) return setMeldung("Das Bild ist größer als 25 MB.");
    starte(async () => {
      const daten = new FormData();
      daten.set("eigentuemerId", eigentuemerId);
      daten.set("datei", f);
      daten.set("ohneHintergrund", ohne ? "ja" : "nein");
      const r = await zeigeUnterschriftAktion(daten);
      if (meine !== nr.current) return;
      if (r.ok) setVorschau(r.vorschau);
      else setMeldung(r.meldung);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Formularfeld
        id={id}
        beschriftung="Bild der Unterschrift"
        pflicht
        fehler={meldung ?? (vorschau ? null : fehler)}
        hinweis="PNG oder JPEG bis 25 MB (die App verkleinert das Bild): mit dunklem Stift auf weißes Papier unterschreiben, gerade von oben fotografieren. Ort und Gerät der Aufnahme werden nicht gespeichert."
      >
        <input
          name="datei"
          type="file"
          accept="image/png,image/jpeg"
          className={cn(FELD_KLASSEN, "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text")}
          onChange={(e) => {
            datei.current = e.target.files?.[0] ?? null;
            zeige(ohneHintergrund);
          }}
        />
      </Formularfeld>
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="ohneHintergrund"
          value="ja"
          className="mt-0.5 size-4 shrink-0 accent-akzent"
          checked={ohneHintergrund}
          onChange={(e) => {
            setOhneHintergrund(e.target.checked);
            zeige(e.target.checked);
          }}
        />
        <span>
          <span className="font-medium">Hintergrund entfernen</span>
          <span className="mt-0.5 block text-xs text-gedaempft">Macht das helle Papier durchsichtig und schneidet den leeren Rand ab.</span>
        </span>
      </label>
      <input type="hidden" name="gezeigt" value={vorschau?.gezeigt ?? ""} />
      <div aria-live="polite" className="text-sm">
        {laeuft && <p className="text-gedaempft">Vorschau wird erstellt …</p>}
        {vorschau && !laeuft && (
          <div className="flex flex-col gap-2" data-testid="unterschrift-vorschau">
            <p className="font-medium">So wird das Bild gespeichert</p>
            <UnterschriftAnzeige bild={vorschau.bild} alt="Vorschau der Unterschrift" />
          </div>
        )}
      </div>
    </div>
  );
}

export function UnterschriftBildDialog({ eigentuemerId, version }: { eigentuemerId: string; /** 0 = noch keins hinterlegt */ version: number }) {
  const neu = version === 0;
  return (
    <FormularDialog
      adresse="unterschriftsbild"
      mindestens="mittel"
      knopf={neu ? "Hinterlegen" : "Ersetzen"}
      icon={neu ? "plus" : "stift"}
      titel={neu ? "Unterschriftsbild hinterlegen" : "Unterschriftsbild ersetzen"}
      beschreibung="Gespeichert wird genau das Bild aus der Vorschau."
      aktion={hinterlegeUnterschriftAktion}
      felder={[]}
      versteckt={{ eigentuemerId, baseVersion: String(version) }}
      zusatz={(fehler) => <BildWahl eigentuemerId={eigentuemerId} fehler={fehler.datei} />}
    />
  );
}
