"use client";

import { useId } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion } from "@/components/formular/typen";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import { AUFTRAG_FELDER, MIETER_NENNEN_FELD } from "./felder";

/** Auftrag an den Handwerker bzw. Bitte um ein Angebot als PDF, mit Auswahl der Fotos für die Anlage. */
export function AuftragDialog({ schadenId, fotoIds, mitMieter, werte, aktion, unterschrift }: { schadenId: string; fotoIds: string[]; mitMieter: boolean; werte: Record<string, string>; aktion: Aktion; unterschrift: UnterschriftWahl | null }) {
  const id = useId();
  const u = unterschriftTeile(unterschrift, "HANDWERKERAUFTRAG");
  return (
    <FormularDialog
      adresse="schadenauftrag-neu"
      feldzahl={10}
      knopf="Auftrag schreiben"
      titel="Auftrag an den Handwerker"
      beschreibung="Erzeugt ein PDF am Schaden. Muster ohne Rechtsberatung; verschickt wird nichts."
      aktion={aktion}
      felder={[...AUFTRAG_FELDER, ...(mitMieter ? [MIETER_NENNEN_FELD] : []), ...u.felder]}
      werte={{ ...werte, ...u.werte }}
      versteckt={{ id: schadenId, ...u.versteckt }}
      absenden="PDF erzeugen"
      zusatz={(fehler) =>
        fotoIds.length > 0 && (
<FotoWahl schadenId={schadenId} fotoIds={fotoIds} fehler={fehler.fotoIds} id={id} />
        )
      }
    />
  );
}

/** Fotos des Schadens zum Ankreuzen (PDF-Auftrag und Auftrag per E-Mail). */
export function FotoWahl({ schadenId, fotoIds, fehler, id }: { schadenId: string; fotoIds: string[]; fehler?: string; id: string }) {
  return (
    <fieldset aria-describedby={fehler ? `${id}-fehler` : undefined}>
      <legend className="mb-2 text-sm font-medium">Fotos als Anlage</legend>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {fotoIds.map((f, i) => (
          <li key={f}>
            <label className="flex flex-col items-center gap-1 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/schaeden/${schadenId}/fotos/${f}?klein=1`} alt="" loading="lazy" className="aspect-square w-full rounded-lg border border-rand bg-flaeche-2 object-cover" />
              <span className="flex items-center gap-1.5">
                <input type="checkbox" name="fotoIds" value={f} className="size-4 accent-akzent" />
                Foto {i + 1}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {fehler && (
        <p id={`${id}-fehler`} role="alert" className="mt-1 text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </fieldset>
  );
}
