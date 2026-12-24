// Hilfe-Abschnitt „Erster Tag und alte Mietverhältnisse nachtragen“ (Paket „einstieg2“; Liste: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const ErsterTagNachtragen: HilfeAbschnitt = {
  id: "erster-tag-nachtragen",
  gruppe: "erste-schritte",
  titel: "Erster Tag und alte Mietverhältnisse nachtragen",
  kurz: "Personen gleich mit Zuordnung einladen, was leere Seiten sagen, und „Mietkonto führen ab“ für Mietverhältnisse, die schon länger laufen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Einladen mit Zuordnung.</strong> Unter Einstellungen › Zugang › <strong>Person einladen</strong> wählen Sie
        bei „Zugriff: eingeschränkt“ gleich die Eigentümer, für die die Person handelt, und auf Wunsch einzelne
        freigegebene Wohnobjekte (lesen oder bearbeiten). Ohne beides sieht die Person nach der Anmeldung nichts und kann
        kein Wohnobjekt anlegen – das Formular weist darauf hin, die Personenliste zeigt „ohne Zuordnung – sieht nichts“, die
        Seite <strong>Zugriff</strong> erklärt, was fehlt, und unter <strong>Einrichten</strong> steht die Person als
        nötiger Punkt. Nachholen lässt sich alles unter „Zugriff“.
      </p>
      <p>
        <strong>Leere Seiten.</strong> Wohnobjekte, Einheiten, Mieter und Abrechnungen sagen ohne Einträge, was dorthin
        gehört und wie man anfängt, mit dem passenden Knopf. Fehlt eine Voraussetzung, nennen sie die Reihenfolge („Erst ein
        Wohnobjekt anlegen“). Darf die Person nichts anlegen, steht dort derselbe Text wie auf der Übersicht: warum, und dass
        ein Administrator den Zugang unter Einstellungen › Zugang › Zugriff einrichtet. Einrichten meldet ohne Wohnobjekt
        nicht mehr „alles erledigt“.
      </p>
      <p>
        <strong>Mietkonto führen ab.</strong> Legen Sie ein Mietverhältnis an, das schon länger läuft (Beginn vor dem Vormonat), fragt das Formular, ab wann Sie das Mietkonto hier führen. Vorgabe ist der Erste des laufenden Monats;
        „ab Mietbeginn“ zählt dagegen alle Monate seit Beginn. Monate vor dem Startpunkt gelten als ausgeglichen: Sie
        erscheinen nicht als Rückstand, nicht in den Erinnerungen und nicht im Mahnwesen, Zahlungen davor zählen nicht. Ein
        Startpunkt mitten im Monat zählt den ganzen Monat. Optional tragen Sie einen <strong>Anfangsstand</strong> ein: einen
        Rückstand zu diesem Tag als Betrag (z. B. 120) oder ein Guthaben mit Minus (z. B. −50); er steht im Konto als
        „Übertrag aus der Zeit davor“. Ändern lässt sich beides später am Mietkonto mit „Konto führen ab …“; über REST und
        MCP heißen die Felder <code>kontoAb</code> und <code>kontoAnfangssaldoCent</code>. Nebenkostenabrechnung und
        Steuer-Report rechnen weiter aus den Buchungen. Ist das Mietkonto für die Mieter sichtbar, sehen sie denselben
        Startpunkt mit einem erklärenden Satz.
      </p>
      <p>
        <strong>Was steht an beim ersten Aufruf und nach neuer Zuordnung.</strong> Bei einem neuen Konto und sobald ein
        Administrator einer Person Eigentümer oder Freigaben zuordnet, entzieht oder ihre Rolle ändert, prüft die App ihre
        Objekte beim nächsten Seitenaufruf einmal sofort (Glocke und „Was steht an“), statt bis zum nächsten Lauf (alle 15
        Minuten) zu warten – ohne Mitteilung ans Gerät. Hinweise zu Objekten, die sie nicht mehr sieht, verschwinden damit
        auch aus dem Zähler der Glocke. Danach prüft die App wie gewohnt alle 15 Minuten; „Jetzt prüfen“ geht jederzeit.
      </p>
      <p>
        <strong>Neue Punkte unter Einrichten</strong> (für Administratoren): Wohnobjekte ohne Eigentümer (Schreiben nennen
        dann den Betreiber als Vermieter), Vermieter ohne Bankverbindung (je Eigentümer bzw. für die Betreiber-Angaben, nach
        derselben Regel wie die Schreiben, die sonst „auf das Ihnen bekannte Konto“ schreiben) und Personen mit
        eingeschränktem Zugriff ohne Zuordnung.
      </p>
      <p>
        <strong>Neue Vorauszahlung nach Kündigung.</strong> Sobald am Mietverhältnis ein Ende eingetragen ist – auch wenn es
        erst in einigen Monaten endet –, schlägt die Nebenkostenabrechnung keine neue Vorauszahlung mehr vor und nennt den
        Grund mit dem Datum.
      </p>
    </>
  ),
};
