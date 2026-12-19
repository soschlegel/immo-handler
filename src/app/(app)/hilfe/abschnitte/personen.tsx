// Hilfe-Abschnitt „Personen freischalten“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Personen: HilfeAbschnitt = {
  id: "personen",
  gruppe: "einrichtung",
  titel: "Personen freischalten",
  kurz: "Personen einladen, Rollen ändern und aussperren (Administratoren).",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Anmelden darf sich nur, wer freigeschaltet ist. Als Administrator wählen Sie unter{" "}
        <strong>Einstellungen › Personen und Einladungen</strong> den Knopf <strong>Person einladen</strong>, tragen
        die E-Mail-Adresse ein, mit der sich die Person bei GitHub oder Google anmeldet, und wählen die Rolle. Eine
        E-Mail wird nicht verschickt; sagen Sie der Person selbst Bescheid. In der Liste steht bei jeder Person, wann sie sich zuletzt angemeldet hat (erfasst seit Version 0.2.14).
      </p>
      <p>
        <strong>Rolle</strong> ändert die Rechte sofort, auch in einer bereits geöffneten Sitzung.{" "}
        <strong>Aussperren</strong> entfernt die Freischaltung, beendet alle Sitzungen der Person und widerruft ihre
        API-Keys; später lässt sie sich wieder freischalten. Adressen aus der Umgebungsvariablen{" "}
        <code className="font-mono text-xs">ADMIN_EMAILS</code> sind immer Administrator und lassen sich nur dort
        ändern. Sich selbst können Sie weder aussperren noch herabstufen.
      </p>
      <p className="text-gedaempft">
        Unter <strong>Einstellungen › AuditLog</strong> sehen Administratoren jede Änderung mit Zeitpunkt, Person und
        Kanal (Web, API-Key mit Präfix oder System für Hintergrundjobs wie Gmail-Abruf und Aufräumen des Eingangs) und können nach Zeitraum, Person, Kanal, Objektart und Aktion filtern.
      </p>
    </>
  ),
};
