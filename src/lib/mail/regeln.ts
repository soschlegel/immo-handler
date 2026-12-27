// Regeln für ausgehende E-Mails (Paket „mailversand“): Empfänger, Grenzen, Schutz vor eingeschleusten Kopfzeilen, Antworten,
// Zustand. Reine Funktionen, auch für die Oberfläche.
//
// 1. Empfänger: gewöhnliche Adressen (Teil vor dem @ nach RFC 5322 „dot-atom“, ASCII; Domain mit Punkt), höchstens fünf, nur „An“.
//    Anführungszeichen, Kommentare, Namen und spitze Klammern sind keine Adressen: So liest kein Server etwas anderes als die Vorschau.
// 2. Kopfzeilen (Betreff, Absendername) enthalten keine Zeilenumbrüche oder andere Steuerzeichen; solche Eingaben werden abgelehnt,
//    nicht bereinigt.
// 3. Anhänge zusammen höchstens 15 MB. Base64 macht daraus rund 20,5 MB; Gmail und viele andere Anbieter nehmen höchstens 25 MB je
//    Nachricht an, manche nur 20.
// 4. Antwort: „Re: “ einmal vor dem Betreff; In-Reply-To und References nur aus gültigen Kennungen „<…>“ der beantworteten E-Mail.
// 5. „Wird gesendet“ länger als fünf Minuten heißt: Der Vorgang ist abgebrochen, der Ausgang unklar.

export const MAX_EMPFAENGER = 5;
export const MAX_BETREFF = 200;
export const MAX_TEXT = 20_000;
export const MAX_ANHAENGE = 20;
export const MAX_ANHANG_BYTES = 15 * 1024 * 1024;
/** Versandversuche je Person und Stunde (Aufträge und Schreiben von Hand liegen weit darunter). */
export const MAX_JE_STUNDE = 20;
/** Regel 5; länger als alle Zeitlimits des Versands zusammen. */
export const HAENGT_NACH_MS = 5 * 60 * 1000;

export type MailArt = "SCHREIBEN" | "AUFTRAG" | "ANTWORT" | "TEST" | "INTERESSENT" | "DOKUMENT";
/** Arten, die nur mit Anhang hinausgehen: Ohne ihn hätte die E-Mail keinen Zweck. */
export const NUR_MIT_ANHANG: readonly MailArt[] = ["SCHREIBEN", "INTERESSENT", "DOKUMENT"];
export type MailStatus = "ENTWURF" | "WIRD_GESENDET" | "GESENDET" | "FEHLGESCHLAGEN" | "UNKLAR";
export type MailWeg = "GMAIL" | "SMTP";

export const MAIL_ART_TEXT: Record<MailArt, string> = { SCHREIBEN: "Schreiben an Mieter", AUFTRAG: "Auftrag an Handwerker", ANTWORT: "Antwort", TEST: "Testnachricht", INTERESSENT: "Schreiben an Interessenten", DOKUMENT: "Dokument" };
export const MAIL_STATUS_TEXT: Record<MailStatus, string> = {
  ENTWURF: "Entwurf",
  WIRD_GESENDET: "wird gesendet",
  GESENDET: "gesendet",
  FEHLGESCHLAGEN: "nicht gesendet",
  UNKLAR: "unklar – bitte im Postfach prüfen",
};
export const MAIL_WEG_TEXT: Record<MailWeg, string> = { GMAIL: "Gmail", SMTP: "SMTP" };

const ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
const ADRESSE = new RegExp(`^${ATOM}(?:\\.${ATOM})*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z][A-Za-z0-9-]{0,61}[A-Za-z0-9]$`);

/** Regel 1, eine Adresse ohne Leerraum. */
export function istMailAdresse(text: string): boolean {
  return text.length <= 254 && text.indexOf("@") <= 64 && ADRESSE.test(text);
}

/** Eingabe „a@b.de, c@d.de“ (Komma, Semikolon oder Zeilen) in einzelne Adressen; doppelte entfallen. */
export function leseEmpfaenger(text: string): { ok: true; adressen: string[] } | { ok: false; meldung: string } {
  const adressen: string[] = [];
  for (const roh of text.split(/[,;\n]/)) {
    const t = roh.trim();
    if (!t) continue;
    if (!istMailAdresse(t)) return { ok: false, meldung: `„${t.replace(STEUERZEICHEN_ALLE, " ").slice(0, 80)}“ ist keine gültige E-Mail-Adresse. Bitte nur die Adresse eintragen, ohne Namen.` };
    if (!adressen.some((a) => gleicheAdresse(a, t))) adressen.push(t);
  }
  if (adressen.length > MAX_EMPFAENGER) return { ok: false, meldung: `Höchstens ${MAX_EMPFAENGER} Empfänger.` };
  return { ok: true, adressen };
}

export const gleicheAdresse = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const STEUERZEICHEN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const STEUERZEICHEN_ALLE = new RegExp(STEUERZEICHEN.source, "g");

/** Regel 2. */
export const hatSteuerzeichen = (text: string) => STEUERZEICHEN.test(text);

/** Für Dateinamen von Anhängen: Sie stammen aus dem Bestand und werden bereinigt statt abgelehnt. */
export const ohneSteuerzeichen = (text: string) => text.replace(STEUERZEICHEN_ALLE, "").trim();

/** Regel 4: „Re: Betreff“; vorhandene Antwort-Kürzel (auch „AW:“) bleiben stehen, damit der Betreff zum Gesprächsfaden passt. */
export function antwortBetreff(betreff: string): string {
  const b = betreff.replace(STEUERZEICHEN_ALLE, " ").replace(/\s+/g, " ").trim();
  return (/^(re|aw)\s*:/i.test(b) ? b : `Re: ${b || "Ihre Nachricht"}`).slice(0, MAX_BETREFF);
}

const KENNUNG = /<[\x21-\x3b\x3d\x3f-\x7e]{1,300}>/g;

/** Gültige Kennungen „<…>“ aus einer Kopfzeile, die von außen kommt. */
export const leseKennungen = (kopf: string | null | undefined): string[] => (kopf ?? "").match(KENNUNG) ?? [];

/**
 * Regel 4 nach RFC 5322, Abschnitt 3.6.4: In-Reply-To ist die Message-ID der beantworteten E-Mail, References deren References samt dieser
 * Message-ID. Lange Ketten: die erste und die letzten Kennungen.
 */
export function antwortKopf(e: { messageId: string | null; referenzen: string | null }): { inReplyTo: string | null; referenzen: string | null } {
  const id = leseKennungen(e.messageId)[0] ?? null;
  if (!id) return { inReplyTo: null, referenzen: null };
  const alle = [...leseKennungen(e.referenzen).filter((k) => k !== id), id];
  const kette = alle.length > 20 ? [alle[0], ...alle.slice(-19)] : alle;
  return { inReplyTo: id, referenzen: kette.join(" ") };
}

/** Gleicher Betreff bis auf Antwort-Kürzel (Bedingung von Gmail, damit eine Nachricht in den Gesprächsfaden kommt). */
export function gleicherFaden(a: string, b: string): boolean {
  const kern = (t: string) => t.replace(/^(\s*(re|aw|fwd?|wg)\s*:)+/i, "").replace(/\s+/g, " ").trim();
  return kern(a) === kern(b);
}

/** Zitat der beantworteten E-Mail, nur auf Wunsch. */
export function zitat(e: { von: string; datum: string; text: string }): string {
  const zeilen = e.text.trim().split("\n").slice(0, 200).map((z) => `> ${z}`);
  return `Am ${e.datum} schrieb ${e.von}:\n${zeilen.join("\n")}`;
}

/** Regel 5: Zustand für die Anzeige. */
export function mailZustand(m: { status: MailStatus; versuchAm: Date | null }, jetzt = Date.now()): MailStatus {
  return m.status === "WIRD_GESENDET" && m.versuchAm !== null && jetzt - m.versuchAm.getTime() > HAENGT_NACH_MS ? "UNKLAR" : m.status;
}

/** Bekannte Adressen mit Namen; was nicht darunter ist, hebt die Vorschau hervor. */
export interface BekannteAdresse {
  adresse: string;
  name: string;
}
export function pruefeEmpfaenger(an: readonly string[], bekannt: readonly BekannteAdresse[]): { adresse: string; name: string | null }[] {
  return an.map((adresse) => ({ adresse, name: bekannt.find((b) => gleicheAdresse(b.adresse, adresse))?.name ?? null }));
}
