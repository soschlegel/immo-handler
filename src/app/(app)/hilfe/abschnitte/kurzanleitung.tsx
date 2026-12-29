// Hilfe-Abschnitt „Kurzanleitung“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kurzanleitung: HilfeAbschnitt = {
  id: "kurzanleitung",
  gruppe: "erste-schritte",
  titel: "Kurzanleitung",
  kurz: "Aufbau der App, Seitenleiste, Erscheinungsbild und Rollen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die Immobilienverwaltung bündelt Wohnobjekte, Einheiten, Mietverhältnisse, Abrechnungen,
        Dokumente und die E-Mails der Hausverwaltung an einem Ort.
      </p>
      <p>
        Links in der Seitenleiste finden Sie elf Bereiche: <strong>Übersicht</strong>, unter Bestand{" "}
        <strong>Objekte</strong> (Wohnobjekte und Einheiten), <strong>Mieter</strong> und <strong>Kontakte</strong>{" "}
        (Hausverwaltungen und Eigentümer), unter Geld <strong>Buchungen</strong> (mit Darlehen, Grundsteuer und
        Kontoabgleich), <strong>Abrechnungen</strong> (Nebenkosten und Hausgeld), <strong>Auswertungen</strong> und <strong>Steuer</strong>{" "}
        (Steuer-Report und Jahresmappe), unter Vorgänge <strong>Aufgaben</strong> (mit Schäden sowie Versorger &amp; Wartung) und{" "}
        <strong>Post</strong> (Postfach und Eingang) sowie <strong>Kaufkandidaten</strong>. Zusammengehörige Seiten
        wechseln Sie über die Reiter oben auf der Seite; ihre Adressen sind dieselben wie früher. Die Suche steht fest
        oben, Einstellungen und Hilfe fest unten; ist der Bildschirm niedrig, scrollt die Leiste dazwischen für sich.
      </p>
      <p>
        Lange Beschreibungen und Notizen in Listen (Buchungen, Dokumente, Abrechnungsposten, Aufgaben, Verträge,
        Zählerstände, Kontakte) sind nach drei Zeilen gekürzt; <strong>mehr anzeigen</strong> klappt den ganzen Text
        auf, <strong>weniger</strong> wieder zu. Der vollständige Text steht außerdem auf der jeweiligen Detailseite
        bzw. beim Bearbeiten.
      </p>
      <p>
        <strong>Reiter</strong> (z. B. an einer Einheit oder unter Buchungen) stehen in der Adresse: Ein Lesezeichen
        oder „Zurück“ aus einem Dokument führt wieder auf denselben Reiter. An der Einheit lädt jeder Reiter erst beim
        Öffnen. Die Einheit hat fünf Reiter: <strong>Überblick</strong> (mit Versorger &amp; Wartung und Aufgaben),{" "}
        <strong>Vermietung</strong> (Mietverhältnisse, Selbstnutzung, Übergaben), <strong>Geld</strong> (Buchungen,
        Darlehen, Grundsteuer, Abschreibung, Abrechnungen), <strong>Zähler &amp; Dokumente</strong> (mit E-Mails) und{" "}
        <strong>Exposé</strong>; bei Kaufkandidaten und gekauften Einheiten mit Kaufrechnung dazu{" "}
        <strong>Kauf</strong>. Ältere Lesezeichen auf frühere Reiter (z. B. „Zähler“) führen an die passende Stelle.
      </p>
      <p>
        <strong>Mietverhältnis:</strong> Die Seite hat sechs Reiter. <strong>Übersicht</strong> zeigt, was offen ist (Rückstand, Mahnung, Kündigung,
        Abrechnung, Schäden, Aufgaben; jede Zeile führt an ihre Stelle), Saldo und nächste Fälligkeit, dazu Mieter, Vertragsdaten und weitere
        Kontakte. <strong>Geld</strong>: Mietkonto, Mahnungen, Mietanpassung, Miete, Kaution und Bankverbindung. <strong>Vertrag</strong>: Mietvertrag,
        Übergaben, Kündigung und Auszug, Wohnungsgeberbestätigung. Dazu <strong>Abrechnungen</strong>, <strong>Dokumente &amp; Post</strong> und{" "}
        <strong>Vorgänge</strong> (Schäden, Aufgaben). Am Handy wischen Sie die Leiste zur Seite. Ältere Links führen auf den passenden Reiter.
      </p>
      <p>
        <strong>Kopfzeile je Wohnung:</strong> Über allen Seiten zu einer Einheit steht dieselbe Leiste: oben Einheit und Wohnobjekt, darunter{" "}
        <strong>Wohnung</strong>, <strong>Mieter</strong>, <strong>Mietvertrag</strong>, <strong>Mietkonto</strong> und{" "}
        <strong>Neuvermietung</strong>. Ein Klick wechselt, die offene Stelle ist markiert. Gemeint ist das laufende Mietverhältnis, sonst das
        nächste, sonst das letzte; stehen Sie auf einem früheren oder künftigen, gilt dieses. Weitere finden Sie unter{" "}
        <strong>Alle Mieter</strong>. Fehlt etwas und passt es zum Stand, steht dort der nächste Schritt, z. B.{" "}
        <strong>Mietvertrag erstellen</strong>. Im Menü ist auf all diesen Seiten <strong>Objekte</strong> aktiv.
      </p>
      <p>
        <strong>Anlegen und Bearbeiten:</strong> Einträge wie Buchungen, Aufgaben, Verträge oder Kontakte öffnen rechts
        neben der Liste. Die Liste bleibt bedienbar, der gewählte Eintrag ist markiert; ein Klick auf einen anderen Eintrag
        wechselt dorthin. Am Handy und in schmalen Fenstern füllt das Formular den Bildschirm, oben führt{" "}
        <strong>Zurück</strong> zur Liste. Große Formulare (z. B. Mietverhältnis, Wohnobjekt, Abrechnung) haben eine eigene
        Seite mit Abschnitten. Beides steht in der Adresse: Neu laden zeigt dasselbe Formular, „Zurück“ im Browser schließt
        es, und die Adresse lässt sich als Lesezeichen speichern. Kurze Fragen und das Löschen bleiben kleine Fenster.
      </p>
      <p>
        <strong>Filter:</strong> Die Wahl eines Orts über einer Liste gilt sofort, die übrigen Filter bleiben und wirken mit
        „Anwenden“. Ist daneben ein Formular mit ungespeicherten Eingaben offen, fragt die App vorher.
      </p>
      <p>
        <strong>Speichern:</strong> Nach dem Speichern erscheint unten kurz eine Rückmeldung (z. B. „Gespeichert“), und der
        Eintrag ist in der Liste einen Moment markiert. Haben Sie etwas eingegeben und verlassen das Formular ohne zu
        speichern, fragt die App <strong>Änderungen verwerfen?</strong>; beim Neuladen oder Schließen des Fensters fragt der
        Browser. <strong>Abbrechen</strong> verwirft die Eingaben sofort, ohne Rückfrage. Kleine Fenster mit Eingaben schließen
        nur über „Abbrechen“ oder das Kreuz. Hat inzwischen jemand anderes
        denselben Eintrag geändert, bleiben Ihre Eingaben stehen, das Formular zeigt den neuen Stand mit einem Hinweis, und
        Sie speichern nach dem Prüfen erneut. Beim{" "}
        <strong>Löschen</strong> nennt die Rückfrage, was mitgeht (z. B. Szenarien und Besichtigungen eines
        Wohnobjekts, Zugänge zu einem Eigentümer oder Verweise auf ein Dokument als Beleg).
      </p>
      <p>
        <strong>Mehrere Einträge nacheinander:</strong> Beim Anlegen neben der Liste gibt es auch{" "}
        <strong>Anlegen und weiterer Eintrag</strong>. Der Eintrag wird gespeichert und in der Liste markiert, das Formular
        bleibt offen. Stehen bleibt nur, was sich wiederholt (bei Buchungen Ort, Datum und Art, bei der Grundsteuer das Jahr);
        Betrag, Kategorie und Beleg sind wieder leer.
      </p>
      <p>
        <strong>Ort wählen:</strong> Wo Sie ein Objekt oder eine Einheit auswählen, stehen die Einheiten eingerückt unter ihrem
        Wohnobjekt; auch das Wohnobjekt selbst lässt sich antippen, wo das vorgesehen ist. Bei vielen Einträgen hilft das
        Suchfeld (z. B. „Linden 4“). Am Handy kommt die Auswahl als Blatt von unten. Mit der Tastatur: Pfeiltasten, Eingabe,
        Escape.
      </p>
      <p>
        <strong>Knöpfe am Handy:</strong> Oben auf der Seite steht die Aktion, die gerade passt. Alles Weitere, auch Beenden und Löschen, öffnet{" "}
        <strong>⋯</strong> daneben. <strong>Filter</strong> öffnet alle Filter einer Liste; aktive stehen darunter und lassen sich einzeln wegtippen. Das{" "}
        <strong>i</strong> neben dem Titel erklärt die Seite.
      </p>
      <p>
        <strong>Listen am Handy</strong> zeigen Karten statt breiter Tabellen; Bearbeiten und Löschen stecken hinter den drei
        Punkten. Am Rechner blenden Listen neben einem offenen Formular weniger wichtige Spalten aus und die Filter klappen ein;
        die Angaben stehen dann unter dem Titel.
      </p>
      <p>
        Unten in der Seitenleiste, neben der Versionsnummer, wählen Sie helles oder dunkles Erscheinungsbild;
        abmelden können Sie über Ihren Namen unten in der Seitenleiste.
      </p>
      <p>
        Rollen: <strong>Betrachter</strong> sehen alles, <strong>Bearbeiter</strong> dürfen zusätzlich anlegen
        und ändern, <strong>Administratoren</strong> dürfen außerdem löschen und verwalten Nutzer und
        Einstellungen.
      </p>
    </>
  ),
};
