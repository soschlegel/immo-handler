// Hilfe-Abschnitt „Auswertungen“ (Paket „auswertungen“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Auswertungen: HilfeAbschnitt = {
  id: "auswertungen",
  gruppe: "finanzen",
  titel: "Auswertungen: Überschuss, Ausgaben, Steuer, Darlehen",
  kurz: "Grafiken und Kennzahlen über mehrere Jahre, je Objekt oder Einheit, auch als PDF für Bank oder Steuerberater.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Geld › Auswertungen</strong> stehen vier Themen als Reiter. Oben wählen Sie <strong>Von</strong> und{" "}
        <strong>Bis</strong> (höchstens zehn Jahre; ein einzelnes Jahr zeigt die Monate), ein <strong>Objekt</strong> mit allen
        Einheiten oder eine einzelne <strong>Einheit</strong> und, wenn Eigentümer angelegt sind, den Anteil eines Eigentümers. Die
        Wahl steht in der Adresse und bleibt beim Wechsel des Themas erhalten.
      </p>
      <p>
        <strong>Überschuss und Rendite:</strong> Einnahmen, Ausgaben und Überschuss laut Buchungen im Jahr der Zahlung, mit Zinsen
        und Tilgung. Bruttomietrendite heißt: gebuchte Kaltmieten geteilt durch den Kaufpreis. Nettomietrendite: Einnahmen minus
        Ausgaben ohne Zinsen und Tilgung, geteilt durch den Kaufpreis (ohne Nebenkosten des Kaufs). Dazu Leerstand in Tagen und
        Kaltmiete je m². Den Überschuss des laufenden Jahres über alle Objekte zeigt auch eine Kachel auf der Übersicht.
      </p>
      <p>
        <strong>Ausgaben nach Kategorie:</strong> Anteile, Verlauf und die zehn größten Posten. Ob etwas umlagefähig ist, steht nicht
        an der Buchung, sondern an den Posten der Hausgeldabrechnung; diese Aufteilung ist darum eine eigene Grafik nach
        Abrechnungsjahr.
      </p>
      <p>
        <strong>Steuer im Überblick:</strong> die Summen des Steuer-Reports mehrerer Jahre nebeneinander. Ein Klick auf das Jahr
        öffnet den Report mit allen Buchungen. § 35a für selbst genutzte Einheiten steht getrennt.
      </p>
      <p>
        <strong>Darlehen und Vermögen:</strong> Die Restschuld rechnet die App aus der eingetragenen Restschuld mit Stichtag, der
        Rate und dem Zinssatz vor und zurück. Sondertilgungen kennt sie nur, wenn Sie die Restschuld nachtragen; nach dem Ende der
        Zinsbindung steht kein Wert da. „Rechnerisches Eigenkapital“ ist Kaufpreis minus Restschuld, keine Bewertung der Immobilie.
      </p>
      <p>
        <strong>Ein Strich statt einer Zahl</strong> heißt: Es fehlt eine Angabe (etwa der Kaufpreis einer Einheit) oder das Jahr ist
        für die Kennzahl nicht voll. Die Karte nennt, was fehlt; geschätzt wird nichts.
      </p>
      <p>
        <strong>„über 5 von 7 Einheiten“</strong> steht an Rendite, Leerstand, Kaltmiete je m², Kaufpreis und rechnerischem Eigenkapital, wenn bei einzelnen
        Einheiten Angaben fehlen (etwa Kaufpreis, Mietbuchungen, Kaufdatum, Wohnfläche oder Restschuld). Die App rechnet dann nur mit den übrigen Einheiten – Mieten,
        Ausgaben, Kaufpreis und Restschuld aus denselben – und nennt unter <strong>Nicht alles enthalten</strong>, welche fehlen. Ein
        Klick auf die Einheit führt dorthin, wo sich die Angabe eintragen lässt.
      </p>
      <p>
        <strong>Selbst genutzte Zeiten</strong> zählen bei Überschuss und Ausgaben nicht mit, taggenau wie im Steuer-Report; der Betrag
        steht unter der Auswertung. Kaufkandidaten zählen nur, wenn Sie einen ausdrücklich auswählen.
      </p>
      <p>
        <strong>PDF erzeugen</strong> setzt das gewählte Thema mit denselben Zahlen und Grafiken, mit Umfang, Zeitraum und Stand. Die
        App legt es nicht ab und verschickt nichts. Es ist eine Auswertung der erfassten Buchungen, keine Steuerberatung. Dieselben
        Zahlen gibt es ohne Grafik über REST und MCP (nur lesen).
      </p>
    </>
  ),
};
