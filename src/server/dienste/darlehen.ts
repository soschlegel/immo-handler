// Darlehen am Wohnobjekt oder an einer Wohnung (genau ein Ort, nach dem Anlegen fest). Lesen ab VIEWER,
// Anlegen und Ändern ab EDITOR, Löschen als Unterangabe (ab EDITOR über die Web-Sitzung, nie über Keys).

import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { darlehenSchema } from "./finanz-schemata";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Dieses Darlehen gibt es nicht.";

const MIT_ORT = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;

/** Darlehen, optional nur eines Orts (genau dieser Ort, ohne die Wohnungen eines Wohnobjekts); nach Bank. */
export async function listeDarlehen(akteur: Akteur, filter: { ort?: FinanzOrt } = {}) {
  verlangeLesen(akteur);
  if (filter.ort) await pruefeFinanzOrt(db, filter.ort);
  return db.darlehen.findMany({
    where: filter.ort ? finanzOrtFelder(filter.ort) : {},
    include: MIT_ORT,
    orderBy: [{ bank: "asc" }, { erstelltAm: "asc" }],
  });
}

export async function holeDarlehen(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const d = await db.darlehen.findUnique({ where: { id }, include: MIT_ORT });
  if (!d) throw new NichtGefundenFehler(UNBEKANNT);
  return d;
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeDarlehenAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = pruefe(darlehenSchema, eingabe);
  return db.$transaction(async (tx) => {
    await pruefeFinanzOrt(tx, ort);
    const d = await tx.darlehen.create({ data: { ...daten, ...finanzOrtFelder(ort) } });
    await auditEintrag(tx, akteur, "anlegen", "Darlehen", d.id, { ...finanzOrtFelder(ort), bank: d.bank, betragCent: d.betragCent });
    return d;
  });
}

/** Ersetzt alle Felder außer dem Ort (Ortsangaben in der Eingabe werden nicht beachtet). */
export async function aendereDarlehen(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(darlehenSchema, eingabe);
  return db.$transaction(async (tx) => {
    const { count } = await tx.darlehen.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.darlehen.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Darlehen", id, { felder: Object.keys(daten) });
    return tx.darlehen.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheDarlehen(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const d = await tx.darlehen.findUnique({ where: { id } });
    if (!d) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.darlehen.delete({ where: { id } });
    const ort = finanzOrtVon(d);
    await auditEintrag(tx, akteur, "loeschen", "Darlehen", id, { ...finanzOrtFelder(ort), bank: d.bank });
    return ort;
  });
}
