// Mietzeit versendeter Nebenkostenabrechnungen (Paket „kaution2“; Regeln 7 bis 9 in src/lib/buchung-sperre.ts): Mietzeit beim
// Versand merken, Rückfrage beim Ändern der Mietzeit und Hinweise bei abweichenden Vorauszahlungen.

import { bindendeAbrechnungBedingung, bindendeMietzeit, istVorauszahlung, mietzeitRueckfrage, nachgetrageneVorauszahlungMeldung, vorauszahlungsAbrechnungBedingung, vorauszahlungsAbweichung, type Laufzeit, type VersandLage } from "@/lib/buchung-sperre";
import { schnitt } from "@/lib/nebenkosten/zeit";
import { RegelFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { SPERR_AUSWAHL } from "./buchung-sperre";

type Client = Tx | typeof db;

const MIETZEIT_AUSWAHL = { jahr: true, status: true, zeitraumVon: true, zeitraumBis: true, versandMietzeitVon: true, versandMietzeitBis: true, vorauszahlungGrundlage: true } as const;

/** Regel 7: Mietzeit im Zeitraum, wie sie jetzt (beim Versenden) gilt; leer ohne Mietverhältnis oder gemeinsamen Tag. */
export async function mietzeitBeimVersand(tx: Tx, a: { art: string; mietverhaeltnisId: string | null; zeitraumVon: Date; zeitraumBis: Date }) {
  const mv = a.art === "NEBENKOSTEN" && a.mietverhaeltnisId ? await tx.mietverhaeltnis.findUnique({ where: { id: a.mietverhaeltnisId }, select: { beginn: true, ende: true } }) : null;
  const z = mv ? schnitt({ von: a.zeitraumVon, bis: a.zeitraumBis }, mv) : null;
  return { versandMietzeitVon: z?.von ?? null, versandMietzeitBis: z?.bis ?? null };
}

/** Versendete und erledigte Abrechnungen eines Mietverhältnisses für die Rückfrage im Formular (Regel 8). */
export async function abrechnungenZurMietzeit(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  return db.abrechnung.findMany({ where: { ...bindendeAbrechnungBedingung(), mietverhaeltnisId }, select: MIETZEIT_AUSWAHL, orderBy: [{ jahr: "asc" }, { id: "asc" }] });
}

/**
 * Regel 8 beim Ändern und Beenden, vor dem Schreiben: sperrt erst die Abrechnungen des Mietverhältnisses (ein gleichzeitiges
 * „versenden“ wartet), prüft dann. 422 ohne Bestätigung; liefert die Angaben fürs AuditLog.
 */
export async function verlangeMietzeitBestaetigung(tx: Tx, mietverhaeltnisId: string, alt: Laufzeit, neu: Laufzeit, bestaetigt: boolean | undefined): Promise<{ mietzeitBestaetigt?: true }> {
  if (alt.beginn.getTime() === neu.beginn.getTime() && alt.ende?.getTime() === neu.ende?.getTime()) return {};
  await tx.$queryRaw`SELECT id FROM "Abrechnung" WHERE "mietverhaeltnisId" = ${mietverhaeltnisId} ORDER BY id FOR UPDATE`;
  const feste = await tx.abrechnung.findMany({ where: { ...bindendeAbrechnungBedingung(), mietverhaeltnisId }, select: MIETZEIT_AUSWAHL, orderBy: [{ jahr: "asc" }, { id: "asc" }] });
  const frage = mietzeitRueckfrage(feste, alt, neu);
  if (!frage) return {};
  if (bestaetigt !== true) throw new RegelFehler(`Bitte ausdrücklich bestätigen: ${frage}`, "mietzeitBestaetigt");
  return { mietzeitBestaetigt: true };
}

/** Summe der gezahlten Vorauszahlungen in der Mietzeit nach Regel 7. */
export async function gezahlteVorauszahlungen(client: Client, a: VersandLage & { mietverhaeltnisId: string }, mv: Laufzeit): Promise<number> {
  const z = bindendeMietzeit(a, mv);
  if (!z) return 0;
  const r = await client.buchung.aggregate({
    where: { mietverhaeltnisId: a.mietverhaeltnisId, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", datum: { gte: z.von, lte: z.bis } },
    _sum: { betragCent: true },
  });
  return r._sum.betragCent ?? 0;
}

/**
 * Regel 9 nach dem Buchen oder Zuordnen: Hinweise zu versendeten Abrechnungen, in deren Mietzeit eine der Buchungen als
 * Vorauszahlung fällt und deren Betrag davon abweicht (je Abrechnung einer, höchstens drei). Nur Buchungen im Bereich.
 */
export async function vorauszahlungsHinweise(akteur: Akteur, buchungIds: readonly string[]): Promise<string[]> {
  verlangeLesen(akteur);
  if (buchungIds.length === 0) return [];
  const buchungen = (
    await db.buchung.findMany({ where: undBereich({ id: { in: [...buchungIds] } }, objektOderWohnungBedingung(await ladeSicht(akteur))), select: SPERR_AUSWAHL })
  ).filter(istVorauszahlung);
  if (buchungen.length === 0) return [];
  const abrechnungen = await db.abrechnung.findMany({
    where: vorauszahlungsAbrechnungBedingung([...new Set(buchungen.map((b) => b.mietverhaeltnisId!))]),
    select: { ...MIETZEIT_AUSWAHL, art: true, mietverhaeltnisId: true, vorauszahlungenCent: true, mietverhaeltnis: { select: { beginn: true, ende: true } } },
    orderBy: [{ jahr: "asc" }, { id: "asc" }],
  });
  const aus: string[] = [];
  for (const a of abrechnungen) {
    const mv = a.mietverhaeltnis!;
    const z = bindendeMietzeit(a, mv);
    if (!z || !buchungen.some((b) => b.mietverhaeltnisId === a.mietverhaeltnisId && b.datum.getTime() >= z.von.getTime() && b.datum.getTime() <= z.bis.getTime())) continue;
    const w = vorauszahlungsAbweichung(a, await gezahlteVorauszahlungen(db, { ...a, mietverhaeltnisId: a.mietverhaeltnisId! }, mv));
    if (w) aus.push(nachgetrageneVorauszahlungMeldung(a, w));
  }
  return aus.slice(0, 3);
}
