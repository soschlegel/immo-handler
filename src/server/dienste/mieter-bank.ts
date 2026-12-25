// Bankverbindung des Mieters am Mietverhältnis (Paket „interessenten“): für Guthaben und die Rückzahlung der Kaution. Nur ab EDITOR in der
// Web-Oberfläche; die IBAN geht nie ins AuditLog, nicht in Listen, Suche, REST oder MCP.

import { z } from "zod";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { pruefe } from "./gemeinsam";
import { verlangeWeb } from "./interessenten";
import { ibanOpt, optText } from "./schemata";

const UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
const schema = z
  .object({ iban: ibanOpt(), kontoinhaber: optText(200) })
  .superRefine((d, ctx) => {
    if (!d.iban && d.kontoinhaber) ctx.addIssue({ code: "custom", path: ["iban"], message: "Bitte die IBAN angeben oder beide Felder leeren." });
  });

export async function holeMieterBank(akteur: Akteur, mietverhaeltnisId: string): Promise<{ iban: string; kontoinhaber: string | null } | null> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", UNBEKANNT);
  return db.mieterBankverbindung.findUnique({ where: { mietverhaeltnisId }, select: { iban: true, kontoinhaber: true } });
}

/** Setzt die Bankverbindung in der Transaktion des Aufrufers; ohne IBAN wird sie entfernt. */
export async function setzeMieterBankInTx(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, d: { iban: string | null; kontoinhaber: string | null }): Promise<void> {
  verlangeSchreiben(akteur);
  if (d.iban) {
    const daten = { iban: d.iban, kontoinhaber: d.kontoinhaber };
    await tx.mieterBankverbindung.upsert({ where: { mietverhaeltnisId }, create: { mietverhaeltnisId, ...daten }, update: { ...daten, version: { increment: 1 } } });
  } else await tx.mieterBankverbindung.deleteMany({ where: { mietverhaeltnisId } });
  await auditEintrag(tx, akteur, "aendern", "Mietverhaeltnis", mietverhaeltnisId, { mieterBankverbindung: d.iban ? "hinterlegt" : "keine" });
}

export async function setzeMieterBank(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const d = pruefe(schema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", UNBEKANNT);
  await db.$transaction((tx) => setzeMieterBankInTx(tx, akteur, mietverhaeltnisId, d));
}
