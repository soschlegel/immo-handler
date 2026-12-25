"use client";

// Formularseite „Interessent anlegen/bearbeiten“ (Paket „interessenten“): Personen als Zeilen, dazu gemeinsame Angaben.

import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeite, type FormularSeiteProps } from "@/components/formular/formular-seite";
import { MAX_PERSONEN } from "@/lib/interessenten/arten";
import { PERSON_FELDER_VERTRAG, PERSON_FELDER_VERWALTUNG } from "./felder";
import { PersonenFelder, type PersonWerteText } from "./personen-felder";

export function InteressentFormular({ personen, mitVertrag, ...props }: Omit<FormularSeiteProps, "zusatz"> & { personen: PersonWerteText[]; /** Geburtsdatum zeigen (erst nach der Entscheidung) */ mitVertrag: boolean }) {
  return (
    <FormularSeite
      {...props}
      zusatz={(fehler) => (
        <FormularAbschnitt titel="Künftige Vertragspartner">
          <PersonenFelder felder={mitVertrag ? PERSON_FELDER_VERTRAG : PERSON_FELDER_VERWALTUNG} start={personen} fehler={fehler} max={MAX_PERSONEN} />
        </FormularAbschnitt>
      )}
    />
  );
}
