// Darlehen am Wohnobjekt oder an einer Wohnung (genau ein Ort, nach dem Anlegen fest). Lesen ab VIEWER,
// Anlegen und Ändern ab EDITOR, Löschen als Unterangabe (ab EDITOR über die Web-Sitzung, nie über Keys).

import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { bewerteOffeneNeu, merkeNeubewertungVorInTx } from "@/server/kontoabgleich/neu-bewerten";
import { darlehenSchema } from "./finanz-schemata";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, type FinanzOrt, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Dieses Darlehen gibt es nicht.";

const MIT_ORT = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;

/** Darlehen, optional nur eines Orts (genau dieser Ort, ohne die Wohnungen eines Wohnobjekts); nach Bank. */
export async function listeDarlehen(akteur: Akteur, filter: { ort?: FinanzOrt } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  if (filter.ort) {
    await verlangeFinanzOrt(akteur, filter.ort, "lesen");
  }
  // Ohne Ort nur Bestand (Paket „kaufrechner“).
  const where = undBereich(filter.ort ? finanzOrtFelder(filter.ort) : BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.darlehen.count({ where }));
  return db.darlehen.findMany({
    where,
    include: MIT_ORT,
    orderBy: [{ bank: "asc" }, { erstelltAm: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

export async function holeDarlehen(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const d = await db.darlehen.findUnique({ where: { id }, include: MIT_ORT });
  if (!d) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, d, "lesen", UNBEKANNT);
  return d;
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeDarlehenAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(darlehenSchema, eingabe);
  await verlangeFinanzOrt(akteur, ort, "aendern");
  const neu = await db.$transaction(async (tx) => {
    await pruefeFinanzOrt(tx, ort);
    const d = await tx.darlehen.create({ data: { ...daten, ...finanzOrtFelder(ort) } });
    await auditEintrag(tx, akteur, "anlegen", "Darlehen", d.id, { ...finanzOrtFelder(ort), bank: d.bank, betragCent: d.betragCent });
    if (d.darlehensnummer) await merkeNeubewertungVorInTx(tx, akteur);
    return d;
  });
  if (neu.darlehensnummer) await bewerteOffeneNeu(akteur);
  return neu;
}

/**
 * Ersetzt alle Felder außer dem Ort (Ortsangaben in der Eingabe werden nicht beachtet). Paket „abgleich“: Ändert sich die
 * Darlehensnummer, werden die offenen Umsätze im Kontoabgleich neu bewertet (bucht nichts).
 */
export async function aendereDarlehen(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(darlehenSchema, eingabe);
  let nummerNeu = false;
  const d = await db.$transaction(async (tx) => {
    const alt = await tx.darlehen.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, darlehensnummer: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    const { count } = await tx.darlehen.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.darlehen.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Darlehen", id, { felder: Object.keys(daten) });
    const neu = await tx.darlehen.findUniqueOrThrow({ where: { id } });
    nummerNeu = neu.darlehensnummer !== alt.darlehensnummer;
    if (nummerNeu) await merkeNeubewertungVorInTx(tx, akteur);
    return neu;
  });
  if (nummerNeu) await bewerteOffeneNeu(akteur);
  return d;
}

export async function loescheDarlehen(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const d = await tx.darlehen.findUnique({ where: { id } });
    if (!d) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, d, "aendern", UNBEKANNT);
    await tx.darlehen.delete({ where: { id } });
    const ort = finanzOrtVon(d);
    await auditEintrag(tx, akteur, "loeschen", "Darlehen", id, { ...finanzOrtFelder(ort), bank: d.bank });
    return ort;
  });
}
