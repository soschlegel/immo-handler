// Hilfe-Abschnitt „Eigentümer“ (Paket „eigentuemer“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Eigentuemer: HilfeAbschnitt = {
  id: "eigentuemer",
  gruppe: "bestand",
  titel: "Eigentümer und Anteile",
  kurz: "Wem Objekte und Einheiten gehören, Miteigentum in Prozent, Vermieter in Dokumenten, Filter und Steuer-Report je Eigentümer.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Kontakte › Eigentümer</strong> (Navigation, Bestand) stehen die Personen oder Gesellschaften, denen Objekte
        gehören – auch Dritte, etwa Angehörige, deren Immobilien Sie mitverwalten. Erfasst werden Name oder Firma,
        Anschrift, vertreten durch, E-Mail, Telefon, Bankverbindung, optional die Steuer-ID bzw. Steuernummer und eine
        Notiz. Die Steuer-ID wird verschlüsselt gespeichert und nur Administratoren auf der Seite des Eigentümers
        gezeigt; in Listen, Suche, Schnittstellen und Protokoll steht sie nie. Anlegen, Ändern und Löschen dürfen nur
        Administratoren; löschen lässt sich ein Eigentümer erst, wenn er nirgends mehr eingetragen ist.
      </p>
      <p>
        Die <strong>Zuordnung</strong> geschieht in der Karte <strong>Eigentümer</strong> am Wohnobjekt oder an der
        Einheit: alle Eigentümer des Ortes mit ihrem <strong>Anteil in Prozent</strong> (zwei Nachkommastellen), die
        zusammen genau 100 % ergeben müssen – bei drei Miteigentümern z. B. 33,33 + 33,33 + 33,34. Die Anteile des
        Wohnobjekts gelten für alle Einheiten ohne eigene; eine Einheit kann mit <strong>Abweichend festlegen</strong>{" "}
        eigene Anteile bekommen, die dann die des Objekts vollständig ersetzen, und mit{" "}
        <strong>Auf Objekt zurücksetzen</strong> wieder die Anteile vom Objekt übernehmen; eigene Anteile einer Einheit tragen das
        Kennzeichen „abweichend“. Ein Zeitbezug (Kauf, Verkauf) ist noch nicht vorgesehen.
      </p>
      <p>
        <strong>Person oder Gesellschaft:</strong> Diese Angabe bestimmt, ob Schreiben an Mieter in der Ich- oder der Wir-Form
        stehen. „ich“ gibt es nur, wenn die Einheit genau einen Vermieter hat und er eine natürliche Person ist. Ohne Angabe
        entscheidet die App nach dem Namen und zeigt auf der Seite des Eigentümers, was sie annimmt. Dieselbe Angabe gibt es beim
        Betreiber.
      </p>
      <p>
        <strong>Vermieter in Dokumenten:</strong> Neue Mietverträge, der Kontakt-Vorschlag im Exposé, das
        Übergabeprotokoll (PDF) und der Mieterbereich nennen die Eigentümer der Einheit – mehrere gemeinsam als
        Vermieter. Im Mietvertrag steht das Konto, das auch Mahnungen und Abrechnungen nennen; ein anderes ist wählbar. Ohne Eigentümer
        gelten die Angaben des <strong>Betreibers</strong> (Einstellungen › Allgemein), die auch Impressum und
        Datenschutzerklärung tragen. Mieter sehen von den Eigentümern nur Name, Anschrift, E-Mail und Telefon.
      </p>
      <p>
        <strong>Versandwege:</strong> Worüber E-Mails zu seinen Objekten hinausgehen, steht ebenfalls auf der Seite des Eigentümers
        (siehe „E-Mails senden“).
      </p>
      <p>
        <strong>Unterschriftsbild:</strong> Auf derselben Seite lässt sich ein Bild der Unterschrift hinterlegen (siehe
        „Unterschriftsbild in Schreiben“).
      </p>
      <p>
        <strong>Filter:</strong> Wohnobjekte, Einheiten, Mieter und Finanzen (Buchungen, Darlehen, Grundsteuer) lassen
        sich nach Eigentümer filtern; gezählt wird, wo er einen Anteil hat. Der <strong>Steuer-Report</strong> rechnet
        mit gewähltem Eigentümer jeden Betrag mit seinem Anteil am jeweiligen Ort, in ganzen Cent und so, dass die
        Reports aller Eigentümer zusammen genau den Gesamtreport ergeben; Anteil je Zeile, auch in der CSV. Buchungen
        am Objekt folgen den Anteilen des Objekts (bei genau einer Einheit denen der Einheit).
      </p>
    </>
  ),
};
