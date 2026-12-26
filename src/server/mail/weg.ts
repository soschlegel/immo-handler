// Der eingerichtete Versandweg (Paket „mailversand“): eine Stelle, die sagt, ob und worüber die App sendet, und die Zugangsdaten nur für den
// Versand entschlüsselt. Absender ist immer die eingerichtete Adresse (bei Gmail das verbundene Postfach).

import type { Prisma } from "@/generated/prisma/client";
import type { MailWeg } from "@/lib/mail/regeln";
import { db } from "@/server/db";
import { clientDaten } from "@/server/gmail/google";
import { GMAIL_SENDE_SCOPE, ZWECK_REFRESH_TOKEN } from "@/server/gmail/oauth";
import { MELDUNG_SENDEN_FEHLT } from "@/server/gmail/senden";
import { entschluesseln } from "@/server/secret-box";
import type { SmtpZugang } from "./smtp";

/** Zweck der secret-box für das SMTP-Passwort (eigener Schlüssel). */
export const ZWECK_SMTP_PASSWORT = "smtp-passwort";

const AUSWAHL = {
  weg: true,
  absenderName: true,
  antwortAdresse: true,
  smtpHost: true,
  smtpPort: true,
  smtpSicherheit: true,
  smtpBenutzer: true,
  smtpPasswortVerschluesselt: true,
  smtpAdresse: true,
  gmailVerbindung: { select: { id: true, nutzerId: true, adresse: true, scopes: true, neuVerbindenNoetig: true, refreshTokenVerschluesselt: true } },
} as const satisfies Prisma.MailversandSelect;

type Zeile = Prisma.MailversandGetPayload<{ select: typeof AUSWAHL }>;

export interface Absender {
  weg: MailWeg;
  name: string | null;
  adresse: string;
  antwortAn: string | null;
}

export type WegStand = { bereit: true; absender: Absender } | { bereit: false; grund: string };

function standAus(z: Zeile | null): WegStand {
  const nein = (grund: string): WegStand => ({ bereit: false, grund });
  if (!z?.weg) return nein("Der E-Mail-Versand ist ausgeschaltet.");
  const gemeinsam = { weg: z.weg, name: z.absenderName, antwortAn: z.antwortAdresse };
  if (z.weg === "SMTP") {
    if (!z.smtpHost || !z.smtpPort || !z.smtpSicherheit || !z.smtpAdresse) return nein("Die Angaben zum SMTP-Server sind unvollständig.");
    return { bereit: true, absender: { ...gemeinsam, adresse: z.smtpAdresse } };
  }
  const g = z.gmailVerbindung;
  if (!g) return nein("Für den Versand über Gmail ist kein Postfach gewählt.");
  if (!clientDaten()) return nein("Google ist auf dem Server nicht eingerichtet.");
  if (g.neuVerbindenNoetig) return nein("Das Gmail-Postfach muss neu verbunden werden.");
  if (!g.scopes.includes(GMAIL_SENDE_SCOPE)) return nein(MELDUNG_SENDEN_FEHLT);
  return { bereit: true, absender: { ...gemeinsam, adresse: g.adresse } };
}

const lade = () => db.mailversand.findUnique({ where: { id: "app" }, select: AUSWAHL });

/** Stand ohne Geheimnisse, für Knöpfe und Vorschau. */
export async function ladeWegStand(): Promise<WegStand> {
  return standAus(await lade());
}

export type Sendeweg = { absender: Absender } & ({ weg: "SMTP"; smtp: SmtpZugang } | { weg: "GMAIL"; refreshToken: string; postfachNutzerId: string });

/** Nur für den Versanddienst: mit entschlüsselten Zugangsdaten. Nie zurückgeben oder protokollieren. */
export async function ladeSendeweg(): Promise<{ ok: true; weg: Sendeweg } | { ok: false; grund: string }> {
  const z = await lade();
  const stand = standAus(z);
  if (!stand.bereit) return { ok: false, grund: stand.grund };
  const { absender } = stand;
  try {
    if (absender.weg === "SMTP") {
      const passwort = z!.smtpPasswortVerschluesselt ? entschluesseln(z!.smtpPasswortVerschluesselt, ZWECK_SMTP_PASSWORT) : null;
      return { ok: true, weg: { absender, weg: "SMTP", smtp: { host: z!.smtpHost!, port: z!.smtpPort!, sicherheit: z!.smtpSicherheit!, benutzer: z!.smtpBenutzer, passwort } } };
    }
    const g = z!.gmailVerbindung!;
    return { ok: true, weg: { absender, weg: "GMAIL", refreshToken: entschluesseln(g.refreshTokenVerschluesselt, ZWECK_REFRESH_TOKEN), postfachNutzerId: g.nutzerId } };
  } catch {
    return { ok: false, grund: "Die gespeicherten Zugangsdaten sind nicht lesbar (Schlüssel des Servers geändert). Bitte neu eintragen bzw. Gmail neu verbinden." };
  }
}
