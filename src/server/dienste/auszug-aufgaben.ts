// Aufgaben zum Auszug (Paket „kuendigung“): Vorschläge nach einer bestätigten Kündigung oder einem unterschriebenen
// Aufhebungsvertrag, dessen Ende übernommen ist. Regeln (Schritte, Fälligkeiten, „doppelt“): src/lib/kuendigung/aufgaben.ts.
// Die Aufgaben entstehen über den vorhandenen Dienst (`legeAufgabeAnInTx`) mit Verweis auf den Vorgang.

import { z } from "zod";
import { datumZuEingabe, heute } from "@/lib/datum";
import { AUSZUG_SCHRITTE, faelligkeiten, schonAngelegt, SCHRITT_TEXT } from "@/lib/kuendigung/aufgaben";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { legeAufgabeAnInTx } from "./aufgaben";
import { aufgabeSchema } from "./aufgaben-schemata";
import { pruefe } from "./gemeinsam";
import { datumOpt } from "./schemata";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_KEIN_VORGANG = "Aufgaben zum Auszug gibt es erst, wenn eine Kündigung bestätigt oder das Ende aus einem Aufhebungsvertrag übernommen ist.";

type Vorgang = { kuendigungId: string | null; aufhebungsvertragId: string | null };

/** Vorgang, aus dem das Mietende stammt: zuerst der Aufhebungsvertrag (er kommt nach der Kündigung), sonst die Kündigung. */
async function vorgangVon(client: Tx | typeof db, mietverhaeltnisId: string, ende: Date): Promise<Vorgang | null> {
  const a = await client.aufhebungsvertrag.findFirst({ where: { mietverhaeltnisId, gesetztesEnde: ende }, select: { id: true }, orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }] });
  if (a) return { kuendigungId: null, aufhebungsvertragId: a.id };
  const k = await client.kuendigung.findFirst({ where: { mietverhaeltnisId, status: "BESTAETIGT" }, select: { id: true } });
  return k ? { kuendigungId: k.id, aufhebungsvertragId: null } : null;
}

async function ladeStand(client: Tx | typeof db, mietverhaeltnisId: string) {
  const mv = await client.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { wohnungId: true, ende: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  const vorgang = mv.ende ? await vorgangVon(client, mietverhaeltnisId, mv.ende) : null;
  const vorhanden = await client.aufgabe.findMany({
    where: { wohnungId: mv.wohnungId, auszugSchritt: { not: null }, OR: [{ mietverhaeltnisId }, { mietverhaeltnisId: null }] },
    select: { id: true, titel: true, status: true, faelligAm: true, auszugSchritt: true, kuendigungId: true, aufhebungsvertragId: true },
    orderBy: [{ faelligAm: "asc" }, { id: "asc" }],
  });
  const aufgaben = vorhanden.map((a) => ({
    ...a,
    schritt: a.auszugSchritt,
    erledigt: a.status === "ERLEDIGT",
    eigene: vorgang !== null && a.kuendigungId === vorgang.kuendigungId && a.aufhebungsvertragId === vorgang.aufhebungsvertragId,
  }));
  return { mv, vorgang, aufgaben };
}

/** Vorschläge mit vorbelegter Fälligkeit und schon vorhandene Aufgaben (null ohne Vorgang; ab VIEWER). */
export async function holeAuszugAufgaben(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const { mv, vorgang, aufgaben } = await ladeStand(db, mietverhaeltnisId);
  if (!vorgang || !mv.ende) return null;
  const faellig = faelligkeiten(mv.ende, heute());
  return {
    ende: mv.ende,
    schritte: AUSZUG_SCHRITTE.map((schritt) => {
      const a = schonAngelegt(schritt, aufgaben);
      return { schritt, ...SCHRITT_TEXT[schritt], faelligAm: faellig[schritt], vorhanden: a ? { id: a.id, status: a.status, faelligAm: a.faelligAm } : null };
    }),
  };
}

const eingabeSchema = z.object({
  aufgaben: z
    .array(z.object({ schritt: z.enum(AUSZUG_SCHRITTE, { error: "Diesen Schritt gibt es nicht." }), faelligAm: datumOpt() }))
    .max(AUSZUG_SCHRITTE.length)
    .default([]),
});

/** Legt die gewählten Aufgaben an. Schon vorhandene werden übersprungen (auch bei gleichzeitigem Aufruf). */
export async function legeAuszugAufgabenAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const { aufgaben: gewaehlt } = pruefe(eingabeSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  if (gewaehlt.length === 0) throw new RegelFehler("Bitte mindestens eine Aufgabe wählen.");
  return db.$transaction(async (tx) => {
    // Gleichzeitige Aufrufe warten aufeinander; der zweite sieht die Aufgaben des ersten.
    await tx.$queryRaw`SELECT id FROM "Mietverhaeltnis" WHERE id = ${mietverhaeltnisId} FOR UPDATE`;
    const { mv, vorgang, aufgaben } = await ladeStand(tx, mietverhaeltnisId);
    if (!vorgang) throw new RegelFehler(MELDUNG_KEIN_VORGANG);
    let angelegt = 0;
    const erledigt = new Set<string>();
    for (const g of gewaehlt) {
      if (erledigt.has(g.schritt) || schonAngelegt(g.schritt, aufgaben)) continue;
      erledigt.add(g.schritt);
      const t = SCHRITT_TEXT[g.schritt];
      const daten = pruefe(aufgabeSchema, {
        titel: t.titel,
        beschreibung: t.beschreibung,
        kategorie: "Auszug",
        faelligAm: datumZuEingabe(g.faelligAm),
        mietverhaeltnisId: t.ort === "mietverhaeltnis" ? mietverhaeltnisId : null,
      });
      await legeAufgabeAnInTx(tx, akteur, { art: "wohnung", id: mv.wohnungId }, daten, { auszugSchritt: g.schritt, ...vorgang });
      angelegt++;
    }
    return { angelegt, uebersprungen: gewaehlt.length - angelegt };
  });
}
