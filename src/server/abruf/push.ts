// Versand an Push-Dienste (Paket „erinnerungen“, Mitteilungen am Gerät). Der Endpunkt eines Abonnements ist eine
// Adresse, die der Browser liefert – also eine vom Client gelieferte Adresse. Darum hier dieselben Schutzregeln wie
// beim Abruf einer Anzeige (`abrufer.ts`) und zusätzlich eine feste Liste erlaubter Dienste:
//
// - Adresse: `pruefeAdresse` (nur https, Port 443, keine Zugangsdaten), Host aus `PUSH_DIENSTE` (genau oder als
//   Unterdomain bei den mit „*.“ geführten). Begründung der Liste – die Push-Dienste der Browser-Hersteller:
//     fcm.googleapis.com                 Google (Chrome, Edge auf Android, Samsung Internet, Opera, Brave)
//     updates.push.services.mozilla.com  Mozilla (Firefox)
//     *.push.apple.com                   Apple (Safari unter macOS, installierte Web-App unter iOS/iPadOS: web.push.apple.com)
//     *.notify.windows.com               Microsoft (Edge unter Windows: wns2-….notify.windows.com)
//   Andere Adressen (eigene Server, interne Netze) werden schon beim Anmelden eines Geräts abgelehnt.
// - Namensauflösung einmal je Versand, jede gelieferte Adresse muss öffentlich sein; verbunden wird nur mit der
//   geprüften Adresse (fester `lookup` im Transport). Keine Weiterleitungen (3xx gilt als Fehler).
// - Grenzen: 10 s, Antwort höchstens 64 KB (gelesen wird nur der Status).
// - Ergebnis: „ok“ (2xx), „weg“ (404/410: Abonnement abgelaufen, wird entfernt), „spaeter“ (429, 5xx, Netz,
//   Zeitlimit) oder „fehler“ (sonst, z. B. 400/403/413).

import { ipErlaubt, pruefeAdresse } from "./adressen";
import type { Aufloeser } from "./abrufer";
import type { Transport } from "./transport";

export const PUSH_DIENSTE = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "*.push.apple.com", "*.notify.windows.com"] as const;
export const PUSH_ZEITLIMIT_MS = 10_000;
const MAX_ANTWORT = 64 * 1024;

/** Host eines zugelassenen Push-Dienstes oder null. */
export function pushHost(endpunkt: string): string | null {
  const p = pruefeAdresse(endpunkt);
  if (!p.ok) return null;
  const host = p.host;
  const erlaubt = PUSH_DIENSTE.some((d) => (d.startsWith("*.") ? host.endsWith(d.slice(1)) && host.length > d.length - 1 : host === d));
  return erlaubt ? host : null;
}

/** Anzeigename des Dienstes (Einstellungen › Erinnerungen). */
export function pushDienstName(host: string): string {
  if (host === "fcm.googleapis.com") return "Google";
  if (host === "updates.push.services.mozilla.com") return "Mozilla";
  if (host.endsWith(".push.apple.com")) return "Apple";
  if (host.endsWith(".notify.windows.com")) return "Microsoft";
  return host;
}

export type PushErgebnis = "ok" | "weg" | "spaeter" | "fehler";

export async function sendeAnPushDienst(
  endpunkt: string,
  anfrage: { kopf: Record<string, string>; rumpf: Buffer },
  deps: { transport: Transport; aufloeser: Aufloeser },
): Promise<{ ergebnis: PushErgebnis; status?: number }> {
  const host = pushHost(endpunkt);
  if (!host) return { ergebnis: "fehler" };
  const url = new URL(endpunkt);
  let liste: { address: string; family: number }[];
  try {
    liste = await deps.aufloeser(host);
  } catch {
    return { ergebnis: "spaeter" };
  }
  if (liste.length === 0) return { ergebnis: "spaeter" };
  if (liste.some((a) => !ipErlaubt(a.address))) return { ergebnis: "fehler" };
  try {
    const a = await deps.transport(
      { ip: liste[0].address, familie: liste[0].family === 6 ? 6 : 4, host, port: 443, pfad: `${url.pathname}${url.search}` },
      { zeitlimitMs: PUSH_ZEITLIMIT_MS, maxBytes: MAX_ANTWORT, kopf: anfrage.kopf, methode: "POST", rumpf: anfrage.rumpf },
    );
    if (a.status >= 200 && a.status < 300) return { ergebnis: "ok", status: a.status };
    if (a.status === 404 || a.status === 410) return { ergebnis: "weg", status: a.status };
    if (a.status === 429 || a.status >= 500) return { ergebnis: "spaeter", status: a.status };
    return { ergebnis: "fehler", status: a.status };
  } catch {
    return { ergebnis: "spaeter" };
  }
}
