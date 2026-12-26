// SMTP-Versand (Paket „mailversand“) über nodemailer. Immer verschlüsselt mit geprüftem Zertifikat: TLS ab der ersten Verbindung oder
// STARTTLS als Pflicht (`requireTLS`); bietet der Server es nicht an, wird nichts gesendet, auch keine Zugangsdaten.
//
// Ziel: Adressen im eigenen Netz und localhost sind nur erlaubt, wenn ein Administrator Server und Port eingetragen hat (`eigenesNetz`) – ein
// Mailserver zu Hause oder ein Relay auf demselben Rechner ist ein üblicher Fall (wie bei den KI-Endpunkten, AGENTS.md). Wer nur für einen
// Eigentümer handelt, trägt öffentliche Server ein; sonst ließe sich über die Fehlermeldungen das Netz des Betreibers abtasten. Immer gesperrt
// sind Adressen, unter denen nie ein Mailserver steht: 0/8, 169.254/16 (u. a. Metadaten-Dienste von Cloud-Anbietern), Multicast, reservierte und
// die entsprechenden IPv6-Bereiche. Geprüft wird die aufgelöste Adresse, und genau mit ihr wird verbunden (kein zweites Auflösen).
//
// Ausgang: Bis der ganze Nachrichtentext samt Abschluss-Punkt übergeben ist, kann der Server die Nachricht nicht angenommen haben
// (RFC 5321, Abschnitt 4.1.1.4); ein Abbruch davor ist sicher „nicht gesendet“. Danach zählt nur eine Antwort des Servers: abgelehnt = nicht
// gesendet, keine Antwort = unklar. Den Zeitpunkt meldet nodemailer über sein Protokoll (`tnx: "message"`); die Tests in smtp.test.ts
// spielen beide Seiten durch, damit ein Update das nicht still ändert.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import nodemailer from "nodemailer";
import { ipErlaubt, ipv6Gruppen } from "@/server/abruf/adressen";
import type { MailAusgang } from "./ausgang";

export interface SmtpZugang {
  host: string;
  port: number;
  sicherheit: "TLS" | "STARTTLS";
  benutzer: string | null;
  passwort: string | null;
  /** Server und Port hat ein Administrator eingetragen */
  eigenesNetz: boolean;
}

/** Zeitlimits; zusammen weit unter HAENGT_NACH_MS (src/lib/mail/regeln.ts). In Tests kürzer. */
export const SMTP_ZEIT = { verbindung: 15_000, antwort: 60_000 };

const V4_NIE = [/^0\./, /^169\.254\./, /^(22[4-9]|23\d|24\d|25[0-5])\./];

/** true, wenn unter der Adresse ein Mailserver stehen kann (auch privat und localhost, siehe `eigenesNetz`). */
export function smtpZielErlaubt(ip: string): boolean {
  if (isIP(ip) === 4) return !V4_NIE.some((m) => m.test(ip));
  const g = ipv6Gruppen(ip);
  if (!g) return false;
  const v4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  const vorn = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (vorn(7) && g[7] === 1) return true; // ::1
  if (vorn(5) && g[5] === 0xffff) return smtpZielErlaubt(v4);
  if (vorn(6)) return false; // :: und veraltete ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return smtpZielErlaubt(v4); // NAT64
  return (g[0] & 0xffc0) !== 0xfe80 && (g[0] & 0xff00) !== 0xff00; // fe80::/10, ff00::/8
}

const HOSTNAME = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
/** Eingabe „Server“: Hostname oder IP-Adresse, ohne Schema, Port, Zugangsdaten oder Pfad. */
export const istSmtpHost = (host: string) => isIP(host) !== 0 || HOSTNAME.test(host);

const nichts = (meldung: string): MailAusgang => ({ art: "fehlgeschlagen", meldung });

type SmtpFehler = Error & { code?: string; responseCode?: number };

/** Fester Text zum Fehler von nodemailer (nur Kennung und dreistelliger Code des Servers). */
function meldungFuer(f: SmtpFehler): string {
  const code = typeof f.responseCode === "number" ? ` (Code ${f.responseCode})` : "";
  switch (f.code) {
    case "EAUTH":
      return `Der Server hat Benutzername oder Passwort nicht angenommen${code}.`;
    case "EENVELOPE":
      return `Der Server hat Absender oder Empfänger abgelehnt${code}.`;
    case "EMESSAGE":
      return `Der Server hat die Nachricht abgelehnt${code}.`;
    case "ETLS":
      return "Die verschlüsselte Verbindung kam nicht zustande. Bitte Verschlüsselung, Port und das Zertifikat des Servers prüfen.";
    case "ETIMEDOUT":
      return "Der Server hat nicht rechtzeitig geantwortet. Bitte Server, Port und Verschlüsselung prüfen.";
    default:
      // Zertifikatsfehler kommen je nach Zeitpunkt als ESOCKET mit der Kennung von OpenSSL in der Ursache
      return /certificate|self.signed|altnames|unable to verify/i.test(f.message)
        ? "Dem Zertifikat des Servers wird nicht vertraut (Name, Ablauf oder Aussteller). Gesendet wurde nichts."
        : `Der Server ist nicht erreichbar oder hat die Verbindung beendet${code}.`;
  }
}

export async function sendeSmtp(z: SmtpZugang, umschlag: { von: string; an: string[] }, mime: Buffer): Promise<MailAusgang> {
  let ip: string;
  try {
    const adressen = await lookup(z.host, { all: true });
    // IPv4 zuerst: In Containern ist IPv6 oft nur scheinbar verfügbar.
    adressen.sort((a, b) => a.family - b.family);
    if (adressen.length === 0 || !adressen.every((a) => smtpZielErlaubt(a.address))) return nichts("Unter dieser Serveradresse sendet die App nicht.");
    if (!z.eigenesNetz && !adressen.every((a) => ipErlaubt(a.address))) return nichts("Der Server liegt im eigenen Netz. Solche Server trägt nur ein Administrator ein.");
    ip = adressen[0].address;
  } catch {
    return nichts("Der Name des Servers lässt sich nicht auflösen.");
  }
  let uebergeben = false;
  const merke = (eintrag: unknown) => {
    if ((eintrag as { tnx?: string } | null)?.tnx === "message") uebergeben = true;
  };
  const still = () => undefined;
  const transport = nodemailer.createTransport({
    host: ip,
    port: z.port,
    secure: z.sicherheit === "TLS",
    requireTLS: z.sicherheit === "STARTTLS",
    ...(z.benutzer ? { auth: { user: z.benutzer, pass: z.passwort ?? "" } } : {}),
    // Das Zertifikat muss zum eingetragenen Namen passen, nicht zur aufgelösten Adresse.
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ...(isIP(z.host) ? {} : { servername: z.host }) },
    connectionTimeout: SMTP_ZEIT.verbindung,
    greetingTimeout: SMTP_ZEIT.verbindung,
    socketTimeout: SMTP_ZEIT.antwort,
    disableFileAccess: true,
    disableUrlAccess: true,
    // Nur mitlesen, wann die Nachricht vollständig übergeben ist; ausgegeben wird nichts (keine Zugangsdaten, keine Adressen).
    logger: { level: still, trace: still, debug: still, info: merke, warn: still, error: still, fatal: still },
  });
  try {
    const info = await transport.sendMail({ envelope: { from: umschlag.von, to: umschlag.an }, raw: mime });
    return { art: "gesendet", gmailId: null, abgelehnt: (info.rejected as (string | { address: string })[] | undefined)?.map((r) => (typeof r === "string" ? r : r.address)) ?? [] };
  } catch (fehler) {
    const f = fehler as SmtpFehler;
    // Ins Log nur Kennungen: Meldungen des Servers können Adressen enthalten.
    console.error("SMTP-Versand:", f.code ?? f.name, f.responseCode ?? "");
    const geantwortet = f.code === "EMESSAGE" && typeof f.responseCode === "number";
    return uebergeben && !geantwortet ? { art: "unklar" } : nichts(meldungFuer(f));
  } finally {
    transport.close();
  }
}
