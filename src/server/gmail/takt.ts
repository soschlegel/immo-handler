// Takt der Gmail-API-Aufrufe: unter der Grenze je Nutzer und Minute bleiben und bei einer Ratenbegrenzung kurz
// warten und erneut versuchen. Uhr und Warten sind einspeisbar, damit Tests ohne echte Wartezeit laufen.
//
// Grenzen laut Gmail-API-Dokumentation („Usage limits“, nachgesehen am 20.12.2026): 6.000 Quota-Einheiten je
// Minute je Nutzer und Projekt. Kosten: users.getProfile 1, messages.list 5, messages.get 20 (60 bei format=full),
// messages.attachments.get 20, messages.send 100 (nachgesehen am 26.12.2026). Wir nutzen höchstens die Hälfte (3.000 Einheiten je Minute = 20 ms je Einheit),
// weil Gmail andere Clients desselben Projekts mitzählt und die Grenze gleitend misst.

import { GoogleNichtErreichbarFehler } from "./http";

/** Quota-Einheiten je Aufruf (siehe oben). */
export const GMAIL_KOSTEN = { profil: 1, liste: 5, nachricht: 60, anhang: 20, senden: 100 } as const;

export interface GmailTakt {
  jetzt: () => number;
  /** `art`: „takt“ = Abstand unter der Grenze, „pause“ = nach einer Ratenbegrenzung. */
  warte: (ms: number, art: "takt" | "pause") => Promise<void>;
  /** Abstand je Quota-Einheit in ms (20 ms = 3.000 Einheiten je Minute). */
  einheitMs: number;
  /** Versuche bei Ratenbegrenzung insgesamt (1 = keine Wiederholung). */
  versuche: number;
  /** Erste Pause; verdoppelt sich je Versuch. Retry-After von Google geht vor, wenn länger. */
  basisMs: number;
  /** Obergrenze einer einzelnen Pause. */
  maxWarteMs: number;
}

export const STANDARD_TAKT: GmailTakt = {
  jetzt: () => Date.now(),
  warte: (ms) => new Promise((fertig) => setTimeout(fertig, ms)),
  einheitMs: 20,
  versuche: 5,
  basisMs: 2_000,
  maxWarteMs: 60_000,
};

/** Wirksamer Takt (Tests ersetzen `warte` und `jetzt`). */
export const takt: GmailTakt = { ...STANDARD_TAKT };

let naechsterFrei = 0;

/** Für Tests: Takt zurücksetzen. */
export function setzeTaktZurueck(teil: Partial<GmailTakt> = {}): void {
  Object.assign(takt, STANDARD_TAKT, teil);
  naechsterFrei = 0;
}

/** Wartet, bis ein Aufruf mit diesen Kosten unter der Grenze bleibt, und reserviert seinen Anteil. */
export async function drossele(kosten: number): Promise<void> {
  const jetzt = takt.jetzt();
  const start = Math.max(jetzt, naechsterFrei);
  naechsterFrei = start + kosten * takt.einheitMs;
  if (start > jetzt) await takt.warte(start - jetzt, "takt");
}

/** Pause vor Versuch `versuch` (ab 1): Verdopplung ab basisMs, mindestens Retry-After, höchstens maxWarteMs. */
export function pauseVor(versuch: number, wartenMs?: number): number {
  return Math.min(takt.maxWarteMs, Math.max(wartenMs ?? 0, takt.basisMs * 2 ** (versuch - 1)));
}

/**
 * Führt einen Gmail-Aufruf gedrosselt aus; bei Ratenbegrenzung je Minute mit wachsender Pause erneut. Hilft das
 * nicht, bleibt der Fehler GoogleNichtErreichbarFehler (der Job wird zurückgestellt). Andere Fehler sofort weiter.
 */
export async function imTakt<T>(kosten: number, aufruf: () => Promise<T>): Promise<T> {
  for (let versuch = 1; ; versuch++) {
    await drossele(kosten);
    try {
      return await aufruf();
    } catch (fehler) {
      const begrenzt = fehler instanceof GoogleNichtErreichbarFehler && fehler.ursache === "ratenbegrenzung";
      if (!begrenzt || versuch >= takt.versuche) throw fehler;
      await takt.warte(pauseVor(versuch, fehler.wartenMs), "pause");
    }
  }
}
