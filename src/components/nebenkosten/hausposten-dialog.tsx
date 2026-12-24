"use client";

// Posten der Hauskosten hinzufügen oder ändern (Paket „nebenkosten“) mit der Auswahl der beteiligten Einheiten. Paket
// „kaution2“: Eine Einheit mit versendeter oder erledigter Abrechnung im Jahr ist fest angekreuzt (Regel 3 in
// src/lib/abrechnung-sperre.ts; der Dienst prüft dasselbe). Wohnungen/Häuser und Stellplätze zählen getrennt: Sind nur
// Stellplätze gewählt, ist keine Wohnung ausgenommen.
//
// Gesendet wird „einheit_<Id>=ja“ je beteiligter Einheit. Sind genau alle Wohnungen und Häuser gewählt, geht nichts mit:
// Das heißt „alle“ und schließt später angelegte Einheiten ein.

import { useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { hauspostenFelder } from "./felder";

export interface HauspostenEinheit {
  id: string;
  bezeichnung: string;
  stellplatz: boolean;
  /** Abrechnung im Jahr schon versendet oder erledigt und an diesem Posten (bisher) beteiligt */
  fest: boolean;
}

function gesperrt(e: HauspostenEinheit, einheiten: HauspostenEinheit[], gewaehlt: ReadonlySet<string>): boolean {
  if (!e.fest) return false;
  const andereDerArt = einheiten.some((x) => x.id !== e.id && x.stellplatz === e.stellplatz && gewaehlt.has(x.id));
  const andereArt = einheiten.some((x) => x.stellplatz !== e.stellplatz && gewaehlt.has(x.id));
  return andereDerArt || !andereArt;
}

function Beteiligte({ einheiten, start }: { einheiten: HauspostenEinheit[]; start: string[] }) {
  const mitFesten = einheiten.some((e) => e.fest);
  const wohnungen = einheiten.filter((e) => !e.stellplatz);
  // Ohne feste Einheiten wie bisher: nichts angekreuzt = alle. Mit festen sind „alle“ ausdrücklich angekreuzt.
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(() => new Set(start.length > 0 ? start : mitFesten ? wohnungen.map((e) => e.id) : []));
  const schalte = (id: string) => {
    const neu = new Set(gewaehlt);
    if (!neu.delete(id)) neu.add(id);
    // Kommt eine Einheit dazu, ist auch die schon abgerechnete derselben Art wieder dabei.
    for (const e of einheiten) if (e.fest && einheiten.some((x) => x.id !== e.id && x.stellplatz === e.stellplatz && neu.has(x.id))) neu.add(e.id);
    setGewaehlt(neu);
  };
  const alle = gewaehlt.size === wohnungen.length && wohnungen.every((e) => gewaehlt.has(e.id));
  return (
    <fieldset className="flex flex-col gap-2.5 text-sm" data-beteiligte>
      <legend className="font-medium">Beteiligte Einheiten</legend>
      <p className="text-xs text-gedaempft">
        {mitFesten
          ? "Einheiten, deren Abrechnung schon versendet ist, bleiben beteiligt: Ihr Anteil bleibt beim Vermieter, statt die übrigen Mieter zu belasten. Zum Ausnehmen zuerst ihre Abrechnung mit „Status ändern“ auf Entwurf zurücksetzen."
          : "Keine Einheit angekreuzt = alle Wohnungen und Häuser (ohne Stellplätze)."}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {einheiten.map((e) => {
          const fest = gesperrt(e, einheiten, gewaehlt);
          const an = gewaehlt.has(e.id);
          return (
            <label key={e.id} className="flex items-start gap-2.5">
              <input type="checkbox" checked={an} disabled={fest} onChange={() => schalte(e.id)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
              <span>
                <span className="font-medium">beteiligt: {e.bezeichnung}</span>
                {fest && <span className="block text-xs text-gedaempft">schon abgerechnet, bleibt beteiligt</span>}
              </span>
              {an && !alle && <input type="hidden" name={`einheit_${e.id}`} value="ja" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function HauspostenDialog({ einheiten, start, ...props }: Omit<FormularDialogProps, "zusatz" | "felder" | "feldzahl" | "mindestens"> & { einheiten: HauspostenEinheit[]; /** bisherige Auswahl (leer = alle) */ start: string[] }) {
  return <FormularDialog {...props} mindestens="mittel" felder={hauspostenFelder(einheiten)} zusatz={() => <Beteiligte einheiten={einheiten} start={start} />} />;
}
