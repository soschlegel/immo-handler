// Hilfe-Abschnitt „Zähler und Übergabeprotokoll“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";
import { Verweis } from "@/components/ui/verweis";

export const ZaehlerUebergabe: HilfeAbschnitt = {
  id: "zaehler-uebergabe",
  gruppe: "mieter",
  titel: "Zähler und Übergabeprotokoll",
  kurz: "Zähler und Ablesungen; Übergabeprotokoll bei Ein- und Auszug.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Im Reiter <strong>Zähler &amp; Dokumente</strong> einer Einheit legen Sie Strom-, Gas-, Wasser- und Wärmezähler sowie
        Heizkostenverteiler mit Zählernummer an; die Einheit (kWh, m³, Einheiten) ist je Art vorgegeben und änderbar.
        Zähler fürs ganze Haus (z. B. Treppenhauslicht) stehen als <strong>Allgemeinzähler</strong> im Reiter{" "}
        <strong>Einheiten</strong> des Wohnobjekts. Mit <strong>Stand erfassen</strong> tragen Sie Ablesungen mit Datum ein; die Liste zeigt die Stände
        neueste zuerst mit dem Verbrauch seit dem vorherigen Stand; ältere klappen auf. Ist ein Stand niedriger als der letzte frühere (etwa
        nach einem Zählertausch oder Überlauf), ist das erlaubt, verlangt aber eine Notiz und wird gekennzeichnet. Einen
        Zähler mit Ständen löschen Sie nicht, sondern setzen „ausgebaut am“.
        Zu einem Stand können Sie ein <strong>Foto der Ablesung</strong> hochladen (am Handy auch mit der Kamera; JPEG, PNG
        oder WebP). Es liegt als Dokument „Protokoll“ am Ort des Zählers, erscheint als kleines Bild in der Liste und öffnet
        sich mit einem Klick; beim Löschen des Stands bleibt das Dokument erhalten.
      </p>
      <p>
        Bei Ein- und Auszug nehmen Sie am Mietverhältnis im Reiter <strong>Vertrag</strong> unter <strong>Übergaben</strong> ein Protokoll auf – gedacht
        fürs Handy vor Ort: Angaben, Zählerstände (der letzte Stand steht als Hinweis daneben, fehlende Zähler legen Sie
        direkt an), Schlüssel (sind sie an der Einheit gepflegt, stehen Art und Anzahl als Vorschlag da – bitte nachzählen), Räume mit Zustand, Mängeln und Fotos aus der Kamera, Zusammenfassung, zum Schluss
        unterschreiben Vermieter und Mieter mit dem Finger auf dem Bildschirm. Jeder Schritt wird beim Weitergehen sofort
        gespeichert; einen angefangenen Entwurf setzen Sie später fort oder verwerfen ihn. Ändert sich nach dem
        Unterschreiben noch etwas, werden beide Unterschriften zurückgesetzt. <strong>Am Übergabeort ist eine
        Internetverbindung nötig; die App speichert nichts offline.</strong> Fotos: JPEG, PNG oder WebP, je Foto
        höchstens 25 MB und 250 Megapixel (Handyfotos bis 200 MP passen), höchstens 40 je Protokoll. Ein Bild, das sich
        nicht ins PDF setzen lässt, steht dort als Vermerk „Bild zu groß, nicht im PDF“.
      </p>
      <p>
        Mit <strong>Abschließen</strong> (nach Rückfrage) werden die Zählerstände mit der Quelle „Übergabe“ an den
        Zählern gespeichert; danach lässt sich das Protokoll von niemandem mehr ändern. Je Mietverhältnis gibt es
        höchstens ein abgeschlossenes Einzugs- und ein Auszugsprotokoll. Beim Abschließen entsteht außerdem ein{" "}
        <strong>PDF</strong> mit Fotos und beiden Unterschriften, das als Dokument „Protokoll“ am Mietverhältnis liegt und
        für den Mieter freigegeben ist; WebP-Fotos erscheinen darin nur als Hinweis mit Dateinamen. Fehlt das PDF (bei
        älteren Protokollen oder nach Löschen des Dokuments), legen Sie es auf der Seite des Protokolls mit{" "}
        <strong>PDF erzeugen</strong> an. Die <strong>Druckansicht</strong> drucken Sie
        über den Browser oder speichern sie dort als PDF. Die Unterschrift am Gerät ist ein gespeichertes Bild, keine
        rechtlich bindende (qualifizierte) elektronische Signatur; wer das braucht, druckt das Protokoll aus und lässt es
        zusätzlich auf Papier unterschreiben.
      </p>
      <p>
        <strong>Unterschriften auf Papier</strong> (ab 0.2.24): Liegt ein Protokoll schon unterschrieben auf Papier vor –
        etwa ein altes Protokoll, das Sie nachtragen oder ein KI-Assistent abgeschrieben hat –, wählen Sie im letzten
        Schritt <strong>Unterschriften liegen auf Papier vor</strong>. Pflicht ist ein kurzer Hinweis (wer wo
        unterschrieben hat, wo das Original liegt), dazu optional das Datum der Unterschrift und der Scan, wenn er als
        Dokument am Mietverhältnis liegt. Dann schließen Sie ohne Unterschriften am Gerät ab; in Ansicht und PDF steht
        „Auf Papier unterschrieben am … (siehe Dokument …)“. Schon gezeichnete Unterschriften entfallen dabei.
      </p>
      <p>
        <strong>Vom Assistenten eingetragen</strong> (ab 0.2.24): Mit einem Schreib-Key kann ein Programm oder
        KI-Assistent über REST bzw. MCP einen Entwurf anlegen und ändern – Angaben, Räume mit Zustand und Mängeln,
        Schlüssel, Zählerstände, Bemerkungen und Fotos (Ablauf unter{" "}
        <Verweis imText href="#api-keys">API-Keys, REST und MCP</Verweis>). Solche Entwürfe tragen am
        Mietverhältnis und auf der Seite des Protokolls den Hinweis <strong>„von Assistent/Programm eingetragen – bitte
        prüfen“</strong>. Vergleichen Sie die Angaben mit dem Original, bevor Sie abschließen.
      </p>
      <p>
        Lesen dürfen alle Personen der Verwaltung; Zähler und Stände anlegen und ändern Bearbeiter und Administratoren,
        auch über API-Keys. Entwürfe anlegen, ändern und Fotos hinzufügen geht ab der Rolle Bearbeiter in der Oberfläche
        und mit Schreib-Key; unterschreiben, Fotos entfernen, verwerfen und abschließen nur in der Web-Oberfläche. Ein abgeschlossenes Protokoll löscht
        nur ein Administrator, samt seinen Zählerständen und Fotos. Mieter sehen im Mieter-Bereich die abgeschlossenen
        Protokolle ihres Mietverhältnisses mit Fotos und Unterschriften, aber keine Entwürfe und keine sonstigen
        Zählerstände.
      </p>
    </>
  ),
};
