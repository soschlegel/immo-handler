// Gmail-Verbindung: verbinden (eigener OAuth-Ablauf), trennen, Importzeitraum, Abruf anstoßen, Zustand.
// Alles nur für ADMIN über die Web-Sitzung; eingeschränkte Bearbeiter mit Eigentümer verwalten ihre eigene Verbindung
// (Zusatzrecht „Eigenes Gmail-Postfach“, Paket „zugang“). Tokens gehen nie in Rückgaben, Log oder AuditLog.

import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, ladeSicht, verlangeEigeneGmail, verlangeGmailStart } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { suchAdressen, type SuchAdresse } from "@/server/gmail/adressen";
import { clientDaten, leseProfil, tauscheCode, widerrufeToken } from "@/server/gmail/google";
import {
  GoogleAbgelehntFehler,
  GoogleNichtErreichbarFehler,
  GoogleTokenUngueltigFehler,
  type GoogleUrsache,
  verdeckeTokens,
} from "@/server/gmail/http";
import {
  entpackeCookie,
  erzeugePkce,
  erzeugeState,
  GMAIL_SENDE_SCOPE,
  OAUTH_DAUER_MS,
  packeCookie,
  pruefeCallback,
  ZWECK_REFRESH_TOKEN,
  zustimmungsUrl,
} from "@/server/gmail/oauth";
import { aktuelleZiele } from "@/server/gmail/ziele";
import { JOB_GMAIL_ABRUF } from "@/server/jobs/arten/gmail";
import { legeJobAn } from "@/server/jobs/warteschlange";
import { entschluesseln, verschluesseln } from "@/server/secret-box";
import { pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diese Gmail-Verbindung gibt es nicht.";

/** Auswahl am Abschnitt: Monate oder „alles“. */
export const IMPORT_ZEITRAEUME = [
  { wert: "3", text: "3 Monate", monate: 3 },
  { wert: "12", text: "12 Monate", monate: 12 },
  { wert: "36", text: "36 Monate", monate: 36 },
  { wert: "alles", text: "alles", monate: null },
] as const;

export function callbackAdresse(basis: string): string {
  return `${basis.replace(/\/+$/, "")}/api/gmail/callback`;
}

export interface GmailVerbindungAnsicht {
  id: string;
  version: number;
  adresse: string;
  nutzer: string;
  eigene: boolean;
  /** Paket „mailversand“: Google hat das Senden erlaubt */
  sendenErlaubt: boolean;
  neuVerbindenNoetig: boolean;
  letzterAbrufAm: Date | null;
  letzterFehler: string | null;
  letztesErgebnis: {
    neu?: number;
    vorhanden?: number;
    anhaengeUebersprungen?: number;
    bilderUebersprungen?: number;
    anhaengeDoppelt?: number;
    /** Paket „pflege3“: nicht lesbare Nachrichten, übersprungen (je fester Grund gezählt) */
    nachrichtenUebersprungen?: number;
    uebersprungenGruende?: Record<string, number>;
    vollstaendig?: boolean;
  } | null;
  importMonate: number | null;
  abrufGeplant: boolean;
}

export interface GmailZustand {
  eingerichtet: boolean;
  verbindungen: GmailVerbindungAnsicht[];
  eigeneVerbunden: boolean;
  adressen: SuchAdresse[];
}

/** Zustand für den Abschnitt „Gmail“ in den Einstellungen (ohne Tokens). */
export async function gmailZustand(akteur: Akteur): Promise<GmailZustand> {
  await verlangeEigeneGmail(akteur);
  const eingeschraenkt = istEingeschraenkt(akteur);
  const liste = await db.gmailVerbindung.findMany({
    // Eingeschränkte Sicht: nur die eigene Verbindung und nur die Adressen ihres Bereichs.
    where: eingeschraenkt ? { nutzerId: akteur.nutzer.id } : {},
    orderBy: { erstelltAm: "asc" },
    select: {
      id: true,
      version: true,
      adresse: true,
      nutzerId: true,
      neuVerbindenNoetig: true,
      letzterAbrufAm: true,
      letzterFehler: true,
      letztesErgebnis: true,
      scopes: true,
      importMonate: true,
      nutzer: { select: { name: true, email: true } },
    },
  });
  const offen = await db.job.findMany({
    where: { typ: JOB_GMAIL_ABRUF, status: { in: ["OFFEN", "LAEUFT"] } },
    select: { nutzlast: true },
  });
  const geplant = new Set(offen.map((j) => (j.nutzlast as { objekt?: string }).objekt));
  const verbindungen = liste.map((v) => ({
    id: v.id,
    version: v.version,
    adresse: v.adresse,
    nutzer: v.nutzer.name ?? v.nutzer.email,
    eigene: v.nutzerId === akteur.nutzer.id,
    sendenErlaubt: v.scopes.includes(GMAIL_SENDE_SCOPE),
    neuVerbindenNoetig: v.neuVerbindenNoetig,
    letzterAbrufAm: v.letzterAbrufAm,
    letzterFehler: v.letzterFehler,
    letztesErgebnis: (v.letztesErgebnis as GmailVerbindungAnsicht["letztesErgebnis"]) ?? null,
    importMonate: v.importMonate,
    abrufGeplant: geplant.has(v.id),
  }));
  return {
    eingerichtet: clientDaten() !== null,
    verbindungen,
    eigeneVerbunden: verbindungen.some((v) => v.eigene && !v.neuVerbindenNoetig),
    adressen: await suchAdressen(liste.map((v) => v.adresse), eingeschraenkt ? await ladeSicht(akteur) : null),
  };
}

/** Start: Adresse der Zustimmungsseite und der Wert des kurzlebigen Cookies (state, PKCE-Verifier, Nutzer). */
export function starteGmailVerbindung(
  akteur: Akteur,
  basis: string,
  jetzt = Date.now(),
  o: { mitSenden?: boolean; zweckSenden?: boolean; loginHint?: string } = {},
): { url: string; cookie: string } {
  verlangeGmailStart(akteur);
  const client = clientDaten();
  if (!client) throw new RegelFehler("Google ist nicht eingerichtet (AUTH_GOOGLE_ID und AUTH_GOOGLE_SECRET fehlen).");
  const { verifier, challenge } = erzeugePkce();
  const state = erzeugeState();
  const url = zustimmungsUrl({
    basis: aktuelleZiele().zustimmung,
    clientId: client.clientId,
    redirectUri: callbackAdresse(basis),
    state,
    challenge,
    loginHint: o.loginHint,
    senden: o.mitSenden,
  });
  return { url, cookie: packeCookie({ state, verifier, nutzerId: akteur.nutzer.id, ablauf: jetzt + OAUTH_DAUER_MS, ...(o.zweckSenden ? { senden: true } : {}) }) };
}

/**
 * Start aus der Oberfläche. `senden` = der ausdrückliche Schritt „Senden erlauben“ (nur Administratoren, nur für das eigene, schon
 * verbundene Postfach). „Neu verbinden“ fragt das Senden nur mit an, wenn es für diese Verbindung schon erlaubt war – sonst bleibt es beim Lesen.
 */
export async function beginneGmailVerbindung(akteur: Akteur, basis: string, senden: boolean): Promise<{ url: string; cookie: string }> {
  verlangeGmailStart(akteur);
  if (senden) verlangeVerwalten(akteur);
  const eigene = await db.gmailVerbindung.findUnique({ where: { nutzerId: akteur.nutzer.id }, select: { adresse: true, scopes: true } });
  if (senden && !eigene) throw new RegelFehler("Bitte zuerst das Gmail-Postfach verbinden (Einstellungen › Automatik › Gmail).");
  const schonErlaubt = darfVerwalten(akteur) && (eigene?.scopes.includes(GMAIL_SENDE_SCOPE) ?? false);
  return starteGmailVerbindung(akteur, basis, Date.now(), { mitSenden: senden || schonErlaubt, zweckSenden: senden, loginHint: senden ? eigene?.adresse : undefined });
}

/** Wurde dieser Rückweg über „Senden erlauben“ gestartet? Bestimmt nur, auf welche Seite der Browser zurückkehrt. */
export const istSendenZweck = (cookie: string | undefined): boolean => entpackeCookie(cookie)?.senden === true;

/** Gründe, die der Callback anzeigt (feste Texte; nichts von außen wird gespiegelt). */
export type CallbackGrund =
  | "cookie"
  | "abgelaufen"
  | "nutzer"
  | "state"
  | "abgelehnt"
  | "code"
  | "scope"
  | "api"
  | "refresh-token"
  | "client"
  | "weiterleitung"
  | "code-ungueltig"
  | "google"
  | "erreichbar"
  | "anderes-konto";

/** Ursache einer Ablehnung durch Google → Grund für die Anzeige. Unbekannte Ursachen bleiben „google“. */
const GRUND_FUER_URSACHE: Record<GoogleUrsache, CallbackGrund> = {
  "scope-fehlt": "scope",
  "api-aus": "api",
  "kein-refresh-token": "refresh-token",
  "client-abgelehnt": "client",
  "weiterleitung-falsch": "weiterleitung",
  "grant-ungueltig": "code-ungueltig",
  // beim Verbinden praktisch ausgeschlossen (ein Profil-Abruf); dann wie bisher mit Verweis aufs Log
  tageslimit: "google",
  "zu-gross": "google",
  "antwort-ungueltig": "google",
};

/** Grund für einen Fehler beim Code-Tausch oder Profil-Abruf (nur Klasse und maschinenlesbare Ursache zählen). */
function grundFuerGoogleFehler(fehler: unknown): CallbackGrund {
  if (fehler instanceof GoogleNichtErreichbarFehler) return "erreichbar";
  if ((fehler instanceof GoogleAbgelehntFehler || fehler instanceof GoogleTokenUngueltigFehler) && fehler.ursache) {
    return GRUND_FUER_URSACHE[fehler.ursache];
  }
  return "google";
}

export class CallbackFehler extends Error {
  constructor(
    readonly grund: CallbackGrund,
    message: string,
  ) {
    super(message);
    this.name = "CallbackFehler";
  }
}

/** Rückweg von Google: prüft Cookie und state, tauscht den Code, liest die Adresse und speichert verschlüsselt. */
export async function schliesseGmailVerbindungAb(
  akteur: Akteur,
  p: { code: string | null; state: string | null; fehler: string | null; cookie: string | undefined; basis: string },
): Promise<{ adresse: string; sendenErlaubt: boolean }> {
  await verlangeEigeneGmail(akteur);
  const client = clientDaten();
  if (!client) throw new RegelFehler("Google ist nicht eingerichtet.");
  const pruefung = pruefeCallback(entpackeCookie(p.cookie), p.state, akteur.nutzer.id);
  if (!pruefung.ok) throw new CallbackFehler(pruefung.grund, "Die Anfrage passt nicht zu einem gestarteten Verbinden.");
  if (p.fehler) throw new CallbackFehler("abgelehnt", "Die Zustimmung bei Google wurde nicht erteilt.");
  if (!p.code || p.code.length > 2000) throw new CallbackFehler("code", "Google hat keinen Code geliefert.");

  let tokens: { accessToken: string; refreshToken: string; scopes: string[] };
  let adresse: string;
  try {
    tokens = await tauscheCode({ code: p.code, verifier: pruefung.verifier, redirectUri: callbackAdresse(p.basis) }, client);
    adresse = await leseProfil(tokens.accessToken);
  } catch (fehler) {
    // Meldung nur fürs Server-Log, verdeckt; der Browser bekommt einen festen Text.
    console.error("Gmail verbinden:", verdeckeTokens(fehler instanceof Error ? fehler.message : String(fehler), [p.code, pruefung.verifier]));
    throw new CallbackFehler(grundFuerGoogleFehler(fehler), "Google hat das Verbinden abgelehnt.");
  }

  // „Senden erlauben“ gilt dem verbundenen Postfach: Wer bei Google ein anderes Konto wählt, wechselt nicht still den Absender.
  if (istSendenZweck(p.cookie)) {
    const eigene = await db.gmailVerbindung.findUnique({ where: { nutzerId: akteur.nutzer.id }, select: { adresse: true } });
    if (eigene?.adresse !== adresse) {
      await widerrufeToken(tokens.refreshToken).catch(() => undefined);
      throw new CallbackFehler("anderes-konto", "Bei Google wurde ein anderes Konto gewählt.");
    }
  }

  const box = verschluesseln(tokens.refreshToken, ZWECK_REFRESH_TOKEN);
  const sendenErlaubt = tokens.scopes.includes(GMAIL_SENDE_SCOPE);
  await db.$transaction(async (tx) => {
    const alt = await tx.gmailVerbindung.findUnique({ where: { nutzerId: akteur.nutzer.id } });
    const v = alt
      ? await tx.gmailVerbindung.update({
          where: { id: alt.id },
          data: {
            adresse,
            refreshTokenVerschluesselt: box,
            scopes: tokens.scopes,
            neuVerbindenNoetig: false,
            letzterFehler: null,
            abrufLaeuftBis: null,
            version: { increment: 1 },
            // anderes Postfach: Importzeitraum neu abrufen
            ...(alt.adresse !== adresse ? { erledigteAdressen: [], letzterVollstaendigerAbrufAm: null } : {}),
          },
        })
      : await tx.gmailVerbindung.create({ data: { nutzerId: akteur.nutzer.id, adresse, refreshTokenVerschluesselt: box, scopes: tokens.scopes } });
    // Anderes Postfach: Der Versand läuft nicht still unter der neuen Adresse weiter, ein Administrator wählt ihn neu.
    if (alt && alt.adresse !== adresse) await tx.mailversand.updateMany({ where: { gmailVerbindungId: alt.id }, data: { gmailVerbindungId: null, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, alt ? "neu_verbinden" : "verbinden", "GmailVerbindung", v.id, { adresse, sendenErlaubt });
    await legeJobAn(tx, JOB_GMAIL_ABRUF, { objekt: v.id });
  });
  return { adresse, sendenErlaubt };
}

/** Verbindung zum Pflegen: eingeschränkte Personen nur die eigene (fremde → 404). */
async function verlangeVerbindung(akteur: Akteur, id: string) {
  await verlangeEigeneGmail(akteur);
  if (!istEingeschraenkt(akteur)) return;
  const eigene = await db.gmailVerbindung.count({ where: { id, nutzerId: akteur.nutzer.id } });
  if (eigene === 0) throw new NichtGefundenFehler(UNBEKANNT);
}

/** Trennen: Token bei Google widerrufen (Fehler nur melden), Verbindung löschen. E-Mails und Dokumente bleiben. */
export async function trenneGmailVerbindung(akteur: Akteur, id: string): Promise<{ widerrufFehler: string | null }> {
  await verlangeVerbindung(akteur, id);
  const v = await db.gmailVerbindung.findUnique({ where: { id } });
  if (!v) throw new NichtGefundenFehler(UNBEKANNT);
  let widerrufFehler: string | null = null;
  let token: string | null = null;
  try {
    token = entschluesseln(v.refreshTokenVerschluesselt, ZWECK_REFRESH_TOKEN);
    await widerrufeToken(token);
  } catch (fehler) {
    widerrufFehler = verdeckeTokens(fehler instanceof Error ? fehler.message : String(fehler), [token], 200);
  }
  await db.$transaction(async (tx) => {
    await tx.gmailVerbindung.delete({ where: { id } });
    await tx.job.deleteMany({ where: { typ: JOB_GMAIL_ABRUF, status: "OFFEN", nutzlast: { path: ["objekt"], equals: id } } });
    await auditEintrag(tx, akteur, "trennen", "GmailVerbindung", id, {
      adresse: v.adresse,
      widerrufen: widerrufFehler === null,
    });
  });
  return { widerrufFehler };
}

export async function setzeImportzeitraum(akteur: Akteur, id: string, baseVersion: unknown, wert: unknown) {
  await verlangeVerbindung(akteur, id);
  const version = pruefeVersion(baseVersion);
  const auswahl = IMPORT_ZEITRAEUME.find((z) => z.wert === wert);
  if (!auswahl) throw new EingabeFehler({ importzeitraum: "Bitte 3, 12, 36 Monate oder alles wählen." });
  return db.$transaction(async (tx) => {
    const { count } = await tx.gmailVerbindung.updateMany({
      where: { id, version },
      // Neuer Zeitraum: beim nächsten Lauf für alle Adressen erneut suchen (Vorhandenes wird übersprungen).
      data: { importMonate: auswahl.monate, erledigteAdressen: [], version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.gmailVerbindung.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "GmailVerbindung", id, { importzeitraum: auswahl.text });
  });
}

/** „Jetzt abrufen“: Job anlegen bzw. einen zurückgestellten sofort fällig machen. */
export async function stosseGmailAbrufAn(akteur: Akteur, id: string) {
  await verlangeVerbindung(akteur, id);
  return db.$transaction(async (tx) => {
    const v = await tx.gmailVerbindung.findUnique({ where: { id }, select: { id: true, neuVerbindenNoetig: true } });
    if (!v) throw new NichtGefundenFehler(UNBEKANNT);
    if (v.neuVerbindenNoetig) throw new RegelFehler("Die Verbindung muss erst neu hergestellt werden.");
    const job = await legeJobAn(tx, JOB_GMAIL_ABRUF, { objekt: id });
    if (!job.neu) await tx.job.updateMany({ where: { id: job.id, status: "OFFEN" }, data: { naechsterVersuchAm: new Date() } });
    await auditEintrag(tx, akteur, "abrufen", "GmailVerbindung", id);
    return job;
  });
}

