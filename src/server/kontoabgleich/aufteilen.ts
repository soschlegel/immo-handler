// Aufteilen eines Umsatzes auf mehrere Orte (Paket „aufteilen“): Kontext der gemerkten Aufteilungen, „schon
// gebucht?“ je Zeile, Buchen in der Transaktion des Aufrufers und Merken. Rechenregeln in
// `src/lib/kontoabgleich/aufteilung.ts`, Rechte am Ort prüft `einzelBuchung` bzw. der Dienst vorher.
//
// Regeln:
// - Eine gemerkte Aufteilung wirkt nur, wenn die Person an allen Teilen ändern darf und alle Teile Bestand sind.
// - Schon gebucht? gilt je Zeile wie für eine einzelne Buchung derselben Kategorie am Ort der Zeile
//   (`pruefeSchonGebucht`, Regeln in `src/lib/kontoabgleich/vorhanden.ts`); dieselbe vorhandene Buchung kann nur
//   eine Zeile übernehmen.
// - Merken: Gegenkonto (Hash, Maske) und optional ein Schlüssel aus dem Verwendungszweck (Normalform, mindestens
//   vier Zeichen); eine Aufteilung desselben Gegenkontos und Schlüssels im Bereich wird ersetzt.

import type { BuchungsKategorie } from "@/lib/finanzen";
import { monatVon, promilleAus, type AufteilRegel, type GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";
import type { AufteilZeile, KontextAufteilung, Vorschlag } from "@/lib/kontoabgleich/typen";
import type { VorhErgebnis } from "@/lib/kontoabgleich/vorhanden";
import { BESTAND_OBJEKT, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { einzelBuchung, pruefeSchonGebucht, type UmsatzKern } from "./buchen";
import type { Gemerkt } from "./merken";

export interface ZeilenOrt {
  wohnungId?: string;
  wohnobjektId?: string;
}

export const ortSchluessel = (o: ZeilenOrt) => (o.wohnungId ? `wohnung:${o.wohnungId}` : `wohnobjekt:${o.wohnobjektId}`);

/** Teile, die die Person ändern darf, je Zuordnung gezählt (Bausteine aus sicht.ts). */
async function teileImBereich(akteur: Akteur, zuordnungIds: string[]) {
  if (zuordnungIds.length === 0) return { alle: [], erlaubt: new Map<string, number>() };
  const s = await ladeSicht(akteur);
  const alle = await db.kontoZuordnungTeil.findMany({ where: { zuordnungId: { in: zuordnungIds } }, orderBy: [{ zuordnungId: "asc" }, { reihenfolge: "asc" }] });
  const erlaubtListe = await db.kontoZuordnungTeil.findMany({ where: undBereich({ zuordnungId: { in: zuordnungIds } }, objektOderWohnungBedingung(s, "aendern")), select: { zuordnungId: true } });
  const erlaubt = new Map<string, number>();
  for (const t of erlaubtListe) erlaubt.set(t.zuordnungId, (erlaubt.get(t.zuordnungId) ?? 0) + 1);
  return { alle, erlaubt };
}

/** Gemerkte Aufteilungen für den Kontext (nur vollständig im Bereich „ändern“ und im Bestand). */
export async function ladeAufteilungen(
  akteur: Akteur,
  zuordnungen: readonly { id: string; art: string; ibanHash: string | null; schluessel: string | null; kategorie: string | null; regel: string | null }[],
): Promise<KontextAufteilung[]> {
  const z = zuordnungen.filter((x) => x.art === "AUFGETEILT" && x.ibanHash && x.kategorie && x.regel);
  const { alle, erlaubt } = await teileImBereich(
    akteur,
    z.map((x) => x.id),
  );
  if (alle.length === 0) return [];
  const wIds = [...new Set(alle.flatMap((t) => (t.wohnungId ? [t.wohnungId] : [])))];
  const oIds = [...new Set(alle.flatMap((t) => (t.wohnobjektId ? [t.wohnobjektId] : [])))];
  const ws = await db.wohnung.findMany({ where: { id: { in: wIds }, ...BESTAND_WOHNUNG }, select: { id: true, wohnflaecheQm: true } });
  const os = await db.wohnobjekt.findMany({ where: { id: { in: oIds }, ...BESTAND_OBJEKT }, select: { id: true } });
  const flaeche = new Map(ws.map((w) => [w.id, w.wohnflaecheQm === null ? null : Math.round(Number(w.wohnflaecheQm) * 100)]));
  const lebendO = new Set(os.map((o) => o.id));
  const aus: KontextAufteilung[] = [];
  for (const x of z) {
    const teile = alle.filter((t) => t.zuordnungId === x.id);
    if (teile.length < 2 || erlaubt.get(x.id) !== teile.length) continue;
    if (teile.some((t) => (t.wohnungId ? !flaeche.has(t.wohnungId) : !lebendO.has(t.wohnobjektId ?? "")))) continue;
    aus.push({
      id: x.id,
      ibanHash: x.ibanHash!,
      schluessel: x.schluessel,
      kategorie: x.kategorie as BuchungsKategorie,
      regel: x.regel as AufteilRegel,
      teile: teile.map((t) => ({
        ...(t.wohnungId ? { wohnungId: t.wohnungId } : { wohnobjektId: t.wohnobjektId! }),
        promille: t.promille,
        flaecheHundertstel: t.wohnungId ? (flaeche.get(t.wohnungId) ?? null) : null,
      })),
    });
  }
  return aus;
}

/** Gebuchte Grundsteuer je Einheit und Monat (Ausgaben − Erstattungen), getrennt nach verknüpft; zwei Abfragen. */
export async function grundsteuerGebuchtFuer(wohnungIds: readonly string[]): Promise<GebuchtEintrag[]> {
  if (wohnungIds.length === 0) return [];
  const roh = await db.buchung.findMany({ where: { wohnungId: { in: [...new Set(wohnungIds)] }, kategorie: "GRUNDSTEUER" }, select: { id: true, wohnungId: true, datum: true, art: true, betragCent: true } });
  if (roh.length === 0) return [];
  const verknuepft = new Set((await db.kontoumsatz.findMany({ where: { buchungIds: { hasSome: roh.map((b) => b.id) } }, select: { buchungIds: true } })).flatMap((x) => x.buchungIds));
  const je = new Map<string, GebuchtEintrag>();
  for (const b of roh) {
    const monat = monatVon(b.datum);
    const v = verknuepft.has(b.id);
    const k = `${b.wohnungId}:${monat}:${v}`;
    const e = je.get(k) ?? { wohnungId: b.wohnungId!, monat, cent: 0, verknuepft: v };
    e.cent += b.art === "AUSGABE" ? b.betragCent : -b.betragCent;
    je.set(k, e);
  }
  return [...je.values()];
}

/**
 * Schon gebucht? je Zeile (wie eine einzelne Buchung derselben Kategorie am Ort der Zeile). Paket „konto3“: Bei
 * Grundsteuer an einer Einheit mit erfasster Jahres-Grundsteuer des Jahres vergleicht Regel 3 mit deren Viertelrate
 * (`src/lib/kontoabgleich/vorhanden.ts`); Jahr = Jahr der Aufteilung, sonst des Umsatzes.
 */
export async function pruefeZeilenSchonGebucht(
  u: UmsatzKern,
  kategorie: BuchungsKategorie,
  zeilen: readonly (ZeilenOrt & { betragCent: number })[],
  jahr: number = u.datum.getUTCFullYear(),
): Promise<(VorhErgebnis | null)[]> {
  const vorzeichen = u.betragCent < 0 ? -1 : 1;
  const wIds = zeilen.flatMap((z) => (z.wohnungId ? [z.wohnungId] : []));
  const jahres = new Map(
    kategorie === "GRUNDSTEUER" && wIds.length > 0
      ? (await db.grundsteuer.findMany({ where: { wohnungId: { in: wIds }, jahr }, select: { wohnungId: true, betragCent: true } })).map((g) => [g.wohnungId, g.betragCent] as const)
      : [],
  );
  const aus: (VorhErgebnis | null)[] = [];
  for (const z of zeilen) {
    const v: Vorschlag = { art: "BUCHUNG", sicher: false, gruende: [], ziel: { kategorie, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }) } };
    const jahresCent = z.wohnungId ? jahres.get(z.wohnungId) : undefined;
    aus.push(await pruefeSchonGebucht({ datum: u.datum, betragCent: vorzeichen * z.betragCent }, v, jahresCent && jahresCent > 0 ? { jahresCent } : {}));
  }
  return aus;
}

/** Vorschlag „Aufteilung“ um die Befunde je Zeile ergänzen: nie sicher, wenn eine Zeile einen Befund hat. */
export async function mitAufteilBefund(u: UmsatzKern, v: Vorschlag): Promise<Vorschlag> {
  const a = v.aufteilung;
  if (v.art !== "AUFTEILUNG" || !a?.zeilen) return v;
  const r = await pruefeZeilenSchonGebucht(u, a.kategorie, a.zeilen, v.ziel.jahr);
  const zeilen: AufteilZeile[] = a.zeilen.map((z, i) => {
    const b = r[i];
    if (!b?.befund || b.befund === "doppelzahlung") return z;
    return { ...z, befund: b.befund, vorhandene: b.kandidaten };
  });
  const erster = zeilen.find((z) => z.befund)?.befund;
  if (!erster) return v;
  const gruende = [...v.gruende];
  for (const [i, b] of r.entries()) {
    if (b?.monat) gruende.unshift({ code: "schon_gebucht_monat", wert: `${String(u.datum.getUTCMonth() + 1).padStart(2, "0")}/${u.datum.getUTCFullYear()} (Zeile ${i + 1})`, cent: b.monat.betragCent });
    else if (b?.jahresbetrag) gruende.unshift({ code: "jahresbetrag", jahr: u.datum.getUTCFullYear(), cent: b.jahresbetrag.betragCent, wert: `Zeile ${i + 1}` });
  }
  return { ...v, sicher: false, befund: erster, gruende, aufteilung: { ...a, zeilen } };
}

export interface ZeilePlan extends ZeilenOrt {
  betragCent: number;
  /** vorhandene Buchungen, die diese Zeile übernimmt (statt neu zu buchen) */
  verknuepfen?: string[];
}

/**
 * Bucht die Zeilen (neu bzw. verknüpft) in der Transaktion des Aufrufers; liefert alle Buchungs-Ids und die Zeilen
 * zum Speichern am Umsatz. Verknüpfte Buchungen: am Ort der Zeile, noch mit keinem Umsatz verknüpft.
 */
export async function bucheAufteilungInTx(
  tx: Tx,
  akteur: Akteur,
  u: UmsatzKern,
  p: { kategorie: BuchungsKategorie; beschreibung: string },
  zeilen: readonly ZeilePlan[],
  herkunft: Record<string, string>,
): Promise<{ buchungIds: string[]; zeilen: AufteilZeile[] }> {
  const ids: string[] = [];
  const gespeichert: AufteilZeile[] = [];
  const ort = (z: ZeilenOrt) => (z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId! });
  for (const z of zeilen) {
    if (z.verknuepfen && z.verknuepfen.length > 0) {
      const buchungen = await tx.buchung.findMany({ where: { id: { in: z.verknuepfen } }, select: { id: true, wohnobjektId: true, wohnungId: true } });
      if (buchungen.length !== z.verknuepfen.length) throw new RegelFehler("Die vorhandene Buchung gibt es nicht mehr.");
      for (const b of buchungen) await verlangeOrt(akteur, b, "aendern", "Diese Buchung gibt es nicht.");
      const schon = await tx.kontoumsatz.count({ where: { buchungIds: { hasSome: z.verknuepfen } } });
      if (schon > 0) throw new RegelFehler("Diese Buchung ist schon mit einem anderen Umsatz verknüpft.");
      ids.push(...z.verknuepfen);
      gespeichert.push({ ...ort(z), betragCent: z.betragCent, verknuepft: true, buchungIds: [...z.verknuepfen] });
      continue;
    }
    const b = await einzelBuchung(tx, akteur, z.wohnungId ? { art: "wohnung", id: z.wohnungId } : { art: "wohnobjekt", id: z.wohnobjektId! }, u, p.kategorie, p.beschreibung, herkunft, {
      betragCent: z.betragCent,
    });
    ids.push(b.id);
    gespeichert.push({ ...ort(z), betragCent: z.betragCent, buchungIds: [b.id] });
  }
  if (new Set(ids).size !== ids.length) throw new RegelFehler("Dieselbe vorhandene Buchung kann nur eine Zeile übernehmen.");
  return { buchungIds: ids, zeilen: gespeichert };
}

/**
 * Merkt die Aufteilung (siehe Dateikopf); liefert die Id. Ohne Gegenkonto nichts zu merken (null). Feste Anteile
 * ergeben sich aus den Beträgen der Zeilen (Promille, Summe 1000).
 */
export async function merkeAufteilungInTx(
  tx: Tx,
  akteur: Akteur,
  u: { ibanHash: string | null; ibanMaske: string | null },
  p: { kategorie: BuchungsKategorie; regel: AufteilRegel; schluessel: string | null },
  zeilen: readonly (ZeilenOrt & { betragCent: number })[],
): Promise<Gemerkt | null> {
  if (!u.ibanHash) return null;
  const bereich = objektOderWohnungBedingung(await ladeSicht(akteur), "aendern");
  const vorhanden = await tx.kontoZuordnung.findFirst({ where: undBereich({ art: "AUFGETEILT" as const, ibanHash: u.ibanHash, schluessel: p.schluessel }, bereich), select: { id: true } });
  const promille = promilleAus(zeilen.map((z) => z.betragCent));
  const erster = zeilen[0];
  const daten = {
    art: "AUFGETEILT" as const,
    ibanHash: u.ibanHash,
    ibanMaske: u.ibanMaske,
    schluessel: p.schluessel,
    wohnobjektId: erster.wohnungId ? null : erster.wohnobjektId!,
    wohnungId: erster.wohnungId ?? null,
    mietverhaeltnisId: null,
    darlehenId: null,
    betragCent: null,
    gueltigBis: null,
    kategorie: p.kategorie,
    regel: p.regel,
  };
  let id: string;
  if (vorhanden) {
    await tx.kontoZuordnungTeil.deleteMany({ where: { zuordnungId: vorhanden.id } });
    id = (await tx.kontoZuordnung.update({ where: { id: vorhanden.id }, data: daten, select: { id: true } })).id;
  } else {
    id = (await tx.kontoZuordnung.create({ data: { ...daten, erstelltVon: akteur.nutzer.id }, select: { id: true } })).id;
  }
  await tx.kontoZuordnungTeil.createMany({
    data: zeilen.map((z, i) => ({ zuordnungId: id, reihenfolge: i, wohnungId: z.wohnungId ?? null, wohnobjektId: z.wohnungId ? null : z.wohnobjektId!, promille: p.regel === "FEST" ? promille[i] : null })),
  });
  await auditEintrag(tx, akteur, vorhanden ? "aendern" : "anlegen", "KontoZuordnung", id, {
    art: "AUFGETEILT",
    regel: p.regel,
    kategorie: p.kategorie,
    teile: zeilen.map(ortSchluessel),
    ...(u.ibanMaske ? { iban: u.ibanMaske } : {}),
  });
  return { id, neu: !vorhanden };
}
