// Gemerkte Zuordnungen und Regeln des Kontoabgleichs (Paket „konto“) ansehen, von Hand hinterlegen und löschen.
// Zuordnungen hängen am fachlichen Ort (Einheit bzw. Wohnobjekt) und sind sichtbar wie Buchungen dort; Regeln
// „nicht buchen“ gehören der Person. IBANs erscheinen nur maskiert (Ländercode und letzte vier Stellen), nie als
// Hash oder Klartext.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { leseIban } from "@/lib/iban";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { zieleFuer } from "@/server/kontoabgleich/anzeige";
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

/** Gemerkte Zuordnungen im Bereich (lesen), nach Art und Datum; Aufteilungen nur, wenn alle Teile lesbar sind. */
export async function listeKontoZuordnungen(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const bedingung = objektOderWohnungBedingung(await ladeSicht(akteur));
  const where: Prisma.KontoZuordnungWhereInput = bedingung ? { AND: [bedingung, { OR: [{ art: { not: "AUFGETEILT" } }, { teile: { every: bedingung } }] }] } : {};
  await zaehleFuerBlatt(blatt, () => db.kontoZuordnung.count({ where }));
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
    const eigene = teile.flatMap((t, j) => (t.zuordnungId === z.id ? [{ id: t.id, promille: t.promille, ort: teilAnzeige[j].ziele.wohnung ?? teilAnzeige[j].ziele.wohnobjekt ?? null }] : []));
    return { ...z, ziel: a.mietverhaeltnis ?? a.darlehen ?? a.wohnung ?? null, teile: eigene };
  });
}

export async function loescheKontoZuordnung(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  return db.$transaction(async (tx) => {
    const z = await tx.kontoZuordnung.findUnique({ where: { id }, select: { id: true, art: true, wohnobjektId: true, wohnungId: true } });
    if (!z) throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
    await verlangeOrt(akteur, z, "aendern", ZUORDNUNG_UNBEKANNT);
    // Paket „aufteilen“: eine Aufteilung nur mit Recht an allen Teilen
    for (const t of await tx.kontoZuordnungTeil.findMany({ where: { zuordnungId: id }, select: { wohnobjektId: true, wohnungId: true } })) {
      await verlangeOrt(akteur, t, "aendern", ZUORDNUNG_UNBEKANNT);
    }
    await tx.kontoZuordnung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "KontoZuordnung", id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }) });
    return { id };
  });
}

export const zuordnungHinterlegenSchema = z.object({
  art: z.enum(["MIETVERHAELTNIS", "DARLEHEN", "HAUSGELD", "GRUNDSTEUER"], { error: "Bitte die Art wählen." }),
  iban: optText(50),
  schluessel: optText(50),
  mietverhaeltnisId: optText(50),
  darlehenId: optText(50),
  wohnungId: optText(50),
  /** Hausgeld: bisheriger Betrag (Hausgeld + Rücklage) – dann bucht schon der erste Import sicher */
  betrag: euroOpt(),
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
  return db.$transaction(async (tx) => {
    const z = await tx.kontoZuordnung.create({
      data: {
        art: e.art,
        ibanHash: iban ? ibanHash(iban) : null,
        ibanMaske: iban ? maskiereIban(iban) : null,
        schluessel,
        ...ort,
        ...ziel,
        betragCent: e.art === "HAUSGELD" ? e.betrag : null,
        erstelltVon: akteur.nutzer.id,
      },
      select: ZUORDNUNG_FELDER,
    });
    await auditEintrag(tx, akteur, "anlegen", "KontoZuordnung", z.id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), ...(z.ibanMaske ? { iban: z.ibanMaske } : {}) });
    return z;
  });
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
