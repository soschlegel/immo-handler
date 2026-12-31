// Hilfe-Abschnitt „Aufgaben und Verträge“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const AufgabenVertraege: HilfeAbschnitt = {
  id: "aufgaben-vertraege",
  gruppe: "finanzen",
  titel: "Aufgaben, Versorger und Wartung",
  kurz: "Aufgaben mit Fälligkeit und Zuständigen; Verträge mit Versicherungen, Versorgern und Firmen mit Laufzeit und Kündigungsfrist.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Unter <strong>Aufgaben</strong> halten Sie fest, was an einem Wohnobjekt oder einer Einheit zu tun ist – etwa
        „Heizung entlüften“ oder „Rauchmelder prüfen“. Jede Aufgabe hat einen Titel, einen Status (offen, in Arbeit,
        wartet, erledigt), eine Priorität, optional ein Fälligkeitsdatum, eine Kategorie, das betroffene Mietverhältnis
        (bei Einheiten) und einen <strong>zuständigen Kontakt</strong> aus den Kontakten des Wohnobjekts oder den allgemeinen, z. B.
        den Hausmeister. Die Liste zeigt zunächst die offenen Aufgaben, die fälligsten zuerst; Abzeichen markieren hohe
        Priorität, <strong>überfällige</strong> und <strong>bald fällige</strong> Aufgaben (in den nächsten sieben
        Tagen). Den Status ändern Sie direkt in der Zeile; beim Wechsel auf „erledigt“ wird das Datum festgehalten. Im
        Postfach legt <strong>Aufgabe aus dieser E-Mail</strong> eine Aufgabe mit Betreff und Ort der E-Mail an; die
        E-Mail steht danach an der Aufgabe. Ein Klick auf den Titel öffnet die Aufgabe mit allen zugeordneten E-Mails und Dokumenten; dorthin führen auch Suche, Mitteilungen und „Als Nächstes“. Aufgaben stehen auch im Reiter <strong>Vorgänge</strong> an
        Wohnobjekt, Einheit und Mietverhältnis; was dort offen ist, nennt „Was steht an“ auf der Übersicht. Laufende Verträge stehen im
        selben Reiter von Wohnobjekt und Einheit und gesammelt unter <strong>Versorger &amp; Wartung</strong> neben den Aufgaben.
      </p>
      <p>
        Unter <strong>Versorger &amp; Wartung</strong> (früher „Verträge“) erfassen Sie Versicherungen, Versorger, Wartungs- und Verwaltungsverträge mit
        Anbieter, Laufzeit, Kündigungsfrist in Monaten, automatischer Verlängerung und Jahreskosten – an einer Einheit,
        am Wohnobjekt oder übergreifend (z. B. Rechtsschutz). Als Beleg wählen Sie ein Dokument desselben Orts. Aus Ende
        und Frist ergibt sich der späteste Kündigungstermin; verlängert sich ein Vertrag automatisch, rechnet das
        Programm mit dem nächsten Ende. Liegt der Kündigungstermin in den nächsten 90 Tagen, erscheint das Abzeichen{" "}
        <strong>Kündigung bis …</strong>, und die Übersicht zeigt den Vertrag unter „Versorger &amp; Wartung“ oder „Als Nächstes“. Die
        Liste summiert die Jahreskosten. „Umlagefähig“ ist nur eine Angabe; es wird nichts automatisch gekündigt,
        gebucht oder in Abrechnungen übernommen. Mietverträge stehen nicht hier, sondern am Mietverhältnis im Reiter{" "}
        <strong>Vertrag</strong>.
      </p>
      <p>
        <strong>Nicht kündigen?</strong> Dafür gibt es zwei Wege, beide lassen sich wieder aufheben. <strong>Soll weiterlaufen</strong> (im Formular
        oder an der Zeile, am Handy hinter „⋮“) gilt dauerhaft: keine Hinweise auf Kündigungstermine mehr, am Vertrag steht „läuft weiter“.{" "}
        <strong>Diesmal nicht kündigen</strong> (an der Marke, unter „Als Nächstes“ und „Was steht an“) gilt nur für diesen Termin; nach der
        Verlängerung meldet sich der Vertrag zum nächsten Kündigungstermin wieder. Ändern Sie Ende, Frist oder Verlängerung und ergibt sich ein anderer
        Termin, gilt die Entscheidung nicht mehr. Direkt nach dem Klick steht unten „Rückgängig machen“.
      </p>
      <p>
        Lesen dürfen alle Personen der Verwaltung, anlegen und ändern Bearbeiter und Administratoren, löschen ebenfalls
        Bearbeiter und Administratoren über die Web-Oberfläche. Über API-Keys gibt es Aufgaben und Verträge zum Lesen
        und Schreiben, aber nicht zum Löschen. Mieter sehen weder Aufgaben noch Verträge. Eine Einheit, ein Wohnobjekt
        oder ein Mietverhältnis mit Aufgaben oder Verträgen lässt sich erst löschen, wenn diese entfernt sind.
      </p>
    </>
  ),
};
