"use client";

import { KontoAbFrage } from "@/components/mietkonto/konto-ab-frage";
import { FormularAbschnitt } from "./formular-abschnitt";
import { FormularSeite, type FormularSeiteProps } from "./formular-seite";
import { MieterListe, type MieterWerte } from "./mieter-liste-felder";

export type { MieterWerte } from "./mieter-liste-felder";

/**
 * Formularseite zum Anlegen oder Bearbeiten eines Mietverhältnisses samt Mietern. `kontoAbFrage` (Paket „einstieg2“):
 * Rückfrage „Mietkonto führen ab“ bei einem Beginn vor mehr als einem Monat; Vorgabe beim Anlegen (ohne `baseVersion`),
 * beim Bearbeiten nicht (dort gilt „Konto führen ab …“ am Mietkonto).
 */
export function MietverhaeltnisFormular({ mieter, kontoAbFrage, ...props }: Omit<FormularSeiteProps, "zusatz"> & { mieter: MieterWerte[]; kontoAbFrage?: boolean }) {
  const frage = kontoAbFrage ?? props.versteckt?.baseVersion === undefined;
  return (
    <FormularSeite
      {...props}
      zusatz={(fehler) => (
        <>
          {frage && <KontoAbFrage fehler={fehler} />}
          <FormularAbschnitt titel="Mieter">
            <MieterListe start={mieter} fehler={fehler} />
          </FormularAbschnitt>
        </>
      )}
    />
  );
}
