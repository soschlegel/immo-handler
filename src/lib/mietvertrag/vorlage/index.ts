// Mustertext „Wohnraummietvertrag“ der App (Entscheidung des Eigentümers vom 19.12.2026): eigene Bausteine,
// eigenständig formuliert und am Gesetz orientiert. Jede inhaltliche Änderung am Text erhöht die Version; jeder
// Entwurf merkt sich die Version, mit der er angelegt bzw. erzeugt wurde.
//
// Fassungen: 1.0 (19.12.2026) Wohnung; 1.1 (20.12.2026) zusätzlich Mietsache „Haus“ mit Grundstück und dem
// Paragraphen „Garten, Wege und Wartung“ – der Text für Wohnungen ist bis auf die Neubau-Ausnahme gleich;
// 1.2 (24.12.2026) Mietsache mit der Anschrift der Einheit, Konto für die Miete nach der Regel aller Schreiben (Einheit,
// Wohnobjekt, Vermieter) – der Wortlaut ist gleich, nur die vorbelegten Angaben sind andere;
// 1.3 (26.12.2026) „Mietzeit und Kündigung“ nennt die gesetzlichen Kündigungsfristen (§ 573c Abs. 1 BGB) zusätzlich im Klartext; alle
// übrigen Texte sind wortgleich;
// 1.4 (26.12.2026) „Betriebskosten“: Umlageschlüssel je Kostenart, „wie in der Eigentümergemeinschaft“ (§ 556a Abs. 3 BGB) und die wahlweise
// Klausel für neu entstehende Kosten. Ohne diese drei Angaben ist der Text wortgleich zu 1.3; erzeugte Verträge ändern sich nicht;
// 1.5 (26.12.2026) „Betriebskosten“: wahlweise ein Absatz zum Strom der Wohnung aus einer Anlage des Hauses, der dann in der Vorauszahlung steckt.
// Ohne den Schalter ist der Text wortgleich zu 1.4 (Prüfsummen in ../strom.test.ts); erzeugte Verträge ändern sich nicht.

import type { Baustein, Kontext } from "../vertrag";
import { hausUndGrundstueck } from "./bausteine-haus";
import { betriebskosten, index, miete, mietsache, mietzeit, staffel, zahlung } from "./bausteine-miete";
import {
  betreten,
  erhaltung,
  kaution,
  kleinreparaturen,
  mehrereMieter,
  nutzung,
  rueckgabe,
  schluss,
  schoenheitsreparaturen,
  sondervereinbarungen,
  weitereRegelungen,
  zustand,
} from "./bausteine-nutzung";

export const VORLAGE = { version: "1.5", stand: "26.12.2026" } as const;

/** Reihenfolge der Paragraphen; ein Baustein liefert null, wenn er nach den Angaben entfällt. */
export const BAUSTEINE: ((k: Kontext) => Baustein | null)[] = [
  mietsache,
  mietzeit,
  miete,
  staffel,
  index,
  betriebskosten,
  zahlung,
  kaution,
  zustand,
  schoenheitsreparaturen,
  kleinreparaturen,
  erhaltung,
  hausUndGrundstueck,
  nutzung,
  betreten,
  rueckgabe,
  mehrereMieter,
  weitereRegelungen,
  sondervereinbarungen,
  schluss,
];

/** Hinweisblatt vor dem Vertrag (nicht Teil des Vertrags), auch Grundlage des Hinweises im Formular. */
export const HINWEISBLATT = {
  titel: "Hinweise zu diesem Vertragsmuster",
  kennzeichnung: "Dieses Blatt ist nicht Teil des Mietvertrags. Bitte vor der Unterschrift abtrennen.",
  absaetze: [
    `Der folgende Vertragstext ist ein Muster der App „Immobilienverwaltung“ (Vorlage ${VORLAGE.version}, Stand ${VORLAGE.stand}). ` +
      "Er wurde nicht anwaltlich geprüft.",
    "Die App leistet keine Rechtsberatung. Prüfen Sie den Vertrag vor der Verwendung sorgfältig und lassen Sie ihn im Zweifel " +
      "rechtlich prüfen, etwa durch eine Rechtsanwältin oder einen Rechtsanwalt.",
    `Mietrecht ändert sich durch Gesetze und Rechtsprechung. Der Text berücksichtigt den Stand vom ${VORLAGE.stand}; spätere ` +
      "Änderungen sind nicht berücksichtigt. Landesrecht (etwa zur Mietpreisbremse oder zu Rauchwarnmeldern) ist nur allgemein berücksichtigt.",
    "Vor Vertragsschluss: Energieausweis vorlegen (§ 80 Gebäudeenergiegesetz); in Gebieten mit Mietpreisbremse die Auskunft nach " +
      "§ 556g Abs. 1a BGB in Textform erteilen; Datenschutzhinweise übergeben (Art. 13 DSGVO). Sondervereinbarungen sind " +
      "unverändert übernommen und nicht geprüft.",
    "Bei einem Haus: Ob Gartenpflege, Winterdienst oder Wartung wirksam auf den Mieter übertragen werden können, hängt vom " +
      "Einzelfall und von örtlichen Satzungen ab. Was der Mieter selbst übernimmt, darf nicht zusätzlich als Betriebskosten abgerechnet werden.",
  ],
} as const;
