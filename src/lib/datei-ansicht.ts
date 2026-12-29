// Dateiansicht (Paket „dateiansicht“): Welche Dateien die App in einer eigenen Seite mit „Zurück“ zeigt. In der installierten App gibt es
// keine Tabs; eine Datei-Route direkt zu öffnen füllt dort das Fenster ohne Bedienleiste und ohne Rückweg.
//
// Die feste Tabelle Art → API-Pfad ist die einzige Quelle: Die Ansicht nimmt nie eine Adresse entgegen, sie baut sie aus Art und Ids.
// Rein (kein next/*, kein Browser), damit Server, Client und Tests sie nutzen. Neue Datei-Route: hier eine Zeile ergänzen und in
// src/server/datei-ansicht.ts die Dienstfunktion für Name und Typ nennen; der Test `datei-ansicht.test.ts` verlangt beides.

import { istIos } from "@/lib/pwa/installation";

export type DateiBereich = "verwaltung" | "mieter";

interface DateiArt {
  /** Pfad der Datei-Route; `{0}`, `{1}` sind die Ids in der Reihenfolge der Ansicht */
  api: string;
  /** Seite, zu der „Zurück“ führt, wenn es keinen Verlauf in der App gibt */
  ersatz: string;
  /** Download, wenn er nicht dieselbe Route ist (Vorschau eines TIFF → Original) */
  download?: string;
}

const arten = <K extends string>(a: Record<K, DateiArt>) => a;

export const DATEI_ARTEN = {
  verwaltung: arten({
    dokument: { api: "/api/dokumente/{0}/datei", ersatz: "/dokumente/{0}" },
    vorschau: { api: "/api/dokumente/{0}/vorschau", ersatz: "/dokumente/{0}", download: "/api/dokumente/{0}/datei" },
    eingang: { api: "/api/eingang/{0}/datei", ersatz: "/eingang" },
    nachweis: { api: "/api/interessenten/{0}/nachweise/{1}", ersatz: "/interessenten/{0}" },
    schreiben: { api: "/api/interessenten/{0}/schreiben/{1}", ersatz: "/interessenten/{0}" },
    schadenfoto: { api: "/api/schaeden/{0}/fotos/{1}", ersatz: "/schaeden/{0}" },
    uebergabefoto: { api: "/api/uebergaben/{0}/fotos/{1}", ersatz: "/uebergaben/{0}" },
    // Paket „auswertungen“: beim Abruf erzeugtes PDF; die Teile sind Thema, Zeitraum, Ort und Eigentümer (src/lib/auswertungen/wahl.ts)
    auswertung: { api: "/api/auswertungen/{0}/{1}/{2}/{3}", ersatz: "/auswertungen?reiter={0}" },
  }),
  // Eigene Routen und Rechte des Mieterbereichs; nichts daraus führt in die Verwaltung.
  mieter: arten({
    dokument: { api: "/api/mein/dokumente/{0}/datei", ersatz: "/mein" },
    schadenfoto: { api: "/api/mein/schaeden/{0}/fotos/{1}", ersatz: "/mein" },
    uebergabefoto: { api: "/api/mein/uebergaben/{0}/fotos/{1}", ersatz: "/mein" },
  }),
} as const;

const ANSICHT_PFAD: Record<DateiBereich, string> = { verwaltung: "/datei", mieter: "/mein/datei" };

/** Ids der Datenbank (cuid, uuid): nie Punkt, Schrägstrich, Doppelpunkt oder Prozentzeichen. */
const ID = "[A-Za-z0-9_-]{1,64}";
const ID_GENAU = new RegExp(`^${ID}$`);

const platzhalter = (muster: string) => new Set(muster.match(/\{\d\}/g)).size;
const setze = (muster: string, ids: readonly string[]) => muster.replace(/\{(\d)\}/g, (_, i: string) => ids[Number(i)]);

export interface DateiAdressen {
  /** Datei zum Anzeigen */
  api: string;
  /** Datei als Download */
  download: string;
  /** Seite der App, die sie zeigt */
  ansicht: string;
  /** Ersatzziel für „Zurück“ */
  ersatz: string;
}

/** Adressen zu Art und Ids; unbekannte Art, falsche Zahl oder unzulässige Zeichen → null (die Seite zeigt dann 404). */
export function dateiAdressen(bereich: DateiBereich, art: string, ids: readonly string[]): DateiAdressen | null {
  const tabelle: Record<string, DateiArt> = DATEI_ARTEN[bereich];
  if (!Object.hasOwn(tabelle, art)) return null;
  const a = tabelle[art];
  if (ids.length !== platzhalter(a.api) || !ids.every((id) => ID_GENAU.test(id))) return null;
  return {
    api: setze(a.api, ids),
    download: `${setze(a.download ?? a.api, ids)}?download=1`,
    ansicht: `${ANSICHT_PFAD[bereich]}/${art}/${ids.join("/")}`,
    ersatz: setze(a.ersatz, ids),
  };
}

const MUSTER = (Object.keys(DATEI_ARTEN) as DateiBereich[]).flatMap((bereich) =>
  Object.entries<DateiArt>(DATEI_ARTEN[bereich]).map(([art, a]) => ({ bereich, art, regex: new RegExp(`^${a.api.replace(/\{\d\}/g, `(${ID})`)}$`) })),
);

/** Ansicht zu einer Datei-Route der App; alles andere (fremde Adressen, Downloads, andere Routen) → null. */
export function ansichtZu(href: string): string | null {
  for (const { bereich, art, regex } of MUSTER) {
    const treffer = regex.exec(href);
    if (treffer) return dateiAdressen(bereich, art, treffer.slice(1))?.ansicht ?? null;
  }
  return null;
}

/**
 * Ansicht oder neuer Tab? In der installierten App immer die Ansicht (keine Tabs), ebenso auf Geräten, die mit dem Finger bedient werden:
 * Dort soll „Zurück“ in jedem Browser gleich gehen. Am Rechner bleibt der gewohnte neue Tab.
 */
export function oeffnetInAnsicht(u: { installiert: boolean; fingerbedienung: boolean }): boolean {
  return u.installiert || u.fingerbedienung;
}

/**
 * PDF in der Seite einbetten? Nur, wo es sicher geht: Der Browser meldet einen eingebauten Betrachter (`navigator.pdfViewerEnabled`) und
 * läuft auf einem Rechner. Android zeigt eingebettete PDFs je nach Browser leer; iPhone und iPad melden einen Betrachter, zeigen
 * eingebettet aber nur die erste Seite als Bild. Ob ein Rahmen leer blieb, lässt sich nachträglich nicht erkennen.
 */
export function pdfEinbettbar(u: { pdfBetrachter: boolean | undefined; userAgent: string; maxTouchPoints: number }): boolean {
  return u.pdfBetrachter === true && !/Android/i.test(u.userAgent) && !istIos(u.userAgent, u.maxTouchPoints);
}

/**
 * Gibt es einen Schritt zurück innerhalb der App? `verlauf`: Navigation API des Browsers (nur Einträge desselben Ursprungs), `undefined`
 * ohne diese API; dann zählt, ob die Ansicht über einen Link der App geöffnet wurde.
 */
export function hatRueckweg(u: { ueberLink: boolean; verlauf: boolean | undefined }): boolean {
  return u.ueberLink || u.verlauf === true;
}
