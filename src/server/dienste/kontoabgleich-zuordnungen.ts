// Gemerkte Zuordnungen und Regeln des Kontoabgleichs (Paket „konto“) ansehen, von Hand hinterlegen und löschen.
// Zuordnungen hängen am fachlichen Ort (Einheit bzw. Wohnobjekt) und sind sichtbar wie Buchungen dort; Regeln
// „nicht buchen“ gehören der Person. IBANs erscheinen nur maskiert (Ländercode und letzte vier Stellen), nie als
// Hash oder Klartext.

import { z } from "zod";
import { leseIban } from "@/lib/iban";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ibanHash, maskiereIban } from "@/server/kontoabgleich/schluessel";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefe } from "./gemeinsam";
import { optText } from "./schemata";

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
  erstelltAm: true,
} as const;

/** Gemerkte Zuordnungen im Bereich (lesen), nach Art und Datum. */
export async function listeKontoZuordnungen(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = undBereich({}, objektOderWohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.kontoZuordnung.count({ where }));
  return db.kontoZuordnung.findMany({ where, select: ZUORDNUNG_FELDER, orderBy: [{ art: "asc" }, { erstelltAm: "asc" }, { id: "asc" }], ...blattAbfrage(blatt) });
}

export async function loescheKontoZuordnung(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  return db.$transaction(async (tx) => {
    const z = await tx.kontoZuordnung.findUnique({ where: { id }, select: { id: true, art: true, wohnobjektId: true, wohnungId: true } });
    if (!z) throw new NichtGefundenFehler(ZUORDNUNG_UNBEKANNT);
    await verlangeOrt(akteur, z, "aendern", ZUORDNUNG_UNBEKANNT);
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
        erstelltVon: akteur.nutzer.id,
      },
      select: ZUORDNUNG_FELDER,
    });
    await auditEintrag(tx, akteur, "anlegen", "KontoZuordnung", z.id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), ...(z.ibanMaske ? { iban: z.ibanMaske } : {}) });
    return z;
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
