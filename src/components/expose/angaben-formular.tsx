"use client";

// Formularseite „Beschreibung und Ausstattung“ bzw. „Angebot und Kontakt“ eines Exposés (Paket „detailfeld“).

import { useState, type ReactNode } from "react";
import { speichereExposeAktion } from "@/app/(app)/wohnungen/expose-aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import type { FeldDefinition } from "@/components/formular/typen";
import { Textbereich } from "@/components/ui/textbereich";
import { MERKMAL_SCHLUESSEL, MERKMALE } from "@/lib/expose";

/** Ausstattungsmerkmale als Ankreuzfelder; der Wert geht als Komma-Liste im Feld `merkmale` mit. */
function MerkmalAuswahl({ start, fehler }: { start: string[]; fehler?: string }) {
  const [gewaehlt, setGewaehlt] = useState<string[]>(start);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Ausstattungsmerkmale</legend>
      <input type="hidden" name="merkmale" value={gewaehlt.join(",")} />
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {MERKMAL_SCHLUESSEL.map((m) => (
          <label key={m} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-akzent"
              checked={gewaehlt.includes(m)}
              onChange={(e) => setGewaehlt((alt) => (e.target.checked ? [...alt, m] : alt.filter((x) => x !== m)))}
            />
            {MERKMALE[m]}
          </label>
        ))}
      </div>
      {fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </fieldset>
  );
}

/** Angaben fürs Exposé; mit `merkmale` auch die Ausstattung zum Ankreuzen und freie Punkte. */
export function AngabenFormular({
  wohnungId,
  version,
  felder,
  werte,
  merkmale,
  vorspann,
  ...kopf
}: FormularSeiteKopf & { vorspann?: ReactNode; wohnungId: string; version: number; felder: FeldDefinition[]; werte: Record<string, string>; merkmale?: string[] }) {
  return (
    <FormularSeite
      {...kopf}
      aktion={speichereExposeAktion}
      felder={felder}
      werte={werte}
      vorspann={vorspann}
      versteckt={{ id: wohnungId, baseVersion: String(version) }}
      zusatz={
        merkmale
          ? (fehler) => (
              <FormularAbschnitt titel="Ausstattung">
                <MerkmalAuswahl start={merkmale} fehler={fehler.merkmale} />
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Weitere Ausstattung</span>
                  <Textbereich name="freieMerkmale" rows={3} defaultValue={werte.freieMerkmale} placeholder={"Ein Punkt je Zeile, z. B.\nDachboden\nKamin"} />
                  {fehler.freieMerkmale && (
                    <span role="alert" className="text-xs font-medium text-fehler">
                      {fehler.freieMerkmale}
                    </span>
                  )}
                </label>
              </FormularAbschnitt>
            )
          : undefined
      }
    />
  );
}
