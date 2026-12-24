// Aufgaben zum Auszug (Paket „kuendigung“): Vorschläge nach einer bestätigten Kündigung oder einem unterschriebenen
// Aufhebungsvertrag, dessen Ende übernommen ist. Regeln (Schritte, Fälligkeiten, „doppelt“): src/lib/kuendigung/aufgaben.ts.
// Die Aufgaben entstehen über den vorhandenen Dienst (`legeAufgabeAnInTx`) mit Verweis auf den Vorgang.
// Haben beide Seiten gekündigt, richten sich die Fälligkeiten nach dem geltenden (früheren) Ende, und die Aufgaben beider
// Kündigungen zählen zusammen; später fällige aus der anderen Kündigung nennt `zuSpaet`, geändert wird nichts.

import { z } from "zod";
import { datumZuEingabe, heute } from "@/lib/datum";
import { AUSZUG_SCHRITTE, faelligkeiten, schonAngelegt, SCHRITT_TEXT, zuSpaetFaellig, type Zeitraum } from "@/lib/kuendigung/aufgaben";
import { abrechnungszeitraum } from "@/lib/nebenkosten/fristen";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { ladeOffeneKuendigungen, type OffeneKuendigung } from "@/server/kuendigung/offene";
import { legeAufgabeAnInTx } from "./aufgaben";
import { aufgabeSchema } from "./aufgaben-schemata";
import { pruefe } from "./gemeinsam";
import { datumOpt } from "./schemata";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_KEIN_VORGANG = "Aufgaben zum Auszug gibt es erst, wenn eine Kündigung bestätigt oder das Ende aus einem Aufhebungsvertrag übernommen ist.";

type Vorgang = { kuendigungId: string | null; aufhebungsvertragId: string | null };

/** Vorgang, aus dem das Mietende stammt: zuerst der Aufhebungsvertrag (er kommt nach der Kündigung), sonst die Kündigung mit diesem Ende. */
async function vorgangVon(client: Tx | typeof db, mietverhaeltnisId: string, ende: Date, bestaetigte: readonly OffeneKuendigung[]): Promise<Vorgang | null> {
  const a = await client.aufhebungsvertrag.findFirst({ where: { mietverhaeltnisId, gesetztesEnde: ende }, select: { id: true }, orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }] });
  if (a) return { kuendigungId: null, aufhebungsvertragId: a.id };
  const k = bestaetigte.find((x) => x.gesetztesEnde?.getTime() === ende.getTime()) ?? bestaetigte[0];
  return k ? { kuendigungId: k.id, aufhebungsvertragId: null } : null;
}

/** Bekannte Zeiträume der Kosten: Nebenkostenabrechnungen des Mietverhältnisses, dann Hausgeld der Einheit und Hauskosten des Objekts. */
async function ladeZeitraeume(mietverhaeltnisId: string, wohnungId: string): Promise<Zeitraum[]> {
  const zeitraum = { zeitraumVon: true, zeitraumBis: true } as const;
  const [eigene, hausgeld, hauskosten] = await Promise.all([
    db.abrechnung.findMany({ where: { mietverhaeltnisId, art: "NEBENKOSTEN" }, select: { ...zeitraum, jahr: true, grundlage: { select: zeitraum } }, orderBy: { jahr: "desc" } }),
    db.abrechnung.findMany({ where: { wohnungId, art: "HAUSGELD" }, select: zeitraum, orderBy: { jahr: "desc" } }),
    db.hauskosten.findMany({ where: { wohnobjekt: { wohnungen: { some: { id: wohnungId } } } }, select: zeitraum, orderBy: { jahr: "desc" } }),
  ]);
  return [...eigene.map((a) => abrechnungszeitraum(a, a.jahr)), ...[...hausgeld, ...hauskosten].map((z) => ({ von: z.zeitraumVon, bis: z.zeitraumBis }))];
}

async function ladeStand(client: Tx | typeof db, mietverhaeltnisId: string) {
  const mv = await client.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { wohnungId: true, ende: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  const bestaetigte = (await ladeOffeneKuendigungen(client, mietverhaeltnisId)).filter((k) => k.status === "BESTAETIGT");
  const vorgang = mv.ende ? await vorgangVon(client, mietverhaeltnisId, mv.ende, bestaetigte) : null;
  const gehoertDazu = (a: Vorgang) =>
    vorgang !== null &&
    ((a.kuendigungId === vorgang.kuendigungId && a.aufhebungsvertragId === vorgang.aufhebungsvertragId) || (vorgang.kuendigungId !== null && bestaetigte.some((k) => k.id === a.kuendigungId)));
  const vorhanden = await client.aufgabe.findMany({
    where: { wohnungId: mv.wohnungId, auszugSchritt: { not: null }, OR: [{ mietverhaeltnisId }, { mietverhaeltnisId: null }] },
    select: { id: true, titel: true, status: true, faelligAm: true, auszugSchritt: true, kuendigungId: true, aufhebungsvertragId: true },
    orderBy: [{ faelligAm: "asc" }, { id: "asc" }],
  });
  const aufgaben = vorhanden.map((a) => ({
    ...a,
    schritt: a.auszugSchritt,
    erledigt: a.status === "ERLEDIGT",
    eigene: gehoertDazu(a),
  }));
  return { mv, vorgang, aufgaben, beideBestaetigt: bestaetigte.length > 1 };
}

/** Vorschläge mit vorbelegter Fälligkeit und schon vorhandene Aufgaben (null ohne Vorgang; ab VIEWER). */
export async function holeAuszugAufgaben(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const { mv, vorgang, aufgaben, beideBestaetigt } = await ladeStand(db, mietverhaeltnisId);
  if (!vorgang || !mv.ende) return null;
  const faellig = faelligkeiten(mv.ende, heute(), await ladeZeitraeume(mietverhaeltnisId, mv.wohnungId));
  return {
    ende: mv.ende,
    /** Kündigung, die das Mietende bestimmt (null: Aufhebungsvertrag) */
    kuendigungId: vorgang.kuendigungId,
    /** offene Aufgaben aus der anderen Kündigung, die zum geltenden Ende zu spät fällig sind */
    zuSpaet: beideBestaetigt
      ? zuSpaetFaellig(aufgaben.filter((a) => a.kuendigungId !== vorgang.kuendigungId), faellig).map(({ id, titel, faelligAm, vorschlag }) => ({ id, titel, faelligAm: faelligAm!, vorschlag }))
      : [],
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
