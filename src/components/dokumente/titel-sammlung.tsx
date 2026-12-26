"use client";

// Lesbare Titel für mehrere Dokumente auf einmal (Paket „objektseite“): Die Vorschläge stehen untereinander neben dem
// bisherigen Titel, jeder lässt sich ändern. Übernommen wird nur, was jemand anhakt; nichts ist vorausgewählt.

import { useEffect, useState } from "react";
import { uebernimmTitelAktion } from "@/app/(app)/dokumente/listen-aktion";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { meldeAenderung } from "@/components/formular/melde-aenderung";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import type { ListenDokument } from "@/lib/dokumente/listen-dokument";
import { sammelTitelText, TITEL_JE_DIALOG } from "@/lib/dokumente/titel-sammlung";

export function TitelSammlung({ anzahl, dokumente, laden }: { anzahl: number; /** null: noch nicht nachgeladen */ dokumente: ListenDokument[] | null; laden: () => void }) {
  if (anzahl === 0) return null;
  return (
    <FormularDialog
      adresse="titel-vorschlaege"
      mindestens="mittel"
      knopf={sammelTitelText(anzahl)}
      knopfVariante="geist"
      titel="Titel vorschlagen"
      beschreibung="Diese Titel sehen nach Dateinamen aus. Übernommen wird nur, was Sie anhaken; vorher lässt sich jeder Vorschlag ändern. Die Dateien bleiben, wie sie sind."
      aktion={uebernimmTitelAktion}
      felder={[]}
      absenden="Übernehmen"
      zusatz={() => <Vorschlaege dokumente={dokumente} laden={laden} />}
    />
  );
}

function Vorschlaege({ dokumente, laden }: { dokumente: ListenDokument[] | null; laden: () => void }) {
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(new Set());
  const fehlt = dokumente === null;
  useEffect(() => {
    if (fehlt) laden();
    // Nur beim Öffnen; `laden` meldet Fehler selbst.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fehlt]);
  if (!dokumente) return <p role="status" className="text-sm text-gedaempft">Vorschläge werden geladen …</p>;

  const mit = dokumente.filter((d) => d.titelVorschlag);
  const gezeigt = mit.slice(0, TITEL_JE_DIALOG);
  const alle = gezeigt.length > 0 && gezeigt.every((d) => gewaehlt.has(d.id));
  const setze = (id: string, an: boolean) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      if (an) neu.add(id);
      else neu.delete(id);
      return neu;
    });
  return (
    <div className="@container flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-gedaempft" aria-live="polite">
          {gewaehlt.size} von {gezeigt.length} angehakt
        </p>
        <Button
          variante="geist"
          groesse="klein"
          onClick={(e) => {
            setGewaehlt(alle ? new Set() : new Set(gezeigt.map((d) => d.id)));
            meldeAenderung(e.currentTarget);
          }}
        >
          {alle ? "Keinen anhaken" : "Alle anhaken"}
        </Button>
      </div>
      <ul className="divide-y divide-rand rounded-lg border border-rand" aria-label="Vorgeschlagene Titel">
        {gezeigt.map((d, i) => {
          const an = gewaehlt.has(d.id);
          const versteckt = { id: d.id, version: String(d.version), kategorie: d.kategorie, datum: d.datum ?? "", notiz: d.notiz ?? "" };
          return (
            <li key={d.id} className="flex items-start gap-3 px-3 py-2.5">
              {Object.entries(versteckt).map(([name, wert]) => (
                <input key={name} type="hidden" name={`titel.${i}.${name}`} value={wert} />
              ))}
              <input type="checkbox" name={`titel.${i}.an`} value="ja" checked={an} onChange={(e) => setze(d.id, e.target.checked)} aria-label={`Titel für „${d.titel}“ übernehmen`} className="mt-1 size-5 shrink-0 accent-akzent" />
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-xs [overflow-wrap:anywhere] text-gedaempft">Bisher: {d.titel}</p>
                <Eingabefeld name={`titel.${i}.titel`} defaultValue={d.titelVorschlag!.titel} maxLength={200} aria-label={`Neuer Titel für „${d.titel}“`} className="max-sm:text-base" />
                {d.titelVorschlag!.zweiter && <p className="mt-1 text-xs [overflow-wrap:anywhere] text-gedaempft">Oder wie die Datei: „{d.titelVorschlag!.zweiter}“</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {mit.length > gezeigt.length && <p className="text-xs text-gedaempft">Hier stehen die ersten {gezeigt.length} von {mit.length}; die übrigen folgen nach dem Übernehmen.</p>}
    </div>
  );
}
