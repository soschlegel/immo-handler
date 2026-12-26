"use client";

import { KontoAbFrage } from "@/components/mietkonto/konto-ab-frage";
import { NachweiseUebernehmen, type UebernahmeMietangebot, type UebernahmeNachweis } from "@/components/interessenten/nachweise-uebernehmen";
import { EinzugAufgabe } from "@/components/wohnungsgeber/einzug-aufgabe";
import { FormularAbschnitt } from "./formular-abschnitt";
import { MietzeitFrage, type MietzeitFrageDaten } from "./mietzeit-frage";
import { FormularSeite, type FormularSeiteProps } from "./formular-seite";
import { MieterListe, type MieterWerte } from "./mieter-liste-felder";

export type { MieterWerte } from "./mieter-liste-felder";

/**
 * Formularseite zum Anlegen oder Bearbeiten eines Mietverhältnisses samt Mietern. `kontoAbFrage` (Paket „einstieg2“):
 * Rückfrage „Mietkonto führen ab“ bei einem Beginn vor mehr als einem Monat; Vorgabe beim Anlegen (ohne `baseVersion`),
 * beim Bearbeiten nicht (dort gilt „Konto führen ab …“ am Mietkonto).
 */
export function MietverhaeltnisFormular({ mieter, kontoAbFrage, mietzeit, einzugAufgabe = false, unterlagen, ...props }: Omit<FormularSeiteProps, "zusatz"> & { /** Paket „interessenten“: Selbstauskunft und Nachweise beim Übernehmen als Mieter */ unterlagen?: { nachweise: UebernahmeNachweis[]; selbstauskunft: boolean; mietangebot: UebernahmeMietangebot | null }; mieter: MieterWerte[]; kontoAbFrage?: boolean; mietzeit?: MietzeitFrageDaten; /** Paket „interessenten“: Aufgabe zur Wohnungsgeberbestätigung vorschlagen (nicht bei Stellplätzen) */ einzugAufgabe?: boolean }) {
  const frage = kontoAbFrage ?? props.versteckt?.baseVersion === undefined;
  return (
    <FormularSeite
      {...props}
      // Paket „kaution2“: über den Feldern, also direkt bei Beginn und Ende (erster Abschnitt)
      vorspann={mietzeit && mietzeit.abrechnungen.length > 0 ? <MietzeitFrage daten={mietzeit} mitBeginn /> : undefined}
      zusatz={(fehler) => (
        <>
          {frage && <KontoAbFrage fehler={fehler} />}
          {einzugAufgabe && <EinzugAufgabe />}
          <FormularAbschnitt titel="Mieter">
            <MieterListe start={mieter} fehler={fehler} />
          </FormularAbschnitt>
          {unterlagen && (
            <FormularAbschnitt titel={unterlagen.mietangebot ? "Selbstauskunft, Nachweise und Mietangebot" : "Selbstauskunft und Nachweise"}>
              <NachweiseUebernehmen {...unterlagen} fehler={fehler} />
            </FormularAbschnitt>
          )}
        </>
      )}
    />
  );
}
