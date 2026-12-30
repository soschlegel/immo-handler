// Verknüpfungen eines Schadens (Paket „schaeden“): Dokumente (Angebot, Rechnung …), Buchungen (Ausgaben und Erstattungen) und
// Aufgaben. Verknüpft wird nur, was zum selben Haus gehört: ein Schaden an der Einheit mit Einträgen der Einheit oder ihres
// Wohnobjekts, ein Schaden am Objekt mit Einträgen des Objekts oder seiner Einheiten. Jeder Eintrag gehört zu höchstens
// einem Schaden. Lösen und Löschen des Schadens nimmt nur den Verweis weg; an Buchungen ändert sich sonst nichts (auch nicht
// die Version), ihre steuerlichen Angaben und Sperren bleiben Sache der Buchung.
//
// Rechte: lesen ab VIEWER, verknüpfen und lösen ab EDITOR mit Recht zum Ändern am Schaden UND am Eintrag. Angezeigt und
// summiert wird nur, was im Bereich der Person liegt.

import type { Prisma } from "@/generated/prisma/client";
import { sortiereHandwerker } from "@/lib/kontakte/gewerk";
import { DOKUMENT_ROLLEN, EINNAHME_ROLLEN, type EinnahmeRolle, type SchadenKategorie } from "@/lib/schaeden/arten";
import { schadenKosten } from "@/lib/schaeden/regeln";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, kontaktBedingung, ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt, type OrtRecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { waehlbarAmObjekt } from "@/server/kontakte/zuordnung";
import { pruefeDokumentDatei } from "@/server/dokument-datei";
import { dokumentAmHaus as dokumentAmHausVon } from "@/server/dokumente/auswahl-bedingungen";
import { z } from "zod";
import { legeAufgabeAnInTx } from "./aufgaben";
import { ladeAuswahlDokumente } from "./dokument-auswahl";
import { aufgabeSchema } from "./aufgaben-schemata";
import { legeBuchungMitBelegAn, mitAbgelegterDatei } from "./beleg-buchung";
import { erzeugeDokument, pruefeNeuesDokument, type HochgeladeneDatei } from "./dokumente";
import { finanzOrtFelder, finanzOrtVon, type FinanzOrt } from "./finanz-ort";
import { pruefe } from "./gemeinsam";
import { OHNE_VORGANG } from "@/lib/vorgang/vorgang";
import { UNBEKANNT_SCHADEN } from "./schaeden";
import { optText } from "./schemata";

export const MELDUNG_DOKUMENT_FREMD = "Bitte ein Dokument dieser Einheit, ihres Mietverhältnisses oder ihres Objekts wählen.";
export const MELDUNG_BUCHUNG_FREMD = "Bitte eine Buchung dieser Einheit oder ihres Objekts wählen.";
export const MELDUNG_SCHON_VERKNUEPFT = "Dieser Eintrag ist schon mit einem anderen Schaden verknüpft. Bitte ihn dort zuerst lösen.";
export const MELDUNG_ANDERER_VORGANG = "Dieses Dokument gehört schon zu einem anderen Vorgang. Bitte es dort zuerst lösen.";
const MAX_WAHL = 200;

interface Ziel {
  id: string;
  ort: FinanzOrt;
  mietverhaeltnisId: string | null;
  wohnobjektId: string;
  kategorie: SchadenKategorie;
  kontaktId: string | null;
}

async function ladeZiel(akteur: Akteur, id: string, recht: OrtRecht): Promise<Ziel> {
  const x = await db.schaden.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, kategorie: true, kontaktId: true, wohnung: { select: { wohnobjektId: true } } } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
  const ort = finanzOrtVon(x);
  await verlangeOrt(akteur, finanzOrtFelder(ort), recht, UNBEKANNT_SCHADEN);
  return { id, ort, mietverhaeltnisId: x.mietverhaeltnisId, wohnobjektId: x.wohnobjektId ?? x.wohnung!.wohnobjektId, kategorie: x.kategorie, kontaktId: x.kontaktId };
}

const buchungAmHaus = (z: Ziel): Prisma.BuchungWhereInput => ({
  OR: [{ wohnobjektId: z.wohnobjektId }, z.ort.art === "wohnung" ? { wohnungId: z.ort.id } : { wohnung: { wohnobjektId: z.wohnobjektId } }],
});
const dokumentAmHaus = (z: Ziel) => dokumentAmHausVon({ wohnobjektId: z.wohnobjektId, wohnungId: z.ort.art === "wohnung" ? z.ort.id : null });

/** Dokumente, Buchungen mit Summen und Aufgaben eines Schadens, soweit im Bereich der Person. */
export async function holeSchadenBezuege(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await ladeZiel(akteur, id, "lesen");
  const s = await ladeSicht(akteur);
  const [dokumente, buchungen, aufgaben] = await Promise.all([
    db.dokument.findMany({
      where: undBereich({ schadenId: id }, dokumentBedingung(s)),
      select: { id: true, titel: true, kategorie: true, datum: true, mimeTyp: true, schadenRolle: true, fuerMieter: true, buchungen: { select: { id: true }, take: 1 } },
      orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
    }),
    db.buchung.findMany({
      where: undBereich({ schadenId: id }, objektOderWohnungBedingung(s)),
      select: { id: true, art: true, kategorie: true, betragCent: true, datum: true, beschreibung: true, schadenRolle: true, wohnobjektId: true, wohnungId: true },
      orderBy: [{ datum: "asc" }, { id: "asc" }],
    }),
    db.aufgabe.findMany({
      where: undBereich({ schadenId: id }, objektOderWohnungBedingung(s)),
      select: { id: true, titel: true, status: true, faelligAm: true },
      orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
    }),
  ]);
  return { dokumente, buchungen, aufgaben, kosten: schadenKosten(buchungen) };
}
export type SchadenBezuege = Awaited<ReturnType<typeof holeSchadenBezuege>>;

/** Noch nicht verknüpfte Dokumente und Buchungen des Hauses (neueste zuerst) und die Versicherungsverträge, für die Dialoge. */
export async function schadenAuswahl(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  const z = await ladeZiel(akteur, id, "aendern");
  const s = await ladeSicht(akteur);
  const [dokumente, buchungen, vertraege, kontakte] = await Promise.all([
    ladeAuswahlDokumente(akteur, `schaden:${id}`),
    db.buchung.findMany({
      where: undBereich({ AND: [{ schadenId: null }, buchungAmHaus(z)] }, objektOderWohnungBedingung(s, "aendern")),
      select: { id: true, art: true, kategorie: true, betragCent: true, datum: true, beschreibung: true },
      orderBy: [{ datum: "desc" }, { id: "asc" }],
      take: MAX_WAHL,
    }),
    db.vertrag.findMany({
      where: undBereich(
        { kategorie: "VERSICHERUNG" as const, OR: [{ wohnobjektId: z.wohnobjektId }, ...(z.ort.art === "wohnung" ? [{ wohnungId: z.ort.id }] : []), { wohnobjektId: null, wohnungId: null }] },
        objektOderWohnungBedingung(s),
      ),
      select: { id: true, name: true, anbieter: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    // Der eingetragene Handwerker bleibt wählbar, auch wenn er dem Objekt nicht mehr zugeordnet ist.
    db.kontakt.findMany({
      where: undBereich<Prisma.KontaktWhereInput>({ OR: [waehlbarAmObjekt(z.wohnobjektId), ...(z.kontaktId ? [{ id: z.kontaktId }] : [])] }, kontaktBedingung(s)),
      select: { id: true, name: true, firma: true, rolle: true, gewerke: true, bevorzugt: true, fuerAlleObjekte: true, objekte: { where: { wohnobjektId: z.wohnobjektId }, select: { wohnobjektId: true } } },
    }),
  ]);
  const angebote = kontakte.map(({ objekte, fuerAlleObjekte, ...k }) => ({ ...k, amObjekt: objekte.length > 0, allgemein: fuerAlleObjekte }));
  return { dokumente, buchungen, vertraege, kontakte: sortiereHandwerker(angebote, z.kategorie) };
}

async function bewege(tx: Tx, akteur: Akteur, schadenId: string, aktion: string, details: Prisma.InputJsonObject) {
  await tx.schaden.update({ where: { id: schadenId }, data: { bewegtAm: new Date() } });
  await auditEintrag(tx, akteur, aktion, "Schaden", schadenId, details);
}

const rolleSchema = z.object({ rolle: z.enum(DOKUMENT_ROLLEN, { error: `Bitte wählen: ${DOKUMENT_ROLLEN.join(", ")}.` }).default("SONSTIGES"), titel: optText(200) });

/** Verknüpft ein vorhandenes Dokument des Hauses (auch erneut mit anderer Rolle). Freigabe für Mieter bleibt, wie sie ist. */
export async function verknuepfeSchadenDokument(akteur: Akteur, schadenId: string, dokumentId: string, eingabe: unknown = {}) {
  verlangeSchreiben(akteur);
  const { rolle } = pruefe(rolleSchema, eingabe);
  const z = await ladeZiel(akteur, schadenId, "aendern");
  const s = await ladeSicht(akteur);
  await db.$transaction(async (tx) => {
    const d = await tx.dokument.findFirst({ where: undBereich({ AND: [{ id: dokumentId }, dokumentAmHaus(z)] }, dokumentBedingung(s, "aendern")), select: { schadenId: true } });
    if (!d) throw new EingabeFehler({ dokumentId: MELDUNG_DOKUMENT_FREMD });
    // Höchstens ein Vorgang je Dokument (Paket „vorgang“): auch von einer Aufgabe oder Kündigung muss man es dort zuerst lösen.
    const { count } = await tx.dokument.updateMany({ where: { id: dokumentId, OR: [OHNE_VORGANG, { schadenId }] }, data: { schadenId, schadenRolle: rolle } });
    if (count === 0) throw new RegelFehler(d.schadenId ? MELDUNG_SCHON_VERKNUEPFT : MELDUNG_ANDERER_VORGANG, "dokumentId");
    await bewege(tx, akteur, schadenId, "dokument-verknuepfen", { dokumentId, rolle });
  });
}

/** Legt eine hochgeladene Datei als Dokument am Ort des Schadens ab und verknüpft sie. */
export async function legeSchadenDokumentAn(akteur: Akteur, schadenId: string, eingabe: unknown, datei: HochgeladeneDatei | null) {
  verlangeSchreiben(akteur);
  const { rolle, titel } = pruefe(rolleSchema, eingabe);
  const z = await ladeZiel(akteur, schadenId, "aendern");
  if (!datei) throw new EingabeFehler({ datei: "Bitte eine Datei auswählen." });
  const mimeTyp = pruefeDokumentDatei(datei, "datei");
  const neu = pruefeNeuesDokument({ titel, kategorie: rolle === "RECHNUNG" ? "RECHNUNG" : rolle === "SCHREIBEN" || rolle === "ANGEBOT" ? "KORRESPONDENZ" : "SONSTIGES", ...ohneLeere(finanzOrtFelder(z.ort)) });
  return mitAbgelegterDatei(datei, mimeTyp, async (tx, abgelegt) => {
    const dok = await erzeugeDokument(tx, akteur, neu, abgelegt, { herkunft: "Schaden" });
    await tx.dokument.update({ where: { id: dok.id }, data: { schadenId, schadenRolle: rolle } });
    await bewege(tx, akteur, schadenId, "dokument-verknuepfen", { dokumentId: dok.id, rolle });
    return { id: dok.id };
  });
}

const ohneLeere = (o: Record<string, string | null>) => Object.fromEntries(Object.entries(o).filter(([, w]) => w !== null));

/** Nimmt den Verweis von einem Dokument; das Dokument bleibt. */
export async function loeseSchadenDokument(akteur: Akteur, schadenId: string, dokumentId: string) {
  verlangeSchreiben(akteur);
  await ladeZiel(akteur, schadenId, "aendern");
  const s = await ladeSicht(akteur);
  await db.$transaction(async (tx) => {
    const d = await tx.dokument.findFirst({ where: undBereich({ id: dokumentId, schadenId }, dokumentBedingung(s, "aendern")), select: { id: true } });
    if (!d) throw new NichtGefundenFehler("Dieses Dokument ist nicht mit dem Schaden verknüpft.");
    await tx.dokument.update({ where: { id: d.id }, data: { schadenId: null, schadenRolle: null } });
    await auditEintrag(tx, akteur, "dokument-loesen", "Schaden", schadenId, { dokumentId });
  });
}

const einnahmeSchema = z.object({
  /** woher die Einnahme kommt; leer = keine Angabe */
  schadenRolle: z.preprocess((w) => (w === "" || w === undefined ? null : w), z.enum(EINNAHME_ROLLEN, { error: `Bitte wählen: ${EINNAHME_ROLLEN.join(", ")}.` }).nullable()),
});
/** Nur eine Einnahme hat eine Herkunft. */
const rolleFuer = (art: string, rolle: EinnahmeRolle | null) => (art === "EINNAHME" ? rolle : null);

/**
 * Verknüpft eine vorhandene Buchung des Hauses, bei Einnahmen mit ihrer Herkunft (`schadenRolle`); auch erneut, um sie zu ändern
 * (ohne Angabe bleibt sie dann). An der Buchung selbst ändert sich nichts.
 */
export async function verknuepfeSchadenBuchung(akteur: Akteur, schadenId: string, buchungId: string, eingabe: unknown = {}) {
  verlangeSchreiben(akteur);
  const { schadenRolle } = pruefe(einnahmeSchema, eingabe);
  const z = await ladeZiel(akteur, schadenId, "aendern");
  const s = await ladeSicht(akteur);
  await db.$transaction(async (tx) => {
    const b = await tx.buchung.findFirst({ where: undBereich({ AND: [{ id: buchungId }, buchungAmHaus(z)] }, objektOderWohnungBedingung(s, "aendern")), select: { art: true, schadenId: true, schadenRolle: true } });
    if (!b) throw new EingabeFehler({ buchungId: MELDUNG_BUCHUNG_FREMD });
    const rolle = rolleFuer(b.art, schadenRolle ?? (b.schadenId === schadenId ? b.schadenRolle : null));
    const { count } = await tx.buchung.updateMany({ where: { id: buchungId, OR: [{ schadenId: null }, { schadenId }] }, data: { schadenId, schadenRolle: rolle } });
    if (count === 0) throw new RegelFehler(MELDUNG_SCHON_VERKNUEPFT, "buchungId");
    await bewege(tx, akteur, schadenId, "buchung-verknuepfen", { buchungId, ...(rolle ? { rolle } : {}) });
  });
}

export async function loeseSchadenBuchung(akteur: Akteur, schadenId: string, buchungId: string) {
  verlangeSchreiben(akteur);
  await ladeZiel(akteur, schadenId, "aendern");
  const s = await ladeSicht(akteur);
  await db.$transaction(async (tx) => {
    const { count } = await tx.buchung.updateMany({ where: undBereich({ id: buchungId, schadenId }, objektOderWohnungBedingung(s, "aendern")), data: { schadenId: null, schadenRolle: null } });
    if (count === 0) throw new NichtGefundenFehler("Diese Buchung ist nicht mit dem Schaden verknüpft.");
    await auditEintrag(tx, akteur, "buchung-loesen", "Schaden", schadenId, { buchungId });
  });
}

/** Legt eine Buchung (Ausgabe oder Erstattung) am Ort des Schadens an, auf Wunsch mit Beleg, und verknüpft sie. */
export async function legeSchadenBuchungAn(akteur: Akteur, schadenId: string, eingabe: unknown, datei: HochgeladeneDatei | null) {
  verlangeSchreiben(akteur);
  const z = await ladeZiel(akteur, schadenId, "aendern");
  const felder = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const { schadenRolle } = pruefe(einnahmeSchema, felder);
  return legeBuchungMitBelegAn(akteur, { ...felder, wohnobjektId: undefined, wohnungId: undefined, ort: `${z.ort.art}:${z.ort.id}` }, datei, async (tx, b) => {
    await tx.buchung.update({ where: { id: b.id }, data: { schadenId, schadenRolle: rolleFuer(String(felder.art), schadenRolle) } });
    await bewege(tx, akteur, schadenId, "buchung-verknuepfen", { buchungId: b.id });
  });
}

/** Legt eine Aufgabe am Ort des Schadens an und verknüpft sie; beide bleiben getrennte Einträge mit eigenem Status. */
export async function legeSchadenAufgabeAn(akteur: Akteur, schadenId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const z = await ladeZiel(akteur, schadenId, "aendern");
  const daten = pruefe(aufgabeSchema, eingabe);
  return db.$transaction(async (tx) => {
    const a = await legeAufgabeAnInTx(tx, akteur, z.ort, daten);
    await tx.aufgabe.update({ where: { id: a.id }, data: { schadenId } });
    await bewege(tx, akteur, schadenId, "aufgabe-anlegen", { aufgabeId: a.id });
    return a;
  });
}
