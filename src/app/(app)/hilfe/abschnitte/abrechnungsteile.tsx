// Hilfe-Abschnitt „Abrechnungen aus mehreren Dokumenten“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Abrechnungsteile: HilfeAbschnitt = {
  id: "abrechnungsteile",
  gruppe: "dokumente",
  titel: "Abrechnungen aus mehreren Dokumenten",
  kurz: "Hausgeld-, Heizkostenabrechnung und Belege als Teile einer Abrechnung.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Eine Abrechnung besteht oft aus mehreren Schreiben: der{" "}
        <em>Hausgeldabrechnung</em> der Hausverwaltung und der{" "}
        <em>Heizkostenabrechnung</em> des Messdienstes (z. B. Metrona, Ista,
        Techem), in der auch die CO2-Kosten stehen. Geben Sie jedem Dokument an
        der Abrechnung beim <strong>Hochladen</strong> oder über{" "}
        <strong>Bearbeiten</strong> eine{" "}
        <strong>Rolle in der Abrechnung</strong>: Hausgeldabrechnung,
        Heizkostenabrechnung, Anschreiben, Beleg oder Sonstiges. Die Dokumente
        der Abrechnung erscheinen nach Rolle sortiert. Hängen Sie ein Dokument
        an einen anderen Ort als eine Abrechnung, fällt die Rolle weg.
      </p>
      <p>
        <strong>KI-Vorschläge je Dokument:</strong> Jedes ausgewertete Dokument
        liefert einen eigenen Vorschlag. Die Vorschau zeigt genau, welche Felder
        sich ändern (vorher → nachher) und welche Posten dazukommen oder ersetzt
        werden. <strong>Vorschlag übernehmen</strong> setzt nur, was zur Rolle
        gehört: bei der Hausgeldabrechnung Zeitraum, Summen und ihre Posten, bei
        der Heizkostenabrechnung Messdienst, CO2-Kosten und ihre Posten, bei
        anderen Rollen nur Posten. Posten anderer Dokumente und von Hand
        angelegte bleiben stehen; stammen aus dem Dokument schon Posten, werden
        sie erst nach Bestätigung ersetzt. Summen und Ergebnis werden danach aus
        allen Posten neu berechnet. Erkennt die KI die Art des Dokuments, wird
        sie als Rolle nur vorgeschlagen; setzen können Sie sie beim Übernehmen mit
        einem Haken. In der Postenliste steht bei jedem übernommenen Posten, aus
        welchem Dokument er stammt.
      </p>
      <p>
        <strong>CO2-Kosten:</strong> Im Bereich <strong>Beträge</strong> stehen
        CO2-Kosten gesamt, der Anteil des Vermieters in Prozent
        und Euro und der Messdienst. Bleibt der Euro-Betrag leer, wird er aus
        Kosten × Prozent berechnet (kaufmännisch gerundet); ein eingegebener
        Betrag hat Vorrang. Bei einer <em>Nebenkostenabrechnung</em> gilt:
        umlagefähige Kosten − Anteil Vermieter an den CO2-Kosten −
        Vorauszahlungen = Ergebnis. Der Anteil darf nicht größer sein als die
        CO2-Kosten oder die umlagefähigen Kosten. Bei <em>Hausgeld</em> sind die
        CO2-Werte nur Angabe. Baut eine Nebenkostenabrechnung auf einer
        Hausgeld-Abrechnung mit CO2-Werten auf, bietet das Formular deren Werte
        zum Übernehmen an. Die Einstufung nach dem Stufenmodell berechnet das
        Programm nicht; den Prozentsatz entnehmen Sie der Heizkostenabrechnung.
      </p>
      <p>
        <strong>Grundsteuer:</strong> Ist für die Einheit unter Buchungen › Grundsteuer die
        Grundsteuer des Abrechnungsjahres erfasst, bietet eine
        Nebenkostenabrechnung sie als Posten an („Grundsteuer JJJJ: … – als
        Posten übernehmen“). Übernommen wird erst nach einer Rückfrage mit dem
        Betrag, als umlagefähiger Posten „Grundsteuer“. Steht schon ein von Hand
        angelegter Posten mit „Grundsteuer“ in der Bezeichnung darin, wird er
        stattdessen verknüpft („Vorhandenen Posten mit der Grundsteuer
        verknüpfen“), damit sie nicht doppelt zählt; umfasst der Abrechnungszeitraum
        nicht das ganze Jahr, wird taggenau anteilig gerechnet (z. B. 184/365
        Tage, im Schaltjahr /366). Ändert sich später die Grundsteuer, zeigt
        die Abrechnung „Aktualisieren“. Die Grundsteuer zählt zu den
        umlagefähigen Betriebskosten, wenn der Mietvertrag die Umlage der
        Betriebskosten vorsieht; bei Eigentumswohnungen steht sie nicht in der
        Hausgeldabrechnung, weil sie jede Eigentümerin und jeder Eigentümer
        selbst bezahlt. Ob die Umlage im Einzelfall zulässig ist, prüft das
        Programm nicht – das ersetzt keine Rechtsberatung.
      </p>
      <p>
        Mieter sehen in ihrer Nebenkostenabrechnung die Zeile „Anteil Vermieter
        an den CO2-Kosten“ und die Rechnung zum Ergebnis, aber weder Messdienst
        noch Herkunft der Posten.
      </p>
    </>
  ),
};
