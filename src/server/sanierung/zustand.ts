// Zustand je Bauteil speichern und Objektdaten für die Schätzung (Paket „kauf3“). Ohne Rechteprüfung – nur aus
// geprüften Diensten aufrufen (Zustand und Sanierung, Besichtigung, Übernahme eines Vorschlags).

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ZUSTAENDE } from "@/lib/sanierung/schaetzung";
import { KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefeAktualisiert } from "@/server/dienste/gemeinsam";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const UNBEKANNT = "Diese Angabe gibt es nicht.";

const jahr = z.number({ error: "Bitte ein Jahr angeben." }).int().min(1800, "Bitte ein Jahr ab 1800 angeben.").max(2200, "Bitte ein gültiges Jahr angeben.").nullable();

export const zustandEingabeSchema = z
  .object({
    zustand: z.enum(ZUSTAENDE, { error: `Bitte einen Zustand angeben: ${ZUSTAENDE.join(", ")}.` }),
    erneuertJahr: jahr,
    mengeHundertstel: z.number({ error: "Bitte eine Menge angeben." }).int().min(1, "Die Menge muss größer als 0 sein.").max(100_000_000).nullable(),
    eigenerBetragCent: z.number({ error: "Bitte einen Betrag in Cent angeben." }).int().min(0).max(10_000_000_000).nullable(),
    gemeinschaft: z.boolean().nullable(),
    notiz: z.string().trim().max(2000, "Höchstens 2000 Zeichen.").nullable().transform((s) => s || null),
  })
  .partial()
  .strict();

/** Objektdaten für Schätzung und Pflichten (ohne Rechteprüfung, nur aus geprüften Diensten). */
const RAHMEN_AUSWAHL = {
  id: true,
  name: true,
  status: true,
  baujahr: true,
  weg: true,
  wohnungen: { select: { art: true, wohnflaecheQm: true } },
} as const;

export async function ladeSanierungsRahmen(c: Tx | typeof db, wohnobjektId: string) {
  const o = await c.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: RAHMEN_AUSWAHL });
  if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  return rahmenAus(o);
}

/** Rahmen mehrerer Objekte in einer Abfrage (Listen); fehlende Objekte fehlen in der Map. */
export async function ladeSanierungsRahmenFuer(c: Tx | typeof db, wohnobjektIds: readonly string[]) {
  const objekte = await c.wohnobjekt.findMany({ where: { id: { in: [...wohnobjektIds] } }, select: RAHMEN_AUSWAHL });
  return new Map(objekte.map((o) => [o.id, rahmenAus(o)]));
}

type RahmenZeile = Prisma.WohnobjektGetPayload<{ select: typeof RAHMEN_AUSWAHL }>;

function rahmenAus(o: RahmenZeile) {
  const flaechen = o.wohnungen.map((w) => (w.wohnflaecheQm === null ? null : Math.round(w.wohnflaecheQm.toNumber() * 100)));
  const wohnflaeche = flaechen.some((f) => f !== null) ? flaechen.reduce<number>((a, f) => a + (f ?? 0), 0) : null;
  const haus = !o.weg && o.wohnungen.some((w) => w.art === "HAUS");
  return { objekt: { id: o.id, name: o.name, status: o.status, baujahr: o.baujahr, weg: o.weg }, wohnflaecheHundertstel: wohnflaeche, haus };
}

function ohneZustand(d: z.output<typeof zustandEingabeSchema>) {
  const { zustand: _z, ...rest } = d;
  void _z;
  return rest;
}

/** Speichert die Angaben eines Bauteils in der Transaktion des Aufrufers (auch für Besichtigung und Vorschläge). */
export async function setzeZustandInTx(
  tx: Tx,
  akteur: Akteur,
  wohnobjektId: string,
  bauteil: string,
  baseVersion: number,
  d: z.output<typeof zustandEingabeSchema>,
  herkunft?: Record<string, string>,
) {
  if (baseVersion === 0) {
    const vorhanden = await tx.bauteilZustand.findUnique({ where: { wohnobjektId_bauteil: { wohnobjektId, bauteil } }, select: { id: true } });
    if (vorhanden) throw new KonfliktFehler();
    // Gleichzeitig angelegt (die Zeile fehlte beim Lesen noch): Eindeutigkeit verletzt → Konflikt statt 500.
    const z = await tx.bauteilZustand
      .create({ data: { wohnobjektId, bauteil, zustand: d.zustand ?? "UNBEKANNT", ...ohneZustand(d) } })
      .catch((fehler: unknown) => {
        throw istDoppelt(fehler) ? new KonfliktFehler() : fehler;
      });
    await auditEintrag(tx, akteur, "anlegen", "BauteilZustand", z.id, { wohnobjektId, bauteil, zustand: z.zustand, ...herkunft });
    return z;
  }
  const alt = await tx.bauteilZustand.findUnique({ where: { wohnobjektId_bauteil: { wohnobjektId, bauteil } }, select: { id: true } });
  if (!alt) throw new KonfliktFehler();
  const { count } = await tx.bauteilZustand.updateMany({ where: { id: alt.id, version: baseVersion }, data: { ...d, version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.bauteilZustand.findUnique({ where: { id: alt.id } }), UNBEKANNT);
  const z = await tx.bauteilZustand.findUniqueOrThrow({ where: { id: alt.id } });
  await auditEintrag(tx, akteur, "aendern", "BauteilZustand", z.id, { wohnobjektId, bauteil, felder: Object.keys(d).join(","), ...herkunft });
  return z;
}

