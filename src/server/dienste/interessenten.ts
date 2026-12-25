// Mietinteressenten einer Einheit (Paket „interessenten“): lesen, anlegen, Stammdaten, Stand mit Verlauf. Regeln:
// src/lib/interessenten/. Eingaben übernehmen: interessenten-vorschlaege.ts, Links: interessenten-links.ts, Löschen: interessenten-loeschen.ts, „Als Mieter
// übernehmen“: interessenten-uebernahme.ts, öffentlicher Weg: interessentenportal.ts.
//
// Rechte: lesen ab VIEWER an Einheiten im Bereich, ändern ab EDITOR. Eingaben der Links, Bankverbindung, Geburtsdaten und die Liste der
// Nachweise (`pruefung`) nur ab EDITOR in der Web-Sitzung; über API-Keys gibt es davon nur, DASS etwas eingegangen ist.
// Namen und Freitexte können von Dritten stammen (Links): Sie stehen nie im AuditLog, in Aufgaben-Titeln oder Mitteilungen. So bleibt
// nach dem Löschen auch dort nichts zurück.

import type { Prisma } from "@/generated/prisma/client";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { fristenNach, loeschVormerkung, phaseErlaubt } from "@/lib/interessenten/regeln";
import { baueVorschlaege } from "@/lib/interessenten/vorschlaege";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { anMietverhaeltnisBedingung, anWohnungBedingung, darfAmOrt, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { alsStand, geltendeEingaben, kennzeichen, ladeLinks, ladeStammdaten } from "@/server/interessenten/laden";
import { legeAufgabeAnInTx } from "./aufgaben";
import { aufgabeSchema } from "./aufgaben-schemata";
import { seitenLage } from "./blatt";
import { ortExistiert, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { interessentenBedingung, OFFENER_INTERESSENT, type InteressentenFilter } from "./interessenten-filter";
import { interessentSchema, standSchema, type InteressentDaten } from "./interessenten-schemata";

export const UNBEKANNT_INTERESSENT = "Diesen Interessenten gibt es nicht.";
export const PRO_SEITE = 50;
export const BESICHTIGUNG_TITEL = "Besichtigung mit einem Interessenten";
export const MELDUNG_VERTRAG_WEB = "„Vertrag geschlossen“ setzt nur ein Mensch in der Web-Oberfläche, am besten über „Als Mieter übernehmen“.";
export const MELDUNG_NUR_WEB = "Das geht nur in der Web-Oberfläche, nicht mit einem API-Key.";

/** Was Liste und Schnittstellen sehen: ohne Bankverbindung, Geburtsdatum und Eingaben der Links. */
const ZEILE = {
  id: true,
  version: true,
  erstelltAm: true,
  geaendertAm: true,
  wohnungId: true,
  stand: true,
  standSeit: true,
  notiz: true,
  besichtigungAm: true,
  besichtigungUm: true,
  wunschtermine: true,
  erwachsene: true,
  kinder: true,
  angabenNeuAm: true,
  geprueftAm: true,
  loeschenAb: true,
  pruefdatenLoeschenAb: true,
  pruefdatenGeloeschtAm: true,
  mietverhaeltnisId: true,
  offenerLinkId: true,
  wohnung: { select: { id: true, art: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  personen: { select: { vorname: true, name: true, telefon: true, email: true, anschrift: true }, orderBy: { reihenfolge: "asc" } },
} satisfies Prisma.InteressentSelect;

type Zeile = Prisma.InteressentGetPayload<{ select: typeof ZEILE }>;
const mitGerechnetem = <T extends Zeile>(x: T) => ({
  ...x,
  /** neue Eingaben, die noch niemand geprüft hat */
  neueAngaben: x.angabenNeuAm !== null && (x.geprueftAm === null || x.geprueftAm.getTime() < x.angabenNeuAm.getTime()),
  loeschen: loeschVormerkung(x),
});

const REIHENFOLGE: Prisma.InteressentOrderByWithRelationInput[] = [{ standSeit: "desc" }, { erstelltAm: "desc" }, { id: "asc" }];

/** Interessenten nach Filter, seitenweise; ohne Ort nur an Einheiten im Bestand. */
export async function listeInteressenten(akteur: Akteur, f: InteressentenFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) await verlangeFinanzOrt(akteur, f.ort, "lesen");
  const where = undBereich<Prisma.InteressentWhereInput>({ AND: [interessentenBedingung(f), f.ort ? {} : BESTAND_AN_WOHNUNG] }, anWohnungBedingung(await ladeSicht(akteur)));
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = await db.interessent.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const eintraege = await db.interessent.findMany({ where, select: ZEILE, orderBy: REIHENFOLGE, skip: ab, take: proSeite });
  return { eintraege: eintraege.map(mitGerechnetem), gesamt, seite, seiten, ab, proSeite };
}
export type InteressentZeile = Awaited<ReturnType<typeof listeInteressenten>>["eintraege"][number];

/** Darf die Person Eingaben, Bankverbindung und Nachweise sehen? */
export async function darfPruefung(akteur: Akteur, wohnungId: string): Promise<boolean> {
  return akteur.art === "sitzung" && darfSchreiben(akteur) && (await darfAmOrt(akteur, { wohnungId }, "aendern"));
}

/** Ein Interessent mit Verlauf; `pruefung` nur mit Recht (siehe Dateikopf), sonst null. */
export async function holeInteressent(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const x = await db.interessent.findUnique({ where: { id }, select: ZEILE });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "lesen", UNBEKANNT_INTERESSENT);
  const [verlaufRoh, links, unterlagen, aufgaben] = await Promise.all([
    db.interessentVerlauf.findMany({ where: { interessentId: id }, select: { id: true, vonStand: true, nachStand: true, notiz: true, nutzerId: true, ueberKey: true, erstelltAm: true }, orderBy: [{ erstelltAm: "desc" }, { id: "desc" }] }),
    ladeLinks(db, id, x.stand),
    db.interessentUnterlage.findMany({ where: { interessentId: id }, select: { id: true, art: true, mimeTyp: true, groesse: true, erstelltAm: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] }),
    db.aufgabe.findMany({ where: { interessentId: id }, select: { id: true, titel: true, status: true, faelligAm: true }, orderBy: [{ faelligAm: "asc" }, { id: "asc" }] }),
  ]);
  const namen = new Map((await db.user.findMany({ where: { id: { in: verlaufRoh.flatMap((v) => (v.nutzerId ? [v.nutzerId] : [])) } }, select: { id: true, name: true, email: true } })).map((n) => [n.id, n.name || n.email]));
  const eingaben = geltendeEingaben(links);
  let pruefung = null;
  if (await darfPruefung(akteur, x.wohnungId)) {
    const stamm = await ladeStammdaten(db, id);
    pruefung = {
      stamm,
      links,
      eingaben,
      unterlagen,
      vorschlaege: baueVorschlaege(alsStand(stamm), eingaben.map((l) => l.angaben!)),
      kennzeichen: kennzeichen(x.version, eingaben),
    };
  }
  return {
    ...mitGerechnetem(x),
    verlauf: verlaufRoh.map(({ nutzerId, ...v }) => ({ ...v, wer: (nutzerId && namen.get(nutzerId)) || null })),
    /** nur was es gibt, ohne Inhalt */
    eingaenge: links.filter((l) => l.angabenAm).map((l) => ({ phase: l.phase, eingegangenAm: l.angabenAm! })),
    unterlagenArten: unterlagen.map((u) => ({ art: u.art, eingegangenAm: u.erstelltAm })),
    aufgaben,
    pruefung,
  };
}
export type InteressentAnsicht = Awaited<ReturnType<typeof holeInteressent>>;

/** Lädt den Interessenten in der Transaktion und verlangt das Recht zum Ändern an seiner Einheit. */
export async function verlangeInteressent(tx: Tx, akteur: Akteur, id: string) {
  const x = await tx.interessent.findUnique({ where: { id }, select: { id: true, version: true, wohnungId: true, stand: true, standSeit: true, besichtigungAm: true, besichtigungUm: true, mietverhaeltnisId: true, loeschenAb: true, pruefdatenLoeschenAb: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  return x;
}

export function verlangeWeb(akteur: Akteur) {
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

/** Felder am Interessenten selbst (ohne Personen). */
export function eigeneFelder(d: Omit<InteressentDaten, "notiz"> & { notiz?: string | null }) {
  const { erwachsene, kinder, notiz, iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung } = d;
  return { erwachsene, kinder, iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung, ...(notiz !== undefined ? { notiz } : {}) };
}

export async function speicherePersonen(tx: Tx, interessentId: string, personen: InteressentDaten["personen"]) {
  await tx.interessentPerson.deleteMany({ where: { interessentId } });
  await tx.interessentPerson.createMany({ data: personen.map((p, reihenfolge) => ({ ...p, interessentId, reihenfolge })) });
}

/** Legt einen Interessenten an einer Einheit an (nur Web-Oberfläche). */
export async function legeInteressentAn(akteur: Akteur, wohnungId: string, eingabe: unknown): Promise<{ id: string }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const d = pruefe(interessentSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  return db.$transaction(async (tx) => {
    if (!(await ortExistiert(tx, "wohnung", wohnungId))) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
    const x = await tx.interessent.create({ data: { ...eigeneFelder(d), wohnungId, standSeit: heuteBerechnen() }, select: { id: true } });
    await speicherePersonen(tx, x.id, d.personen);
    await tx.interessentVerlauf.create({ data: { interessentId: x.id, nachStand: "ANFRAGE", nutzerId: akteur.nutzer.id } });
    await auditEintrag(tx, akteur, "anlegen", "Interessent", x.id, { wohnungId });
    return x;
  });
}

/** Ersetzt die Stammdaten (Personen, Personenzahl, Notiz, Bankverbindung, Notfallkontakt); nur Web-Oberfläche. */
export async function aendereInteressent(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(interessentSchema, eingabe);
  await db.$transaction(async (tx) => {
    await verlangeInteressent(tx, akteur, id);
    const { count } = await tx.interessent.updateMany({ where: { id, version }, data: { ...eigeneFelder(d), version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.interessent.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT_INTERESSENT);
    await speicherePersonen(tx, id, d.personen);
    await auditEintrag(tx, akteur, "aendern", "Interessent", id, { personen: d.personen.length });
  });
}

/** Termin als verknüpfte Aufgabe: offene wird verschoben, sonst entsteht eine. Der Titel nennt niemanden. */
async function fuehreTerminNach(tx: Tx, akteur: Akteur, x: { id: string; wohnungId: string }, am: Date, um: string | null) {
  const beschreibung = `Termin am Interessenten eingetragen${um ? `, ${um} Uhr` : ""}. Einzelheiten unter „Interessenten“.`;
  const offen = await tx.aufgabe.findFirst({ where: { interessentId: x.id, status: { not: "ERLEDIGT" } }, select: { id: true }, orderBy: { erstelltAm: "desc" } });
  if (offen) {
    await tx.aufgabe.update({ where: { id: offen.id }, data: { faelligAm: am, beschreibung, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "aendern", "Aufgabe", offen.id, { felder: ["faelligAm"], interessentId: x.id });
    return;
  }
  const daten = pruefe(aufgabeSchema, { titel: BESICHTIGUNG_TITEL, beschreibung, kategorie: "Vermietung", faelligAm: datumZuEingabe(am) });
  await legeAufgabeAnInTx(tx, akteur, { art: "wohnung", id: x.wohnungId }, daten, { interessentId: x.id });
}

/**
 * Wechselt den Stand in der Transaktion des Aufrufers: Verlauf, Fristen zum Löschen, erledigte Terminaufgaben und Links, die zum neuen
 * Stand nicht mehr passen, werden widerrufen.
 */
export async function wechsleStandInTx(tx: Tx, akteur: Akteur, x: { id: string; stand: InteressentStand }, neu: InteressentStand, o: { notiz?: string | null; daten?: Prisma.InteressentUncheckedUpdateInput } = {}) {
  const heute = heuteBerechnen();
  await tx.interessent.update({ where: { id: x.id }, data: { stand: neu, standSeit: heute, ...fristenNach(neu, heute), ...o.daten, version: { increment: 1 } } });
  await tx.interessentVerlauf.create({ data: { interessentId: x.id, vonStand: x.stand, nachStand: neu, notiz: o.notiz ?? null, nutzerId: akteur.nutzer.id, ueberKey: akteur.art === "key" } });
  const phasen = (["BESICHTIGUNG", "ANMIETUNG", "ENTSCHEIDUNG"] as const).filter((p) => !phaseErlaubt(p, neu));
  if (phasen.length) await tx.interessentLink.updateMany({ where: { interessentId: x.id, widerrufenAm: null, phase: { in: phasen } }, data: { widerrufenAm: new Date() } });
  if (neu !== "ANFRAGE" && neu !== "BESICHTIGUNG_GEPLANT") await tx.aufgabe.updateMany({ where: { interessentId: x.id, status: { not: "ERLEDIGT" } }, data: { status: "ERLEDIGT", erledigtAm: heute, version: { increment: 1 } } });
  await auditEintrag(tx, akteur, "status", "Interessent", x.id, { von: x.stand, nach: neu });
}

/** Stand wechseln, Termin setzen, Notiz in den Verlauf schreiben bzw. die interne Notiz ersetzen (auch per Key). */
export async function setzeInteressentStand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown, interneNotiz?: string | null): Promise<void> {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(standSchema, eingabe);
  if (!d.stand && !d.verlaufNotiz && interneNotiz === undefined) throw new EingabeFehler({ verlaufNotiz: "Bitte einen neuen Stand wählen oder etwas eintragen." });
  if (d.stand === "VERTRAG" && akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_VERTRAG_WEB);
  await db.$transaction(async (tx) => {
    const x = await verlangeInteressent(tx, akteur, id);
    // Sperrt die Zeile und prüft die Version, bevor etwas anderes entsteht.
    const { count } = await tx.interessent.updateMany({ where: { id, version }, data: { version: { increment: 1 }, ...(interneNotiz !== undefined ? { notiz: interneNotiz } : {}) } });
    if (count === 0) throw new KonfliktFehler();
    const neu = d.stand ?? x.stand;
    const termin = neu === "BESICHTIGUNG_GEPLANT" && d.stand ? { besichtigungAm: d.besichtigungAm, besichtigungUm: d.besichtigungUm } : {};
    if (neu !== x.stand) await wechsleStandInTx(tx, akteur, x, neu, { notiz: d.verlaufNotiz, daten: termin });
    else {
      if (Object.keys(termin).length) await tx.interessent.update({ where: { id }, data: termin });
      if (d.verlaufNotiz) await tx.interessentVerlauf.create({ data: { interessentId: id, notiz: d.verlaufNotiz, nutzerId: akteur.nutzer.id, ueberKey: akteur.art === "key" } });
      await auditEintrag(tx, akteur, "aendern", "Interessent", id, { felder: [...(d.verlaufNotiz ? ["verlauf"] : []), ...(interneNotiz !== undefined ? ["notiz"] : []), ...Object.keys(termin)] });
    }
    if (d.stand === "BESICHTIGUNG_GEPLANT" && d.besichtigungAm) await fuehreTerminNach(tx, akteur, x, d.besichtigungAm, d.besichtigungUm);
  });
}

/** Sagt alle übrigen offenen Interessenten derselben Einheit ab (nach dem Vertragsschluss; nur Web-Oberfläche). */
export async function sageUebrigenAb(akteur: Akteur, id: string): Promise<{ abgesagt: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  return db.$transaction(async (tx) => {
    const x = await verlangeInteressent(tx, akteur, id);
    if (x.stand !== "VERTRAG") throw new RegelFehler("Die übrigen Interessenten lassen sich erst gesammelt absagen, wenn der Vertrag geschlossen ist.");
    const andere = await tx.interessent.findMany({ where: { wohnungId: x.wohnungId, id: { not: id }, ...OFFENER_INTERESSENT }, select: { id: true, stand: true }, orderBy: { id: "asc" } });
    for (const a of andere) await wechsleStandInTx(tx, akteur, a, "ABGESAGT");
    return { abgesagt: andere.length };
  });
}

/** Zahl der übrigen offenen Interessenten derselben Einheit. */
export async function zaehleUebrige(akteur: Akteur, id: string): Promise<number> {
  verlangeLesen(akteur);
  const x = await db.interessent.findUnique({ where: { id }, select: { wohnungId: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "lesen", UNBEKANNT_INTERESSENT);
  return db.interessent.count({ where: { wohnungId: x.wohnungId, id: { not: id }, ...OFFENER_INTERESSENT } });
}

/** Interessent, aus dem ein Mietverhältnis entstand (für die Seite des Mietverhältnisses und den Mietvertrag). */
export async function interessentZumMietverhaeltnis(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  return db.interessent.findFirst({
    where: undBereich<Prisma.InteressentWhereInput>({ mietverhaeltnisId }, anMietverhaeltnisBedingung(await ladeSicht(akteur))),
    select: { id: true, pruefdatenLoeschenAb: true, pruefdatenGeloeschtAm: true },
  });
}
