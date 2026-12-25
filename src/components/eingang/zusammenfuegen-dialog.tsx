"use client";

// Fotos im Eingang zu einem PDF zusammenfügen (Paket „fotos“): für mehrere Seiten eines Schreibens, die einzeln
// geteilt wurden, je Seite mit Vorschlag zum Zuschneiden (Paket „nacharbeit8“). Kamen sie gerade zusammen an, sind sie vorgewählt (Reihenfolge wie geteilt).

import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { fuegeZusammenAktion } from "@/app/(app)/eingang/aktionen";
import { SeitenListe } from "@/components/dokumente/seiten-liste";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { meldeAenderung } from "@/components/formular/melde-aenderung";
import { Button } from "@/components/ui/button";
import { EingangsBlatt } from "./eingangs-blatt";
import { ergebnisText, MAX_FOTOS, verschiebe } from "@/lib/fotos-dokument";

export interface EingangsFoto {
  id: string;
  name: string;
  mimeTyp: string;
}

const kachel = (id: string) => `/api/eingang/${id}/datei?klein=1`;

function Auswahl({ fotos, vorgewaehlt, fehler }: { fotos: EingangsFoto[]; vorgewaehlt: string[]; fehler?: string }) {
  const bereich = useRef<HTMLDivElement>(null);
  const [ids, setIds] = useState(vorgewaehlt);
  const waehle = (neu: string[]) => {
    setIds(neu);
    meldeAenderung(bereich.current);
  };
  const name = new Map(fotos.map((f) => [f.id, f.name]));
  const typ = new Map(fotos.map((f) => [f.id, f.mimeTyp]));
  const gewaehlt = ids.filter((id) => name.has(id));
  const weitere = fotos.filter((f) => !ids.includes(f.id));
  return (
    <div ref={bereich} className="flex flex-col gap-3">
      {gewaehlt.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      {gewaehlt.length > 0 && (
        <SeitenListe
          seiten={gewaehlt.map((id) => ({ schluessel: id, name: name.get(id)!, bild: kachel(id) }))}
          onVerschieben={(von, nach) => waehle(verschiebe(gewaehlt, von, nach))}
          onEntfernen={(i) => waehle(gewaehlt.filter((_, k) => k !== i))}
          zusatz={(i) => <EingangsBlatt id={gewaehlt[i]} name={name.get(gewaehlt[i])!} mimeTyp={typ.get(gewaehlt[i])!} feld={`zuschnitt:${gewaehlt[i]}`} wort={`Seite ${i + 1}`} />}
        />
      )}
      <p role="status">{gewaehlt.length > 1 ? ergebnisText(gewaehlt.length) : "Bitte mindestens zwei Fotos wählen, in der Reihenfolge der Seiten."}</p>
      {fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
      {weitere.length > 0 && (
        <div>
          <p className="font-medium">Weitere Fotos im Eingang</p>
          <ul className="mt-1 divide-y divide-rand rounded-lg border border-rand">
            {weitere.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-3 py-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- Datei-Route mit Rechteprüfung */}
                <img src={kachel(f.id)} alt="" loading="lazy" decoding="async" className="h-16 w-12 shrink-0 rounded border border-rand bg-flaeche-2 object-contain" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <Button variante="sekundaer" groesse="klein" aria-label={`${f.name} hinzufügen`} disabled={gewaehlt.length >= MAX_FOTOS} onClick={() => waehle([...gewaehlt, f.id])}>
                  <Plus aria-hidden />
                  Hinzufügen
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ZusammenfuegenDialog({ fotos, vorgewaehlt, hervorheben }: { fotos: EingangsFoto[]; vorgewaehlt: string[]; hervorheben?: boolean }) {
  return (
    <FormularDialog
      adresse="fotos-zusammenfuegen"
      mindestens="mittel"
      knopf="Fotos zu einem PDF zusammenfügen"
      knopfVariante={hervorheben ? "primaer" : "sekundaer"}
      titel="Fotos zu einem PDF zusammenfügen"
      beschreibung="Für mehrere Seiten desselben Schreibens. Die einzelnen Fotos verschwinden aus dem Eingang, dafür erscheint das PDF."
      aktion={fuegeZusammenAktion}
      felder={[{ name: "titel", beschriftung: "Titel (optional)", breit: true, hinweis: "Wird Dateiname und Vorschlag beim Zuordnen" }]}
      absenden="Zusammenfügen"
      zusatz={(fehler) => <Auswahl fotos={fotos} vorgewaehlt={vorgewaehlt} fehler={fehler.ids} />}
    />
  );
}
