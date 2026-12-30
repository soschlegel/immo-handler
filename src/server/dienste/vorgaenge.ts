// E-Mails und Dokumente an einem Vorgang (Paket „vorgang“): Auswahl mit Vorschlag für die Dialoge „E-Mail zuordnen“, „Dokument bearbeiten“ und den
// Eingang, die gemeinsame Liste am Vorgang, dort zuordnen, lösen und hochladen. Regeln: src/lib/vorgang/, Prüfung beim Speichern:
// src/server/vorgang/zuordnen.ts. Der Ort bleibt maßgeblich; eine Abrechnung ist selbst der Ort und hat deshalb nur Liste und E-Mail-Zuordnung.
//
// Rechte: lesen ab VIEWER, zuordnen und lösen ab EDITOR mit Recht zum Ändern am Eintrag UND am Vorgang. Gezeigt und gezählt wird nur, was die
// Person am Ort des Eintrags sehen darf. Zugeordnet wird immer von einem Menschen bzw. einem Schreib-Key, nie von einem Hintergrundlauf.

import type { Prisma } from "@/generated/prisma/client";
import { leseOrt, ortFelder, ortGibtEsNicht, ortSchluessel, ortVon, type Ort } from "@/lib/dokument-ort";
import { gleicherVorgang, leseBezug, leseVorgang, OHNE_VORGANG, passtZumOrt, VORGANG_SPALTEN, vorgangSchluessel, vorgangText, vorgangVon, type Bezug, type Lage, type Vorgang, type VorgangAngabe, type VorgangFelder } from "@/lib/vorgang/vorgang";
import type { VorgangEintragArt, VorgangsAuswahl } from "@/lib/vorgang/auswahl";
import { schlageVorgangVor } from "@/lib/vorgang/vorschlag";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { dokumentBedingung, emailBedingung, ladeSicht, rechteAmOrt, undBereich, verlangeOrt, verlangeTreffer, type OrtRecht, type Sicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { anPassendemOrt, bezugBedingung, ladeVorgaengeAmOrt, ladeVorgang, ladeVorgangsLage, lageVonOrt, vorgangsAngabenFuer, type GeladenerVorgang } from "@/server/vorgang/laden";
import { bestimmeVorgangInTx, dokumentVorgangFelder, merkeBewegungInTx, MELDUNG_VORGANG_ANGABE, MELDUNG_VORGANG_UNBEKANNT } from "@/server/vorgang/zuordnen";
import { legeDokumentAn, MELDUNG_GESCHUETZT_VORGANG, type HochgeladeneDatei } from "./dokumente";
import { ladeAuswahlDokumente } from "./dokument-auswahl";
import { verlangeEingang } from "./eingang";
import { ordneEmailZu } from "./emails";
import { pruefeAktualisiert } from "./gemeinsam";

const EMAIL_UNBEKANNT = "Diese E-Mail gibt es nicht.";
const DOKUMENT_UNBEKANNT = "Dieses Dokument gibt es nicht.";
export const MELDUNG_SCHON_ZUGEORDNET = "Dieser Eintrag gehört schon zu einem anderen Vorgang. Bitte ihn dort zuerst lösen.";
export const MELDUNG_FEST = "Dieses Schreiben ist an der Kündigung selbst eingetragen. Ändern lässt es sich dort unter „Bearbeiten“ bzw. „Notiz und Dokument“.";
/** je Art in der Auswahl; mehr gibt es nur mit sehr vielen erledigten */
export const VORGAENGE_JE_ART = 100;
/** in „E-Mail zuordnen“ am Vorgang; ältere ordnet man im Postfach zu */
export const MAILS_ZUR_WAHL = 100;

export type EintragArt = "email" | "dokument";
export interface EintragBezug {
  art: VorgangEintragArt;
  id: string;
}

const eintragArt = (w: unknown): EintragArt => {
  if (w === "email" || w === "dokument") return w;
  throw new EingabeFehler({ eintrag: "Bitte eine E-Mail oder ein Dokument wählen." });
};

function verlangeEintrag(akteur: Akteur, art: EintragArt, id: string, recht: OrtRecht) {
  return art === "email"
    ? verlangeTreffer(akteur, recht, (s, r) => db.email.count({ where: undBereich({ id }, emailBedingung(s, r)) }), EMAIL_UNBEKANNT)
    : verlangeTreffer(akteur, recht, (s, r) => db.dokument.count({ where: undBereich({ id }, dokumentBedingung(s, r)) }), DOKUMENT_UNBEKANNT);
}

// ---------------------------------------------------------------------------------------------------------------
// Auswahl mit Vorschlag
// ---------------------------------------------------------------------------------------------------------------

/** Was ein Eintrag für den Vorschlag hergibt: sein Text und Vorgänge aus demselben Gespräch. */
async function ladeAnhalt(akteur: Akteur, e: EintragBezug): Promise<{ bisher: Vorgang | null; text: string; gespraech: { vorgang: Vorgang; grund: string }[] }> {
  if (e.art === "eingang") {
    const x = await db.eingangsDatei.findFirst({ where: { id: e.id, nutzerId: verlangeEingang(akteur) }, select: { dateiname: true, titel: true } });
    return { bisher: null, text: [x?.titel, x?.dateiname].filter(Boolean).join(" "), gespraech: [] };
  }
  await verlangeEintrag(akteur, e.art, e.id, "aendern");
  if (e.art === "dokument") {
    const d = await db.dokument.findUnique({ where: { id: e.id }, select: { titel: true, dateiname: true, ...VORGANG_SPALTEN, email: { select: VORGANG_SPALTEN } } });
    if (!d) throw new NichtGefundenFehler(DOKUMENT_UNBEKANNT);
    const ausMail = d.email && vorgangVon(d.email);
    return { bisher: vorgangVon(d), text: `${d.titel} ${d.dateiname}`, gespraech: ausMail ? [{ vorgang: ausMail, grund: "Die E-Mail mit diesem Anhang gehört dazu" }] : [] };
  }
  const m = await db.email.findUnique({ where: { id: e.id }, select: { betreff: true, threadId: true, referenzen: true, ...VORGANG_SPALTEN } });
  if (!m) throw new NichtGefundenFehler(EMAIL_UNBEKANNT);
  const kennungen = (m.referenzen ?? "").split(/\s+/).filter(Boolean).slice(-50);
  const [faden, gesendet] = await Promise.all([
    db.email.findMany({ where: { threadId: m.threadId, id: { not: e.id }, NOT: OHNE_VORGANG }, select: VORGANG_SPALTEN, orderBy: [{ datum: "desc" }, { id: "asc" }], take: 20 }),
    kennungen.length ? db.ausgehendeMail.findMany({ where: { messageId: { in: kennungen } }, select: { schadenId: true, interessentId: true, email: { select: VORGANG_SPALTEN } }, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }], take: 20 }) : [],
  ]);
  const eintrag = (vorgang: Vorgang | null, grund: string) => (vorgang ? [{ vorgang, grund }] : []);
  return {
    bisher: vorgangVon(m),
    text: m.betreff,
    gespraech: [
      ...faden.flatMap((x) => eintrag(vorgangVon(x), "Eine andere E-Mail dieses Gesprächs gehört dazu")),
      ...gesendet.flatMap((x) => eintrag(vorgangVon({ schadenId: x.schadenId, interessentId: x.interessentId }) ?? (x.email && vorgangVon(x.email)), "Antwort auf eine E-Mail aus der App dazu")),
    ],
  };
}

/** Vorgänge zur Wahl für einen Ort, zuletzt geänderte zuerst, mit Vorschlägen für den Eintrag. Nur lesen: Zugeordnet wird beim Speichern. */
export async function vorgangsAuswahl(akteur: Akteur, o: { ort: unknown; eintrag?: EintragBezug | null; auchErledigte?: boolean }): Promise<VorgangsAuswahl> {
  verlangeSchreiben(akteur);
  const { bisher, text, gespraech } = o.eintrag ? await ladeAnhalt(akteur, o.eintrag) : { bisher: null, text: "", gespraech: [] };
  const s = await ladeSicht(akteur);
  const alt = bisher && (await ladeVorgang(db, s, bisher));
  const ort = leseOrt({ ort: o.ort });
  if (!ort) {
    return { optionen: [], vorschlaege: [], bisher: alt && { wert: vorgangSchluessel(alt), text: vorgangText(alt), passt: false }, verborgen: bisher && !alt ? { passt: false } : null, gekuerzt: false };
  }
  await verlangeOrt(akteur, ortFelder(ort), "aendern", ortGibtEsNicht(ort.art));
  const lage = await lageVonOrt(db, ort);
  if (!lage) throw new NichtGefundenFehler(ortGibtEsNicht(ort.art));
  const { liste, gekuerzt } = await ladeVorgaengeAmOrt(db, s, lage, "aendern", { auchErledigte: o.auchErledigte === true, anzahl: VORGAENGE_JE_ART });
  // Bisheriger Vorgang und das Gespräch zählen auch, wenn sie erledigt sind.
  const dazu: GeladenerVorgang[] = [];
  for (const v of [...(bisher ? [bisher] : []), ...gespraech.map((g) => g.vorgang)]) {
    if ([...liste, ...dazu].some((x) => gleicherVorgang(x, v))) continue;
    const x = await ladeVorgang(db, s, v, gleicherVorgang(v, bisher) ? "lesen" : "aendern");
    if (x && passtZumOrt(lage, x.lage)) dazu.push(x);
  }
  const alle = [...liste, ...dazu];
  // Einen Vorgang außerhalb des Bereichs nennt nur `verborgen`; ob er passt, entscheidet sich erst beim Speichern genau so.
  const verborgenPasst = bisher && !alt ? await passtVerborgen(bisher, lage) : false;
  return {
    optionen: alle.map((v) => ({ wert: vorgangSchluessel(v), art: v.art, titel: v.titel, stand: v.stand })),
    vorschlaege: schlageVorgangVor(alle, { gespraech, text, bisher }),
    bisher: alt && { wert: vorgangSchluessel(alt), text: vorgangText(alt), passt: passtZumOrt(lage, alt.lage) },
    verborgen: bisher && !alt ? { passt: verborgenPasst } : null,
    gekuerzt,
  };
}

async function passtVerborgen(v: Vorgang, lage: Lage): Promise<boolean> {
  const l = await ladeVorgangsLage(db, v);
  return !!l && passtZumOrt(lage, l);
}

// ---------------------------------------------------------------------------------------------------------------
// Liste am Vorgang
// ---------------------------------------------------------------------------------------------------------------

/** Verlangt den Vorgang bzw. die Abrechnung im Bereich und liefert, wo sie liegt. */
async function verlangeBezug(akteur: Akteur, bezug: Bezug, recht: OrtRecht): Promise<Lage> {
  if (bezug.art === "abrechnung") {
    await verlangeOrt(akteur, { abrechnungId: bezug.id }, recht, ortGibtEsNicht("abrechnung"));
    const lage = await lageVonOrt(db, { art: "abrechnung", id: bezug.id });
    if (!lage) throw new NichtGefundenFehler(ortGibtEsNicht("abrechnung"));
    return lage;
  }
  const v: Vorgang = { art: bezug.art, id: bezug.id };
  const s = await ladeSicht(akteur);
  const x = await ladeVorgang(db, s, v, "lesen");
  if (!x) throw new NichtGefundenFehler(MELDUNG_VORGANG_UNBEKANNT);
  if (recht !== "lesen") await verlangeOrt(akteur, x.lage.wohnungId ? { wohnungId: x.lage.wohnungId } : { wohnobjektId: x.lage.wohnobjektId }, recht, MELDUNG_VORGANG_UNBEKANNT);
  return x.lage;
}

const where = (bezug: Bezug, s: Sicht) => {
  const b = bezugBedingung(bezug);
  return { dokument: undBereich<Prisma.DokumentWhereInput>(b.dokument, dokumentBedingung(s)), email: undBereich<Prisma.EmailWhereInput>(b.email, emailBedingung(s)) };
};

/** Zahl der sichtbaren E-Mails und Dokumente an einem Vorgang (Abschnitt, Rückfrage vor dem Löschen, REST und MCP); dieselben Bedingungen wie die Liste. */
export async function zaehleVorgangsPost(akteur: Akteur, bezug: Bezug): Promise<{ emails: number; dokumente: number }> {
  verlangeLesen(akteur);
  await verlangeBezug(akteur, bezug, "lesen");
  const w = where(bezug, await ladeSicht(akteur));
  const [emails, dokumente] = await Promise.all([db.email.count({ where: w.email }), db.dokument.count({ where: w.dokument })]);
  return { emails, dokumente };
}

export interface PostEintrag {
  art: EintragArt;
  id: string;
  datum: Date;
  titel: string;
  /** Absender einer E-Mail (Text Dritter) */
  von: string | null;
  kategorie: string | null;
  mimeTyp: string | null;
  geschuetzt: boolean;
  fuerMieter: boolean;
  schadenRolle: "ANGEBOT" | "RECHNUNG" | "SCHREIBEN" | "SONSTIGES" | null;
  ausEmail: boolean;
  /** „Anlass“ bzw. „Kündigungsschreiben“, „Bestätigung an die Mieter“: Verweis, den es neben der Zuordnung gibt */
  vermerk: string | null;
  loesbar: boolean;
}

/** E-Mails und Dokumente eines Vorgangs in einer Liste, neueste zuerst. */
export async function listeVorgangsPost(akteur: Akteur, bezug: Bezug): Promise<PostEintrag[]> {
  verlangeLesen(akteur);
  await verlangeBezug(akteur, bezug, "lesen");
  const s = await ladeSicht(akteur);
  const w = where(bezug, s);
  const kuendigung = bezug.art === "kuendigung" ? await db.kuendigung.findUnique({ where: { id: bezug.id }, select: { dokumentId: true, bestaetigungDokumentId: true } }) : null;
  const anlass = bezug.art === "aufgabe" ? ((await db.aufgabe.findUnique({ where: { id: bezug.id }, select: { emailId: true } }))?.emailId ?? null) : null;
  const [emails, dokumente] = await Promise.all([
    db.email.findMany({ where: w.email, select: { id: true, datum: true, betreff: true, von: true } }),
    db.dokument.findMany({ where: w.dokument, select: { id: true, datum: true, erstelltAm: true, titel: true, kategorie: true, mimeTyp: true, geschuetzt: true, fuerMieter: true, schadenRolle: true, emailId: true, ...VORGANG_SPALTEN } }),
  ]);
  const aenderbar = await aenderbare(akteur, s, emails.map((e) => e.id), dokumente.map((d) => d.id));
  const vermerk = (id: string) => (id === kuendigung?.dokumentId ? "Kündigungsschreiben" : id === kuendigung?.bestaetigungDokumentId ? "Bestätigung an die Mieter" : null);
  return [
    ...emails.map((e): PostEintrag => ({ art: "email", id: e.id, datum: e.datum, titel: e.betreff || "(ohne Betreff)", von: e.von, kategorie: null, mimeTyp: null, geschuetzt: false, fuerMieter: false, schadenRolle: null, ausEmail: false, vermerk: e.id === anlass ? "Anlass" : null, loesbar: aenderbar.emails.has(e.id) })),
    ...dokumente.map((d): PostEintrag => ({ art: "dokument", id: d.id, datum: d.datum ?? d.erstelltAm, titel: d.titel, von: null, kategorie: d.kategorie, mimeTyp: d.mimeTyp, geschuetzt: d.geschuetzt, fuerMieter: d.fuerMieter, schadenRolle: d.schadenRolle, ausEmail: d.emailId !== null, vermerk: vermerk(d.id), loesbar: aenderbar.dokumente.has(d.id) && bezug.art !== "abrechnung" && gleicherVorgang(vorgangVon(d), bezug as Vorgang) })),
  ].sort((a, b) => b.datum.getTime() - a.datum.getTime() || a.id.localeCompare(b.id));
}

/** Alles für den Abschnitt „E-Mails und Dokumente“: die Liste und – mit Schreibrecht am Vorgang – was sich zuordnen lässt. */
export async function ladeVorgangsPost(akteur: Akteur, bezug: Bezug) {
  verlangeLesen(akteur);
  const lage = await verlangeBezug(akteur, bezug, "lesen");
  const eintraege = await listeVorgangsPost(akteur, bezug);
  const { schreiben } = await rechteAmOrt(akteur, lage.wohnungId ? { wohnungId: lage.wohnungId } : { wohnobjektId: lage.wohnobjektId });
  if (!schreiben) return { eintraege, schreiben, mails: [], mehrMails: false, dokumente: [] };
  const [wahl, dokumente] = await Promise.all([waehlbareVorgangsMails(akteur, bezug), bezug.art === "abrechnung" || bezug.art === "schaden" ? [] : ladeAuswahlDokumente(akteur, `vorgang:${vorgangSchluessel(bezug)}`)]);
  return { eintraege, schreiben, mails: wahl.mails, mehrMails: wahl.mehr, dokumente };
}
export type VorgangsPostDaten = Awaited<ReturnType<typeof ladeVorgangsPost>>;

/** Welche der Einträge die Person ändern darf (nur für eingeschränkte eine Abfrage). */
async function aenderbare(akteur: Akteur, s: Sicht, emails: string[], dokumente: string[]) {
  if (!darfSchreiben(akteur)) return { emails: new Set<string>(), dokumente: new Set<string>() };
  if (!s.bereich) return { emails: new Set(emails), dokumente: new Set(dokumente) };
  const [e, d] = await Promise.all([
    db.email.findMany({ where: undBereich({ id: { in: emails } }, emailBedingung(s, "aendern")), select: { id: true } }),
    db.dokument.findMany({ where: undBereich({ id: { in: dokumente } }, dokumentBedingung(s, "aendern")), select: { id: true } }),
  ]);
  return { emails: new Set(e.map((x) => x.id)), dokumente: new Set(d.map((x) => x.id)) };
}

/** Vorgang eines Eintrags, den die Person schon geladen hat; null auch, wenn sie den Vorgang nicht sehen darf. */
export async function vorgangVonEintrag(akteur: Akteur, zeile: { id: string } & Partial<VorgangFelder>): Promise<VorgangAngabe | null> {
  verlangeLesen(akteur);
  return (await vorgangsAngabenFuer(db, await ladeSicht(akteur), [zeile])).get(zeile.id) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// Am Vorgang zuordnen, lösen, hochladen
// ---------------------------------------------------------------------------------------------------------------

function bezugAus(wert: unknown): Bezug {
  const b = leseBezug(wert);
  if (!b) throw new EingabeFehler({ vorgang: MELDUNG_VORGANG_ANGABE }, MELDUNG_VORGANG_ANGABE);
  return b;
}
function vorgangAus(wert: unknown): Vorgang {
  const v = leseVorgang(wert);
  if (!v) throw new EingabeFehler({ vorgang: MELDUNG_VORGANG_ANGABE }, MELDUNG_VORGANG_ANGABE);
  return v;
}

/** E-Mails am passenden Ort, die noch keinem Vorgang (bzw. keiner Abrechnung) zugeordnet sind, neueste zuerst. */
export async function waehlbareVorgangsMails(akteur: Akteur, bezug: Bezug): Promise<{ mails: { id: string; datum: Date; betreff: string; von: string }[]; mehr: boolean }> {
  verlangeSchreiben(akteur);
  const lage = await verlangeBezug(akteur, bezug, "aendern");
  const s = await ladeSicht(akteur);
  const frei: Prisma.EmailWhereInput = bezug.art === "abrechnung" ? { abrechnungId: null } : { ...OHNE_VORGANG, ...(bezug.art === "aufgabe" ? { aufgaben: { none: { id: bezug.id } } } : {}) };
  const mails = await db.email.findMany({ where: undBereich<Prisma.EmailWhereInput>({ AND: [frei, anPassendemOrt(lage)] }, emailBedingung(s, "aendern")), select: { id: true, datum: true, betreff: true, von: true }, orderBy: [{ datum: "desc" }, { id: "asc" }], take: MAILS_ZUR_WAHL + 1 });
  return { mails: mails.slice(0, MAILS_ZUR_WAHL), mehr: mails.length > MAILS_ZUR_WAHL };
}

const MAIL_STAND = { version: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true, ...VORGANG_SPALTEN } as const;

async function ladeMailStand(akteur: Akteur, id: string) {
  await verlangeEintrag(akteur, "email", id, "aendern");
  const e = await db.email.findUnique({ where: { id }, select: MAIL_STAND });
  if (!e) throw new NichtGefundenFehler(EMAIL_UNBEKANNT);
  return e;
}

/** Setzt oder löst den Vorgang eines Dokuments, ohne seine übrigen Angaben anzufassen. `erlaubt` prüft den bisherigen und wirft sonst. */
async function setzeDokumentVorgang(akteur: Akteur, id: string, neu: Vorgang | null, erlaubt: (bisher: Vorgang | null) => void) {
  await verlangeEintrag(akteur, "dokument", id, "aendern");
  await db.$transaction(async (tx) => {
    const d = await tx.dokument.findUnique({ where: { id }, select: { version: true, titel: true, geschuetzt: true, schadenRolle: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true, ...VORGANG_SPALTEN } });
    if (!d) throw new NichtGefundenFehler(DOKUMENT_UNBEKANNT);
    const bisher = vorgangVon(d);
    erlaubt(bisher);
    if (d.geschuetzt && neu) throw new RegelFehler(MELDUNG_GESCHUETZT_VORGANG, "dokumentId");
    const vorgang = await bestimmeVorgangInTx(tx, akteur, { bisher, ort: ortVon(d), ortGeaendert: false, angabe: neu });
    const { count } = await tx.dokument.updateMany({ where: { id, version: d.version }, data: { ...dokumentVorgangFelder(d, vorgang), version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.dokument.findUnique({ where: { id }, select: { id: true } }), DOKUMENT_UNBEKANNT);
    await merkeBewegungInTx(tx, bisher, vorgang);
    await auditEintrag(tx, akteur, "aendern", "Dokument", id, { titel: d.titel, vorgangVon: bisher && vorgangSchluessel(bisher), vorgangNach: vorgang && vorgangSchluessel(vorgang) });
  });
}

/** Ordnet am Vorgang eine vorhandene E-Mail oder ein vorhandenes Dokument zu; an der Abrechnung wechselt damit der Ort der E-Mail. */
export async function ordneVorgangZu(akteur: Akteur, vorgang: unknown, art: unknown, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  const bezug = bezugAus(vorgang);
  const eintrag = eintragArt(art);
  const lage = await verlangeBezug(akteur, bezug, "aendern");
  const frei = (bisher: Vorgang | null) => {
    if (bisher && !gleicherVorgang(bisher, bezug as Vorgang)) throw new RegelFehler(MELDUNG_SCHON_ZUGEORDNET, eintrag === "email" ? "emailId" : "dokumentId");
  };
  if (eintrag === "dokument") {
    if (bezug.art === "abrechnung") throw new RegelFehler("Ein Dokument kommt über „Bearbeiten“ › „Gehört zu“ an die Abrechnung.", "dokumentId");
    return setzeDokumentVorgang(akteur, id, { art: bezug.art, id: bezug.id }, frei);
  }
  const e = await ladeMailStand(akteur, id);
  const ort = ortVon(e);
  if (bezug.art === "abrechnung") {
    const bisher = ort && (await lageVonOrt(db, ort));
    if (!bisher || !passtZumOrt(bisher, lage)) throw new RegelFehler("Diese E-Mail gehört zu einem anderen Ort. Bitte sie im Postfach zuordnen.", "emailId");
    await ordneEmailZu(akteur, id, e.version, { ort: `abrechnung:${bezug.id}` });
    return;
  }
  frei(vorgangVon(e));
  await ordneEmailZu(akteur, id, e.version, { ort: ort ? ortSchluessel(ort) : "", vorgang: vorgangSchluessel(bezug) });
}

/** Löst die Zuordnung; E-Mail bzw. Dokument bleiben an ihrem Ort (an der Abrechnung: zurück ans Mietverhältnis bzw. an die Einheit). */
export async function loeseVonVorgang(akteur: Akteur, vorgang: unknown, art: unknown, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  const bezug = bezugAus(vorgang);
  const eintrag = eintragArt(art);
  const lage = await verlangeBezug(akteur, bezug, "aendern");
  const nicht = () => new NichtGefundenFehler("Dieser Eintrag gehört nicht zu diesem Vorgang.");
  if (eintrag === "dokument") {
    if (bezug.art === "abrechnung") throw new RegelFehler("Ein Dokument löst man von der Abrechnung über „Bearbeiten“ › „Gehört zu“.");
    const fest = bezug.art === "kuendigung" && (await db.kuendigung.count({ where: { id: bezug.id, OR: [{ dokumentId: id }, { bestaetigungDokumentId: id }] } })) > 0;
    return setzeDokumentVorgang(akteur, id, null, (bisher) => {
      if (!gleicherVorgang(bisher, bezug as Vorgang)) throw fest ? new RegelFehler(MELDUNG_FEST) : nicht();
    });
  }
  const e = await ladeMailStand(akteur, id);
  if (bezug.art === "abrechnung") {
    if (e.abrechnungId !== bezug.id) throw nicht();
    const ziel: Ort = lage.mietverhaeltnisId ? { art: "mietverhaeltnis", id: lage.mietverhaeltnisId } : { art: "wohnung", id: lage.wohnungId! };
    await ordneEmailZu(akteur, id, e.version, { ort: ortSchluessel(ziel) });
    return;
  }
  const zugeordnet = gleicherVorgang(vorgangVon(e), bezug as Vorgang);
  // Die Aufgabe nennt die E-Mail zusätzlich als Anlass; gelöst heißt: beides.
  const anlass = bezug.art === "aufgabe" && (await db.aufgabe.count({ where: { id: bezug.id, emailId: id } })) > 0;
  if (!zugeordnet && !anlass) throw nicht();
  const ort = ortVon(e);
  if (zugeordnet) await ordneEmailZu(akteur, id, e.version, { ort: ort ? ortSchluessel(ort) : "", vorgang: "" });
  if (anlass) {
    await db.$transaction(async (tx) => {
      await tx.aufgabe.updateMany({ where: { id: bezug.id, emailId: id }, data: { emailId: null, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, "aendern", "Aufgabe", bezug.id, { felder: ["emailId"] });
    });
  }
}

/** Legt eine hochgeladene Datei als Dokument am Ort des Vorgangs ab und ordnet sie ihm zu; nie für Mieter freigegeben. Am Schaden: `legeSchadenDokumentAn`. */
export async function legeVorgangsDokumentAn(akteur: Akteur, vorgang: unknown, eingabe: unknown, datei: HochgeladeneDatei | null): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  const v = vorgangAus(vorgang);
  const lage = await verlangeBezug(akteur, v, "aendern");
  const roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const ort: Ort = lage.mietverhaeltnisId ? { art: "mietverhaeltnis", id: lage.mietverhaeltnisId } : lage.wohnungId ? { art: "wohnung", id: lage.wohnungId } : { art: "wohnobjekt", id: lage.wohnobjektId };
  const { id } = await legeDokumentAn(akteur, { titel: roh.titel, kategorie: roh.kategorie, datum: roh.datum, notiz: roh.notiz, ort: ortSchluessel(ort), vorgang: vorgangSchluessel(v) }, datei, { herkunft: `Vorgang:${v.art}` });
  return { id };
}
