// Mitteilungen am Gerät (Paket „erinnerungen“): VAPID-Schlüssel der Installation, Schalter für die ganze
// Installation und Abonnements (alles in push-stand.ts), hier der Versand. Netz nur über den gesicherten Abruf-Weg (`src/server/abruf/push.ts`).
//
// - VAPID: ein Schlüsselpaar je Installation, beim ersten Bedarf erzeugt (Sperre über Advisory-Lock), im
//   Systemzustand „push-vapid“; der private Schlüssel nur verschlüsselt (secret-box, Zweck „push-vapid“).
// - Schalter „Mitteilungen am Gerät“ für die ganze Installation (Systemzustand „erinnerungen“, nur ADMIN): aus = kein
//   Versand, kein Anmelden neuer Geräte; Hinweise in der App bleiben. Daneben der Schalter für Mieter (Paket „nacharbeit7“): aus =
//   nur die Mieter bekommen nichts; er wirkt nur, wenn Mitteilungen überhaupt erlaubt sind.
// - Bereiche: Ein Abonnement gehört der Verwaltung oder dem Mieterbereich (`PushAbo.fuerMieter`); `sendeAnGeraete` sendet nur an die
//   Geräte des genannten Bereichs (Vorgabe Verwaltung).
// - Abonnements: Endpunkt und Schlüssel verschlüsselt (Zweck „push-abo“), eindeutig über SHA-256 des Endpunkts; die aus dem Eingang der Mieter
//   versiegelt (push-stand.ts).
// - Mieter-Adresse gesetzt (Paket „mieteradresse“): Geräte, die ein Mieter noch unter der Adresse der Verwaltung angemeldet hat, führten beim
//   Tippen dorthin zurück. Sie bekommen nichts mehr und werden entfernt; der Mieter schaltet Mitteilungen unter der neuen Adresse ein.
// - An den Push-Dienst geht nur: der verschlüsselte Rumpf (Titel, Text, Ziel-Pfad in der App – neutral, außer die
//   Person schaltet „mit Einzelheiten“ ein), die VAPID-Anmeldung (Ursprung des Dienstes, Ablaufzeit, Kontakt =
//   Adresse der Installation) und die Kopfzeilen TTL und Urgency.

import type { Mitteilung } from "@/lib/erinnerungen/anlaesse";
import { mieterAdresse } from "@/lib/mieter-eingang";
import { dnsAufloeser, type Aufloeser } from "@/server/abruf/abrufer";
import { sendeAnPushDienst, type PushErgebnis } from "@/server/abruf/push";
import { erzeugeTransport, type Transport } from "@/server/abruf/transport";
import { db } from "@/server/db";
import { pushHost } from "@/server/push/dienste";
import { istVersiegelt } from "@/server/push/versiegelung";
import { pushAnfrage } from "@/server/push/verschluesselung";
import { leseAbo, vapidSchluessel } from "./push-stand";

export interface PushVersand {
  transport: Transport;
  aufloeser: Aufloeser;
}

let versand: PushVersand | null = null;

/** Netzweg des Versands; Tests setzen einen nachgestellten Dienst (`setzePushVersand`). */
export function pushVersand(): PushVersand {
  versand ??= { transport: erzeugeTransport(), aufloeser: dnsAufloeser };
  return versand;
}

/** Nur für Tests: nachgestellter Push-Dienst (null = wieder echt). */
export function setzePushVersand(neu: PushVersand | null): void {
  versand = neu;
}

/** Kontakt in der VAPID-Anmeldung: die Adresse der Installation bzw. für Mieter deren eigene (https), sonst ein neutraler Platzhalter. */
export function vapidSubjekt(fuerMieter = false): string {
  const url = (fuerMieter && mieterAdresse()) || process.env.AUTH_URL;
  try {
    if (url && new URL(url).protocol === "https:") return new URL(url).origin;
  } catch {
    // ungültig: Platzhalter
  }
  return "mailto:push@immobilienverwaltung.invalid";
}

export interface VersandErgebnis {
  ok: number;
  spaeter: number;
  fehler: number;
  entfernt: number;
}

/**
 * Sendet eine Mitteilung an alle Geräte einer Person in einem Bereich (Vorgabe Verwaltung, sonst `fuerMieter`); abgelaufene
 * Abonnements (404/410) werden entfernt. `dringend`: Urgency „high“ (auch im Stromsparen). `angemeldetVor`: nur Geräte, die schon
 * vorher angemeldet waren.
 */
export async function sendeAnGeraete(nutzerId: string, m: Mitteilung, o: { fuerMieter?: boolean; angemeldetVor?: Date; dringend?: boolean } = {}): Promise<VersandErgebnis> {
  const abos = await db.pushAbo.findMany({ where: { nutzerId, fuerMieter: o.fuerMieter ?? false, ...(o.angemeldetVor ? { erstelltAm: { lt: o.angemeldetVor } } : {}) }, select: { id: true, abo: true } });
  const e: VersandErgebnis = { ok: 0, spaeter: 0, fehler: 0, entfernt: 0 };
  if (abos.length === 0) return e;
  const v = await vapidSchluessel();
  const subjekt = vapidSubjekt(o.fuerMieter);
  const nurVersiegelte = Boolean(o.fuerMieter && mieterAdresse());
  const wege = pushVersand();
  for (const zeile of abos) {
    const a = nurVersiegelte && !istVersiegelt(zeile.abo) ? null : await leseAbo(zeile.abo);
    let ergebnis: PushErgebnis = "fehler";
    if (a && pushHost(a.endpoint)) {
      try {
        const anfrage = pushAnfrage(a.endpoint, { p256dh: a.p256dh, auth: a.auth }, m, v, subjekt, { dringend: o.dringend });
        ergebnis = (await sendeAnPushDienst(a.endpoint, anfrage, wege)).ergebnis;
      } catch {
        ergebnis = "fehler";
      }
    }
    if (ergebnis === "ok") {
      e.ok++;
      await db.pushAbo.update({ where: { id: zeile.id }, data: { zuletztAm: new Date() } });
    } else if (ergebnis === "weg" || !a) {
      e.entfernt++;
      await db.pushAbo.deleteMany({ where: { id: zeile.id } });
    } else if (ergebnis === "spaeter") e.spaeter++;
    else e.fehler++;
  }
  return e;
}
