"use client";

// Formular „Zugriff“ einer Person (Paket „zugang“): alles oder eingeschränkt, verknüpfte Eigentümer, Freigaben je
// Wohnobjekt. Die Rechte prüft der Dienst `setzeZugang` (nur ADMIN über die Web-Sitzung).

import { useActionState, useState } from "react";
import { setzeZugangAktion } from "@/app/(app)/einstellungen/aktionen";
import { START } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { FREIGABE_TEXT, type FreigabeRecht } from "@/lib/zugang";

export interface ZugangFormularProps {
  id: string;
  version: number;
  istAdmin: boolean;
  eingeschraenkt: boolean;
  eigentuemer: { id: string; name: string; gewaehlt: boolean }[];
  objekte: { id: string; name: string; freigabe: FreigabeRecht | null }[];
}

const FREIGABE_OPTIONEN = [
  { wert: "LESEN", text: FREIGABE_TEXT.LESEN },
  { wert: "BEARBEITEN", text: FREIGABE_TEXT.BEARBEITEN },
];

export function ZugangFormular(p: ZugangFormularProps) {
  const [stand, aktion, laeuft] = useActionState(setzeZugangAktion, START);
  const [eingeschraenkt, setEingeschraenkt] = useState(p.eingeschraenkt);
  return (
    <form action={aktion} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="version" value={p.version} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Zugriff</legend>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="radio" name="zugriff" value="alles" defaultChecked={!p.eingeschraenkt} onChange={() => setEingeschraenkt(false)} className="mt-0.5 size-4 accent-akzent" />
          <span>
            <span className="font-medium">alles</span>
            <span className="block text-xs text-gedaempft">Sieht alle Objekte, wie bisher (Rolle als Obergrenze).</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="radio"
            name="zugriff"
            value="eingeschraenkt"
            defaultChecked={p.eingeschraenkt}
            disabled={p.istAdmin}
            onChange={() => setEingeschraenkt(true)}
            className="mt-0.5 size-4 accent-akzent"
          />
          <span>
            <span className="font-medium">eingeschränkt</span>
            <span className="block text-xs text-gedaempft">
              {p.istAdmin
                ? "Administratoren sehen immer alles. Für eingeschränkten Zugriff zuerst die Rolle ändern."
                : "Sieht nur die Objekte der gewählten Eigentümer und die freigegebenen Objekte."}
            </span>
          </span>
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-2" disabled={!eingeschraenkt}>
        <legend className="mb-1 text-sm font-medium">Handelt für diese Eigentümer</legend>
        {p.eigentuemer.length === 0 && <p className="text-sm text-gedaempft">Noch keine Eigentümer angelegt.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {p.eigentuemer.map((e) => (
            <label key={e.id} className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" name="eigentuemerIds" value={e.id} defaultChecked={e.gewaehlt} className="size-4 shrink-0 accent-akzent" />
              <span className="min-w-0 truncate">{e.name}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-gedaempft">
          Eigene Objekte: Einheiten mit einem Anteil dieser Eigentümer. Dort darf ein Bearbeiter auch löschen, Mieter-Zugänge
          einrichten und die KI-Auswertung nutzen.
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2" disabled={!eingeschraenkt}>
        <legend className="mb-1 text-sm font-medium">Freigaben einzelner Wohnobjekte</legend>
        <ul className="divide-y divide-rand rounded-lg border border-rand">
          {p.objekte.map((o) => (
            <li key={o.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 truncate text-sm font-medium">{o.name}</span>
              <div className="sm:w-56">
                <Auswahl name={`freigabe:${o.id}`} aria-label={`Freigabe ${o.name}`} optionen={FREIGABE_OPTIONEN} leer="keine Freigabe" defaultValue={o.freigabe ?? ""} />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gedaempft">Freigaben gelten für das ganze Objekt mit allen Einheiten, ohne Löschen und Mieter-Zugänge.</p>
      </fieldset>

      {stand.status === "fehler" && <Meldung ton="fehler">{stand.meldung}</Meldung>}
      {stand.status === "ok" && <Meldung ton="hinweis">Gespeichert. Gilt ab der nächsten Anfrage der Person.</Meldung>}
      <div>
        <Button type="submit" disabled={laeuft}>
          Speichern
        </Button>
      </div>
    </form>
  );
}
