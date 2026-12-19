// Vermieter-Angaben für erzeugte Mietverträge (Paket „Mietvertrag erstellen“): ein Datensatz für die Instanz,
// optional je Wohnobjekt ein abweichender. Lesen des Zustands ab VIEWER, alles andere nur ADMIN über die
// Web-Sitzung. Die IBAN geht nie ins AuditLog.

import { z } from "zod";
import { leseIban } from "@/lib/iban";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { optEmail, optText, pflichtText } from "./schemata";

const UNBEKANNT = "Diese Vermieter-Angaben gibt es nicht.";

const ibanOpt = () =>
  optText(50).transform((s, ctx) => {
    if (s === null) return null;
    const g = leseIban(s);
    if (!g.ok) {
      ctx.addIssue({ code: "custom", message: g.meldung });
      return z.NEVER;
    }
    return g.iban;
  });

export const vermieterSchema = z.object({
  name: pflichtText("Bitte Name oder Firma angeben."),
  anschrift: pflichtText("Bitte die Anschrift angeben.", 500),
  vertretenDurch: optText(200),
  email: optEmail(),
  telefon: optText(50),
  iban: ibanOpt(),
  kontoinhaber: optText(200),
  bank: optText(200),
});

export interface VermieterangabenAnsicht {
  id: string;
  version: number;
  wohnobjektId: string | null;
  wohnobjekt: { id: string; name: string } | null;
  name: string;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
  iban: string | null;
  kontoinhaber: string | null;
  bank: string | null;
  geaendertAm: Date;
}

const AUSWAHL = {
  id: true,
  version: true,
  wohnobjektId: true,
  wohnobjekt: { select: { id: true, name: true } },
  name: true,
  anschrift: true,
  vertretenDurch: true,
  email: true,
  telefon: true,
  iban: true,
  kontoinhaber: true,
  bank: true,
  geaendertAm: true,
} as const;

/** Was ins AuditLog darf: ohne Bankverbindung, nur ob sie hinterlegt ist. */
function auditDetails(v: z.output<typeof vermieterSchema>, wohnobjektId: string | null) {
  return { name: v.name, wohnobjektId, bankverbindung: v.iban ? "hinterlegt" : "keine" };
}

/** Ob Angaben vorhanden sind (für alle, die lesen dürfen; ohne Inhalte). */
export async function vermieterZustand(akteur: Akteur): Promise<{ standard: boolean; abweichend: number }> {
  verlangeLesen(akteur);
  const [standard, abweichend] = await Promise.all([
    db.vermieterangaben.count({ where: { wohnobjektId: null } }),
    db.vermieterangaben.count({ where: { wohnobjektId: { not: null } } }),
  ]);
  return { standard: standard > 0, abweichend };
}

/** Alle Datensätze mit Bankverbindung (nur ADMIN): zuerst die Angaben für alle Wohnobjekte. */
export async function listeVermieterangaben(akteur: Akteur): Promise<VermieterangabenAnsicht[]> {
  verlangeVerwalten(akteur);
  return db.vermieterangaben.findMany({
    select: AUSWAHL,
    orderBy: [{ wohnobjektId: { sort: "asc", nulls: "first" } }, { wohnobjekt: { name: "asc" } }],
  });
}

/** Sperrt das Anlegen der Angaben ohne Wohnobjekt (davon gibt es höchstens einen Datensatz). */
async function sperreStandard(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('vermieterangaben:standard'))`;
}

/**
 * Legt Angaben an: ohne `wohnobjektId` für alle Wohnobjekte, sonst abweichend für dieses Wohnobjekt
 * (`abweichend: "ja"` verlangt ein Wohnobjekt).
 */
export async function legeVermieterangabenAn(akteur: Akteur, eingabe: unknown): Promise<VermieterangabenAnsicht> {
  verlangeVerwalten(akteur);
  const roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const daten = pruefe(vermieterSchema, roh);
  const wohnobjektId = typeof roh.wohnobjektId === "string" && roh.wohnobjektId.trim() ? roh.wohnobjektId.trim() : null;
  if (roh.abweichend === "ja" && !wohnobjektId) throw new EingabeFehler({ wohnobjektId: "Bitte ein Wohnobjekt wählen." });
  try {
    return await db.$transaction(async (tx) => {
      if (wohnobjektId) {
        if (!(await tx.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } }))) {
          throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
        }
      } else {
        await sperreStandard(tx);
        if ((await tx.vermieterangaben.count({ where: { wohnobjektId: null } })) > 0) {
          throw new RegelFehler("Die Vermieter-Angaben für alle Wohnobjekte gibt es schon. Bitte dort bearbeiten.");
        }
      }
      const v = await tx.vermieterangaben.create({ data: { ...daten, wohnobjektId }, select: AUSWAHL });
      await auditEintrag(tx, akteur, "anlegen", "Vermieterangaben", v.id, auditDetails(daten, wohnobjektId));
      return v;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ wohnobjektId: "Für dieses Wohnobjekt gibt es schon abweichende Angaben." });
    throw fehler;
  }
}

export async function aendereVermieterangaben(
  akteur: Akteur,
  id: string,
  baseVersion: unknown,
  eingabe: unknown,
): Promise<VermieterangabenAnsicht> {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(vermieterSchema, eingabe);
  return db.$transaction(async (tx) => {
    const { count } = await tx.vermieterangaben.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.vermieterangaben.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    const v = await tx.vermieterangaben.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
    await auditEintrag(tx, akteur, "aendern", "Vermieterangaben", id, auditDetails(daten, v.wohnobjektId));
    return v;
  });
}

export async function loescheVermieterangaben(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    const v = await tx.vermieterangaben.findUnique({ where: { id }, select: { name: true, wohnobjektId: true } });
    if (!v) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.vermieterangaben.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Vermieterangaben", id, { name: v.name, wohnobjektId: v.wohnobjektId });
  });
}
