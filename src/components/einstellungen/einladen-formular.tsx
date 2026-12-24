"use client";

// „Person einladen“ mit Zuordnung (Paket „einstieg2“): Bei „eingeschränkt“ gleich die Eigentümer wählen, für die die
// Person handelt, und einzelne Wohnobjekte freigeben – sonst sieht sie nach der ersten Anmeldung nichts. Die Regeln
// prüft der Dienst `ladeEin` (wie `setzeZugang`); hier wird nur bedienbar gemacht, was es schon gibt.

import Link from "next/link";
import { useId, useState } from "react";
import { ladeEinAktion } from "@/app/(app)/einstellungen/aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { useFeldWert } from "@/components/formular/feld-wert";
import type { FeldDefinition } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { FREIGABE_TEXT } from "@/lib/zugang";

const FREIGABE_OPTIONEN = [
  { wert: "LESEN", text: FREIGABE_TEXT.LESEN },
  { wert: "BEARBEITEN", text: FREIGABE_TEXT.BEARBEITEN },
];

export interface EinladenAuswahl {
  eigentuemer: { id: string; name: string }[];
  objekte: { id: string; name: string }[];
}

function Zuordnung({ eigentuemer, objekte, fehler }: EinladenAuswahl & { fehler: Record<string, string> }) {
  const [ref, zugriff] = useFeldWert<HTMLDivElement>("eingeschraenkt");
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(new Set());
  const [freigaben, setFreigaben] = useState<Record<string, string>>({});
  const basis = useId();
  const eingeschraenkt = zugriff === "ja";
  const ohne = gewaehlt.size === 0 && !Object.values(freigaben).some(Boolean);
  return (
    <div ref={ref} className="empty:hidden">
      {eingeschraenkt && (
        <FormularAbschnitt titel="Eigentümer und Freigaben">
        <div className="flex flex-col gap-4" data-einladen-zuordnung>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Handelt für diese Eigentümer</legend>
            {eigentuemer.length === 0 ? (
              <p className="text-sm text-gedaempft">
                Noch keine Eigentümer angelegt.{" "}
                <Link href="/eigentuemer" className="font-medium text-akzent underline-offset-4 hover:underline">
                  Eigentümer anlegen
                </Link>{" "}
                und danach unter „Zugriff“ wählen – oder unten einzelne Wohnobjekte freigeben.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {eigentuemer.map((e) => (
                  <label key={e.id} className="flex items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      name="eigentuemerIds"
                      value={e.id}
                      checked={gewaehlt.has(e.id)}
                      onChange={(x) =>
                        setGewaehlt((alt) => {
                          const neu = new Set(alt);
                          if (x.target.checked) neu.add(e.id);
                          else neu.delete(e.id);
                          return neu;
                        })
                      }
                      className="size-4 shrink-0 accent-akzent"
                    />
                    <span className="min-w-0 truncate">{e.name}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-gedaempft">Neue Wohnobjekte der Person gehören dann diesem Eigentümer; sie sieht seine Objekte und Einheiten.</p>
            {fehler.eigentuemerIds && (
              <p role="alert" className="text-xs font-medium text-fehler">
                {fehler.eigentuemerIds}
              </p>
            )}
          </fieldset>
          {objekte.length > 0 && (
            <details className="rounded-lg border border-rand" open={eigentuemer.length === 0}>
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Einzelne Wohnobjekte freigeben (optional)</summary>
              <ul className="divide-y divide-rand border-t border-rand">
                {objekte.map((o) => (
                  <li key={o.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <label htmlFor={`${basis}-${o.id}`} className="min-w-0 truncate text-sm">
                      {o.name}
                    </label>
                    <div className="sm:w-56">
                      <Auswahl
                        id={`${basis}-${o.id}`}
                        name={`freigabe:${o.id}`}
                        optionen={FREIGABE_OPTIONEN}
                        leer="keine Freigabe"
                        value={freigaben[o.id] ?? ""}
                        onChange={(x) => setFreigaben((alt) => ({ ...alt, [o.id]: x.target.value }))}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {ohne && (
            <p className="rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 text-sm" data-einladen-ohne-zuordnung>
              Ohne Eigentümer oder Freigabe sieht die Person nach der Anmeldung nichts und kann kein Wohnobjekt anlegen. Das
              lässt sich auch später unter „Zugriff“ nachholen.
            </p>
          )}
        </div>
        </FormularAbschnitt>
      )}
    </div>
  );
}

/** Formularseite „Person einladen“: Adresse, Rolle, Zugriff und bei „eingeschränkt“ gleich die Zuordnung. */
export function EinladenFormular({ felder, eigentuemer, objekte, ...kopf }: EinladenAuswahl & FormularSeiteKopf & { felder: FeldDefinition[] }) {
  return (
    <FormularSeite
      {...kopf}
      aktion={ladeEinAktion}
      felder={felder}
      werte={{ rolle: "VIEWER", eingeschraenkt: "nein" }}
      absenden="Freischalten"
      zusatz={(fehler) => <Zuordnung eigentuemer={eigentuemer} objekte={objekte} fehler={fehler} />}
    />
  );
}
