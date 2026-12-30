// Die einzige Stelle, die aus der Datenbank bestimmt, wem eine Einheit bzw. ein Wohnobjekt gehört (Paket
// „eigentuemer“). Ohne Akteur: Die Dienste prüfen vorher den Zugriff und geben nur weiter, was ihr Leser sehen darf.
// Teil 2 (Zugang für Eigentümer) knüpft hier an: `orteDesEigentuemers` liefert, worauf ein Eigentümer Rechte hätte.
// Regeln in `src/lib/eigentum.ts`.

import { basispunkteAus, wirksameAnteile, type Anteil, type WirksameAnteile } from "@/lib/eigentum";
import type { Personenart } from "@/lib/schreiben/form";
import { ladeZusammen } from "@/server/abfragen";
import { db, type Tx } from "@/server/db";

type Client = Tx | typeof db;

/** Was die Dokumente über einen Eigentümer brauchen (ohne Steuer-ID, Notiz). */
export interface EigentuemerAngaben {
  id: string;
  name: string;
  /** „ich“ oder „wir“ in Schreiben (src/lib/schreiben/form.ts); null = nicht angegeben */
  personenart: Personenart | null;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
  iban: string | null;
  kontoinhaber: string | null;
  bank: string | null;
}

export interface WirksamerAnteil extends Anteil {
  eigentuemer: EigentuemerAngaben;
}

export const EIGENTUEMER_ANGABEN = {
  id: true,
  name: true,
  personenart: true,
  anschrift: true,
  vertretenDurch: true,
  email: true,
  telefon: true,
  iban: true,
  kontoinhaber: true,
  bank: true,
} as const;

const ANTEIL_AUSWAHL = {
  eigentuemerId: true,
  wohnobjektId: true,
  wohnungId: true,
  anteilProzent: true,
  eigentuemer: { select: EIGENTUEMER_ANGABEN },
} as const;

type AnteilZeile = {
  eigentuemerId: string;
  wohnobjektId: string | null;
  wohnungId: string | null;
  anteilProzent: { toString(): string };
  eigentuemer: EigentuemerAngaben;
};

/** Größter Anteil zuerst, dann nach Name (feste Reihenfolge für Dokumente und Rechnung). */
function ordne(zeilen: AnteilZeile[]): WirksamerAnteil[] {
  return zeilen
    .map((z) => ({ eigentuemerId: z.eigentuemerId, basispunkte: basispunkteAus(z.anteilProzent), eigentuemer: z.eigentuemer }))
    .sort((a, b) => b.basispunkte - a.basispunkte || a.eigentuemer.name.localeCompare(b.eigentuemer.name, "de") || a.eigentuemerId.localeCompare(b.eigentuemerId));
}

function gruppiere(zeilen: AnteilZeile[], schluessel: (z: AnteilZeile) => string | null): Map<string, WirksamerAnteil[]> {
  const roh = new Map<string, AnteilZeile[]>();
  for (const z of zeilen) {
    const k = schluessel(z);
    if (k) roh.set(k, [...(roh.get(k) ?? []), z]);
  }
  return new Map([...roh].map(([k, v]) => [k, ordne(v)]));
}

/** Eigene Anteile der Wohnobjekte (nicht die ihrer Einheiten). */
export async function anteileDerObjekte(client: Client, wohnobjektIds: readonly string[]): Promise<Map<string, WirksamerAnteil[]>> {
  if (wohnobjektIds.length === 0) return new Map();
  const zeilen = await client.eigentumsanteil.findMany({ where: { wohnobjektId: { in: [...wohnobjektIds] } }, select: ANTEIL_AUSWAHL });
  return gruppiere(zeilen, (z) => z.wohnobjektId);
}

/** Wirksame Anteile je Einheit (eigene, sonst die ihres Wohnobjekts). */
export async function eigentumDerEinheiten(
  client: Client,
  wohnungIds: readonly string[],
): Promise<Map<string, WirksameAnteile<WirksamerAnteil>>> {
  if (wohnungIds.length === 0) return new Map();
  const einheiten = await client.wohnung.findMany({ where: { id: { in: [...wohnungIds] } }, select: { id: true, wohnobjektId: true } });
  const [eigene, objekte] = await ladeZusammen(client, [
    async () => gruppiere(await client.eigentumsanteil.findMany({ where: { wohnungId: { in: einheiten.map((e) => e.id) } }, select: ANTEIL_AUSWAHL }), (x) => x.wohnungId),
    () => anteileDerObjekte(client, [...new Set(einheiten.map((e) => e.wohnobjektId))]),
  ]);
  return new Map(einheiten.map((e) => [e.id, wirksameAnteile(eigene.get(e.id) ?? [], objekte.get(e.wohnobjektId) ?? [])]));
}

/** Wirksame Anteile einer Einheit. */
export async function eigentumDerEinheit(client: Client, wohnungId: string): Promise<WirksameAnteile<WirksamerAnteil>> {
  return (await eigentumDerEinheiten(client, [wohnungId])).get(wohnungId) ?? { anteile: [], herkunft: "keine" };
}

/** Anteile eines Wohnobjekts (seine eigenen; Einheiten mit eigenen Anteilen weichen davon ab). */
export async function eigentumDesObjekts(client: Client, wohnobjektId: string): Promise<WirksameAnteile<WirksamerAnteil>> {
  const anteile = (await anteileDerObjekte(client, [wohnobjektId])).get(wohnobjektId) ?? [];
  return { anteile, herkunft: anteile.length > 0 ? "objekt" : "keine" };
}

/**
 * Eigentümer, die an einem Wohnobjekt irgendwo beteiligt sind – am Objekt oder an einer seiner Einheiten (Gegenstück zu
 * `orteDesEigentuemers().wohnobjektIds`; Paket „mailversand“: wessen Versandwege in Frage kommen).
 */
export async function beteiligteAmObjekt(client: Client, wohnobjektId: string): Promise<Set<string>> {
  const zeilen = await client.eigentumsanteil.findMany({ where: { OR: [{ wohnobjektId }, { wohnung: { wohnobjektId } }] }, select: { eigentuemerId: true } });
  return new Set(zeilen.map((z) => z.eigentuemerId));
}

export interface OrteDesEigentuemers {
  /** Wohnobjekte, an denen er irgendwo beteiligt ist (am Objekt oder an einer Einheit) */
  wohnobjektIds: Set<string>;
  /** Wohnobjekte, deren Einträge am Objekt (Buchungen, Darlehen) ihm zuzurechnen sind: eigener Anteil am Objekt,
   *  oder das Objekt hat keine Anteile und er ist an einer seiner Einheiten beteiligt */
  objektEintraegeIds: Set<string>;
  /**
   * Teilmenge davon, an der er nur lesen darf (Paket „sicher“, Entscheidung des Eigentümers „Alle lesen, nur du
   * änderst“): Objekt ohne eigene Anteile, dessen Einheiten verschiedenen Eigentümern bzw. mit verschiedenen Anteilen
   * gehören. Hat das Objekt genau eine Einheit oder gehören alle Einheiten gleich, bleibt es „eigen“.
   */
  objektEintraegeNurLesen: Set<string>;
  /** Einheiten mit wirksamem Anteil > 0 */
  wohnungIds: Set<string>;
}

/** Wo ein Eigentümer einen wirksamen Anteil hat (Filter; Anknüpfung für Teil 2). */
export async function orteDesEigentuemers(client: Client, eigentuemerId: string): Promise<OrteDesEigentuemers> {
  const eigene = await client.eigentumsanteil.findMany({ where: { eigentuemerId }, select: { wohnobjektId: true, wohnungId: true } });
  const objektIds = eigene.map((a) => a.wohnobjektId).filter((x): x is string => !!x);
  const einheitIds = eigene.map((a) => a.wohnungId).filter((x): x is string => !!x);
  // Einheiten der Objekte, an denen er beteiligt ist, ohne eigene Anteile (erben) – oder mit eigenen Anteilen von ihm
  const kandidaten = await client.wohnung.findMany({
    where: { OR: [{ wohnobjektId: { in: objektIds } }, { id: { in: einheitIds } }] },
    select: { id: true, wohnobjektId: true, _count: { select: { eigentumsanteile: true } } },
  });
  const wohnungIds = new Set<string>();
  for (const w of kandidaten) {
    if (einheitIds.includes(w.id) || (w._count.eigentumsanteile === 0 && objektIds.includes(w.wohnobjektId))) wohnungIds.add(w.id);
  }
  const wohnobjektIds = new Set([...objektIds, ...kandidaten.filter((w) => wohnungIds.has(w.id)).map((w) => w.wohnobjektId)]);
  const ohneObjektAnteile = await client.wohnobjekt.findMany({
    where: { id: { in: [...wohnobjektIds].filter((id) => !objektIds.includes(id)) }, eigentumsanteile: { none: {} } },
    select: { id: true },
  });
  const nurLesen = await gemischteObjekte(client, ohneObjektAnteile.map((o) => o.id));
  return { wohnobjektIds, objektEintraegeIds: new Set([...objektIds, ...ohneObjektAnteile.map((o) => o.id)]), objektEintraegeNurLesen: nurLesen, wohnungIds };
}

/**
 * Objekte (ohne eigene Anteile), deren Einheiten nicht alle denselben Eigentümern mit denselben Anteilen gehören
 * (eine Einheit ohne Anteile zählt als anders). Mit genau einer Einheit nie gemischt.
 */
async function gemischteObjekte(client: Client, wohnobjektIds: string[]): Promise<Set<string>> {
  if (wohnobjektIds.length === 0) return new Set();
  const einheiten = await client.wohnung.findMany({
    where: { wohnobjektId: { in: wohnobjektIds } },
    select: { wohnobjektId: true, eigentumsanteile: { select: { eigentuemerId: true, anteilProzent: true } } },
  });
  const zeichen = new Map<string, Set<string>>();
  for (const w of einheiten) {
    const z = w.eigentumsanteile
      .map((a) => `${a.eigentuemerId}:${basispunkteAus(a.anteilProzent)}`)
      .sort()
      .join("|");
    zeichen.set(w.wohnobjektId, (zeichen.get(w.wohnobjektId) ?? new Set()).add(z));
  }
  return new Set([...zeichen].filter(([, z]) => z.size > 1).map(([id]) => id));
}

/** Angaben des Betreibers (Vermieterangaben ohne Wohnobjekt) als Rückfall, wenn kein Eigentümer zugeordnet ist. */
export async function betreiberAngaben(client: Client): Promise<Omit<EigentuemerAngaben, "id"> | null> {
  return client.vermieterangaben.findFirst({
    where: { wohnobjektId: null },
    select: { name: true, personenart: true, anschrift: true, vertretenDurch: true, email: true, telefon: true, iban: true, kontoinhaber: true, bank: true },
  });
}

export interface VermieterDerEinheit {
  /** woher die Angaben stammen */
  quelle: "eigentuemer" | "betreiber" | "keine";
  /** Eigentümer in fester Reihenfolge, bzw. der Betreiber als einziger Eintrag (dann `id` leer) */
  vermieter: EigentuemerAngaben[];
}

/**
 * Regel „wer ist Vermieter“ aus geladenen Angaben (Paket „einstieg2“: auch für die Prüfung „Vermieter ohne
 * Bankverbindung“, gesammelt geladen): wirksame Eigentümer, sonst der Betreiber, sonst keiner.
 */
export function vermieterAus(anteile: readonly WirksamerAnteil[], betreiber: Omit<EigentuemerAngaben, "id"> | null): VermieterDerEinheit {
  if (anteile.length > 0) return { quelle: "eigentuemer", vermieter: anteile.map((a) => a.eigentuemer) };
  return betreiber ? { quelle: "betreiber", vermieter: [{ id: "", ...betreiber }] } : { quelle: "keine", vermieter: [] };
}

/** Vermieter einer Einheit für Dokumente: wirksame Eigentümer, sonst der Betreiber. */
export async function vermieterDerEinheit(client: Client, wohnungId: string): Promise<VermieterDerEinheit> {
  const eigentum = await eigentumDerEinheit(client, wohnungId);
  return vermieterAus(eigentum.anteile, eigentum.anteile.length > 0 ? null : await betreiberAngaben(client));
}

const OHNE_BANK = { id: true, name: true, personenart: true, anschrift: true, vertretenDurch: true, email: true, telefon: true } as const;
const KEINE_BANK = { iban: null, kontoinhaber: null, bank: null };

/**
 * Wie `vermieterDerEinheit`, aber ohne die Bankverbindung überhaupt zu laden: für Mieterbereich und Links für Interessenten. Die
 * Datenbank-Rolle ihres Eingangs darf diese Spalten nicht lesen (src/server/mieter-rolle/rechte.ts).
 */
export async function vermieterOhneBank(client: Client, wohnungId: string): Promise<VermieterDerEinheit> {
  const w = await client.wohnung.findUnique({ where: { id: wohnungId }, select: { wohnobjektId: true } });
  const zeilen = w
    ? await client.eigentumsanteil.findMany({
        where: { OR: [{ wohnungId }, { wohnobjektId: w.wohnobjektId }] },
        select: { eigentuemerId: true, wohnobjektId: true, wohnungId: true, anteilProzent: true, eigentuemer: { select: OHNE_BANK } },
      })
    : [];
  const alle = zeilen.map((z) => ({ ...z, eigentuemer: { ...z.eigentuemer, ...KEINE_BANK } }));
  const { anteile } = wirksameAnteile(ordne(alle.filter((z) => z.wohnungId === wohnungId)), ordne(alle.filter((z) => z.wohnungId === null)));
  if (anteile.length > 0) return vermieterAus(anteile, null);
  const betreiber = await client.vermieterangaben.findFirst({ where: { wohnobjektId: null }, select: OHNE_BANK });
  return betreiber ? { quelle: "betreiber", vermieter: [{ ...betreiber, ...KEINE_BANK, id: "" }] } : { quelle: "keine", vermieter: [] };
}

/** Vermieter für Schreiben zu einem Wohnobjekt ohne Einheit (Schäden am Haus): seine Eigentümer, sonst der Betreiber. */
export async function vermieterDesObjekts(client: Client, wohnobjektId: string): Promise<VermieterDerEinheit> {
  const { anteile } = await eigentumDesObjekts(client, wohnobjektId);
  return vermieterAus(anteile, anteile.length > 0 ? null : await betreiberAngaben(client));
}

export interface AuswertungsAnteile {
  /** wirksame Anteile je Einheit */
  einheit: Map<string, Anteil[]>;
  /** für Einträge am Wohnobjekt: bei genau einer Einheit deren Anteile, sonst die des Wohnobjekts */
  objekt: Map<string, Anteil[]>;
}

/** Anteile für Auswertungen je Eigentümer (Steuer-Report, Jahresmappe) – eine Regel für beide. */
export async function auswertungsAnteile(client: Client): Promise<AuswertungsAnteile> {
  const [einheiten, objekte] = await ladeZusammen(client, [
    () => client.wohnung.findMany({ select: { id: true, wohnobjektId: true } }),
    () => client.wohnobjekt.findMany({ select: { id: true } }),
  ]);
  const [wirksam, eigene] = await ladeZusammen(client, [
    () => eigentumDerEinheiten(client, einheiten.map((w) => w.id)),
    () => anteileDerObjekte(client, objekte.map((o) => o.id)),
  ]);
  const einheit = new Map<string, Anteil[]>([...wirksam].map(([id, w]) => [id, w.anteile]));
  // Einheiten einmal nach Objekt gruppieren (statt je Objekt alle zu durchsuchen)
  const jeObjekt = new Map<string, string[]>();
  for (const w of einheiten) {
    const l = jeObjekt.get(w.wohnobjektId);
    if (l) l.push(w.id);
    else jeObjekt.set(w.wohnobjektId, [w.id]);
  }
  const objekt = new Map<string, Anteil[]>(
    objekte.map((o) => {
      const seine = jeObjekt.get(o.id) ?? [];
      return [o.id, seine.length === 1 ? (einheit.get(seine[0]) ?? []) : (eigene.get(o.id) ?? [])];
    }),
  );
  return { einheit, objekt };
}
