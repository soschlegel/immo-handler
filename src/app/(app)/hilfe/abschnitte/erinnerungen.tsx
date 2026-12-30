// Hilfe-Abschnitt „Erinnerungen und Mitteilungen“ (Paket „erinnerungen“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Erinnerungen: HilfeAbschnitt = {
  id: "erinnerungen",
  gruppe: "erste-schritte",
  titel: "Erinnerungen und Mitteilungen",
  kurz: "Was steht an: Glocke, Seite mit fälligen Aufgaben, Fristen und Rückständen, Mitteilung am Gerät.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Ganz oben auf der Übersicht steht <strong>Als Nächstes</strong>: höchstens fünf Punkte, das Dringendste zuerst, je mit einem Knopf zur
        Stelle, an der es weitergeht. Zuerst kommen offene Notfälle, dann Fristen mit Rechtsfolge (abgelaufen oder in höchstens sieben Tagen), dann Geld
        (Mietrückstand, abgelaufene Zahlungsfrist, fehlende Kaution), überfällige Aufgaben, wartende Mieter und Interessenten, alles
        Weitere nach Termin (auch Kündigungstermine unter „Versorger &amp; Wartung“) und zuletzt „Umsätze zu prüfen“ aus dem Kontoabgleich. E-Mails ohne Ort stehen dort nicht, sie eilen nie; Sie finden sie unter „Was steht an“ und in der Karte „Neueste E-Mails“. Gibt es mehr als fünf Punkte, werden ab drei
        gleichartige zu einer Zeile („3 Mieter im Rückstand“). Was oben steht, wiederholen die Karten darunter nicht. „Alle anzeigen“ führt zu{" "}
        <strong>Was steht an</strong>.
      </p>
      <p>
        <strong>Erledigt oder gelesen?</strong> Eine Aufgabe haken Sie mit <strong>Erledigt</strong> direkt in beiden Listen ab; „Rückgängig machen“ steht danach
        10 Sekunden lang unten. <strong>Als gelesen</strong> nimmt nur die Zahl an der Glocke weg, der Punkt bleibt stehen. Bei einem
        Kündigungstermin nimmt <strong>Diesmal nicht kündigen</strong> den Punkt weg, bis der nächste Termin ansteht. Andere Fristen, die die App
        berechnet, lassen sich nicht abhaken: Der Knopf führt dorthin, wo Sie sie erledigen. Beim Sprung zu einer Aufgabe, einem Vertrag oder einem Darlehen
        ist der Eintrag kurz hervorgehoben.
      </p>
      <p>
        Die App meldet sich von selbst, wenn etwas ansteht. Die <strong>Glocke</strong> oben in der Seitenleiste (am
        Handy in der Kopfzeile) zeigt die Zahl der ungelesenen Hinweise und führt zur Seite{" "}
        <strong>Was steht an</strong>. Dort stehen die Hinweise in Gruppen: <strong>Neu</strong> (Wochenübersicht,
        ausgeglichene Rückstände), <strong>Überfällig</strong>, <strong>Diese Woche</strong> (bis Sonntag) und{" "}
        <strong>Später</strong>. Ein Klick auf einen Hinweis öffnet die passende Seite und markiert ihn als gelesen;
        „Als gelesen“ und „Alle gelesen“ gehen auch ohne Öffnen. Ab drei gleichartigen Hinweisen steht dort nur eine Zeile, etwa „15 Nebenkostenabrechnungen mit Frist
        31.12.2026“: Ein Klick klappt sie auf, dann stehen die einzelnen wie sonst da. „Als gelesen“ an dieser Zeile gilt für alle darin; „Erledigt“ gibt es nur
        an der einzelnen Aufgabe. Die Glocke zählt weiter jeden Hinweis. Danach steht unten 10 Sekunden lang <strong>Rückgängig machen</strong>: Es setzt genau die eben markierten Hinweise wieder auf ungelesen. Unter <strong>Außerdem offen</strong> stehen Aufgaben der nächsten sieben Tage und Sammelpunkte (Umsätze zu prüfen, E-Mails ohne Ort), für die sich die Glocke nicht meldet.
      </p>
      <p>Woran erinnert wird (je Person einzeln abschaltbar):</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Aufgaben</strong> ab dem Fälligkeitstag, bis sie erledigt sind. Hat die App eine Aufgabe zum Auszug selbst angelegt („Kaution abrechnen“,
          Nebenkosten) und steht die Frist dazu schon da, erscheint nur die Frist; die Aufgabe bleibt in der Aufgabenliste.
          Ebenso auf der Übersicht: Steht die Abrechnung unter „Als Nächstes“ oder „Offene Abrechnungen“, fehlt ihre Aufgabe unter „Offene Aufgaben“ und zählt dort nicht mit.
        </li>
        <li>
          <strong>Kündigungstermine von Verträgen</strong> – Vorlauf 30 Tage, einstellbar bis 90; nicht bei Verträgen, die
          weiterlaufen sollen (siehe „Aufgaben, Versorger und Wartung“).
        </li>
        <li>
          <strong>Mietrückstände</strong>, sobald ein Mietverhältnis nach der Schonfrist des Mietkontos im Rückstand ist,
          und einmal „ausgeglichen“, wenn es bezahlt ist.
        </li>
        <li>
          <strong>Fristen</strong>: Ende der Zinsbindung (ab zwölf Monate vorher), Ablauf des Energieausweises (ab 90
          Tage vorher und danach, bis ein gültiger Ausweis eingetragen ist), Ende eines befristeten Mietverhältnisses (ab 90 Tage vorher) und die Frist der
          Nebenkostenabrechnung (31.12. des Folgejahres; Hinweis 90, 30 und 7 Tage vorher, solange keine Abrechnung für
          das Jahr „versendet“ oder „erledigt“ ist).
        </li>
        <li>
          <strong>Speicher für Dateien von Mietern</strong> (nur Administratoren, nur mit eigener Mieter-Adresse), wenn Fotos oder Nachweise abgelehnt wurden,
          weil auf dem Server zu viele auf die Übernahme warten.
        </li>
        <li>
          <strong>Wochenübersicht</strong> montags ab 7 Uhr: was bis Sonntag ansteht, offene Rückstände und neue Dateien
          im Eingang.
        </li>
      </ul>
      <p>
        Jede Person bekommt nur Hinweise zu den Objekten, die sie sieht; Kaufkandidaten zählen nicht, Mieter bekommen
        davon nichts. Die App prüft alle 15 Minuten; „Jetzt prüfen“ auf der Seite gleicht sofort ab, nach einer
        neuen Zuordnung durch einen Administrator geschieht das beim nächsten Seitenaufruf von selbst. Fällt der Anlass weg
        (Miete bezahlt), verschwindet der Hinweis beim nächsten Prüfen; bei einer erledigten Aufgabe und bei „Diesmal nicht kündigen“ sofort. „Als Nächstes“ rechnet bei jedem Aufruf neu.
      </p>
      <p>
        <strong>Mitteilung am Gerät:</strong> Unter <strong>Einstellungen › Erinnerungen</strong> schalten Sie
        Mitteilungen auf dem Gerät ein, das Sie gerade benutzen (der Browser fragt um Erlaubnis), sehen die
        angemeldeten Geräte, entfernen alte und senden eine Probemitteilung. Auf dem iPhone und iPad geht das nur in
        der installierten App (siehe „Als App installieren“). Zwischen 21 und 7 Uhr
        (Ruhezeit, einstellbar) kommt nichts; danach gebündelt, etwa „3 neue Hinweise“. Einzige Ausnahme: Meldet ein Mieter
        einen Notfall, kommt die Mitteilung sofort und auch in der Ruhezeit, solange „Schadensmeldung eines Mieters“
        eingeschaltet ist. Ein <strong>offener Notfall</strong> erinnert jeden Morgen ab 7 Uhr (nach der Ruhezeit) noch einmal, bis
        jemand beauftragt ist, ein Termin steht, der Schaden abgeschlossen oder die Dringlichkeit herabgesetzt ist. Die Texte sind neutral („Ein
        Mietverhältnis ist im Rückstand“) und nennen weder Mieter noch Beträge, weil sie über den Push-Dienst des
        Browser-Herstellers laufen und auf dem Sperrbildschirm stehen; Einzelheiten stehen in der App. Hinweise, die
        beim Öffnen von „Was steht an“ oder mit „Jetzt prüfen“ entstehen, sehen Sie gerade selbst – dafür kommt keine
        Mitteilung mehr nach. Wird ein Hinweis später dringender (etwa die Nebenkostenfrist 30 statt 90 Tage vorher),
        kommt dafür wie gewohnt eine Mitteilung. Wer es anders
        möchte, schaltet für sich „Mitteilungen mit Einzelheiten“ ein. Administratoren können Mitteilungen am Gerät für
        die ganze Installation abschalten.
      </p>
      <p>
        <strong>Mitteilungen an Mieter:</strong> Mieter mit Zugang können sich in ihrem Bereich unter „Konto“ auf ihrem Gerät melden
        lassen, wenn es Neues zu ihrer Schadensmeldung gibt (Status, Termin oder Ihre Mitteilung, auch über einen API-Key). Der Text
        ist immer derselbe und nennt nichts aus der Meldung; mehrere Änderungen kurz nacheinander ergeben eine Mitteilung, zwischen 21
        und 7 Uhr kommt keine, sie folgt am Morgen. Administratoren schalten das unter Einstellungen › Erinnerungen ab; dann bleibt der
        Hinweis im Mieterbereich.
      </p>
      <p>
        Über einen API-Key liest ein Programm oder KI-Assistent die eigenen Hinweise (REST <code>/api/v1/erinnerungen</code>,
        MCP <code>liste_erinnerungen</code>) – etwa auf die Frage „Was steht an?“. Gelesen markieren und Einstellungen
        nur in der Web-Oberfläche.
      </p>
    </>
  ),
};
