// Regeln zum Schutz ungespeicherter Eingaben (Paket „reste“, Wächter in src/components/formular/ungespeichert.tsx). Reine Funktionen.
//
// Zwei Arten von Formularen können zugleich offen sein: das der Seite und das Detailfeld daneben. Das Detailfeld steht nur als `?formular=` in der
// Adresse; wer es öffnet, wechselt oder schließt, verlässt das Formular der Seite nicht (z. B. „Vorschau“ am Mietvertrag).

import { FORMULAR_PARAM, nurAnker } from "./adresse";

export type FormularArt = "seite" | "detailfeld";

const ohneDetailfeld = (adresse: string): string => {
  const u = new URL(adresse, "http://intern.invalid");
  u.searchParams.delete(FORMULAR_PARAM);
  return u.href;
};

/** Verlässt der Wechsel von `jetzt` nach `ziel` ein Formular dieser Art? Ein Sprung auf der Seite (Anker) verlässt nichts. */
export function verlaesst(art: FormularArt, jetzt: string, ziel: string): boolean {
  return art === "detailfeld" ? !nurAnker(jetzt, ziel) : !nurAnker(ohneDetailfeld(jetzt), ohneDetailfeld(ziel));
}

/** Die Eigenschaften eines Textfelds, die `schonGetippt` braucht. */
interface Textfeld {
  type: string;
  value: string;
  defaultValue: string;
}
const TEXTFELDER = ["text", "textarea", "email", "tel", "url", "search", "number", "date"];
/** Der Browser gleicht Zeilenenden und Ränder an; das ist keine Eingabe. */
const gleich = (w: string) => w.replace(/\r\n?/g, "\n").trim();

/**
 * Steht in einem Textfeld etwas anderes, als die Seite mitbrachte? So zeigt sich, was jemand vor der Hydrierung getippt hat – dieses Ereignis
 * erreicht React nie. Auswahlfelder und Haken bleiben außen vor: Bei ihnen setzt React die Vorgabe nicht verlässlich.
 */
export function schonGetippt(felder: Iterable<Textfeld>): boolean {
  for (const f of felder) if (TEXTFELDER.includes(f.type) && gleich(f.value) !== gleich(f.defaultValue)) return true;
  return false;
}
