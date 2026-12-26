// Einladungslinks für Interessenten erzeugen und widerrufen (Paket „interessenten“). Nur ab EDITOR in der Web-Oberfläche. Der Link wird
// genau einmal gezeigt; die App verschickt nichts. Regeln je Phase: src/lib/interessenten/regeln.ts (Regel 1).
//
// Ein neuer Link derselben Phase macht den bisherigen ungültig (Teil-Index in der Datenbank). Ohne Interessenten entsteht der offene
// Link einer Einheit (Aushang, Anzeige; nur vor der Besichtigung). Ohne vollständige Angaben des Vermieters (Name, Anschrift) gibt es
// keinen Link: Die Seite muss sagen, wer für die Daten verantwortlich ist (Art. 13 DSGVO).
//
// Miete und Vorgaben kommen aus dem Angebot der Neuvermietung (src/server/neuvermietung/angebot.ts). Was im Dialog geändert wird, gilt nur für
// diesen Link; nur eine noch fehlende Miete merkt sich das Angebot.
//
// Persönliche Links bekommen auf Wunsch eine PIN (src/server/interessenten/pin.ts). Auch sie steht nur in der einen Antwort, nie im
// AuditLog. Wer Link und PIN verloren hat, erzeugt neu: Beides lässt sich nicht wieder anzeigen.

import type { Prisma } from "@/generated/prisma/client";
import { TAG_MS } from "@/lib/datum";
import { LINK_TAGE_MAX, type InteressentPhase } from "@/lib/interessenten/arten";
import { leseEinstellungen, schwelleVorschlag, type LinkEinstellungen } from "@/lib/interessenten/link";
import { leseBedingungen } from "@/lib/mietvertrag/bedingungen";
import { aufgeteilt, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { PHASE_VORAUSSETZUNG, phaseErlaubt } from "@/lib/interessenten/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { erzeugePin } from "@/server/interessenten/pin";
import { erzeugeLinkToken, linkPfad } from "@/server/interessenten/token";
import { ANGEBOT, ladeAngebot, merkeMieteInTx, sichereNeuvermietungInTx, sperreNeuvermietung, type Angebot } from "@/server/neuvermietung/angebot";
import { gezaehlteLinks } from "@/server/interessenten/zaehlung";
import { vermieterVollstaendig } from "@/server/interessenten/vermieter";
import { ortExistiert } from "./finanz-ort";
import { pruefe } from "./gemeinsam";
import { MELDUNG_NEUVERMIETUNG_ZU, UNBEKANNT_INTERESSENT, verlangeInteressent } from "./interessenten";
import { linkSchema } from "./interessenten-schemata";

export const MELDUNG_VERMIETER_FEHLT =
  "Name und Anschrift des Vermieters fehlen. Das Formular muss nennen, wer für die Daten verantwortlich ist. Bitte zuerst unter „Eigentümer“ (dem Objekt zugeordnet) oder unter Einstellungen die Angaben des Betreibers eintragen.";
const EINHEIT_FEHLT = "Diese Einheit gibt es nicht.";
export const UNBEKANNT_LINK = "Diesen Link gibt es nicht.";

/** Vorbelegung des Dialogs: ob ein Link möglich ist, Miete und Vorgaben aus dem Angebot, sonst der Vorschlag für die Schwelle. */
export async function linkVorgaben(akteur: Akteur, wohnungId: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  const w = await db.wohnung.findUnique({ where: { id: wohnungId }, select: { zimmer: true, wohnflaecheQm: true } });
  if (!w) throw new NichtGefundenFehler(EINHEIT_FEHLT);
  const { angebot: a, neuvermietungId, quelle } = await ladeAngebot(db, wohnungId);
  const nebenkostenCent = vorauszahlungCent(a);
  const offen = quelle === "offen" ? await db.neuvermietung.findUnique({ where: { id: neuvermietungId! }, select: { vertragsbedingungen: true } }) : null;
  return {
    vermieterFehlt: !vermieterVollstaendig(await vermieterDerEinheit(db, wohnungId)),
    zimmer: w.zimmer !== null,
    flaeche: w.wohnflaecheQm !== null,
    kaltmieteCent: a.kaltmieteCent,
    nebenkostenCent,
    schwelleCent: a.schwelleCent ?? schwelleVorschlag(a.kaltmieteCent, nebenkostenCent),
    schwelleVorgeschlagen: a.schwelleCent === null,
    einkommenArt: a.einkommensFrage,
    tiereErlaubt: a.tiere === "JA",
    anschriftZeigen: a.linkAnschrift,
    zimmerZeigen: a.linkZimmer,
    flaecheZeigen: a.linkFlaeche,
    /** Für öffentliche Stellen zählen Unterkunft und Heizung getrennt */
    aufteilungPruefen: a.aufteilungPruefen,
    /** fehlt im Vertragsentwurf (Paket „bedingungen“), außer die Vertragsbedingungen regeln den Strom (Paket „hausstrom“) */
    haushaltsstromCent: a.haushaltsstromCent,
    stromGeregelt: leseBedingungen(offen?.vertragsbedingungen)?.strom.aktiv ?? false,
    /** offene Neuvermietung, in der sich das Angebot ändern lässt */
    neuvermietungId: quelle === "offen" ? neuvermietungId : null,
  };
}
export type LinkVorgaben = Awaited<ReturnType<typeof linkVorgaben>>;

function einstellungenAus(phase: InteressentPhase, d: ReturnType<typeof linkSchema.parse>, a: Angebot): LinkEinstellungen {
  const einkommenArt = d.einkommenArt ?? "SCHWELLE";
  if (phase === "ANMIETUNG" && einkommenArt === "SCHWELLE" && !d.schwelle) throw new EingabeFehler({ schwelle: "Bitte den Betrag angeben, nach dem gefragt werden soll." });
  return {
    anschrift: d.anschrift,
    zimmer: d.zimmer,
    flaeche: d.flaeche,
    kaltmieteCent: d.kaltmiete,
    nebenkostenCent: d.nebenkosten,
    // Die Aufteilung nur, solange der Link dieselbe Summe nennt wie das Angebot.
    heizkostenCent: aufgeteilt(a) && d.nebenkosten === vorauszahlungCent(a) ? a.heizkostenCent : null,
    haustiereFragen: phase === "ANMIETUNG" && !d.tiereErlaubt,
    einkommenArt,
    schwelleCent: phase === "ANMIETUNG" && einkommenArt === "SCHWELLE" ? d.schwelle : null,
    oeffentlicheStelle: phase === "ENTSCHEIDUNG" && d.oeffentlicheStelle,
  };
}

/** Vor der Transaktion: `vermieterDerEinheit` stellt mehrere Abfragen zugleich. Die Seite prüft es beim Öffnen noch einmal. */
async function verlangeVermieter(wohnungId: string) {
  if (!vermieterVollstaendig(await vermieterDerEinheit(db, wohnungId))) throw new RegelFehler(MELDUNG_VERMIETER_FEHLT);
}

/** Der Aufrufer hält die Sperre der Neuvermietung. */
async function erzeugeInTx(tx: Tx, akteur: Akteur, ziel: { wohnungId: string; interessentId: string | null; neuvermietungId: string; phase: InteressentPhase }, eingabe: unknown, pinHash: string | null = null) {
  const d = pruefe(linkSchema, eingabe);
  const einstellungen = einstellungenAus(ziel.phase, d, await tx.neuvermietung.findUniqueOrThrow({ where: { id: ziel.neuvermietungId }, select: ANGEBOT }));
  await merkeMieteInTx(tx, akteur, ziel.neuvermietungId, einstellungen);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`interessenten-link:${ziel.interessentId ?? ziel.wohnungId}`}))`;
  const alte = ziel.interessentId ? { interessentId: ziel.interessentId, phase: ziel.phase } : { wohnungId: ziel.wohnungId, interessentId: null };
  await tx.interessentLink.updateMany({ where: { ...alte, widerrufenAm: null }, data: { widerrufenAm: new Date() } });
  const { token, hash } = erzeugeLinkToken();
  const laeuftAbAm = new Date(Date.now() + d.tage * TAG_MS);
  const l = await tx.interessentLink.create({
    data: { ...ziel, tokenHash: hash, einstellungen: einstellungen as unknown as Prisma.InputJsonValue, laeuftAbAm, pinHash, erstelltVonId: akteur.nutzer.id },
    select: { id: true },
  });
  return { linkId: l.id, pfad: linkPfad(token), laeuftAbAm };
}

/** Link für einen Interessenten; `pfad` (mit Token) steht nur in dieser einen Antwort. */
export async function erzeugeInteressentLink(akteur: Akteur, interessentId: string, phase: InteressentPhase, eingabe: unknown) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const vorab = await db.interessent.findUnique({ where: { id: interessentId }, select: { wohnungId: true, neuvermietungId: true } });
  if (!vorab) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: vorab.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  await verlangeVermieter(vorab.wohnungId);
  // Vor der Transaktion: Der Hash ist absichtlich langsam.
  const pin = pruefe(linkSchema, eingabe).mitPin ? await erzeugePin() : null;
  return db.$transaction(async (tx) => {
    await sperreNeuvermietung(tx, vorab.neuvermietungId);
    // Zeile sperren: Ein gleichzeitiger Standwechsel (Absage) widerruft sonst nur die schon vorhandenen Links.
    await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${interessentId} FOR UPDATE`;
    const x = await verlangeInteressent(tx, akteur, interessentId);
    if (!phaseErlaubt(phase, x.stand)) throw new RegelFehler(PHASE_VORAUSSETZUNG[phase]);
    if (!x.neuvermietungId || x.neuvermietung?.abgeschlossenAm) throw new RegelFehler(MELDUNG_NEUVERMIETUNG_ZU);
    const { linkId, ...link } = await erzeugeInTx(tx, akteur, { wohnungId: x.wohnungId, interessentId, neuvermietungId: x.neuvermietungId, phase }, eingabe, pin?.hash);
    await auditEintrag(tx, akteur, "link-erzeugen", "Interessent", interessentId, { phase, linkId, laeuftAb: link.laeuftAbAm.toISOString(), mitPin: pin !== null });
    return { ...link, pin: pin?.pin ?? null };
  });
}

/** Offener Link einer Einheit: Jede Absendung legt einen neuen Interessenten mit Stand „Anfrage“ an. Ohne offene Neuvermietung beginnt sie hier. */
export async function erzeugeOffenenLink(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  await verlangeVermieter(wohnungId);
  if (pruefe(linkSchema, eingabe).mitPin) throw new EingabeFehler({ mitPin: "Der offene Link ist für alle gedacht und hat keine PIN." });
  return db.$transaction(async (tx) => {
    if (!(await ortExistiert(tx, "wohnung", wohnungId))) throw new NichtGefundenFehler(EINHEIT_FEHLT);
    const nv = await sichereNeuvermietungInTx(tx, akteur, wohnungId);
    const { linkId, ...link } = await erzeugeInTx(tx, akteur, { wohnungId, interessentId: null, neuvermietungId: nv.id, phase: "BESICHTIGUNG" }, eingabe);
    await auditEintrag(tx, akteur, "link-erzeugen", "Wohnung", wohnungId, { offen: true, linkId, laeuftAb: link.laeuftAbAm.toISOString() });
    return { ...link, pin: null };
  });
}

/** Widerruft einen Link sofort (auch einen offenen). Die Eingaben bleiben. */
export async function widerrufeLink(akteur: Akteur, linkId: string): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await db.$transaction(async (tx) => {
    const l = await tx.interessentLink.findUnique({ where: { id: linkId }, select: { wohnungId: true, interessentId: true, phase: true, widerrufenAm: true } });
    if (!l) throw new NichtGefundenFehler(UNBEKANNT_LINK);
    await verlangeOrt(akteur, { wohnungId: l.wohnungId }, "aendern", UNBEKANNT_LINK);
    if (l.widerrufenAm) return;
    await tx.interessentLink.update({ where: { id: linkId }, data: { widerrufenAm: new Date() } });
    if (l.interessentId) await auditEintrag(tx, akteur, "link-widerrufen", "Interessent", l.interessentId, { phase: l.phase, linkId });
    else await auditEintrag(tx, akteur, "link-widerrufen", "Wohnung", l.wohnungId, { offen: true, linkId });
  });
}

/** Gültiger Link mit PIN unter Zeilensperre, mit Recht zum Ändern an seiner Einheit. */
async function mitPinLink(tx: Tx, akteur: Akteur, linkId: string) {
  await tx.$queryRaw`SELECT id FROM "InteressentLink" WHERE id = ${linkId} FOR UPDATE`;
  const l = await tx.interessentLink.findUnique({ where: { id: linkId }, select: { wohnungId: true, interessentId: true, phase: true, widerrufenAm: true, laeuftAbAm: true, pinHash: true, pinGesperrtAm: true, pinFehlversuche: true } });
  if (!l) throw new NichtGefundenFehler(UNBEKANNT_LINK);
  await verlangeOrt(akteur, { wohnungId: l.wohnungId }, "aendern", UNBEKANNT_LINK);
  if (l.widerrufenAm || l.laeuftAbAm.getTime() <= Date.now()) throw new RegelFehler("Dieser Link gilt nicht mehr. Bitte einen neuen erzeugen.");
  if (!l.interessentId || l.pinHash === null) throw new RegelFehler("Dieser Link hat keine PIN. Eine PIN gibt es nur beim Erzeugen eines neuen Links.");
  return { ...l, interessentId: l.interessentId };
}

/** Entsperrt nach zu vielen falschen Eingaben: Die bisherige PIN gilt wieder, offene Freigaben müssen sie neu eingeben. */
export async function entsperreLink(akteur: Akteur, linkId: string): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await db.$transaction(async (tx) => {
    const l = await mitPinLink(tx, akteur, linkId);
    if (!l.pinGesperrtAm && l.pinFehlversuche === 0) return;
    await tx.interessentLink.update({ where: { id: linkId }, data: { pinFehlversuche: 0, pinGesperrtAm: null, pinFassung: { increment: 1 } } });
    await auditEintrag(tx, akteur, "link-entsperren", "Interessent", l.interessentId, { phase: l.phase, linkId });
  });
}

/** Neue PIN für einen bestehenden Link: Die alte und alle offenen Freigaben gelten sofort nicht mehr, eine Sperre ist aufgehoben. */
export async function neueLinkPin(akteur: Akteur, linkId: string): Promise<{ pin: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const vorab = await db.interessentLink.findUnique({ where: { id: linkId }, select: { wohnungId: true } });
  if (!vorab) throw new NichtGefundenFehler(UNBEKANNT_LINK);
  await verlangeOrt(akteur, { wohnungId: vorab.wohnungId }, "aendern", UNBEKANNT_LINK);
  const { pin, hash } = await erzeugePin();
  await db.$transaction(async (tx) => {
    const l = await mitPinLink(tx, akteur, linkId);
    await tx.interessentLink.update({ where: { id: linkId }, data: { pinHash: hash, pinFehlversuche: 0, pinGesperrtAm: null, pinFassung: { increment: 1 } } });
    await auditEintrag(tx, akteur, "link-pin-neu", "Interessent", l.interessentId, { phase: l.phase, linkId });
  });
  return { pin };
}

/** Der gültige offene Link einer Einheit (ohne Token) mit der Zahl der Eingänge, sonst null. */
export async function holeOffenenLink(akteur: Akteur, wohnungId: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  const l = await db.interessentLink.findFirst({
    where: { wohnungId, interessentId: null, widerrufenAm: null, laeuftAbAm: { gt: new Date() } },
    select: { id: true, laeuftAbAm: true, einstellungen: true },
  });
  if (!l) return null;
  const eingaenge = await db.interessentEingang.count({ where: { link: gezaehlteLinks({ wohnungId, interessentId: null, phase: "BESICHTIGUNG" }), erstelltAm: { gt: new Date(Date.now() - LINK_TAGE_MAX * TAG_MS) } } });
  return { id: l.id, laeuftAbAm: l.laeuftAbAm, einstellungen: leseEinstellungen(l.einstellungen), eingaenge };
}

