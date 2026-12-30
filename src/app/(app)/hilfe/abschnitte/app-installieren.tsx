// Hilfe-Abschnitt „Als App installieren und Dateien teilen“ (Liste und Reihenfolge: ./index.ts).

import { AppInstallation } from "@/components/pwa/app-installation";
import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const AppInstallieren: HilfeAbschnitt = {
  id: "app-installieren",
  gruppe: "erste-schritte",
  titel: "Als App installieren und Dateien teilen",
  kurz: "Eigenes Symbol auf Startbildschirm oder Desktop; unter Android Dateien an die App teilen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die Immobilienverwaltung lässt sich wie eine App auf dem Startbildschirm ablegen; sie öffnet sich dann in
        einem eigenen Fenster ohne Adressleiste. Voraussetzung ist eine Verbindung über HTTPS. Daten werden dabei
        nicht auf dem Gerät gespeichert: Ohne Internetverbindung erscheint nur ein Hinweis „Keine Verbindung“.
      </p>
      <div className="rounded-lg border border-rand bg-flaeche-2/50 px-3.5 py-3">
        <AppInstallation />
      </div>
      <p>
        Bietet Ihr Browser die Installation direkt an, genügt der Knopf <strong>Als App installieren</strong> (auch
        unter <strong>Einstellungen › Allgemein › App</strong>). Sonst geht es von Hand:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Android (Chrome):</strong> Menü ⋮ → <strong>Zum Startbildschirm hinzufügen</strong> bzw.{" "}
          <strong>App installieren</strong>.
        </li>
        <li>
          <strong>iPhone und iPad (Safari):</strong> Teilen-Symbol → <strong>Zum Home-Bildschirm</strong>.
        </li>
        <li>
          <strong>Computer (Chrome, Edge):</strong> Symbol „App installieren“ rechts in der Adressleiste oder Menü →{" "}
          <strong>Installieren</strong>.
        </li>
      </ul>
      <p>
        <strong>Leiste am Handy:</strong> Unten stehen <strong>Start</strong>, <strong>Wohnungen</strong>, <strong>Hinzufügen</strong>,{" "}
        <strong>Suche</strong> und <strong>Menü</strong>. „Hinzufügen“ (ab der Rolle Bearbeiter) führt zu Beleg oder Dokument, Mietzahlung, Aufgabe,
        Schaden, Zählerstand und Anfahrt. Bei der Mietzahlung wählen Sie zuerst den Mieter, dann öffnet sich gleich das Formular. In Formularen macht die Leiste den Knöpfen unten Platz; das Menü öffnen Sie dort oben links.
      </p>
      <p>
        <strong>Dateien ansehen:</strong> In der installierten App und am Handy öffnen sich Dateien in einer eigenen Ansicht.{" "}
        <strong>Zurück</strong> führt dorthin, wo Sie waren, <strong>Herunterladen</strong> speichert die Datei auf dem Gerät. Bilder
        vergrößern Sie durch Antippen. Ein PDF zeigt das Handy meist nicht innerhalb der Ansicht: <strong>Anzeigen</strong> öffnet es dann im
        ganzen Fenster, mit der Zurück-Geste kommen Sie wieder in die Ansicht. <strong>Teilen</strong> gibt es an ein anderes Programm,
        etwa Mail oder die PDF-App; der Knopf erscheint nur, wenn Ihr Browser das kann. Am Rechner öffnet sich eine Datei wie gewohnt in einem neuen Tab.
      </p>
      <p>
        <strong>Teilen an die App (nur Android):</strong> Nach der Installation steht „Immobilien“ im Teilen-Menü
        anderer Apps. Ein geteiltes PDF oder Foto (auch Text- und WebP-Dateien, bis zu 10 Dateien, je höchstens 25 MB, zusammen höchstens 60 MB je Teilen)
        landet in Ihrem persönlichen <strong>Eingang</strong>. Auf dem iPhone und am Computer gibt es dieses
        Teilen-Ziel nicht; dort legen Sie Dateien auf der Seite <strong>Eingang</strong> über{" "}
        <strong>Dateien in den Eingang legen</strong> ab. Teilen und den Eingang gibt es ab der Rolle Bearbeiter.
      </p>
      <p>
        Im <strong>Eingang</strong> ordnen Sie jeden Eintrag mit <strong>Zuordnen</strong> einem Wohnobjekt, einer
        Einheit, einem Mietverhältnis oder einer Abrechnung zu (mit Titel, Kategorie, Datum und bei einer Abrechnung
        der Rolle). Daraus wird ein gewöhnliches Dokument am gewählten Ort; der Eintrag verschwindet aus dem Eingang.
        Eine Rechnung oder Quittung buchen Sie mit <strong>Als Beleg buchen</strong> direkt: Ort und Buchungsangaben
        eintragen, dann entstehen Dokument und Buchung zusammen (siehe{" "}
        <Verweis imText href="#beleg-buchen">Beleg beim Buchen</Verweis>
        ).
        Gehören mehrere Fotos zu einem Schreiben, verbindet <strong>Fotos zu einem PDF zusammenfügen</strong> sie zu einem
        Eintrag (gerade gemeinsam geteilte sind vorgewählt; bis zu 30 Fotos, zusammen 100 MB). Beim Ablegen über{" "}
        <strong>Dateien in den Eingang legen</strong> geht das gleich mit <strong>Als ein Dokument (PDF) ablegen</strong>.
        <strong> Verwerfen</strong> entfernt einen Eintrag. Den Eingang sieht nur, wer die Dateien geteilt hat; Einträge,
        die 30 Tage liegen bleiben, werden automatisch entfernt. Höchstens 50 Einträge können offen sein. Die
        Seitenleiste zeigt den Eingang als Reiter unter <strong>Post &amp; Dokumente</strong>, mit der Zahl der offenen Einträge am
        Menüpunkt und am Reiter, sobald etwas darin liegt.
      </p>
      <p>
        Waren Sie beim Teilen nicht angemeldet, führt die App zur Anmeldung – das Geteilte ist dann verloren. Bitte
        nach der Anmeldung noch einmal teilen.
      </p>
    </>
  ),
};
