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
// Ohne den Schalter ist der Text wortgleich zu 1.4 (Prüfsummen in ../strom.test.ts); erzeugte Verträge ändern sich nicht;
// 1.6 (29.12.2026) Paragraph „Untervermietung, Tierhaltung …“ heißt „Belegung, Untervermietung, Tierhaltung …“ und beginnt mit einem Absatz zur Belegung
// (auf Wunsch mit der Zahl der Personen bei Einzug); der Satz zur Aufnahme naher Angehöriger ist dorthin gezogen. Alle übrigen Texte und die
// Paragraphennummern sind gleich (Prüfsummen in ../strom.test.ts); erzeugte Verträge ändern sich nicht;
// 1.7 (29.12.2026) drei feste Ergänzungen ohne Schalter: „Mietsache“ nennt die Namensschilder (eigener Absatz) und sagt, dass weitere Schlüssel auf
// Kosten des Mieters gehen; „Ende des Mietverhältnisses und Rückgabe“ verlangt die Reinigung mitvermieteter Teppichböden nur, wenn ihr Zustand es erfordert (Entscheidung des Eigentümers: keine starre Pflicht). Alle übrigen Absätze,
// Titel und Paragraphennummern sind gleich (Prüfsummen in ../strom.test.ts, Wortlaut in ../vorlage17.test.ts); erzeugte Verträge ändern sich nicht.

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

export const VORLAGE = { version: "1.7", stand: "29.12.2026" } as const;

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
