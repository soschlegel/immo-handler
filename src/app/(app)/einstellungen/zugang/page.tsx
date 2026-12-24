import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { PersonenTabelle } from "@/components/einstellungen/personen";
import { FormularLink } from "@/components/formular/formular-link";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listePersonen } from "@/server/dienste/nutzer";

export const metadata: Metadata = { title: "Zugang · Einstellungen" };

/** Bereich „Zugang“ (nur ADMIN in der Web-Sitzung): Personen und Einladungen. */
export default async function EinstellungenZugangSeite() {
  const akteur = await akteurFuerSeite();
  // Für Nicht-Admins gibt es diesen Bereich nicht (404 wie beim AuditLog, nichts offenlegen).
  if (!darfVerwalten(akteur)) notFound();
  const personen = await listePersonen(akteur);
  return (
    <Abschnitte>
      <Abschnitt
        id="personen"
        titel="Personen und Einladungen"
        beschreibung="Wer sich anmelden darf und mit welcher Rolle. Änderungen gelten sofort; Aussperren beendet alle Sitzungen und widerruft die API-Keys der Person."
        aktionen={
          <FormularLink href="/einstellungen/zugang/einladen" icon="plus">
            Person einladen
          </FormularLink>
        }
      >
        <PersonenTabelle personen={personen} />
      </Abschnitt>
    </Abschnitte>
  );
}
