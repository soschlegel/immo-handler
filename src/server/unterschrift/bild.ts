// Hochgeladene Unterschrift prüfen und vereinheitlichen (Paket „unterschrift“): PNG oder JPEG am Inhalt erkannt, Maße begrenzt, neu als PNG
// kodiert (dadurch ohne Metadaten wie Ort und Gerät), auf Wunsch ohne Hintergrund. Nutzt sharp: nicht aus Dateien importieren, die der Worker lädt.

import { stelleFrei } from "@/lib/unterschrift/freistellen";
import { EingabeFehler } from "@/server/access/fehler";
import { bildTypAmInhalt, flaecheErlaubt, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";
import { bildpunkte, punkteAlsPng } from "@/server/pdf/bilder";
import { MAX_GROESSE } from "@/server/speicher";

/** Grenze der Rohdatei; das Bild wird immer verkleinert (LESE_KANTE, ABLAGE_KANTE). */
export const UNTERSCHRIFT_MAX_BYTE = MAX_GROESSE;
/** Kante beim Lesen und beim Ablegen; im PDF steht das Bild höchstens rund 4,6 cm breit. */
const [LESE_KANTE, ABLAGE_KANTE] = [2000, 900];
const [MIN_BREITE, MIN_HOEHE] = [60, 15];

export interface FertigeUnterschrift {
  png: Uint8Array;
  breite: number;
  hoehe: number;
}

const fehler = (text: string) => new EingabeFehler({ datei: text }, text);

/** Gleiche Eingabe ergibt dasselbe PNG: Die Vorschau zeigt genau, was gespeichert wird. */
export async function bereiteUnterschriftVor(datei: Uint8Array | null, ohneHintergrund: boolean): Promise<FertigeUnterschrift> {
  if (!datei || datei.length === 0) throw fehler("Bitte ein Bild auswählen.");
  if (datei.length > UNTERSCHRIFT_MAX_BYTE) throw fehler("Das Bild ist größer als 25 MB.");
  const typ = bildTypAmInhalt(datei);
  if (typ !== "image/png" && typ !== "image/jpeg") throw fehler("Bitte ein Bild im Format PNG oder JPEG wählen.");
  const masse = masseAmInhalt(datei);
  if (masse && !flaecheErlaubt(masse, ORIGINAL_MAX_PIXEL)) throw fehler("Das Bild hat mehr als 50 Megapixel. Bitte kleiner aufnehmen oder zuschneiden.");
  let punkte = await bildpunkte(datei, LESE_KANTE);
  if (!punkte) throw fehler("Das Bild ließ sich nicht lesen.");
  if (ohneHintergrund) {
    const frei = stelleFrei(punkte);
    if (!frei.ok) {
      throw fehler(
        frei.grund === "leer"
          ? "Auf dem Bild ist keine Unterschrift zu erkennen. Bitte dunkel auf hellem Papier unterschreiben oder den Hintergrund behalten."
          : "Der Hintergrund ist zu dunkel, um ihn zu entfernen. Bitte auf hellem Papier unterschreiben oder den Hintergrund behalten.",
      );
    }
    punkte = { ...frei.bild, daten: new Uint8Array(frei.bild.daten) };
  }
  if (punkte.breite < MIN_BREITE || punkte.hoehe < MIN_HOEHE) throw fehler(`Die Unterschrift ist zu klein (${punkte.breite} × ${punkte.hoehe} Punkte). Bitte größer aufnehmen.`);
  const png = await punkteAlsPng(punkte, ABLAGE_KANTE);
  if (!png) throw fehler("Das Bild ließ sich nicht verarbeiten.");
  return { png: png.daten, breite: png.breite, hoehe: png.hoehe };
}
