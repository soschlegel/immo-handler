// Hilfe-Abschnitt „Erste Schritte“ (Paket „einstieg“; Liste und Reihenfolge: ./index.ts). Verweist auf die Seite
// „Einrichten“ (/einrichten) mit dem geführten Einstieg und der Liste „Was noch fehlt“.

import Link from "next/link";
import type { HilfeAbschnitt } from "./typ";

export const ErsteSchritte: HilfeAbschnitt = {
  id: "erste-schritte",
  gruppe: "erste-schritte",
  titel: "Erste Schritte",
  kurz: "Vom ersten Wohnobjekt zum ersten Mietkonto – und die Seite „Einrichten“ mit allem, was noch fehlt.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die App ordnet alles nach drei Begriffen: Das <strong>Wohnobjekt</strong> ist das Haus bzw. die Anlage, eine{" "}
        <strong>Einheit</strong> jede eigene Wohnung, jedes Haus und jeder Stellplatz darin, ein{" "}
        <strong>Mietverhältnis</strong> der Vertrag mit den Mietern einer Einheit.
      </p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>
          Unter <strong>Wohnobjekte</strong> das Wohnobjekt anlegen und dabei bewusst wählen, ob es eine
          Eigentümergemeinschaft (WEG) gibt. Ein selbstständiges Haus geht mit <strong>Haus anlegen</strong> in einem Schritt.
        </li>
        <li>
          Im Wohnobjekt mit <strong>Einheit anlegen</strong> jede Einheit erfassen, mit Wohnfläche.
        </li>
        <li>
          In der Einheit im Reiter <strong>Vermietung</strong> ein Mietverhältnis anlegen oder{" "}
          <strong>Selbstnutzung eintragen</strong>.
        </li>
        <li>Beim Mietverhältnis Beginn, Miete, Kaution und mindestens einen Mieter mit E-Mail-Adresse angeben.</li>
        <li>
          Am Mietverhältnis mit <strong>Mietzahlung erfassen</strong> die erste Zahlung buchen; bei älteren
          Mietverhältnissen <strong>Konto geführt ab</strong> setzen.
        </li>
      </ol>
      <p>
        Solange es noch kein Wohnobjekt gibt, führt die Übersicht durch diese Schritte. Danach zeigt die Seite{" "}
        <Link href="/einrichten" className="text-akzent underline-offset-4 hover:underline">
          Einrichten
        </Link>{" "}
        den Fortschritt („7 von 10 nötigen Punkten erledigt“) und die Liste <strong>Was noch fehlt</strong>, nach Bereichen:
        etwa Einheiten ohne Wohnfläche, Mietverhältnisse ohne Kaution oder Personenzahl, alte Mietkonten ohne „Konto
        geführt ab“, vermietete Einheiten ohne Abschreibung oder Hausgeld ohne Angabe zur Rücklage. Jeder Punkt nennt
        seinen Nutzen und führt mit einem Klick zur Stelle, an der Sie ihn nachtragen. <strong>Nötig</strong> heißt: ohne die
        Angabe rechnet oder zeigt die App etwas falsch; <strong>empfohlen</strong> hilft; <strong>möglich</strong> ist
        Komfort (Texterkennung, KI, Gmail).
      </p>
      <p>
        Was Sie nicht brauchen, blenden Sie mit <strong>Brauche ich nicht</strong> aus – nur für sich; unter{" "}
        <strong>Ausgeblendet</strong> holen Sie es mit <strong>Wieder einblenden</strong> zurück. Solange Nötiges fehlt,
        steht auf der Übersicht eine Karte <strong>Einrichten</strong>; weggeklickt kommt sie wieder, sobald etwas Neues
        fehlt. Ist alles erledigt, erreichen Sie die Seite weiter über diesen Abschnitt und unter Einstellungen ›
        Allgemein. Fristen und Termine stehen nicht hier, sondern unter <strong>Was steht an</strong>.
      </p>
      <p className="text-gedaempft">
        Personen mit eingeschränktem Zugang sehen nur Punkte zu ihren Objekten. Ein Assistent fragt dieselbe Liste über
        REST bzw. MCP ab (Art <code>einrichtung</code>, Werkzeug <code>liste_einrichtung</code>).
      </p>
    </>
  ),
};
