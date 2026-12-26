// Versandwege (Paket „mailversand“): eine Stelle, die sagt, über welche Wege eine Person senden kann, welcher vorbelegt ist und warum einer nicht
// geht – und die Zugangsdaten nur für den Versand entschlüsselt. Die Oberfläche zeigt, was hier herauskommt; der Versanddienst fragt vor
// jedem Senden noch einmal hier nach.
//
// Regeln:
// 1. Ein Weg gehört einem Eigentümer. Am Objekt zählen die Wege aller dort Beteiligten (`beteiligteAmObjekt`), für eingeschränkte Personen nur
//    die von Eigentümern ihres Bereichs. Ohne Objekt (nicht zugeordnete E-Mail): alle Eigentümer, eingeschränkt nur die, für die sie handeln.
// 2. GMAIL nutzt nur die Person, deren Postfach es ist. Für alle anderen kommt der Weg nirgends in einer Auswahl vor.
// 3. Nicht nutzbar, mit Grund: ausgeschaltet, Postfach getrennt oder gewechselt, neu verbinden nötig, Senden nicht (mehr) erlaubt.
// 4. Vorbelegt: der Standard des Objekts, wenn er unter den nutzbaren Wegen ist; sonst der einzige nutzbare; sonst keiner (Pflichtauswahl).
// 5. Absender ist immer die Adresse des Wegs, bei Gmail die des Postfachs, wie sie beim Anlegen galt.

import type { Prisma } from "@/generated/prisma/client";
import type { MailWeg } from "@/lib/mail/regeln";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { darfFuerEigentuemer, ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { beteiligteAmObjekt } from "@/server/eigentum/wirksam";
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

/** Regel 1: Eigentümer, deren Wege die Person hier sehen darf; null = alle. */
async function eigentuemerFuer(akteur: Akteur, wohnobjektId: string | null): Promise<string[] | null> {
  const s = await ladeSicht(akteur);
  if (wohnobjektId === null) return s.bereich ? s.bereich.eigentuemerIds : null;
  const beteiligte = [...(await beteiligteAmObjekt(db, wohnobjektId))];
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

export async function ladeWegwahl(akteur: Akteur, wohnobjektId: string | null): Promise<Wegwahl> {
  if (akteur.art !== "sitzung") return { wege: [], vorbelegtId: null, grund: "E-Mails sendet nur ein Mensch in der Web-Oberfläche.", einrichten: null };
  const eigentuemerIds = await eigentuemerFuer(akteur, wohnobjektId);
  const zeilen = (
    await db.versandweg.findMany({
      where: { ...(eigentuemerIds ? { eigentuemerId: { in: eigentuemerIds } } : {}) },
      select: WEG_AUSWAHL,
      orderBy: [{ eigentuemer: { name: "asc" } }, { eigentuemerId: "asc" }, { bezeichnung: "asc" }],
    })
  ).filter((z) => !istFremdesPostfach(akteur, z));
  const wege = zeilen.filter((z) => hindernis(z) === null).map(wegAngabe);
  if (wege.length > 0) {
    const standard = wohnobjektId ? await db.objektVersandweg.findUnique({ where: { wohnobjektId }, select: { versandwegId: true } }) : null;
    const vorbelegt = wege.find((w) => w.id === standard?.versandwegId) ?? (wege.length === 1 ? wege[0] : null);
    return { wege, vorbelegtId: vorbelegt?.id ?? null, grund: null, einrichten: null };
  }
  let einrichten: string | null = null;
  for (const id of eigentuemerIds ?? []) if (!einrichten && (await darfFuerEigentuemer(akteur, id))) einrichten = `/eigentuemer/${id}#versandwege`;
  if (!eigentuemerIds) einrichten = darfVerwalten(akteur) ? "/eigentuemer" : null;
  if (eigentuemerIds?.length === 0) {
    const grund = wohnobjektId ? "Dem Objekt ist kein Eigentümer zugeordnet, dessen Versandwege Sie nutzen können. Versandwege gehören zu einem Eigentümer." : "Es gibt keinen Versandweg, den Sie nutzen können.";
    return { wege, vorbelegtId: null, grund, einrichten: null };
  }
  const gestoert = zeilen.map((z) => `„${z.bezeichnung}“: ${hindernis(z)}`);
  const wo = einrichten ? "Anlegen lässt er sich auf der Seite des Eigentümers unter „Versandwege“." : "Anlegen können ihn Administratoren und Personen, deren Zugang mit dem Eigentümer verknüpft ist.";
  return { wege, vorbelegtId: null, grund: `${wohnobjektId ? "Für die Eigentümer dieses Objekts gibt es keinen Versandweg, den Sie nutzen können" : "Es gibt keinen Versandweg, den Sie nutzen können"}${gestoert.length > 0 ? ` (${gestoert.join("; ")})` : ""}. ${wo}`, einrichten };
}

/** Wohnobjekt einer ausgehenden E-Mail aus ihrem Bezug; null = nicht zugeordnete E-Mail (oder Bezug gelöscht). */
export async function objektDerMail(m: { mietverhaeltnisId: string | null; schadenId: string | null; emailId: string | null }): Promise<string | null> {
  const W = { select: { wohnobjektId: true } } as const;
  if (m.mietverhaeltnisId) return (await db.mietverhaeltnis.findUnique({ where: { id: m.mietverhaeltnisId }, select: { wohnung: W } }))?.wohnung.wohnobjektId ?? null;
  if (m.schadenId) {
    const s = await db.schaden.findUnique({ where: { id: m.schadenId }, select: { wohnobjektId: true, wohnung: W } });
    return s?.wohnobjektId ?? s?.wohnung?.wohnobjektId ?? null;
  }
  if (m.emailId) {
    const e = await db.email.findUnique({ where: { id: m.emailId }, select: { wohnobjektId: true, wohnung: W, mietverhaeltnis: { select: { wohnung: W } }, abrechnung: { select: { wohnung: W } } } });
    return e ? (e.wohnobjektId ?? e.wohnung?.wohnobjektId ?? e.mietverhaeltnis?.wohnung.wohnobjektId ?? e.abrechnung?.wohnung.wohnobjektId ?? null) : null;
  }
  return null;
}

export type Sendeweg = { angabe: WegAngabe } & ({ art: "SMTP"; smtp: SmtpZugang } | { art: "GMAIL"; refreshToken: string; postfachNutzerId: string });

/**
 * Nur für den Versanddienst: prüft alle Regeln noch einmal und entschlüsselt die Zugangsdaten. Nie zurückgeben oder protokollieren.
 * `test`: Testnachricht des Wegs selbst, ohne Objekt; das Recht am Eigentümer prüft der Aufrufer.
 */
export async function ladeSendeweg(akteur: Akteur, wegId: string | null, bezug: { wohnobjektId: string | null } | { test: true }): Promise<{ ok: true; weg: Sendeweg } | { ok: false; grund: string }> {
  const nein = (grund: string) => ({ ok: false as const, grund });
  if (akteur.art !== "sitzung") return nein("E-Mails sendet nur ein Mensch in der Web-Oberfläche.");
  if (!wegId) return nein("Bitte zuerst den Versandweg wählen.");
  const z = await db.versandweg.findUnique({ where: { id: wegId }, select: WEG_AUSWAHL });
  if (!z) return nein("Diesen Versandweg gibt es nicht mehr. Bitte einen anderen wählen.");
  if (istFremdesPostfach(akteur, z)) return nein("Über ein Gmail-Postfach sendet nur die Person, der es gehört. Bitte einen anderen Versandweg wählen.");
  const grund = hindernis(z);
  if (grund) return nein(`Der Versandweg „${z.bezeichnung}“ ist nicht nutzbar: ${grund}.`);
  if (!("test" in bezug)) {
    const erlaubt = await eigentuemerFuer(akteur, bezug.wohnobjektId);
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
