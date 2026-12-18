// Die eine Stelle, die bestimmt, welcher KI-Endpunkt gilt. Alle Aufrufer (Verfügbarkeit, Job, Oberfläche)
// gehen über `wirksamerEndpunkt()`; die Regeln stehen in `endpunkt.ts`.

import { db } from "@/server/db";
import { entschluesseln, verschluesseln } from "@/server/secret-box";
import { bestimmeWirksamenEndpunkt, NAME_UMGEBUNG, type AufrufEndpunkt, type WirksamerEndpunkt } from "./endpunkt";

/** Zweck für secret-box: Keys der KI-Endpunkte lassen sich mit keinem anderen Zweck entschlüsseln. */
const ZWECK = "ki-endpunkt-api-key";

export const KI_ENDPUNKT_AUSWAHL = {
  id: true,
  name: true,
  art: true,
  basisUrl: true,
  modell: true,
  apiKeyVerschluesselt: true,
  kannDateien: true,
} as const;

export async function wirksamerEndpunkt(): Promise<WirksamerEndpunkt> {
  const [anzahl, aktiv] = await Promise.all([
    db.kiEndpunkt.count(),
    db.kiEndpunkt.findFirst({ where: { aktiv: true }, select: KI_ENDPUNKT_AUSWAHL }),
  ]);
  return bestimmeWirksamenEndpunkt(anzahl, aktiv, process.env);
}

export function verschluesseleKiKey(key: string): string {
  return verschluesseln(key, ZWECK);
}

/** Entschlüsselt einen gespeicherten Key; null, wenn es nicht geht (z. B. AUTH_SECRET geändert). */
export function entschluesseleKiKey(box: string | null): { key: string | null; fehler: boolean } {
  if (!box) return { key: null, fehler: false };
  try {
    return { key: entschluesseln(box, ZWECK), fehler: false };
  } catch {
    return { key: null, fehler: true };
  }
}

/** Endpunkt mit Key für den Aufruf; null bei „keine KI“. Wirft, wenn der Key nicht lesbar ist. */
export function aufrufEndpunkt(w: WirksamerEndpunkt): AufrufEndpunkt | null {
  if (w.quelle === "keine") return null;
  if (w.quelle === "umgebung") {
    return { name: NAME_UMGEBUNG, art: "ANTHROPIC", basisUrl: null, modell: w.modell, apiKey: w.apiKey, kannDateien: true };
  }
  const e = w.endpunkt;
  const { key, fehler } = entschluesseleKiKey(e.apiKeyVerschluesselt);
  if (fehler) {
    throw new KeyNichtLesbarFehler(
      `Der gespeicherte API-Key von „${e.name}“ lässt sich nicht entschlüsseln (wurde AUTH_SECRET geändert?). Bitte den Key neu eingeben.`,
    );
  }
  return {
    name: e.name,
    art: e.art,
    basisUrl: e.basisUrl,
    modell: e.modell,
    apiKey: key,
    kannDateien: e.art === "ANTHROPIC" ? true : e.kannDateien,
  };
}

export class KeyNichtLesbarFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyNichtLesbarFehler";
  }
}
