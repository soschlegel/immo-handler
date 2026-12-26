// Hilfe-Abschnitt „Schäden und Reparaturen“ (Paket „schaeden“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Schaeden: HilfeAbschnitt = {
  id: "schaeden",
  gruppe: "mieter",
  titel: "Schäden und Reparaturen",
  kurz: "Schaden erfassen oder vom Mieter gemeldet bekommen, Verlauf, Handwerker und Termin, Kosten, Versicherung, Schreiben.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Aufgaben › Schäden</strong> stehen alle Schäden, offene zuerst, darin die dringendsten; dieselbe Liste erscheint
        am Wohnobjekt im Reiter <strong>Vorgänge</strong> (mit seinen Einheiten), an der Einheit und am Mietverhältnis (ebenfalls <strong>Vorgänge</strong>). <strong>Schaden erfassen</strong> braucht nur
        Ort und Titel, alles andere lässt sich nachtragen. Ein Schaden ist keine Aufgabe: Auf seiner Seite legen Sie bei Bedarf eine
        verknüpfte an, beide haben ihren eigenen Status.
      </p>
      <p>
        <strong>Meldung durch den Mieter.</strong> Mieter mit Zugang melden Schäden selbst, mit Dringlichkeit und bis zu sechs Fotos –
        solange ihr Mietverhältnis läuft, höchstens zehn Meldungen am Tag. Titel und Beschreibung bleiben, wie der Mieter sie
        geschrieben hat; Dringlichkeit und Kategorie ändern Sie über <strong>Einordnen</strong>. Der Mieter sieht den Status, Tag und
        Zeitfenster des Termins und was Sie unter <strong>Mitteilung an den Mieter</strong> schreiben. Ändert sich etwas davon,
        auch über einen API-Key, steht auf seiner Übersicht „Neues zu Ihrer Meldung“ mit deren Titel, bis er sie öffnet; hat er es in seinem Bereich
        eingeschaltet, meldet sich auch sein Gerät mit einem festen Satz ohne Inhalt. Er sieht nie: interne
        Notizen, Kosten, wer kommt, Kostenträger, Versicherung und Ihre Fotos; Dokumente nur, wenn Sie sie am Dokument
        ausdrücklich für Mieter freigeben. Eine E-Mail bekommt er dadurch nicht.
      </p>
      <p>
        <strong>Hinweise.</strong> Eine neue Meldung, eine Ergänzung des Mieters, offene Notfälle und Schäden, an denen sich seit 14
        Tagen nichts bewegt hat, erscheinen unter „Was steht an“ (einstellbar unter Einstellungen › Erinnerungen). „Neue Angaben des
        Mieters“ verschwindet, sobald Sie etwas in den Verlauf, einen Handwerker oder einen Termin eintragen. Geprüft wird alle 15
        Minuten. Meldet ein Mieter einen <strong>Notfall</strong>, kommt die Mitteilung aufs Gerät dagegen sofort und auch in Ihrer
        Ruhezeit – aber nur, wenn der Anlass „Schadensmeldung eines Mieters“ und Mitteilungen auf dem Gerät eingeschaltet sind.
        Ordnen Sie selbst einen Schaden als Notfall ein, gilt die Ruhezeit. Ein offener Notfall bleibt unter „Was steht an“, auch
        wenn der Mieter etwas nachreicht, und erinnert jeden Morgen erneut, bis jemand beauftragt ist oder ein Termin steht. Mieter werden bei „Notfall“ zusätzlich gebeten
        anzurufen – hinterlegen Sie dafür Ihre Telefonnummer beim Eigentümer bzw. unter Einstellungen.
      </p>
      <p>
        <strong>Handwerker und Kosten.</strong> Handwerker wählen Sie aus den Kontakten des Objekts und den allgemeinen Kontakten – bevorzugte mit
        passendem Gewerk stehen oben – oder legen ihn dabei neu am Objekt an. Angebot
        und Rechnung hängen als Dokumente am Schaden. <strong>Ausgabe buchen</strong> öffnet den gewohnten Dialog mit Ort,
        Beschreibung und Beleg; vorhandene Buchungen lassen sich verknüpfen. Steuerliche Angaben stehen weiterhin nur an der Buchung.
      </p>
      <p>
        <strong>Wer trägt die Kosten?</strong> Das legen Sie fest – die App bewertet es nicht und leistet keine Rechtsberatung. Bei
        „Mieter“ können Sie eine Forderung vormerken; gebucht wird nichts. Von dort führen Knöpfe zum Einbehalt aus der Kaution und
        zur Einnahme „Schadensersatz“. Bei einem <strong>Versicherungsfall</strong> halten Sie Vertrag, Schadennummer, Stand und
        erwartete Erstattung fest und buchen die Erstattung als Einnahme. Als „Erhaltene Erstattung“ zählt nur, was als Erstattung der
        Versicherung gebucht oder verknüpft ist, nicht der Schadensersatz des Mieters. Steht bei einer Einnahme noch nichts,
        fragt der Knopf <strong>Woher?</strong> unter „Kosten“ danach.
      </p>
      <p>
        <strong>Schreiben.</strong> „Auftrag schreiben“ erzeugt ein PDF an den Handwerker (als Auftrag oder als Bitte um ein Angebot,
        auf Wunsch mit Kostenrahmen und Fotos). Name und Telefon des Mieters stehen nur darin, wenn Sie es ankreuzen. „Termin
        ankündigen“ erzeugt das Schreiben an den Mieter. Beides sind Muster ohne Rechtsberatung, und
        verschickt wird dabei nichts. <strong>Auftrag per E-Mail</strong> öffnet stattdessen einen E-Mail-Entwurf an den Handwerker, mit
        gewählten Fotos als Anhang (siehe „E-Mails senden“).
      </p>
      <p>
        <strong>Löschen</strong> entfernt den Schaden mit Verlauf und Fotos; Buchungen, Dokumente und Aufgaben bleiben. Über API-Keys
        lassen sich Schäden lesen, anlegen und ändern, aber nicht löschen; Mitteilungen an den Mieter und Schreiben gibt es dort nicht.
      </p>
    </>
  ),
};
