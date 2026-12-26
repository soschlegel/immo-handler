// Hilfe-Abschnitt „Eingeschränkter Zugriff“ (Paket „zugang“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const EingeschraenkterZugang: HilfeAbschnitt = {
  id: "eingeschraenkter-zugriff",
  gruppe: "einrichtung",
  titel: "Eingeschränkter Zugriff für Eigentümer und Freigaben",
  kurz: "Personen, die nur eigene Objekte und einzeln freigegebene sehen; Freigabe je Objekt zum Lesen oder Bearbeiten; was Eigentümer mit Zugang zusätzlich dürfen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Einstellungen › Zugang</strong> legt ein Administrator je Person fest:{" "}
        <strong>Zugriff: alles</strong> (wie bisher) oder <strong>eingeschränkt</strong>. Das geht schon beim Einladen
        und später über <strong>Zugriff</strong> in der Zeile der Person. Bei eingeschränktem Zugriff wählt er die{" "}
        <strong>Eigentümer</strong>, für die die Person handelt, und gibt einzelne <strong>Wohnobjekte</strong> frei:{" "}
        <em>nur lesen</em> oder <em>lesen und bearbeiten</em>. Die Seite zeigt zusammengefasst, was die Person sieht.
        Änderungen gelten ab ihrer nächsten Anfrage – auch für eine geöffnete Sitzung und ihre API-Keys.
        Administratoren sehen immer alles.
      </p>
      <p>
        <strong>Was eine eingeschränkte Person sieht:</strong> die Einheiten, an denen einer ihrer Eigentümer einen
        Anteil hat, samt Mietverhältnissen, Abrechnungen, Dokumenten, Buchungen und allem anderen daran; die Einträge am
        Wohnobjekt (Buchungen, Dokumente, Aufgaben … am Objekt), wenn das Objekt ihrem Eigentümer gehört; und die
        freigegebenen Objekte ganz. Gehören ihr in einem Objekt nur einzelne Einheiten, sieht sie vom Objekt nur Name,
        Anschrift, Hausverwaltung, Kontakte und Energieausweis – fremde Einheiten und Einträge am Objekt nicht.
        Allgemeine Kontakte sieht sie, ändern kann sie sie nicht; gilt ein Kontakt auch für fremde Objekte, sieht sie davon nur ihre
        eigenen und ändert ihn erst, wenn sie alle seine Objekte sehen darf. Hat ein
        Objekt selbst keine Anteile und gehören seine Einheiten verschiedenen Eigentümern, sieht jeder von ihnen die
        Einträge am Objekt, ändern kann sie aber nur ein Administrator (oder wer das Objekt zum Bearbeiten freigegeben
        bekommen hat); bei genau einer Einheit oder gleichen Eigentümern aller Einheiten gehören sie wie bisher dazu. Alles
        andere verhält sich, als gäbe es es nicht: Listen, Summen, Übersicht, Suche, Finanzen, Steuer-Report und
        Jahresmappe („gesamt“ heißt dann „alle eigenen Objekte“) enthalten nichts Fremdes, ein direkter Aufruf zeigt
        „nicht gefunden“. Von anderen Eigentümern sieht sie nur den Namen. Ihr Konto zeigt unter{" "}
        <strong>Ihr Zugriff</strong> die Objekte.
      </p>
      <p>
        <strong>Rechte:</strong> Die Rolle bleibt die Obergrenze – ein Betrachter liest nur, ein Bearbeiter ändert und
        legt an, wo es eigen oder zum Bearbeiten freigegeben ist. Neue Wohnobjekte, die ein eingeschränkter Bearbeiter
        anlegt, gehören zu 100 % seinem Eigentümer (bei mehreren wählt er; die Anteile ändert weiter nur ein
        Administrator). An <strong>eigenen</strong> Objekten darf ein Bearbeiter zusätzlich: Dokumente, Abrechnungen,
        Mietverhältnisse, Einheiten und Protokolle löschen (nicht das Wohnobjekt), Mieter-Zugänge einrichten und sperren,
        die KI-Auswertung nutzen (auch per REST mit Schreib-Key, nicht über MCP), ein eigenes Gmail-Postfach auf dem
        Konto verbinden und die Versandwege ihres Eigentümers samt Standard am Objekt pflegen (siehe „E-Mails senden“). Für freigegebene Objekte gelten diese Zusatzrechte nicht. Eigenes Gmail ruft nur Post zu
        Adressen der eigenen Objekte ab, ordnet nur dorthin zu, und E-Mail-Regeln gelten dafür nicht; nicht zugeordnete
        Mails sehen nur die Person selbst und Personen mit uneingeschränktem Zugriff. E-Mail-Adressen, die sie an
        Mietern, Kontakten oder Hausverwaltungen einträgt, gelten für Postfächer anderer erst, wenn ein Administrator
        sie bestätigt hat (siehe „E-Mails aus Gmail“). E-Mail-Regeln anlegen, Personen, Eigentümer und Anteile,
        AuditLog und Einstellungen der Automatik bleiben Administratoren vorbehalten.
      </p>
      <p>
        <strong>Für Administratoren:</strong> Auf der Seite eines Eigentümers stehen die Personen, die für ihn handeln;
        am Wohnobjekt die Karte <strong>Wer sieht dieses Objekt</strong>.
      </p>
    </>
  ),
};
