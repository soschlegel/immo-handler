// Angaben des Betreibers der Installation (Paket „Mietvertrag erstellen“, seit Paket „eigentuemer“ nur noch der
// Datensatz ohne Wohnobjekt): Impressum, Datenschutzerklärung und Rückfall für Dokumente, wenn einem Objekt kein
// Eigentümer zugeordnet ist. Abweichende Angaben je Wohnobjekt sind zu Eigentümern geworden (Migration
// `eigentuemer`); ihre Zeilen bleiben in der Tabelle, die App liest sie nicht mehr. Lesen des Zustands ab VIEWER,
// alles andere nur ADMIN über die Web-Sitzung. Die IBAN geht nie ins AuditLog.

import { z } from "zod";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { PERSONENARTEN, type Personenart } from "@/lib/schreiben/form";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { ibanOpt, optEmail, optText, pflichtText } from "./schemata";

const UNBEKANNT = "Diese Vermieter-Angaben gibt es nicht.";

export const vermieterSchema = z.object({
  name: pflichtText("Bitte Name oder Firma angeben."),
  /** Paket „nacharbeit3“: leer = nicht angegeben */
  personenart: z.union([z.enum(PERSONENARTEN), z.literal("")], { error: "Bitte „Person“, „Gesellschaft“ oder „nicht angegeben“ wählen." }).nullish().transform((w) => w || null),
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
  personenart: Personenart | null;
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
  personenart: true,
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
export async function vermieterZustand(akteur: Akteur): Promise<{ standard: boolean }> {
  verlangeLesen(akteur);
  return { standard: (await db.vermieterangaben.count({ where: { wohnobjektId: null } })) > 0 };
}

/** Die Angaben des Betreibers mit Bankverbindung (nur ADMIN); höchstens ein Eintrag. */
export async function listeVermieterangaben(akteur: Akteur): Promise<VermieterangabenAnsicht[]> {
  verlangeVerwalten(akteur);
  return db.vermieterangaben.findMany({ where: { wohnobjektId: null }, select: AUSWAHL });
}

/** Sperrt das Anlegen der Angaben ohne Wohnobjekt (davon gibt es höchstens einen Datensatz). */
async function sperreStandard(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('vermieterangaben:standard'))`;
}

/** Legt die Angaben des Betreibers an (höchstens ein Datensatz; abweichende je Wohnobjekt gibt es nicht mehr). */
export async function legeVermieterangabenAn(akteur: Akteur, eingabe: unknown): Promise<VermieterangabenAnsicht> {
  verlangeVerwalten(akteur);
  const roh = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const daten = pruefe(vermieterSchema, roh);
  if ((typeof roh.wohnobjektId === "string" && roh.wohnobjektId.trim()) || roh.abweichend === "ja") {
    throw new RegelFehler("Abweichende Vermieter-Angaben je Wohnobjekt gibt es nicht mehr. Bitte dem Wohnobjekt Eigentümer zuordnen.");
  }
  return db.$transaction(async (tx) => {
    await sperreStandard(tx);
    if ((await tx.vermieterangaben.count({ where: { wohnobjektId: null } })) > 0) {
      throw new RegelFehler("Die Angaben des Betreibers gibt es schon. Bitte dort bearbeiten.");
    }
    const v = await tx.vermieterangaben.create({ data: { ...daten, wohnobjektId: null }, select: AUSWAHL });
    await auditEintrag(tx, akteur, "anlegen", "Vermieterangaben", v.id, auditDetails(daten, null));
    return v;
  });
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
    const { count } = await tx.vermieterangaben.updateMany({ where: { id, version, wohnobjektId: null }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.vermieterangaben.findFirst({ where: { id, wohnobjektId: null }, select: { id: true } }), UNBEKANNT);
    const v = await tx.vermieterangaben.findUniqueOrThrow({ where: { id }, select: AUSWAHL });
    await auditEintrag(tx, akteur, "aendern", "Vermieterangaben", id, auditDetails(daten, v.wohnobjektId));
    return v;
  });
}

export async function loescheVermieterangaben(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    const v = await tx.vermieterangaben.findFirst({ where: { id, wohnobjektId: null }, select: { name: true, wohnobjektId: true } });
    if (!v) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.vermieterangaben.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Vermieterangaben", id, { name: v.name, wohnobjektId: v.wohnobjektId });
  });
}
