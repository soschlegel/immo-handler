"use client";

// Prüf-Dialog eines Vorschlags (Paket „kauf2“): je Angabe links der Vorschlag mit Fundstelle, rechts der heutige Wert,
// ankreuzbar (Vorgabe: übernehmen, wo heute leer; bei Abweichung nicht vorangekreuzt). „Übernehmen“ schreibt in einem
// Zug; die Seite schickt die Versionen mit, die sie gezeigt hat (Konflikt → Meldung, nichts übernommen).

import { useActionState } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";

export interface PruefZeile {
  schluessel: string;
  bezeichnung: string;
  ziel: string;
  vorschlag: string;
  heute: string | null;
  fundstelle: string | null;
  vorgabe: boolean;
  gleich: boolean;
}

export function PruefFormular({
  aktion,
  zeilen,
  versteckt,
  absenden = "Übernehmen",
  gesperrt,
}: {
  aktion: Aktion;
  zeilen: PruefZeile[];
  versteckt: Record<string, string>;
  absenden?: string;
  /** Übernehmen nicht möglich (z. B. erledigt, keine Rechte): Grund */
  gesperrt?: string | null;
}) {
  const [zustand, ausloesen, laeuft] = useActionState(aktion, START);
  return (
    <form action={ausloesen} className="flex flex-col gap-4">
      {Object.entries(versteckt).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="hidden grid-cols-[2.5rem_minmax(8rem,12rem)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-3 text-xs font-medium text-gedaempft md:grid">
        <span aria-hidden="true" />
        <span>Angabe</span>
        <span>Vorschlag (mit Fundstelle)</span>
        <span>Heute</span>
      </div>
      <ul className="flex flex-col gap-2">
        {zeilen.map((z) => (
          <li key={z.schluessel}>
            <label
              htmlFor={`feld-${z.schluessel}`}
              className="grid cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border border-rand bg-flaeche p-3 has-[:checked]:border-akzent/50 has-[:checked]:bg-akzent-weich/30 md:grid-cols-[2.5rem_minmax(8rem,12rem)_minmax(0,1fr)_minmax(0,1fr)] md:items-start"
            >
              <input
                id={`feld-${z.schluessel}`}
                type="checkbox"
                name="felder"
                value={z.schluessel}
                defaultChecked={z.vorgabe}
                disabled={!!gesperrt}
                className="mt-0.5 size-5 accent-akzent md:row-span-1"
              />
              <span className="font-medium">
                {z.bezeichnung}
                <span className="block text-xs font-normal text-gedaempft">→ {z.ziel}</span>
              </span>
              <span className="col-start-2 md:col-start-auto">
                <span className="block break-words">{z.vorschlag}</span>
                {z.fundstelle && <span className="mt-0.5 block text-xs break-words text-gedaempft italic">„{z.fundstelle}“</span>}
              </span>
              <span className="col-start-2 text-sm md:col-start-auto">
                <span className="text-xs text-gedaempft md:hidden">Heute: </span>
                {z.heute ?? <span className="text-gedaempft">leer</span>}
                {z.gleich ? (
                  <Abzeichen className="ml-2">gleich</Abzeichen>
                ) : z.heute !== null ? (
                  <Abzeichen ton="warnung" className="ml-2">
                    weicht ab
                  </Abzeichen>
                ) : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {gesperrt ? (
        <p className="text-sm text-gedaempft">{gesperrt}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={laeuft}>
            {laeuft ? "Übernimmt …" : absenden}
          </Button>
          <span className="text-xs text-gedaempft">Nur angekreuzte Angaben werden geschrieben; der Vorschlag bleibt als erledigt gespeichert.</span>
        </div>
      )}
    </form>
  );
}
