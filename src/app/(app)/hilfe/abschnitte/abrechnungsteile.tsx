import { KarteInhalt, KarteKopf } from "@/components/ui/karte";

/** Hilfe-Abschnitt „Abrechnungen aus mehreren Dokumenten“ (Paket „Abrechnungsteile“, 0.2.9). */
export function AbrechnungsteileHilfe() {
  return (
    <>
      <KarteKopf titel="Abrechnungen aus mehreren Dokumenten" className="border-t" />
      <KarteInhalt className="space-y-3 text-sm leading-relaxed">
        <p>
          Eine Abrechnung besteht oft aus mehreren Schreiben: der <em>Hausgeldabrechnung</em> der Hausverwaltung und der{" "}
          <em>Heizkostenabrechnung</em> des Messdienstes (z. B. Metrona, Ista, Techem), in der auch die CO2-Kosten stehen.
          Geben Sie jedem Dokument an der Abrechnung beim <strong>Hochladen</strong> oder über{" "}
          <strong>Bearbeiten</strong> eine <strong>Rolle in der Abrechnung</strong>: Hausgeldabrechnung,
          Heizkostenabrechnung, Anschreiben, Beleg oder Sonstiges. Die Dokumente der Abrechnung erscheinen nach Rolle
          sortiert. Hängen Sie ein Dokument an einen anderen Ort als eine Abrechnung, fällt die Rolle weg.
        </p>
        <p>
          <strong>KI-Vorschläge je Dokument:</strong> Jedes ausgewertete Dokument liefert einen eigenen Vorschlag. Die
          Vorschau zeigt genau, welche Felder sich ändern (vorher → nachher) und welche Posten dazukommen oder ersetzt
          werden. <strong>Vorschlag übernehmen</strong> setzt nur, was zur Rolle gehört: bei der Hausgeldabrechnung
          Zeitraum, Summen und ihre Posten, bei der Heizkostenabrechnung Messdienst, CO2-Kosten und ihre Posten, bei
          anderen Rollen nur Posten. Posten anderer Dokumente und von Hand angelegte bleiben stehen; stammen aus dem
          Dokument schon Posten, werden sie erst nach Bestätigung ersetzt. Summen und Ergebnis werden danach aus allen
          Posten neu berechnet. Erkennt die KI die Art des Dokuments, wird sie als Rolle nur vorgeschlagen; setzen
          können Sie sie im Dialog mit einem Haken. In der Postenliste steht bei jedem übernommenen Posten, aus welchem
          Dokument er stammt.
        </p>
        <p>
          <strong>CO2-Kosten:</strong> Im Bereich <strong>Beträge</strong> stehen CO2-Kosten gesamt, der Anteil des
          Eigentümers (Vermieters) in Prozent und Euro und der Messdienst. Bleibt der Euro-Betrag leer, wird er aus
          Kosten × Prozent berechnet (kaufmännisch gerundet); ein eingegebener Betrag hat Vorrang. Bei einer{" "}
          <em>Nebenkostenabrechnung</em> gilt: umlagefähige Kosten − Anteil Vermieter an den CO2-Kosten −
          Vorauszahlungen = Ergebnis. Der Anteil darf nicht größer sein als die CO2-Kosten oder die umlagefähigen
          Kosten. Bei <em>Hausgeld</em> sind die CO2-Werte nur Angabe. Baut eine Nebenkostenabrechnung auf einer
          Hausgeld-Abrechnung mit CO2-Werten auf, bietet das Formular deren Werte zum Übernehmen an. Die Einstufung
          nach dem Stufenmodell berechnet das Programm nicht; den Prozentsatz entnehmen Sie der Heizkostenabrechnung.
        </p>
        <p>
          Mieter sehen in ihrer Nebenkostenabrechnung die Zeile „Anteil Vermieter an den CO2-Kosten“ und die Rechnung
          zum Ergebnis, aber weder Messdienst noch Herkunft der Posten.
        </p>
      </KarteInhalt>
    </>
  );
}
