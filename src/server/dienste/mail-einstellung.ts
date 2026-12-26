// Einstellung des E-Mail-Versands (Paket „mailversand“): aus, Gmail oder SMTP. Nur ADMIN über die Web-Sitzung. Das SMTP-Passwort wird mit
// secret-box verschlüsselt gespeichert und nie ausgegeben – weder an den Browser noch im Log oder AuditLog.

import { z } from "zod";
import { hatSteuerzeichen, istMailAdresse } from "@/lib/mail/regeln";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { GMAIL_SENDE_SCOPE } from "@/server/gmail/oauth";
import { istSmtpHost } from "@/server/mail/smtp";
import { ladeWegStand, ZWECK_SMTP_PASSWORT, type WegStand } from "@/server/mail/weg";
import { verschluesseln } from "@/server/secret-box";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { jaNeinOpt, optText } from "./schemata";

const adresse = () => optText(254).refine((s) => s === null || istMailAdresse(s), "Bitte eine gültige E-Mail-Adresse angeben, nur die Adresse ohne Namen.");
const zeile = (max: number) => optText(max).refine((s) => s === null || !hatSteuerzeichen(s), "Bitte ohne Zeilenumbrüche.");

export const mailEinstellungSchema = z.object({
  weg: z.enum(["", "GMAIL", "SMTP"], { error: "Bitte den Versandweg wählen." }).transform((w) => w || null),
  absenderName: zeile(100),
  antwortAdresse: adresse(),
  gmailVerbindungId: optText(50),
  smtpHost: optText(253).refine((s) => s === null || istSmtpHost(s), "Bitte nur den Namen oder die IP-Adresse des Servers angeben, z. B. „smtp.example.com“."),
  smtpPort: optText(5).transform((s, ctx) => {
    if (s === null) return null;
    const n = Number(s);
    if (/^\d+$/.test(s) && n >= 1 && n <= 65535) return n;
    ctx.addIssue({ code: "custom", message: "Bitte einen Port von 1 bis 65535 angeben, üblich sind 465 (TLS) und 587 (STARTTLS)." });
    return z.NEVER;
  }),
  smtpSicherheit: z.enum(["TLS", "STARTTLS"], { error: "Bitte TLS oder STARTTLS wählen; unverschlüsselt sendet die App nicht." }).nullish().transform((s) => s ?? null),
  smtpBenutzer: zeile(254),
  /** leer = gespeichertes Passwort behalten */
  smtpPasswort: z.string().max(500, "Das Passwort ist zu lang.").nullish().transform((s) => s || null).refine((s) => s === null || !hatSteuerzeichen(s), "Das Passwort enthält ungültige Zeichen."),
  smtpPasswortEntfernen: jaNeinOpt(),
  smtpAdresse: adresse(),
});

const PFLICHT_SMTP = { smtpHost: "Bitte den Server angeben.", smtpPort: "Bitte den Port angeben.", smtpSicherheit: "Bitte TLS oder STARTTLS wählen.", smtpAdresse: "Bitte die Absenderadresse angeben." } as const;

/** Einstellung für die Seite der Administratoren, ohne Passwort. */
export async function holeMailEinstellung(akteur: Akteur) {
  verlangeVerwalten(akteur);
  const [e, postfaecher, stand] = await Promise.all([
    db.mailversand.findUnique({ where: { id: "app" } }),
    db.gmailVerbindung.findMany({ select: { id: true, adresse: true, nutzerId: true, scopes: true, neuVerbindenNoetig: true }, orderBy: { erstelltAm: "asc" } }),
    ladeWegStand(),
  ]);
  return {
    version: e?.version ?? 1,
    weg: e?.weg ?? null,
    absenderName: e?.absenderName ?? null,
    antwortAdresse: e?.antwortAdresse ?? null,
    gmailVerbindungId: e?.gmailVerbindungId ?? null,
    smtp: { host: e?.smtpHost ?? null, port: e?.smtpPort ?? null, sicherheit: e?.smtpSicherheit ?? null, benutzer: e?.smtpBenutzer ?? null, adresse: e?.smtpAdresse ?? null, passwortHinterlegt: Boolean(e?.smtpPasswortVerschluesselt) },
    postfaecher: postfaecher.map((p) => ({ id: p.id, adresse: p.adresse, eigene: p.nutzerId === akteur.nutzer.id, sendenErlaubt: p.scopes.includes(GMAIL_SENDE_SCOPE), neuVerbindenNoetig: p.neuVerbindenNoetig })),
    stand,
    testAn: akteur.nutzer.email,
  };
}
export type MailEinstellung = Awaited<ReturnType<typeof holeMailEinstellung>>;

export async function setzeMailEinstellung(akteur: Akteur, baseVersion: unknown, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const { smtpPasswort, smtpPasswortEntfernen, ...d } = pruefe(mailEinstellungSchema, eingabe);
  // Ausgeblendete Felder (anderer Weg) fehlen in der Eingabe und behalten ihren Wert.
  const roh = (eingabe ?? {}) as Record<string, unknown>;
  const daten = Object.fromEntries(Object.entries(d).filter(([feld]) => feld in roh)) as Partial<typeof d>;
  if (d.weg === "SMTP") {
    const fehlt = Object.entries(PFLICHT_SMTP).filter(([feld]) => d[feld as keyof typeof PFLICHT_SMTP] === null);
    if (fehlt.length > 0) throw new EingabeFehler(Object.fromEntries(fehlt));
  }
  if (d.weg === "GMAIL" && !d.gmailVerbindungId) throw new EingabeFehler({ gmailVerbindungId: "Bitte das Postfach wählen. Zur Wahl stehen Postfächer, für die das Senden erlaubt ist." });
  return db.$transaction(async (tx) => {
    // Die eine Zeile entsteht beim ersten Speichern (auch bei zwei gleichzeitigen).
    await tx.mailversand.createMany({ data: [{ id: "app" }], skipDuplicates: true });
    const alt = await tx.mailversand.findUniqueOrThrow({ where: { id: "app" } });
    if (d.gmailVerbindungId) {
      const g = await tx.gmailVerbindung.findUnique({ where: { id: d.gmailVerbindungId }, select: { scopes: true } });
      if (!g?.scopes.includes(GMAIL_SENDE_SCOPE)) throw new EingabeFehler({ gmailVerbindungId: "Für dieses Postfach ist das Senden nicht erlaubt." });
    }
    // Ein gespeichertes Passwort geht nie still an einen anderen Server.
    if (alt.smtpPasswortVerschluesselt && !smtpPasswort && !smtpPasswortEntfernen && daten.smtpHost && daten.smtpHost !== alt.smtpHost) {
      throw new EingabeFehler({ smtpPasswort: "Der Server hat sich geändert. Bitte das Passwort neu eingeben." });
    }
    let passwort: { smtpPasswortVerschluesselt?: string | null } = {};
    if (smtpPasswort) {
      try {
        passwort = { smtpPasswortVerschluesselt: verschluesseln(smtpPasswort, ZWECK_SMTP_PASSWORT) };
      } catch {
        throw new RegelFehler("Das Passwort kann nicht gespeichert werden: AUTH_SECRET ist auf dem Server nicht gesetzt.");
      }
    } else if (smtpPasswortEntfernen) passwort = { smtpPasswortVerschluesselt: null };
    const { count } = await tx.mailversand.updateMany({ where: { id: "app", version }, data: { ...daten, ...passwort, version: { increment: 1 } } });
    await pruefeAktualisiert(count, async () => true, "");
    const neu = await tx.mailversand.findUniqueOrThrow({ where: { id: "app" }, include: { gmailVerbindung: { select: { adresse: true } } } });
    await auditEintrag(tx, akteur, "aendern", "Mailversand", "app", {
      weg: neu.weg ?? "aus",
      ...(neu.weg === "SMTP" ? { server: neu.smtpHost, port: neu.smtpPort, verschluesselung: neu.smtpSicherheit } : {}),
      absender: neu.weg === "GMAIL" ? (neu.gmailVerbindung?.adresse ?? null) : neu.smtpAdresse,
      antwortAdresse: neu.antwortAdresse,
      passwort: smtpPasswort ? "geändert" : smtpPasswortEntfernen ? "entfernt" : "unverändert",
    });
  });
}

/** Ob die App sendet und als wer – für Knöpfe und Hinweise der Oberfläche. Ohne Schreibrecht oder per Key nie bereit. */
export async function holeMailBereit(akteur: Akteur): Promise<{ stand: WegStand; darfSenden: boolean; darfEinrichten: boolean }> {
  verlangeLesen(akteur);
  const stand = await ladeWegStand();
  return { stand, darfSenden: stand.bereit && akteur.art === "sitzung" && darfSchreiben(akteur), darfEinrichten: darfVerwalten(akteur) };
}
