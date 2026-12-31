// Aufteilen eines Umsatzes auf mehrere Orte (Paket „aufteilen“): Kontext der gemerkten Aufteilungen, „schon
// gebucht?“ je Zeile, Buchen in der Transaktion des Aufrufers und Merken. Rechenregeln in
// `src/lib/kontoabgleich/aufteilung.ts`, Rechte am Ort prüft `einzelBuchung` bzw. der Dienst vorher.
//
// Regeln:
// - Eine gemerkte Aufteilung wirkt nur, wenn die Person an allen Teilen ändern darf und alle Teile Bestand sind.
// - Schon gebucht? gilt je Zeile wie für eine einzelne Buchung derselben Kategorie am Ort der Zeile
//   (`pruefeSchonGebucht`, Regeln in `src/lib/kontoabgleich/vorhanden.ts`); dieselbe vorhandene Buchung kann nur
//   eine Zeile übernehmen. Paket „abgleich“: dazu der ganze Betrag (`pruefeGesamt`) – eine Buchung über den vollen
//   Betrag an einem der Orte fiele je Zeile nicht auf.
// - Merken: Gegenkonto (Hash, Maske) und optional ein Schlüssel aus dem Verwendungszweck (Normalform, mindestens
//   vier Zeichen); eine Aufteilung desselben Gegenkontos und Schlüssels im Bereich wird ersetzt.

import type { BuchungsKategorie } from "@/lib/finanzen";
import { formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { verteileAnteile } from "@/lib/kontoabgleich/anteile";
import { monatVon, promilleAus, teileGleich, type AufteilRegel, type GebuchtEintrag } from "@/lib/kontoabgleich/aufteilung";
import type { AufteilZeile, KontextAufteilung, Vorschlag } from "@/lib/kontoabgleich/typen";
import { istJahresbetrag, type VorhErgebnis } from "@/lib/kontoabgleich/vorhanden";
import { BESTAND_OBJEKT, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { schreibeAnteileInTx, schreibeVolleAnteileInTx, sperreBuchungenInTx, verknuepftJe } from "./anteile";
import { einzelBuchung, type UmsatzKern } from "./buchen";
import type { Gemerkt } from "./merken";
import { mitBefund, pruefeSchonGebucht } from "./schon-gebucht";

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
  const z = zuordnungen.filter((x) => x.art === "AUFGETEILT" && (x.ibanHash || x.schluessel) && x.kategorie && x.regel);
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
      ibanHash: x.ibanHash,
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

/**
 * Gebuchte Grundsteuer je Einheit und Monat (Ausgaben − Erstattungen), getrennt nach verknüpft. Paket „abgleich“: Von
 * einer Jahresbuchung (Regel 3 in vorhanden.ts) zählt nur, was schon durch Umsätze bezahlt ist – sonst gälte das Jahr
 * als bezahlt und keine Rate ließe sich ihr zuordnen. Beispiel: Jahresbuchung 73,00 €, eine Rate 18,25 € verknüpft →
 * gebucht 18,25 €. Eine Buchung, die ein Umsatz selbst angelegt hat, zählt ganz (Anteil = Betrag).
 */
export async function grundsteuerGebuchtFuer(wohnungIds: readonly string[]): Promise<GebuchtEintrag[]> {
  if (wohnungIds.length === 0) return [];
  const wIds = [...new Set(wohnungIds)];
  const roh = await db.buchung.findMany({ where: { wohnungId: { in: wIds }, kategorie: "GRUNDSTEUER" }, select: { id: true, wohnungId: true, datum: true, art: true, betragCent: true, beschreibung: true } });
  if (roh.length === 0) return [];
  const verknuepft = await verknuepftJe(db, roh.map((b) => b.id));
  const jahres = new Map((await db.grundsteuer.findMany({ where: { wohnungId: { in: wIds } }, select: { wohnungId: true, jahr: true, betragCent: true } })).map((g) => [`${g.wohnungId}:${g.jahr}`, g.betragCent]));
  const je = new Map<string, GebuchtEintrag>();
  const zaehle = (wohnungId: string, monat: string, cent: number, v: boolean) => {
    if (cent === 0) return;
    const k = `${wohnungId}:${monat}:${v}`;
    const e = je.get(k) ?? { wohnungId, monat, cent: 0, verknuepft: v };
    e.cent += cent;
    je.set(k, e);
  };
  for (const b of roh) {
    const monat = monatVon(b.datum);
    const vorzeichen = b.art === "AUSGABE" ? 1 : -1;
    const bezahlt = Math.min(b.betragCent, verknuepft.get(b.id) ?? 0);
    zaehle(b.wohnungId!, monat, vorzeichen * bezahlt, true);
    const jahresCent = jahres.get(`${b.wohnungId}:${b.datum.getUTCFullYear()}`);
    if (b.art === "AUSGABE" && jahresCent && istJahresbetrag(b, { kategorie: "GRUNDSTEUER", betragCent: 0, jahresCent })) continue;
    zaehle(b.wohnungId!, monat, vorzeichen * (b.betragCent - bezahlt), false);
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
  akteur?: Akteur,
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
    aus.push(await pruefeSchonGebucht({ datum: u.datum, betragCent: vorzeichen * z.betragCent }, v, { ...(jahresCent && jahresCent > 0 ? { jahresCent } : {}), akteur }));
  }
  return aus;
}

/**
 * Paket „abgleich“: Gibt es an einem der Orte eine Buchung über den ganzen Betrag? Geprüft wie eine einzelne Buchung an
 * jedem Ort (nur „gleicher Betrag“ bzw. genau dieser Betrag im Monat).
 */
export async function pruefeGesamt(u: UmsatzKern, kategorie: BuchungsKategorie, orte: readonly ZeilenOrt[], akteur?: Akteur): Promise<VorhErgebnis | null> {
  for (const o of orte) {
    const v: Vorschlag = { art: "BUCHUNG", sicher: false, gruende: [], ziel: { kategorie, ...(o.wohnungId ? { wohnungId: o.wohnungId } : { wohnobjektId: o.wohnobjektId }) } };
    const r = await pruefeSchonGebucht(u, v, { akteur });
    if (r?.befund && r.exakt) return { ...r, befund: "gleicher_betrag", gleicherBetrag: r.gleicherBetrag ?? r.monat };
  }
  return null;
}

/** Vorschlag „Aufteilung“ um die Befunde je Zeile ergänzen: nie sicher, wenn eine Zeile einen Befund hat. */
export async function mitAufteilBefund(u: UmsatzKern, v: Vorschlag, akteur?: Akteur): Promise<Vorschlag> {
  const a = v.aufteilung;
  if (v.art !== "AUFTEILUNG" || !a) return v;
  const orte = a.zeilen ?? a.orte ?? [];
  if (orte.length === 0) return v;
  // Ohne ausgerechnete Beträge (z. B. Jahres-Grundsteuer fehlt) wird mit gleichen Teilen geprüft
  const gleich = teileGleich(Math.abs(u.betragCent), orte.length);
  const geprueft = a.zeilen ?? orte.map((o, i) => ({ ...o, betragCent: gleich[i] }));
  const r = await pruefeZeilenSchonGebucht(u, a.kategorie, geprueft, v.ziel.jahr, akteur);
  const zeilen: AufteilZeile[] | null =
    a.zeilen?.map((z, i) => {
      const b = r[i];
      if (!b?.befund || b.befund === "doppelzahlung") return z;
      return { ...z, befund: b.befund, vorhandene: b.kandidaten };
    }) ?? null;
  const erster = r.find((b) => b?.befund && b.befund !== "doppelzahlung")?.befund;
  const alle = r.every((b) => b?.befund);
  // eine Buchung über den ganzen Betrag geht vor, solange nicht jede Zeile selbst einen Befund hat
  const gesamt = alle ? null : await pruefeGesamt(u, a.kategorie, orte, akteur);
  if (gesamt) return mitBefund({ ...v, aufteilung: { ...a, zeilen } }, gesamt, u.datum);
  const gruende = [...v.gruende];
  if (!erster) {
    const voll = r.find((b) => b?.ausgeschoepft)?.ausgeschoepft;
    return voll ? { ...v, sicher: false, gruende: [{ code: "jahresbetrag_ausgeschoepft", jahr: voll.datum.getUTCFullYear(), wert: KATEGORIE_BEZEICHNUNG[a.kategorie] }, ...gruende] } : v;
  }
  for (const [i, b] of r.entries()) {
    const cent = (x: { betragCent: number; verdeckt?: boolean }) => (x.verdeckt ? {} : { cent: x.betragCent });
    if (b?.monat) gruende.unshift({ code: "schon_gebucht_monat", wert: `${String(b.monat.datum.getUTCMonth() + 1).padStart(2, "0")}/${b.monat.datum.getUTCFullYear()} (Zeile ${i + 1})`, ...cent(b.monat) });
    else if (b?.jahresbetrag) gruende.unshift({ code: "jahresbetrag", jahr: u.datum.getUTCFullYear(), wert: `Zeile ${i + 1}`, ...cent(b.jahresbetrag) });
    else if (b?.gleicherBetrag) gruende.unshift({ code: "gleicher_betrag", wert: `Zeile ${i + 1}: Buchung vom ${formatiereDatum(b.gleicherBetrag.datum)}`, ...cent(b.gleicherBetrag) });
  }
  // Paket „abgleich“: hat jede Zeile vorhandene Buchungen, lässt sich der ganze Umsatz in einem Schritt verknüpfen
  const vorhandene = alle ? [...new Set(r.flatMap((b) => b?.kandidaten ?? []))] : [];
  return { ...v, sicher: false, befund: erster, gruende, ...(vorhandene.length > 0 ? { vorhandene } : {}), aufteilung: { ...a, zeilen } };
}

export interface ZeilePlan extends ZeilenOrt {
  betragCent: number;
  /** vorhandene Buchungen, die diese Zeile übernimmt (statt neu zu buchen); angerechnet wird höchstens ihr Rest */
  verknuepfen?: string[];
}

/**
 * Bucht die Zeilen (neu bzw. verknüpft) in der Transaktion des Aufrufers; liefert alle Buchungs-Ids und die Zeilen
 * zum Speichern am Umsatz und die Anteile. Verknüpfte Buchungen: am Ort der Zeile, mit Rest (Paket „abgleich“).
 */
export async function bucheAufteilungInTx(
  tx: Tx,
  akteur: Akteur,
  u: UmsatzKern & { id: string },
  p: { kategorie: BuchungsKategorie; beschreibung: string },
  zeilen: readonly ZeilePlan[],
  herkunft: Record<string, string>,
): Promise<{ buchungIds: string[]; zeilen: AufteilZeile[]; ungedecktCent: number }> {
  const ids: string[] = [];
  const gespeichert: AufteilZeile[] = [];
  const neu: string[] = [];
  let ungedecktCent = 0;
  const alle = zeilen.flatMap((z) => z.verknuepfen ?? []);
  if (new Set(alle).size !== alle.length) throw new RegelFehler("Dieselbe vorhandene Buchung kann nur eine Zeile übernehmen.");
  // Sperre auf allen vorhandenen Buchungen in einem Schritt (feste Reihenfolge nach Id)
  const vorhandene = await sperreBuchungenInTx(tx, akteur, alle);
  const ort = (z: ZeilenOrt) => (z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId! });
  for (const z of zeilen) {
    if (z.verknuepfen && z.verknuepfen.length > 0) {
      const buchungen = vorhandene.filter((b) => z.verknuepfen!.includes(b.id));
      if (buchungen.every((b) => b.restCent === 0)) throw new RegelFehler("Diese Buchung ist schon ganz mit anderen Umsätzen verknüpft (Rest 0,00 €).");
      const v = verteileAnteile(z.betragCent, buchungen);
      await schreibeAnteileInTx(tx, u.id, v.anteile, buchungen);
      ungedecktCent += v.ungedecktCent;
      ids.push(...z.verknuepfen);
      gespeichert.push({ ...ort(z), betragCent: z.betragCent, verknuepft: true, buchungIds: [...z.verknuepfen] });
      continue;
    }
    const b = await einzelBuchung(tx, akteur, z.wohnungId ? { art: "wohnung", id: z.wohnungId } : { art: "wohnobjekt", id: z.wohnobjektId! }, u, p.kategorie, p.beschreibung, herkunft, {
      betragCent: z.betragCent,
    });
    ids.push(b.id);
    neu.push(b.id);
    gespeichert.push({ ...ort(z), betragCent: z.betragCent, buchungIds: [b.id] });
  }
  await schreibeVolleAnteileInTx(tx, u.id, neu);
  return { buchungIds: ids, zeilen: gespeichert, ungedecktCent };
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
  return { id, neu: !vorhanden, geaendert: true };
}
