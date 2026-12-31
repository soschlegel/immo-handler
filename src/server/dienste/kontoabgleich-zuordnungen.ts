// Gemerkte Zuordnungen und Regeln des Kontoabgleichs (Paket „konto“) ansehen, von Hand hinterlegen und löschen.
// Zuordnungen hängen am fachlichen Ort (Einheit bzw. Wohnobjekt) und sind sichtbar wie Buchungen dort; Regeln
// „nicht buchen“ gehören der Person. IBANs erscheinen nur maskiert (Ländercode und letzte vier Stellen), nie als
// Hash oder Klartext.
//
// Paket „abgleich“: Alles lässt sich ohne einen Umsatz hinterlegen – Vertragsnummer der Hausverwaltung bzw. Kassenzeichen für
// eine Einheit und (Art AUFGETEILT) ein Kassenzeichen oder Gegenkonto für mehrere Einheiten mit Regel. Eine Vertragsnummer bzw.
// ein Kassenzeichen gehört zu genau einer Einheit: Wird dieselbe erneut hinterlegt, wird die Zuordnung umgehängt statt
// verdoppelt. Danach werden die offenen Umsätze neu bewertet (bucht nichts).

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { leseIban } from "@/lib/iban";
import { AUFTEIL_REGELN, AUFTEILBARE_KATEGORIEN } from "@/lib/kontoabgleich/aufteilung";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { zieleFuer } from "@/server/kontoabgleich/anzeige";
import { bewerteOffeneNeu, merkeNeubewertungVorInTx } from "@/server/kontoabgleich/neu-bewerten";
import { ibanHash, maskiereIban } from "@/server/kontoabgleich/schluessel";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefe } from "./gemeinsam";
import { euroOpt, optText } from "./schemata";

const ZUORDNUNG_UNBEKANNT = "Diese Zuordnung gibt es nicht.";
const REGEL_UNBEKANNT = "Diese Regel gibt es nicht.";

const ZUORDNUNG_FELDER = {
  id: true,
  art: true,
  ibanMaske: true,
  schluessel: true,
  wohnobjektId: true,
  wohnungId: true,
  mietverhaeltnisId: true,
  darlehenId: true,
  betragCent: true,
  gueltigBis: true,
  kategorie: true,
  regel: true,
  erstelltAm: true,
} as const;

/**
 * Aufteilungen mit mindestens einem Ort außerhalb des Bereichs. Paket „abgleich“: gezählt statt `teile: { every }` – jeder Teil hat
 * nur eine der beiden Orts-Spalten, und `every` übersah fremde Teile, weil die leere Spalte den Vergleich unbestimmt macht.
 */
async function mitFremdemTeil(bedingung: Prisma.KontoZuordnungTeilWhereInput): Promise<string[]> {
  const erlaubt = new Set((await db.kontoZuordnungTeil.findMany({ where: bedingung, select: { id: true } })).map((t) => t.id));
  const alle = await db.kontoZuordnungTeil.findMany({ select: { id: true, zuordnungId: true } });
  return [...new Set(alle.filter((t) => !erlaubt.has(t.id)).map((t) => t.zuordnungId))];
}

/** Gemerkte Zuordnungen im Bereich (lesen), nach Art und Datum; Aufteilungen nur, wenn alle Teile lesbar sind. */
export async function listeKontoZuordnungen(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const bedingung = objektOderWohnungBedingung(await ladeSicht(akteur));
  const where: Prisma.KontoZuordnungWhereInput = bedingung ? { AND: [bedingung, { id: { notIn: await mitFremdemTeil(bedingung) } }] } : {};
  await zaehleFuerBlatt(blatt, () => db.kontoZuordnung.count({ where }));
  return ladeZuordnungen(akteur, where, blatt);
}

async function ladeZuordnungen(akteur: Akteur, where: Prisma.KontoZuordnungWhereInput, blatt?: Blatt) {
  const liste = await db.kontoZuordnung.findMany({ where, select: ZUORDNUNG_FELDER, orderBy: [{ art: "asc" }, { erstelltAm: "asc" }, { id: "asc" }], ...blattAbfrage(blatt) });
  // Anzeige des Ziels (nur im Bereich) über dieselbe Hilfe wie die Prüfliste
  const anzeige = await zieleFuer(
    akteur,
    liste.map((z) => ({
      art: "UNBEKANNT" as const,
      sicher: false,
      gruende: [],
      ziel: { mietverhaeltnisId: z.mietverhaeltnisId ?? undefined, darlehenId: z.darlehenId ?? undefined, wohnungId: z.mietverhaeltnisId || z.darlehenId ? undefined : (z.wohnungId ?? undefined) },
    })),
  );
  // Paket „aufteilen“: Teile mit Ort (gesammelt) und Anteil
  const teile = await db.kontoZuordnungTeil.findMany({ where: { zuordnungId: { in: liste.filter((z) => z.art === "AUFGETEILT").map((z) => z.id) } }, orderBy: [{ zuordnungId: "asc" }, { reihenfolge: "asc" }] });
  const teilAnzeige = await zieleFuer(
    akteur,
    teile.map((t) => ({ art: "UNBEKANNT" as const, sicher: false, gruende: [], ziel: t.wohnungId ? { wohnungId: t.wohnungId } : { wohnobjektId: t.wohnobjektId ?? undefined } })),
  );
  return liste.map((z, i) => {
    const a = anzeige[i].ziele;
    const eigene = teile.flatMap((t, j) => (t.zuordnungId === z.id ? [{ id: t.id, promille: t.promille, wohnungId: t.wohnungId, wohnobjektId: t.wohnobjektId, ort: teilAnzeige[j].ziele.wohnung ?? teilAnzeige[j].ziele.wohnobjekt ?? null }] : []));
    return { ...z, ziel: a.mietverhaeltnis ?? a.darlehen ?? a.wohnung ?? null, teile: eigene };
  });
}

/** Eine gemerkte Zuordnung im Bereich (REST/MCP). */
export async function holeKontoZuordnung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const z = await db.kontoZuordnung.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, teile: { select: { wohnobjektId: true, wohnungId: true } } } });
  if (!z) throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
  for (const o of [z, ...z.teile]) await verlangeOrt(akteur, { wohnobjektId: o.wohnobjektId, wohnungId: o.wohnungId }, "lesen", ZUORDNUNG_UNBEKANNT);
  const eintrag = (await ladeZuordnungen(akteur, { id }))[0];
  if (!eintrag) throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
  return eintrag;
}

export async function loescheKontoZuordnung(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  const weg = await db.$transaction(async (tx) => {
    const z = await tx.kontoZuordnung.findUnique({ where: { id }, select: { id: true, art: true, wohnobjektId: true, wohnungId: true } });
    if (!z) throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
    await verlangeOrt(akteur, z, "aendern", ZUORDNUNG_UNBEKANNT);
    // Paket „aufteilen“: eine Aufteilung nur mit Recht an allen Teilen
    for (const t of await tx.kontoZuordnungTeil.findMany({ where: { zuordnungId: id }, select: { wohnobjektId: true, wohnungId: true } })) {
      await verlangeOrt(akteur, t, "aendern", ZUORDNUNG_UNBEKANNT);
    }
    await tx.kontoZuordnung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "KontoZuordnung", id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }) });
    await merkeNeubewertungVorInTx(tx, akteur);
    return { id };
  });
  await bewerteOffeneNeu(akteur);
  return weg;
}

export const zuordnungHinterlegenSchema = z.object({
  art: z.enum(["MIETVERHAELTNIS", "DARLEHEN", "HAUSGELD", "GRUNDSTEUER", "AUFGETEILT"], { error: "Bitte die Art wählen." }),
  iban: optText(50),
  schluessel: optText(50),
  mietverhaeltnisId: optText(50),
  darlehenId: optText(50),
  wohnungId: optText(50),
  /** Hausgeld: bisheriger Betrag (Hausgeld + Rücklage) – dann bucht schon der erste Import sicher */
  betrag: euroOpt(),
  /** Paket „abgleich“, nur Art AUFGETEILT: Kategorie, Regel und Orte (bei FEST mit Promille, Summe 1000) */
  kategorie: z.enum(AUFTEILBARE_KATEGORIEN, { error: "Bitte eine Kategorie wählen, die sich aufteilen lässt." }).nullish(),
  regel: z.enum(AUFTEIL_REGELN, { error: "Bitte die Regel wählen." }).nullish(),
  teile: z.array(z.object({ wohnungId: optText(50), wohnobjektId: optText(50), promille: z.number().int().min(0).max(1000).nullish() })).max(20, "Höchstens 20 Orte.").nullish(),
});

/**
 * Zuordnung von Hand hinterlegen (z. B. die IBAN eines Mieters vor dem ersten Import): Mietverhältnis bzw. Darlehen mit
 * IBAN; Hausgeld bzw. Grundsteuer mit Einheit, Vertragsnummer bzw. Kassenzeichen und optional IBAN.
 */
export async function legeKontoZuordnungAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const e = pruefe(zuordnungHinterlegenSchema, eingabe);
  let iban: string | null = null;
  if (e.iban) {
    const r = leseIban(e.iban);
    if (!r.ok) throw new EingabeFehler({ iban: r.meldung });
    iban = r.iban;
  }
  const schluessel = e.schluessel ? schluesselNormal(e.schluessel) || null : null;
  if (e.art === "AUFGETEILT") return legeAufteilungAn(akteur, e, iban, schluessel);
  let ort: { wohnobjektId: string | null; wohnungId: string | null };
  let ziel: { mietverhaeltnisId: string | null; darlehenId: string | null; gueltigBis: Date | null } = { mietverhaeltnisId: null, darlehenId: null, gueltigBis: null };
  if (e.art === "MIETVERHAELTNIS") {
    if (!e.mietverhaeltnisId) throw new EingabeFehler({ mietverhaeltnisId: "Bitte das Mietverhältnis wählen." });
    if (!iban) throw new EingabeFehler({ iban: "Bitte die IBAN angeben." });
    const mv = await db.mietverhaeltnis.findUnique({ where: { id: e.mietverhaeltnisId }, select: { wohnungId: true, ende: true } });
    if (!mv) throw new NichtGefundenFehler("Dieses Mietverhältnis gibt es nicht.");
    await verlangeOrt(akteur, { mietverhaeltnisId: e.mietverhaeltnisId }, "aendern", "Dieses Mietverhältnis gibt es nicht.");
    ort = { wohnobjektId: null, wohnungId: mv.wohnungId };
    ziel = { mietverhaeltnisId: e.mietverhaeltnisId, darlehenId: null, gueltigBis: mv.ende };
  } else if (e.art === "DARLEHEN") {
    if (!e.darlehenId) throw new EingabeFehler({ darlehenId: "Bitte das Darlehen wählen." });
    if (!iban) throw new EingabeFehler({ iban: "Bitte die IBAN angeben." });
    const d = await db.darlehen.findUnique({ where: { id: e.darlehenId }, select: { wohnobjektId: true, wohnungId: true } });
    if (!d) throw new NichtGefundenFehler("Dieses Darlehen gibt es nicht.");
    await verlangeOrt(akteur, d, "aendern", "Dieses Darlehen gibt es nicht.");
    ort = d.wohnungId ? { wohnobjektId: null, wohnungId: d.wohnungId } : { wohnobjektId: d.wohnobjektId, wohnungId: null };
    ziel = { mietverhaeltnisId: null, darlehenId: e.darlehenId, gueltigBis: null };
  } else {
    if (!e.wohnungId) throw new EingabeFehler({ wohnungId: "Bitte die Einheit wählen." });
    if (!schluessel) throw new EingabeFehler({ schluessel: e.art === "HAUSGELD" ? "Bitte die Vertragsnummer angeben." : "Bitte das Kassenzeichen angeben." });
    const w = await db.wohnung.findUnique({ where: { id: e.wohnungId }, select: { id: true } });
    if (!w) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
    await verlangeOrt(akteur, { wohnungId: e.wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
    ort = { wohnobjektId: null, wohnungId: e.wohnungId };
  }
  const s = await ladeSicht(akteur);
  const neu = await db.$transaction(async (tx) => {
    const daten = {
      art: e.art,
      ibanHash: iban ? ibanHash(iban) : null,
      ibanMaske: iban ? maskiereIban(iban) : null,
      schluessel,
      ...ort,
      ...ziel,
      betragCent: e.art === "HAUSGELD" ? e.betrag : null,
    };
    // Vertragsnummer bzw. Kassenzeichen gehört zu genau einer Einheit: vorhandene Zuordnung umhängen (wie beim Merken)
    const vorhanden =
      e.art === "HAUSGELD" || e.art === "GRUNDSTEUER"
        ? await tx.kontoZuordnung.findFirst({ where: undBereich({ art: e.art, schluessel }, objektOderWohnungBedingung(s, "aendern")), select: { id: true, ibanHash: true, ibanMaske: true, betragCent: true } })
        : null;
    const z = vorhanden
      ? await tx.kontoZuordnung.update({
          where: { id: vorhanden.id },
          data: { ...daten, ...(iban ? {} : { ibanHash: vorhanden.ibanHash, ibanMaske: vorhanden.ibanMaske }), betragCent: daten.betragCent ?? vorhanden.betragCent },
          select: ZUORDNUNG_FELDER,
        })
      : await tx.kontoZuordnung.create({ data: { ...daten, erstelltVon: akteur.nutzer.id }, select: ZUORDNUNG_FELDER });
    await merkeNeubewertungVorInTx(tx, akteur);
    await auditEintrag(tx, akteur, vorhanden ? "aendern" : "anlegen", "KontoZuordnung", z.id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), ...(z.ibanMaske ? { iban: z.ibanMaske } : {}) });
    return z;
  });
  await bewerteOffeneNeu(akteur);
  return neu;
}

/** Aufteilung ohne Umsatz hinterlegen (Paket „abgleich“); ersetzt eine mit demselben Gegenkonto und Schlüssel. */
async function legeAufteilungAn(akteur: Akteur, e: z.output<typeof zuordnungHinterlegenSchema>, iban: string | null, schluessel: string | null) {
  if (!iban && !schluessel) throw new EingabeFehler({ schluessel: "Bitte das Kassenzeichen (oder die IBAN der Gegenseite) angeben." });
  if (schluessel !== null && schluessel.length < 4) throw new EingabeFehler({ schluessel: "Der Schlüssel braucht mindestens vier Buchstaben oder Ziffern." });
  const kategorie = e.kategorie ?? "GRUNDSTEUER";
  const teile = (e.teile ?? []).filter((t) => t.wohnungId || t.wohnobjektId);
  if (teile.length < 2) throw new EingabeFehler({ teile: "Bitte mindestens zwei Orte wählen." });
  if (teile.some((t) => t.wohnungId && t.wohnobjektId)) throw new EingabeFehler({ teile: "Bitte je Teil genau einen Ort angeben: Einheit oder Wohnobjekt." });
  if (new Set(teile.map((t) => t.wohnungId ?? t.wohnobjektId)).size !== teile.length) throw new EingabeFehler({ teile: "Jeder Ort darf nur einmal vorkommen." });
  for (const t of teile) await verlangeOrt(akteur, { wohnungId: t.wohnungId, wohnobjektId: t.wohnobjektId }, "aendern", "Diesen Ort gibt es nicht.");
  const nurEinheiten = teile.every((t) => !!t.wohnungId);
  const regel = e.regel ?? (kategorie === "GRUNDSTEUER" && nurEinheiten ? "GRUNDSTEUER" : "GLEICH");
  if (regel === "GRUNDSTEUER" && kategorie !== "GRUNDSTEUER") throw new EingabeFehler({ regel: "„Nach erfasster Jahres-Grundsteuer“ gibt es nur für die Kategorie Grundsteuer." });
  if ((regel === "GRUNDSTEUER" || regel === "WOHNFLAECHE") && !nurEinheiten) throw new EingabeFehler({ regel: "Nach Grundsteuer bzw. Wohnfläche lässt sich nur auf Einheiten aufteilen." });
  if (regel === "FEST" && teile.reduce((s, t) => s + (t.promille ?? 0), 0) !== 1000) throw new EingabeFehler({ teile: "Die festen Anteile müssen zusammen 1000 Promille ergeben." });
  const s = await ladeSicht(akteur);
  const id = await db.$transaction(async (tx) => {
    const hash = iban ? ibanHash(iban) : null;
    const daten = { art: "AUFGETEILT" as const, ibanHash: hash, ibanMaske: iban ? maskiereIban(iban) : null, schluessel, wohnungId: teile[0].wohnungId ?? null, wohnobjektId: teile[0].wohnungId ? null : teile[0].wohnobjektId, kategorie, regel };
    const vorhanden = await tx.kontoZuordnung.findFirst({ where: undBereich({ art: "AUFGETEILT" as const, ibanHash: hash, schluessel }, objektOderWohnungBedingung(s, "aendern")), select: { id: true } });
    if (vorhanden) {
      // Recht an allen bisherigen Teilen (wie beim Löschen)
      for (const t of await tx.kontoZuordnungTeil.findMany({ where: { zuordnungId: vorhanden.id }, select: { wohnobjektId: true, wohnungId: true } })) await verlangeOrt(akteur, t, "aendern", ZUORDNUNG_UNBEKANNT);
      await tx.kontoZuordnungTeil.deleteMany({ where: { zuordnungId: vorhanden.id } });
    }
    const z = vorhanden
      ? await tx.kontoZuordnung.update({ where: { id: vorhanden.id }, data: daten, select: { id: true } })
      : await tx.kontoZuordnung.create({ data: { ...daten, erstelltVon: akteur.nutzer.id }, select: { id: true } });
    await tx.kontoZuordnungTeil.createMany({
      data: teile.map((t, i) => ({ zuordnungId: z.id, reihenfolge: i, wohnungId: t.wohnungId ?? null, wohnobjektId: t.wohnungId ? null : t.wohnobjektId, promille: regel === "FEST" ? (t.promille ?? 0) : null })),
    });
    await merkeNeubewertungVorInTx(tx, akteur);
    await auditEintrag(tx, akteur, vorhanden ? "aendern" : "anlegen", "KontoZuordnung", z.id, {
      art: "AUFGETEILT",
      regel,
      kategorie,
      teile: teile.map((t) => (t.wohnungId ? `wohnung:${t.wohnungId}` : `wohnobjekt:${t.wohnobjektId}`)),
      ...(iban ? { iban: maskiereIban(iban) } : {}),
    });
    return z.id;
  });
  await bewerteOffeneNeu(akteur);
  return db.kontoZuordnung.findUniqueOrThrow({ where: { id }, select: ZUORDNUNG_FELDER });
}

export const regelSchema = z.object({
  art: z.enum(["IBAN", "STICHWORT"], { error: "Bitte IBAN oder Stichwort wählen." }),
  wert: optText(60),
});

/** Regel „nicht buchen“ von Hand: IBAN (gespeichert als Schlüssel) oder Stichwort im Verwendungszweck. */
export async function legeKontoRegelAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const e = pruefe(regelSchema, eingabe);
  const wert = e.wert?.trim() ?? "";
  let daten: { art: "IBAN" | "STICHWORT"; wertHash: string | null; stichwort: string | null; anzeige: string };
  if (e.art === "IBAN") {
    const r = leseIban(wert);
    if (!r.ok) throw new EingabeFehler({ wert: r.meldung });
    daten = { art: "IBAN", wertHash: ibanHash(r.iban), stichwort: null, anzeige: `IBAN ${maskiereIban(r.iban)}` };
  } else {
    if (wert.replace(/[^\p{L}\p{N}]/gu, "").length < 3) throw new EingabeFehler({ wert: "Das Stichwort braucht mindestens drei Buchstaben oder Ziffern." });
    daten = { art: "STICHWORT", wertHash: null, stichwort: wert, anzeige: `Stichwort „${wert}“` };
  }
  return db.$transaction(async (tx) => {
    const r = await tx.kontoRegel.create({ data: { nutzerId: akteur.nutzer.id, ...daten }, select: { id: true, art: true, anzeige: true, erstelltAm: true } });
    await auditEintrag(tx, akteur, "anlegen", "KontoRegel", r.id, { art: r.art });
    return r;
  });
}

/** Regeln „nicht buchen“ der Person. */
export async function listeKontoRegeln(akteur: Akteur) {
  verlangeLesen(akteur);
  return db.kontoRegel.findMany({ where: { nutzerId: akteur.nutzer.id }, select: { id: true, art: true, anzeige: true, erstelltAm: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });
}

export async function loescheKontoRegel(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  return db.$transaction(async (tx) => {
    const r = await tx.kontoRegel.findFirst({ where: { id, nutzerId: akteur.nutzer.id }, select: { id: true, art: true } });
    if (!r) throw new NichtGefundenFehler(REGEL_UNBEKANNT);
    await tx.kontoRegel.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "KontoRegel", id, { art: r.art });
    return { id };
  });
}
