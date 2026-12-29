// Zugelassene Push-Dienste (Begründung der Liste und Regeln des Versands: src/server/abruf/push.ts). Nur die Prüfung einer Adresse, kein
// Netzzugriff: Der Eingang der Mieter meldet Geräte an, gesendet wird nur im Worker und in der Verwaltung.

import { pruefeAdresse } from "@/server/netz/adressen";

export const PUSH_DIENSTE = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "*.push.apple.com", "*.notify.windows.com"] as const;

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
