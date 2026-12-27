// Versandwege (Paket „mailversand“): eine Stelle, die sagt, über welche Wege eine Person senden kann, welcher vorbelegt ist und warum einer nicht
// geht – und die Zugangsdaten nur für den Versand entschlüsselt. Die Oberfläche zeigt, was hier herauskommt; der Versanddienst fragt vor
// jedem Senden noch einmal hier nach.
//
// Regeln:
// 1. Ein Weg gehört einem Eigentümer. Betrifft die E-Mail eine Einheit, zählen nur deren wirksame Eigentümer, nie die der Nachbareinheit; betrifft
//    sie das ganze Objekt, alle dort Beteiligten (`beteiligteAmObjekt`). Eingeschränkte Personen nur mit Eigentümern ihres Bereichs. Ohne Ort (nicht zugeordnete E-Mail): alle Eigentümer, eingeschränkt nur die, für die sie handeln.
// 2. GMAIL nutzt nur die Person, deren Postfach es ist. Für alle anderen kommt der Weg nirgends in einer Auswahl vor.
// 3. Nicht nutzbar, mit Grund: ausgeschaltet, Postfach getrennt oder gewechselt, neu verbinden nötig, Senden nicht (mehr) erlaubt.
// 4. Vorbelegt: der Standard des Objekts, wenn er unter den hier zulässigen und nutzbaren Wegen ist; sonst der einzige nutzbare; sonst keiner (Pflichtauswahl).
// 5. Absender ist immer die Adresse des Wegs, bei Gmail die des Postfachs, wie sie beim Anlegen galt.

import type { Prisma } from "@/generated/prisma/client";
import type { MailWeg } from "@/lib/mail/regeln";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { darfFuerEigentuemer, ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { beteiligteAmObjekt, eigentumDerEinheit } from "@/server/eigentum/wirksam";
import { clientDaten } from "@/server/gmail/google";
import { GMAIL_SENDE_SCOPE, ZWECK_REFRESH_TOKEN } from "@/server/gmail/oauth";
import { entschluesseln } from "@/server/secret-box";
import type { SmtpZugang } from "./smtp";

/** Zweck der secret-box für das SMTP-Passwort (eigener Schlüssel). */
export const ZWECK_SMTP_PASSWORT = "smtp-passwort";

export const WEG_AUSWAHL = {
  id: true,
  bezeichnung: true,
  art: true,
  aktiv: true,
  absenderName: true,
  antwortAdresse: true,
  gmailNutzerId: true,
  gmailAdresse: true,
  smtpHost: true,
  smtpPort: true,
  smtpSicherheit: true,
  smtpAdresse: true,
  smtpBenutzer: true,
  smtpPasswortVerschluesselt: true,
  smtpEigenesNetz: true,
  version: true,
  eigentuemer: { select: { id: true, name: true } },
  gmailNutzer: { select: { name: true, email: true, gmailVerbindung: { select: { adresse: true, scopes: true, neuVerbindenNoetig: true, refreshTokenVerschluesselt: true } } } },
} as const satisfies Prisma.VersandwegSelect;

export type WegZeile = Prisma.VersandwegGetPayload<{ select: typeof WEG_AUSWAHL }>;

/** Ein Weg, wie ihn Auswahl und Vorschau zeigen; ohne Zugangsdaten. */
export interface WegAngabe {
  id: string;
  bezeichnung: string;
  art: MailWeg;
  adresse: string;
  absenderName: string | null;
  antwortAn: string | null;
  eigentuemer: { id: string; name: string };
}

export const wegAngabe = (z: WegZeile): WegAngabe => ({
  id: z.id,
  bezeichnung: z.bezeichnung,
  art: z.art,
  adresse: (z.art === "GMAIL" ? z.gmailAdresse : z.smtpAdresse)!,
  absenderName: z.absenderName,
  antwortAn: z.antwortAdresse,
  eigentuemer: z.eigentuemer,
});

/** Regel 3: Grund, warum der Weg gerade nicht geht; null = nutzbar. Wer ihn nutzen darf, prüft `istFremdesPostfach` bzw. die Wahl. */
export function hindernis(z: WegZeile): string | null {
  if (!z.aktiv) return "ausgeschaltet";
  if (z.art === "SMTP") return null;
  const g = z.gmailNutzer?.gmailVerbindung;
  if (!clientDaten()) return "Google ist auf dem Server nicht eingerichtet";
  if (!g) return "das Gmail-Postfach ist nicht mehr verbunden";
  if (g.adresse !== z.gmailAdresse) return `verbunden ist inzwischen ein anderes Postfach (${g.adresse}); bitte den Versandweg neu anlegen`;
  if (g.neuVerbindenNoetig) return "das Gmail-Postfach muss neu verbunden werden";
  if (!g.scopes.includes(GMAIL_SENDE_SCOPE)) return "das Senden ist bei Google nicht (mehr) erlaubt; bitte bei der Gmail-Verbindung „Senden erlauben“ wählen";
  return null;
}

/** Regel 2. */
export const istFremdesPostfach = (akteur: Akteur, z: Pick<WegZeile, "art" | "gmailNutzerId">) => z.art === "GMAIL" && z.gmailNutzerId !== akteur.nutzer.id;

/** Was eine E-Mail betrifft: eine Einheit oder (`wohnungId` null) das ganze Wohnobjekt. */
export interface MailOrt {
  wohnobjektId: string;
  wohnungId: string | null;
}

/** Regel 1: Eigentümer, deren Wege die Person hier sehen darf; null = alle. */
async function eigentuemerFuer(akteur: Akteur, ort: MailOrt | null): Promise<string[] | null> {
  const s = await ladeSicht(akteur);
  if (ort === null) return s.bereich ? s.bereich.eigentuemerIds : null;
  const beteiligte = ort.wohnungId ? (await eigentumDerEinheit(db, ort.wohnungId)).anteile.map((a) => a.eigentuemerId) : [...(await beteiligteAmObjekt(db, ort.wohnobjektId))];
  return s.bereich ? beteiligte.filter((id) => s.sichtbareEigentuemer.has(id)) : beteiligte;
}

export interface Wegwahl {
  /** nutzbare Wege, nach Eigentümer und Bezeichnung */
  wege: WegAngabe[];
  vorbelegtId: string | null;
  /** ohne nutzbaren Weg: warum, und wo die Person ihn selbst einrichten kann (sonst null) */
  grund: string | null;
  einrichten: string | null;
}

export async function ladeWegwahl(akteur: Akteur, ort: MailOrt | null): Promise<Wegwahl> {
  if (akteur.art !== "sitzung") return { wege: [], vorbelegtId: null, grund: "E-Mails sendet nur ein Mensch in der Web-Oberfläche.", einrichten: null };
  const eigentuemerIds = await eigentuemerFuer(akteur, ort);
  const zeilen = (
    await db.versandweg.findMany({
      where: { ...(eigentuemerIds ? { eigentuemerId: { in: eigentuemerIds } } : {}) },
      select: WEG_AUSWAHL,
      orderBy: [{ eigentuemer: { name: "asc" } }, { eigentuemerId: "asc" }, { bezeichnung: "asc" }],
    })
  ).filter((z) => !istFremdesPostfach(akteur, z));
  const wege = zeilen.filter((z) => hindernis(z) === null).map(wegAngabe);
  if (wege.length > 0) {
    const standard = ort ? await db.objektVersandweg.findUnique({ where: { wohnobjektId: ort.wohnobjektId }, select: { versandwegId: true } }) : null;
    const vorbelegt = wege.find((w) => w.id === standard?.versandwegId) ?? (wege.length === 1 ? wege[0] : null);
    return { wege, vorbelegtId: vorbelegt?.id ?? null, grund: null, einrichten: null };
  }
  let einrichten: string | null = null;
  for (const id of eigentuemerIds ?? []) if (!einrichten && (await darfFuerEigentuemer(akteur, id))) einrichten = `/eigentuemer/${id}#versandwege`;
  if (!eigentuemerIds) einrichten = darfVerwalten(akteur) ? "/eigentuemer" : null;
  if (eigentuemerIds?.length === 0) {
    const grund = ort ? "Hier ist kein Eigentümer zugeordnet, dessen Versandwege Sie nutzen können. Versandwege gehören zu einem Eigentümer." : "Es gibt keinen Versandweg, den Sie nutzen können.";
    return { wege, vorbelegtId: null, grund, einrichten: null };
  }
  const gestoert = zeilen.map((z) => `„${z.bezeichnung}“: ${hindernis(z)}`);
  const wo = einrichten ? "Anlegen lässt er sich auf der Seite des Eigentümers unter „Versandwege“." : "Anlegen können ihn Administratoren und Personen, deren Zugang mit dem Eigentümer verknüpft ist.";
  return { wege, vorbelegtId: null, grund: `${ort ? `Für die Eigentümer ${ort.wohnungId ? "dieser Einheit" : "dieses Objekts"} gibt es keinen Versandweg, den Sie nutzen können` : "Es gibt keinen Versandweg, den Sie nutzen können"}${gestoert.length > 0 ? ` (${gestoert.join("; ")})` : ""}. ${wo}`, einrichten };
}

/** Verweise einer ausgehenden E-Mail auf ihren Bezug; immer alle laden, sonst gälte sie still als „ohne Ort“. */
export const MAIL_BEZUG = { mietverhaeltnisId: true, schadenId: true, emailId: true, interessentId: true, wohnobjektId: true, wohnungId: true } as const satisfies Prisma.AusgehendeMailSelect;
export type MailBezug = Record<keyof typeof MAIL_BEZUG, string | null>;
export const OHNE_BEZUG: MailBezug = { mietverhaeltnisId: null, schadenId: null, emailId: null, interessentId: null, wohnobjektId: null, wohnungId: null };

/** Einheit bzw. Wohnobjekt einer ausgehenden E-Mail aus ihrem Bezug; null = nicht zugeordnete E-Mail (oder Bezug gelöscht). */
export async function ortDerMail(m: MailBezug): Promise<MailOrt | null> {
  const W = { select: { id: true, wohnobjektId: true } } as const;
  const ort = (wohnung: { id: string; wohnobjektId: string } | null | undefined, wohnobjektId?: string | null): MailOrt | null =>
    wohnung ? { wohnobjektId: wohnung.wohnobjektId, wohnungId: wohnung.id } : wohnobjektId ? { wohnobjektId, wohnungId: null } : null;
  if (m.mietverhaeltnisId) return ort((await db.mietverhaeltnis.findUnique({ where: { id: m.mietverhaeltnisId }, select: { wohnung: W } }))?.wohnung);
  if (m.interessentId) return ort((await db.interessent.findUnique({ where: { id: m.interessentId }, select: { wohnung: W } }))?.wohnung);
  if (m.wohnungId) return ort(await db.wohnung.findUnique({ where: { id: m.wohnungId }, select: W.select }));
  if (m.wohnobjektId) return ort(null, m.wohnobjektId);
  if (m.schadenId) {
    const s = await db.schaden.findUnique({ where: { id: m.schadenId }, select: { wohnobjektId: true, wohnung: W } });
    return ort(s?.wohnung, s?.wohnobjektId);
  }
  if (m.emailId) {
    const e = await db.email.findUnique({ where: { id: m.emailId }, select: { wohnobjektId: true, wohnung: W, mietverhaeltnis: { select: { wohnung: W } }, abrechnung: { select: { wohnung: W } } } });
    return ort(e?.wohnung ?? e?.mietverhaeltnis?.wohnung ?? e?.abrechnung?.wohnung, e?.wohnobjektId);
  }
  return null;
}

export type Sendeweg = { angabe: WegAngabe } & ({ art: "SMTP"; smtp: SmtpZugang } | { art: "GMAIL"; refreshToken: string; postfachNutzerId: string });

/**
 * Nur für den Versanddienst: prüft alle Regeln noch einmal und entschlüsselt die Zugangsdaten. Nie zurückgeben oder protokollieren.
 * `test`: Testnachricht des Wegs selbst, ohne Objekt; das Recht am Eigentümer prüft der Aufrufer.
 */
export async function ladeSendeweg(akteur: Akteur, wegId: string | null, bezug: { ort: MailOrt | null } | { test: true }): Promise<{ ok: true; weg: Sendeweg } | { ok: false; grund: string }> {
  const nein = (grund: string) => ({ ok: false as const, grund });
  if (akteur.art !== "sitzung") return nein("E-Mails sendet nur ein Mensch in der Web-Oberfläche.");
  if (!wegId) return nein("Bitte zuerst den Versandweg wählen.");
  const z = await db.versandweg.findUnique({ where: { id: wegId }, select: WEG_AUSWAHL });
  if (!z) return nein("Diesen Versandweg gibt es nicht mehr. Bitte einen anderen wählen.");
  if (istFremdesPostfach(akteur, z)) return nein("Über ein Gmail-Postfach sendet nur die Person, der es gehört. Bitte einen anderen Versandweg wählen.");
  const grund = hindernis(z);
  if (grund) return nein(`Der Versandweg „${z.bezeichnung}“ ist nicht nutzbar: ${grund}.`);
  if (!("test" in bezug)) {
    const erlaubt = await eigentuemerFuer(akteur, bezug.ort);
    if (erlaubt && !erlaubt.includes(z.eigentuemer.id)) return nein(`Der Versandweg „${z.bezeichnung}“ gehört zu keinem Eigentümer, der hier in Frage kommt. Bitte einen anderen wählen.`);
  }
  const angabe = wegAngabe(z);
  try {
    if (z.art === "SMTP") {
      const passwort = z.smtpPasswortVerschluesselt ? entschluesseln(z.smtpPasswortVerschluesselt, ZWECK_SMTP_PASSWORT) : null;
      return { ok: true, weg: { angabe, art: "SMTP", smtp: { host: z.smtpHost!, port: z.smtpPort!, sicherheit: z.smtpSicherheit!, benutzer: z.smtpBenutzer, passwort, eigenesNetz: z.smtpEigenesNetz } } };
    }
    return { ok: true, weg: { angabe, art: "GMAIL", refreshToken: entschluesseln(z.gmailNutzer!.gmailVerbindung!.refreshTokenVerschluesselt, ZWECK_REFRESH_TOKEN), postfachNutzerId: z.gmailNutzerId! } };
  } catch {
    return nein("Die gespeicherten Zugangsdaten sind nicht lesbar (Schlüssel des Servers geändert). Bitte neu eintragen bzw. Gmail neu verbinden.");
  }
}
