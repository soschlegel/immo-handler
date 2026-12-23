import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { PersonEinladen, PersonenTabelle } from "@/components/einstellungen/personen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listePersonen } from "@/server/dienste/nutzer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Zugang · Einstellungen" };

/** Bereich „Zugang“ (nur ADMIN in der Web-Sitzung): Personen und Einladungen. */
export default async function EinstellungenZugangSeite() {
  const akteur = await akteurFuerSeite();
  // Für Nicht-Admins gibt es diesen Bereich nicht (404 wie beim AuditLog, nichts offenlegen).
  if (!darfVerwalten(akteur)) notFound();
  // Paket „einstieg2“: Eigentümer und Wohnobjekte für die Zuordnung gleich beim Einladen
  const [personen, eigentuemer, objekte] = await Promise.all([listePersonen(akteur), listeEigentuemer(akteur), listeWohnobjekte(akteur, "alle")]);
  return (
    <Abschnitte>
      <Abschnitt
        id="personen"
        titel="Personen und Einladungen"
        beschreibung="Wer sich anmelden darf und mit welcher Rolle. Änderungen gelten sofort; Aussperren beendet alle Sitzungen und widerruft die API-Keys der Person."
        aktionen={<PersonEinladen eigentuemer={eigentuemer.map((e) => ({ id: e.id, name: e.name }))} objekte={objekte.map((o) => ({ id: o.id, name: o.name }))} />}
      >
        <PersonenTabelle personen={personen} />
      </Abschnitt>
    </Abschnitte>
  );
}
