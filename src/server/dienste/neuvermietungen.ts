// Vorgang „Neuvermietung“ einer Einheit (Paket „neuvermietung“): beginnen, Angebot ändern, abschließen, abbrechen, lesen. Er bündelt
// Interessenten und Links; das Angebot liefert für alle Verwendungen src/server/neuvermietung/angebot.ts.
//
// Rechte wie bei den Interessenten: lesen ab VIEWER an Einheiten im Bereich, ändern ab EDITOR; Mieter nie. Beginnen, Abschließen, Abbrechen und
// Absagen nur in der Web-Oberfläche, das Angebot auch per Schreib-Key. Namen von Interessenten stehen nie im AuditLog.
// Abgeschlossen heißt: nur lesbar. Offene Interessenten lassen sich dann nur noch absagen (interessenten.ts).

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import { INTERESSENT_STAENDE, type InteressentStand } from "@/lib/interessenten/arten";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, darfAmOrt, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { ANGEBOT, schliesseInTx, sichereNeuvermietungInTx, sperreNeuvermietung, startAngebot } from "@/server/neuvermietung/angebot";
import { ladeBelegungsHinweis } from "@/server/neuvermietung/belegung";
import { seitenLage } from "./blatt";
import { ortExistiert, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { wechsleStandInTx } from "./interessenten";
import { OFFENER_INTERESSENT } from "./interessenten-filter";
import { abschlussSchema, angebotSchema, type AngebotEingabe, type NeuvermietungFilter } from "./neuvermietungen-schemata";

export const UNBEKANNT_NEUVERMIETUNG = "Diese Neuvermietung gibt es nicht.";
export const MELDUNG_SCHON_OFFEN = "Für diese Einheit läuft schon eine Neuvermietung. Bitte dort weitermachen oder sie zuerst abschließen.";
export const MELDUNG_ABGESCHLOSSEN = "Diese Neuvermietung ist abgeschlossen und nur noch lesbar. Für eine neue Runde bitte an der Einheit „Neuvermietung beginnen“ wählen.";
const EINHEIT_FEHLT = "Diese Einheit gibt es nicht.";

const ZEILE = {
  id: true,
  version: true,
  erstelltAm: true,
  geaendertAm: true,
  wohnungId: true,
  begonnenAm: true,
  abgeschlossenAm: true,
  abschluss: true,
  mietverhaeltnisId: true,
  notiz: true,
  anfragen: true,
  ...ANGEBOT,
  wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} satisfies Prisma.NeuvermietungSelect;
type Zeile = Prisma.NeuvermietungGetPayload<{ select: typeof ZEILE }>;

/** Zahl der Interessenten je Stand und der nächste Besichtigungstermin, gesammelt je Seite. */
async function ergaenze(zeilen: Zeile[]) {
  const ids = zeilen.map((z) => z.id);
  const [staende, termine] = await Promise.all([
    db.interessent.groupBy({ by: ["neuvermietungId", "stand"], where: { neuvermietungId: { in: ids } }, _count: { _all: true } }),
    db.interessent.findMany({
      where: { neuvermietungId: { in: ids }, stand: "BESICHTIGUNG_GEPLANT", besichtigungAm: { gte: heute() } },
      select: { neuvermietungId: true, besichtigungAm: true, besichtigungUm: true },
      orderBy: [{ besichtigungAm: "asc" }, { besichtigungUm: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    }),
  ]);
  return zeilen.map((z) => {
    const naechster = termine.find((t) => t.neuvermietungId === z.id);
    return {
      ...z,
      offen: z.abgeschlossenAm === null,
      staende: INTERESSENT_STAENDE.flatMap((stand): { stand: InteressentStand; anzahl: number }[] => {
        const n = staende.find((s) => s.neuvermietungId === z.id && s.stand === stand)?._count._all ?? 0;
        return n ? [{ stand, anzahl: n }] : [];
      }),
      naechsteBesichtigung: naechster ? { besichtigungAm: naechster.besichtigungAm, besichtigungUm: naechster.besichtigungUm } : null,
    };
  });
}

/** Neuvermietungen nach Filter (Vorgabe: offene), seitenweise; ohne Ort nur an Einheiten im Bestand. */
export async function listeNeuvermietungen(akteur: Akteur, f: NeuvermietungFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await verlangeFinanzOrt(akteur, f.ort, "lesen");
  const zustand = f.zustand ?? "offen";
  const eigene: Prisma.NeuvermietungWhereInput[] = [
    zustand === "offen" ? { abgeschlossenAm: null } : zustand === "abgeschlossen" ? { abgeschlossenAm: { not: null } } : {},
    f.ort ? (f.ort.art === "wohnung" ? { wohnungId: f.ort.id } : { wohnung: { wohnobjektId: f.ort.id } }) : BESTAND_AN_WOHNUNG,
  ];
  const where = undBereich<Prisma.NeuvermietungWhereInput>({ AND: eigene }, anWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? 50, 1), 200);
  const gesamt = await db.neuvermietung.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const zeilen = await db.neuvermietung.findMany({
    where,
    select: ZEILE,
    orderBy: [{ abgeschlossenAm: { sort: "desc", nulls: "first" } }, { begonnenAm: "desc" }, { id: "asc" }],
    skip: ab,
    take: proSeite,
  });
  return { eintraege: await ergaenze(zeilen), gesamt, seite, seiten, ab, proSeite };
}
export type NeuvermietungZeile = Awaited<ReturnType<typeof listeNeuvermietungen>>["eintraege"][number];

export async function holeNeuvermietung(akteur: Akteur, id: string): Promise<NeuvermietungZeile> {
  verlangeLesen(akteur);
  const x = await db.neuvermietung.findUnique({ where: { id }, select: ZEILE });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "lesen", UNBEKANNT_NEUVERMIETUNG);
  return (await ergaenze([x]))[0];
}

/** Für die Einheit: die offene Neuvermietung oder null, das geltende Angebot bzw. der Vorschlag zum Beginnen, und die Zahl früherer. */
export async function neuvermietungAnEinheit(akteur: Akteur, wohnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", EINHEIT_FEHLT);
  const offen = await db.neuvermietung.findFirst({ where: { wohnungId, abgeschlossenAm: null }, select: ZEILE });
  return { offen: offen ? (await ergaenze([offen]))[0] : null, fruehere: await db.neuvermietung.count({ where: { wohnungId, abgeschlossenAm: { not: null } } }) };
}

/** Vorbelegung des Dialogs „Neuvermietung beginnen“. */
export async function beginnVorgaben(akteur: Akteur, wohnungId: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  const angebot = await startAngebot(db, wohnungId);
  /** Paket „gefuehrt“: Selbstnutzung oder Mietverhältnis, das einem neuen im Weg steht */
  return { ...angebot, belegung: await ladeBelegungsHinweis(db, wohnungId, angebot.freiAb) };
}

/**
 * Hinweis am Mietverhältnis: Es endet (Mietende eingetragen oder Kündigung erfasst), und danach ist noch niemand eingetragen. Nennt die offene
 * Neuvermietung oder bietet an, eine zu beginnen; angelegt wird nichts. Nur mit Recht zum Ändern, sonst null.
 */
export async function neuvermietungAmMietverhaeltnis(akteur: Akteur, mietverhaeltnisId: string): Promise<{ wohnungId: string; ende: Date | null; offenId: string | null } | null> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id: mietverhaeltnisId },
    select: { wohnungId: true, beginn: true, ende: true, _count: { select: { kuendigungen: { where: { status: { not: "ZURUECKGENOMMEN" } } } } } },
  });
  if (!mv || (!mv.ende && mv._count.kuendigungen === 0)) return null;
  if (akteur.art !== "sitzung" || !darfSchreiben(akteur) || !(await darfAmOrt(akteur, { wohnungId: mv.wohnungId }, "aendern"))) return null;
  const [spaeter, selbst, offen] = await Promise.all([
    db.mietverhaeltnis.count({ where: { wohnungId: mv.wohnungId, beginn: { gt: mv.beginn } } }),
    db.selbstnutzung.count({ where: { wohnungId: mv.wohnungId, beginn: { gt: mv.beginn } } }),
    db.neuvermietung.findFirst({ where: { wohnungId: mv.wohnungId, abgeschlossenAm: null }, select: { id: true } }),
  ]);
  return spaeter + selbst > 0 ? null : { wohnungId: mv.wohnungId, ende: mv.ende, offenId: offen?.id ?? null };
}

/** Eingabe → Spalten (nur übergebene Felder). */
function spalten(d: AngebotEingabe): Prisma.NeuvermietungUncheckedUpdateInput {
  const { kaltmiete, kalteNebenkosten, heizkosten, haushaltsstrom, kaution, schwelle, ...rest } = d;
  const alle = { ...rest, kaltmieteCent: kaltmiete, kalteNebenkostenCent: kalteNebenkosten, heizkostenCent: heizkosten, haushaltsstromCent: haushaltsstrom, kautionCent: kaution, schwelleCent: schwelle };
  return Object.fromEntries(Object.entries(alle).filter(([, w]) => w !== undefined));
}

/** Beginnt eine Neuvermietung; gibt es schon eine offene, ist das ein Fehler (nur Web-Oberfläche). */
export async function beginneNeuvermietung(akteur: Akteur, wohnungId: string, eingabe: unknown = {}): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const daten = spalten(pruefe(angebotSchema, eingabe));
  await verlangeOrt(akteur, { wohnungId }, "aendern", EINHEIT_FEHLT);
  return db.$transaction(async (tx) => {
    if (!(await ortExistiert(tx, "wohnung", wohnungId))) throw new NichtGefundenFehler(EINHEIT_FEHLT);
    // Wer Heizkosten einträgt, hat die Aufteilung geprüft.
    const { id, neu } = await sichereNeuvermietungInTx(tx, akteur, wohnungId, { ...daten, ...(daten.heizkostenCent != null || daten.kalteNebenkostenCent === null ? { aufteilungPruefen: false } : {}) });
    if (!neu) throw new RegelFehler(MELDUNG_SCHON_OFFEN);
    return { id };
  });
}

/** Lädt die Neuvermietung gesperrt, mit Recht zum Ändern; eine abgeschlossene ist nur lesbar. */
async function zumAendern(tx: Tx, akteur: Akteur, id: string) {
  await sperreNeuvermietung(tx, id);
  const x = await tx.neuvermietung.findUnique({ where: { id }, select: { id: true, version: true, wohnungId: true, abgeschlossenAm: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_NEUVERMIETUNG);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_NEUVERMIETUNG);
  return x;
}

/** Ändert das Angebot (auch per Schreib-Key). Schon erzeugte Links behalten ihre Werte. */
export async function aendereAngebot(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = spalten(pruefe(angebotSchema, eingabe));
  await db.$transaction(async (tx) => {
    const x = await zumAendern(tx, akteur, id);
    if (x.abgeschlossenAm) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    if (x.version !== version) throw new KonfliktFehler();
    const geprueft = "kalteNebenkostenCent" in daten || "heizkostenCent" in daten ? { aufteilungPruefen: false } : {};
    await tx.neuvermietung.update({ where: { id }, data: { ...daten, ...geprueft, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Neuvermietung", id, { felder: Object.keys(daten) });
  });
}

/** Schließt als „vermietet“ ab, z. B. wenn das Mietverhältnis ohne „Als Mieter übernehmen“ entstand (nur Web-Oberfläche). */
export async function schliesseNeuvermietungAb(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const { mietverhaeltnisId } = pruefe(abschlussSchema, eingabe);
  await db.$transaction(async (tx) => {
    const x = await zumAendern(tx, akteur, id);
    if (x.abgeschlossenAm) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    if (x.version !== version) throw new KonfliktFehler();
    if (mietverhaeltnisId && !(await tx.mietverhaeltnis.count({ where: { id: mietverhaeltnisId, wohnungId: x.wohnungId } }))) throw new EingabeFehler({ mietverhaeltnisId: "Dieses Mietverhältnis gehört nicht zu dieser Einheit." });
    await schliesseInTx(tx, akteur, id, { abschluss: "VERMIETET", mietverhaeltnisId });
  });
}

async function sageAlleAb(tx: Tx, akteur: Akteur, id: string): Promise<number> {
  const offene = await tx.interessent.findMany({ where: { neuvermietungId: id, ...OFFENER_INTERESSENT }, select: { id: true, stand: true }, orderBy: { id: "asc" } });
  for (const i of offene) await wechsleStandInTx(tx, akteur, i, "ABGESAGT");
  return offene.length;
}

/** Beendet ohne Vermietung: Links widerrufen, offene Interessenten abgesagt (Löschfristen wie bei jeder Absage). Verschickt nichts. */
export async function brichNeuvermietungAb(akteur: Akteur, id: string, baseVersion: unknown): Promise<{ abgesagt: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  return db.$transaction(async (tx) => {
    const x = await zumAendern(tx, akteur, id);
    if (x.abgeschlossenAm) throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
    if (x.version !== version) throw new KonfliktFehler();
    await schliesseInTx(tx, akteur, id, { abschluss: "ABGEBROCHEN" });
    return { abgesagt: await sageAlleAb(tx, akteur, id) };
  });
}

/** Sagt nach dem Abschluss allen noch offenen Interessenten ab (nur Web-Oberfläche). */
export async function sageOffenenAb(akteur: Akteur, id: string): Promise<{ abgesagt: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  return db.$transaction(async (tx) => {
    const x = await zumAendern(tx, akteur, id);
    if (!x.abgeschlossenAm) throw new RegelFehler("Gesammelt absagen geht erst nach dem Abschluss der Neuvermietung.");
    return { abgesagt: await sageAlleAb(tx, akteur, id) };
  });
}
