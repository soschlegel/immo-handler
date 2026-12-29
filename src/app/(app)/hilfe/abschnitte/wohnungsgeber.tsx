// Hilfe-Abschnitt „Wohnungsgeberbestätigung“ (Paket „interessenten“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Wohnungsgeber: HilfeAbschnitt = {
  id: "wohnungsgeberbestaetigung",
  gruppe: "mieter",
  titel: "Wohnungsgeberbestätigung",
  kurz: "Einzug für die Meldebehörde bestätigen: PDF, Onlinedienst, Frist; freiwilliges Schreiben zum Auszug.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Wer einzieht, muss sich anmelden und braucht dafür eine Bestätigung des Wohnungsgebers (§ 19 Bundesmeldegesetz). Sie ist innerhalb von{" "}
        <strong>zwei Wochen nach dem Einzug</strong> fällig; wer sie nicht, falsch oder zu spät ausstellt, riskiert ein Bußgeld. Beim Anlegen eines
        Mietverhältnisses schlägt die App deshalb die Aufgabe „Wohnungsgeberbestätigung ausstellen“ vor. Sobald Sie die Bestätigung als ausgestellt
        festhalten, ist die Aufgabe erledigt – außer Sie haben sie selbst geändert.
      </p>
      <p>
        Am Mietverhältnis im Reiter <strong>Vertrag</strong> unter <strong>Wohnungsgeberbestätigung</strong> erzeugen Sie das <strong>PDF</strong>: Name und Anschrift des
        Wohnungsgebers, Einzugsdatum, Anschrift der Wohnung und die einziehenden Personen. Kinder und andere Mitziehende tragen Sie im Dialog ein;
        sie stehen nur in der Bescheinigung. Den Eigentümer nennen Sie nur, wenn er nicht selbst der Wohnungsgeber ist. Bitte ausdrucken und
        unterschreiben.
      </p>
      <p>
        <strong>Onlinedienst.</strong> Manche Meldebehörden nehmen die Bestätigung elektronisch an. Unter{" "}
        <strong>Angaben für den Onlinedienst</strong> steht jede Angabe zum Kopieren mit einer kurzen Anleitung. In Baden-Württemberg heißt der
        Dienst „Einzugstermin bestätigen (Wohnungsgeberbescheinigung)“ auf service-bw.de, in anderen Ländern suchen Sie auf dem Serviceportal des
        Landes. Den passenden Link tragen Sie am Wohnobjekt ein. Danach erhalten Sie ein <strong>Zuordnungsmerkmal</strong>: Teilen Sie es dem
        Mieter mit und halten Sie es über „Ausstellung festhalten“ fest. Die App überträgt nichts an die Behörde.
      </p>
      <p>
        <strong>Auszug.</strong> Eine gesetzliche Bestätigung gibt es nur beim Einzug. Wünschen Mieter eine, erzeugt die App nach dem Mietende das
        freiwillige Schreiben „Bestätigung des Auszugs“.
      </p>
    </>
  ),
};
