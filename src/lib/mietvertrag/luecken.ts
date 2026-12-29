// Was einem Mietvertrag bis zum Erzeugen noch fehlt (Paket „gefuehrt“), für die Schritte der Neuvermietung. Keine eigene Prüfung: `pruefeAngaben` und
// `setzeVertrag` entscheiden wie beim Erzeugen (src/server/dienste/mietvertraege.ts), hier entstehen nur kurze Zeilen. Reine Funktion.

import { werteAus, type Angaben } from "./angaben";
import { feldName } from "./feldnamen";
import { pruefeAngaben } from "./pruefung";
import { setzeVertrag } from "./zusammenbau";

export interface VertragsLuecke {
  /** Pfad des Felds; die Schlüsselzeilen sind zu „mietsache.schluessel“ zusammengefasst */
  feld: string;
  text: string;
}

export const SCHLUESSEL_FELD = "mietsache.schluessel";

export function vertragsLuecken(a: Angaben, heute: Date): VertragsLuecke[] {
  const gelesen = werteAus(a);
  const aus = new Map<string, string>();
  for (const h of pruefeAngaben(gelesen, { heute, vollstaendig: true })) {
    if (h.stufe !== "fehler") continue;
    const feld = h.feld.startsWith(`${SCHLUESSEL_FELD}.`) ? SCHLUESSEL_FELD : h.feld;
    if (aus.has(feld)) continue;
    const name = feld === SCHLUESSEL_FELD ? "Zahl der Schlüssel" : (feldName(feld, a) ?? "Angabe im Vertrag");
    aus.set(feld, h.pflicht || feld === SCHLUESSEL_FELD ? name : `${name}: ${h.text}`);
  }
  if (aus.size === 0) for (const text of setzeVertrag(gelesen.werte).luecken) aus.set(text, text);
  return [...aus].map(([feld, text]) => ({ feld, text }));
}
