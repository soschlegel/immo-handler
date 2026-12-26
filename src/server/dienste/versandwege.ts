// Versandwege eines Eigentümers und Standard je Wohnobjekt (Paket „mailversand“). Regeln zur Nutzung: src/server/mail/weg.ts.
//
// Verwalten (nur Web-Sitzung): Administratoren alle Wege; Bearbeiter, deren Zugang mit dem Eigentümer verknüpft ist, dessen Wege und den Standard
// an dessen Objekten, soweit sie das Objekt ändern dürfen. Einen Gmail-Weg legt nur die Person für ihr eigenes, verbundenes Postfach an und
// ändert auch nur sie; entfernen dürfen ihn alle, die den Eigentümer verwalten. Das SMTP-Passwort liegt verschlüsselt (secret-box, eigener
// Zweck) und geht nie an den Browser, ins Log oder ins AuditLog.

import { z } from "zod";
import { hatSteuerzeichen, istMailAdresse } from "@/lib/mail/regeln";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { darfFuerEigentuemer, darfAmOrt, ladeSicht, verlangeFuerEigentuemer, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { beteiligteAmObjekt, eigentumDerEinheiten } from "@/server/eigentum/wirksam";
import { GMAIL_SENDE_SCOPE } from "@/server/gmail/oauth";
import { istSmtpHost } from "@/server/mail/smtp";
import { hindernis, istFremdesPostfach, ladeWegwahl, WEG_AUSWAHL, wegAngabe, ZWECK_SMTP_PASSWORT, type WegZeile } from "@/server/mail/weg";
import { verschluesseln } from "@/server/secret-box";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { jaNeinOpt, optText, pflichtText } from "./schemata";

const UNBEKANNT = "Diesen Versandweg gibt es nicht.";
const EIGENTUEMER_UNBEKANNT = "Diesen Eigentümer gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_FREMDES_POSTFACH = "Diesen Versandweg ändert nur die Person, der das Gmail-Postfach gehört. Entfernen lässt er sich hier.";

const ohneZeilen = (s: string | null) => s === null || !hatSteuerzeichen(s);
const adresse = () => optText(254).refine((s) => s === null || istMailAdresse(s), "Bitte eine gültige E-Mail-Adresse angeben, nur die Adresse ohne Namen.");
const zeile = (max: number) => optText(max).refine(ohneZeilen, "Bitte ohne Zeilenumbrüche.");

const gemeinsam = {
  bezeichnung: pflichtText("Bitte eine Bezeichnung angeben, z. B. „SMTP Verwaltung“.", 60).refine(ohneZeilen, "Bitte ohne Zeilenumbrüche."),
  absenderName: zeile(100),
  antwortAdresse: adresse(),
  aktiv: jaNeinOpt().transform((w) => w ?? true),
};
const gmailSchema = z.object(gemeinsam);
const smtpSchema = z.object({
  ...gemeinsam,
  smtpHost: pflichtText("Bitte den Server angeben.", 253).refine(istSmtpHost, "Bitte nur den Namen oder die IP-Adresse des Servers angeben, z. B. „smtp.example.com“."),
  smtpPort: pflichtText("Bitte den Port angeben.", 5).transform((s, ctx) => {
    const n = Number(s);
    if (/^\d+$/.test(s) && n >= 1 && n <= 65535) return n;
    ctx.addIssue({ code: "custom", message: "Bitte einen Port von 1 bis 65535 angeben, üblich sind 465 (TLS) und 587 (STARTTLS)." });
    return z.NEVER;
  }),
  smtpSicherheit: z.enum(["TLS", "STARTTLS"], { error: "Bitte TLS oder STARTTLS wählen; unverschlüsselt sendet die App nicht." }),
  smtpAdresse: adresse().refine((s) => s !== null, "Bitte die Absenderadresse angeben."),
  smtpBenutzer: zeile(254),
});
/** leer = gespeichertes Passwort behalten */
const passwortSchema = z.object({
  smtpPasswort: z.string().max(500, "Das Passwort ist zu lang.").nullish().transform((s) => s || null).refine(ohneZeilen, "Das Passwort enthält ungültige Zeichen."),
  smtpPasswortEntfernen: jaNeinOpt(),
});

function passwortBox(passwort: string): string {
  try {
    return verschluesseln(passwort, ZWECK_SMTP_PASSWORT);
  } catch {
    throw new RegelFehler("Das Passwort kann nicht gespeichert werden: AUTH_SECRET ist auf dem Server nicht gesetzt.");
  }
}

const doppelt = (fehler: unknown): never => {
  if (istDoppelt(fehler)) throw new EingabeFehler({ bezeichnung: "Einen Versandweg mit dieser Bezeichnung hat der Eigentümer schon." });
  throw fehler;
};

/** Was die Verwaltung eines Eigentümers von einem Weg sieht; ohne Passwort. */
function ansicht(akteur: Akteur, w: WegZeile) {
  const fremd = istFremdesPostfach(akteur, w);
  return {
    ...wegAngabe(w),
    aktiv: w.aktiv,
    version: w.version,
    /** Grund, warum er gerade nicht geht; null = nutzbar */
    hindernis: hindernis(w),
    /** Gmail-Postfach einer anderen Person: nicht nutzbar und nicht änderbar, nur zu entfernen */
    fremd,
    person: w.gmailNutzer && (w.gmailNutzer.name ?? w.gmailNutzer.email),
    smtp: w.art === "SMTP" ? { host: w.smtpHost!, port: w.smtpPort!, sicherheit: w.smtpSicherheit!, benutzer: w.smtpBenutzer, passwortHinterlegt: w.smtpPasswortVerschluesselt !== null } : null,
  };
}
export type VersandwegAnsicht = ReturnType<typeof ansicht>;

/** Versandwege eines Eigentümers für seine Seite; null, wenn die Person ihn nicht verwaltet (die Karte entfällt). */
export async function holeVersandwege(akteur: Akteur, eigentuemerId: string) {
  verlangeLesen(akteur);
  if (!(await darfFuerEigentuemer(akteur, eigentuemerId))) return null;
  const [wege, eigene] = await Promise.all([
    db.versandweg.findMany({ where: { eigentuemerId }, select: WEG_AUSWAHL, orderBy: [{ bezeichnung: "asc" }, { id: "asc" }] }),
    db.gmailVerbindung.findUnique({ where: { nutzerId: akteur.nutzer.id }, select: { adresse: true, scopes: true, neuVerbindenNoetig: true } }),
  ]);
  return {
    wege: wege.map((w) => ansicht(akteur, w)),
    /** das eigene Postfach, das sich als Weg anlegen lässt */
    eigenesPostfach: eigene && { adresse: eigene.adresse, bereit: eigene.scopes.includes(GMAIL_SENDE_SCOPE) && !eigene.neuVerbindenNoetig },
    testAn: akteur.nutzer.email,
  };
}
export type Versandwege = NonNullable<Awaited<ReturnType<typeof holeVersandwege>>>;

async function verlangeWegZumPflegen(akteur: Akteur, id: string): Promise<WegZeile> {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  const w = await db.versandweg.findUnique({ where: { id }, select: WEG_AUSWAHL });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeFuerEigentuemer(akteur, w.eigentuemer.id, UNBEKANNT);
  return w;
}

const auditDetails = (w: { bezeichnung: string; art: string; aktiv: boolean; smtpHost?: string | null; smtpPort?: number | null; smtpSicherheit?: string | null }, absender: string, eigentuemerId: string, passwort?: string) => ({
  eigentuemerId,
  bezeichnung: w.bezeichnung,
  art: w.art,
  aktiv: w.aktiv,
  absender,
  ...(w.art === "SMTP" ? { server: w.smtpHost, port: w.smtpPort, verschluesselung: w.smtpSicherheit, passwort } : {}),
});

/** Legt einen Weg an: SMTP mit Zugangsdaten oder das eigene Gmail-Postfach, für das Google das Senden erlaubt hat. */
export async function legeVersandwegAn(akteur: Akteur, eigentuemerId: string, eingabe: unknown): Promise<{ id: string }> {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  await verlangeFuerEigentuemer(akteur, eigentuemerId, EIGENTUEMER_UNBEKANNT);
  if (!(await db.eigentuemer.findUnique({ where: { id: eigentuemerId }, select: { id: true } }))) throw new NichtGefundenFehler(EIGENTUEMER_UNBEKANNT);
  const { art } = pruefe(z.object({ art: z.enum(["GMAIL", "SMTP"], { error: "Bitte Gmail oder SMTP wählen." }) }), eingabe);
  if (art === "GMAIL") {
    const d = pruefe(gmailSchema, eingabe);
    const g = await db.gmailVerbindung.findUnique({ where: { nutzerId: akteur.nutzer.id }, select: { adresse: true, scopes: true } });
    if (!g) throw new RegelFehler("Sie haben kein Gmail-Postfach verbunden. Als Versandweg lässt sich nur das eigene Postfach anlegen.");
    if (!g.scopes.includes(GMAIL_SENDE_SCOPE)) throw new RegelFehler("Google erlaubt der App das Senden aus Ihrem Postfach noch nicht. Bitte zuerst bei der Gmail-Verbindung „Senden erlauben“ wählen.");
    return db
      .$transaction(async (tx) => {
        const w = await tx.versandweg.create({ data: { ...d, eigentuemerId, art, gmailNutzerId: akteur.nutzer.id, gmailAdresse: g.adresse } });
        await auditEintrag(tx, akteur, "anlegen", "Versandweg", w.id, auditDetails(w, g.adresse, eigentuemerId));
        return { id: w.id };
      })
      .catch(doppelt);
  }
  const d = pruefe(smtpSchema, eingabe);
  const { smtpPasswort } = pruefe(passwortSchema, eingabe);
  return db
    .$transaction(async (tx) => {
      const w = await tx.versandweg.create({ data: { ...d, eigentuemerId, art, smtpPasswortVerschluesselt: smtpPasswort ? passwortBox(smtpPasswort) : null, smtpEigenesNetz: darfVerwalten(akteur) } });
      await auditEintrag(tx, akteur, "anlegen", "Versandweg", w.id, auditDetails(w, d.smtpAdresse!, eigentuemerId, smtpPasswort ? "gesetzt" : "keins"));
      return { id: w.id };
    })
    .catch(doppelt);
}

export async function aendereVersandweg(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  const alt = await verlangeWegZumPflegen(akteur, id);
  if (istFremdesPostfach(akteur, alt)) throw new VerbotenFehler(MELDUNG_FREMDES_POSTFACH);
  const version = pruefeVersion(baseVersion);
  let daten: Record<string, unknown>;
  let passwort: string | undefined;
  if (alt.art === "GMAIL") daten = pruefe(gmailSchema, eingabe);
  else {
    const d = pruefe(smtpSchema, eingabe);
    const p = pruefe(passwortSchema, eingabe);
    // Ein gespeichertes Passwort geht nie still an einen anderen Server.
    if (alt.smtpPasswortVerschluesselt && !p.smtpPasswort && !p.smtpPasswortEntfernen && d.smtpHost !== alt.smtpHost) throw new EingabeFehler({ smtpPasswort: "Der Server hat sich geändert. Bitte das Passwort neu eingeben." });
    passwort = p.smtpPasswort ? "geändert" : p.smtpPasswortEntfernen ? "entfernt" : "unverändert";
    // Adressen im eigenen Netz nur, solange Server und Port die eines Administrators sind (src/server/mail/smtp.ts).
    const wieEingetragen = d.smtpHost === alt.smtpHost && d.smtpPort === alt.smtpPort;
    daten = { ...d, smtpEigenesNetz: darfVerwalten(akteur) || (wieEingetragen && alt.smtpEigenesNetz), ...(p.smtpPasswort ? { smtpPasswortVerschluesselt: passwortBox(p.smtpPasswort) } : p.smtpPasswortEntfernen ? { smtpPasswortVerschluesselt: null } : {}) };
  }
  await db
    .$transaction(async (tx) => {
      const { count } = await tx.versandweg.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.versandweg.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
      const neu = await tx.versandweg.findUniqueOrThrow({ where: { id } });
      await tx.objektVersandweg.updateMany({ where: { versandwegId: id }, data: { bezeichnung: neu.bezeichnung } });
      await auditEintrag(tx, akteur, "aendern", "Versandweg", id, auditDetails(neu, (neu.gmailAdresse ?? neu.smtpAdresse)!, alt.eigentuemer.id, passwort));
    })
    .catch(doppelt);
}

/** Löscht den Weg. Gesendete E-Mails behalten ihre Angaben, Entwürfe brauchen einen anderen Weg, Objekte zeigen den Hinweis auf den fehlenden Standard. */
export async function loescheVersandweg(akteur: Akteur, id: string): Promise<void> {
  const alt = await verlangeWegZumPflegen(akteur, id);
  await db.$transaction(async (tx) => {
    const { count } = await tx.versandweg.deleteMany({ where: { id } });
    if (count === 0) throw new NichtGefundenFehler(UNBEKANNT);
    await auditEintrag(tx, akteur, "loeschen", "Versandweg", id, { eigentuemerId: alt.eigentuemer.id, bezeichnung: alt.bezeichnung, art: alt.art });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Standard je Wohnobjekt
// ---------------------------------------------------------------------------------------------------------------

/** Darf die Person den Standard setzen? Administratoren immer; sonst, wer das Objekt ändern darf und für einen Beteiligten handelt. */
async function darfStandardSetzen(akteur: Akteur, wohnobjektId: string, beteiligte: Set<string>): Promise<boolean> {
  if (darfVerwalten(akteur)) return true;
  if (!(await darfAmOrt(akteur, { wohnobjektId }, "aendern"))) return false;
  for (const id of beteiligte) if (await darfFuerEigentuemer(akteur, id)) return true;
  return false;
}

/** Standard des Objekts für seine Karte: was gilt, warum er vielleicht nicht gilt, und was die Person wählen kann. */
export async function holeObjektVersandweg(akteur: Akteur, wohnobjektId: string) {
  verlangeLesen(akteur);
  await verlangeWohnobjekt(akteur, wohnobjektId, "lesen");
  if (!(await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } }))) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  const [zeileObjekt, beteiligte, s] = await Promise.all([
    db.objektVersandweg.findUnique({ where: { wohnobjektId }, include: { versandweg: { select: WEG_AUSWAHL } } }),
    beteiligteAmObjekt(db, wohnobjektId),
    ladeSicht(akteur),
  ]);
  const w = zeileObjekt?.versandweg ?? null;
  // Eingeschränkte Personen sehen nur Wege von Eigentümern ihres Bereichs.
  const sichtbar = !w || !s.bereich || s.sichtbareEigentuemer.has(w.eigentuemer.id);
  const fremd = w !== null && istFremdesPostfach(akteur, w);
  const beteiligt = w !== null && beteiligte.has(w.eigentuemer.id);
  let hinweis: string | null = null;
  if (zeileObjekt && !sichtbar) hinweis = "Als Standard ist ein Versandweg hinterlegt, den Sie nicht nutzen können. Beim Senden wählen Sie selbst.";
  else if (zeileObjekt && !w) hinweis = `Der hinterlegte Standard „${zeileObjekt.bezeichnung}“ wurde gelöscht. Es gilt kein Standard.`;
  else if (w && !beteiligt) hinweis = `Der hinterlegte Standard „${w.bezeichnung}“ gehört ${w.eigentuemer.name}, und dieser Eigentümer ist an dem Objekt nicht mehr beteiligt. Es gilt kein Standard.`;
  else if (w && hindernis(w)) hinweis = `Der Standard „${w.bezeichnung}“ ist gerade nicht nutzbar: ${hindernis(w)}.`;
  else if (w && fremd) hinweis = `Dieser Standard gilt nur für ${w.gmailNutzer?.name ?? w.gmailNutzer?.email ?? "die Person"}, der das Gmail-Postfach gehört. Alle anderen wählen beim Senden selbst.`;
  else if (beteiligte.size === 0) hinweis = "Dem Objekt ist kein Eigentümer zugeordnet. Versandwege gehören zu einem Eigentümer; ohne ihn lässt sich zu diesem Objekt nichts senden.";
  const darfSetzen = await darfStandardSetzen(akteur, wohnobjektId, beteiligte);
  // Einheiten anderer Eigentümer: Dort greift der Standard nicht (weg.ts, Regel 1). Eingeschränkte Personen erfahren nichts über fremde Einheiten.
  let nichtUeberall = false;
  if (w && beteiligt && !s.bereich) {
    const einheiten = await db.wohnung.findMany({ where: { wohnobjektId }, select: { id: true } });
    nichtUeberall = [...(await eigentumDerEinheiten(db, einheiten.map((x) => x.id))).values()].some((x) => !x.anteile.some((y) => y.eigentuemerId === w.eigentuemer.id));
  }
  return {
    standard: w && sichtbar ? { id: w.id, bezeichnung: w.bezeichnung, adresse: wegAngabe(w).adresse, eigentuemer: w.eigentuemer.name, gilt: beteiligt } : null,
    hinweis,
    /** mindestens eine Einheit gehört anderen: Der Standard greift dort nicht */
    nichtUeberall,
    version: zeileObjekt?.version ?? 0,
    darfSetzen,
    optionen: darfSetzen ? (await ladeWegwahl(akteur, { wohnobjektId, wohnungId: null })).wege : [],
  };
}

/** Setzt oder entfernt (leer) den Standard. Zulässig sind nutzbare Wege von Eigentümern, die am Objekt beteiligt sind. */
export async function setzeObjektVersandweg(akteur: Akteur, wohnobjektId: string, baseVersion: unknown, versandwegId: string | null): Promise<void> {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  await verlangeWohnobjekt(akteur, wohnobjektId, "aendern");
  if (!(await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } }))) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  if (!(await darfStandardSetzen(akteur, wohnobjektId, await beteiligteAmObjekt(db, wohnobjektId)))) {
    throw new VerbotenFehler("Den Standard setzen nur Administratoren und Personen, deren Zugang mit einem Eigentümer dieses Objekts verknüpft ist.");
  }
  const bisher = await db.objektVersandweg.findUnique({ where: { wohnobjektId }, select: { versandwegId: true } });
  const wahl = versandwegId ? (await ladeWegwahl(akteur, { wohnobjektId, wohnungId: null })).wege.find((w) => w.id === versandwegId) : null;
  // Die bisherige Wahl bleibt speicherbar, auch wenn sie das Postfach einer anderen Person ist.
  if (versandwegId && !wahl && versandwegId !== bisher?.versandwegId) throw new EingabeFehler({ versandwegId: "Dieser Versandweg steht hier nicht zur Wahl." });
  if (versandwegId && !wahl) return;
  await db.$transaction(async (tx: Tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`objekt-versandweg:${wohnobjektId}`}))`;
    const alt = await tx.objektVersandweg.findUnique({ where: { wohnobjektId }, select: { version: true } });
    if (String(baseVersion ?? "") !== String(alt?.version ?? 0)) throw new KonfliktFehler();
    if (!wahl) await tx.objektVersandweg.deleteMany({ where: { wohnobjektId } });
    else if (alt) await tx.objektVersandweg.update({ where: { wohnobjektId }, data: { versandwegId: wahl.id, bezeichnung: wahl.bezeichnung, version: { increment: 1 } } });
    else await tx.objektVersandweg.create({ data: { wohnobjektId, versandwegId: wahl.id, bezeichnung: wahl.bezeichnung } });
    await auditEintrag(tx, akteur, "versandweg", "Wohnobjekt", wohnobjektId, { standard: wahl?.bezeichnung ?? null, versandwegId: wahl?.id ?? null });
  });
}
