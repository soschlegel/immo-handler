// Vorgänge laden und einordnen (Paket „vorgang“): je Art, wo sie liegen (`Lage`), wie sie heißen und ob sie offen sind; dazu die Bedingungen
// für „alles an diesem Vorgang“. Wer was sieht, sagen allein die Bausteine aus sicht.ts, hier je Art angehängt. Regeln: src/lib/vorgang/.

import type { Prisma } from "@/generated/prisma/client";
import { STATUS_BEZEICHNUNG } from "@/lib/aufgaben";
import { formatiereDatum, heute } from "@/lib/datum";
import type { Ort } from "@/lib/dokument-ort";
import { BEENDET, STAND_TEXT } from "@/lib/interessenten/arten";
import { interessentName } from "@/lib/interessenten/regeln";
import { STATUS_TEXT, VON_GENITIV } from "@/lib/kuendigung/regeln";
import { ABGESCHLOSSEN, SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { OHNE_VORGANG, VORGANG_ARTEN, VORGANG_FELD, VORGANG_SPALTEN, vorgangHref, vorgangSchluessel, vorgangText, vorgangVon, type Bezug, type Lage, type Vorgang, type VorgangAngabe, type VorgangArt, type VorgangFelder } from "@/lib/vorgang/vorgang";
import type { VorgangKandidat } from "@/lib/vorgang/vorschlag";
import { ladeZusammen } from "@/server/abfragen";
import { anMietverhaeltnisBedingung, anWohnungBedingung, objektOderWohnungBedingung, undBereich, type OrtRecht, type Sicht } from "@/server/access/sicht";
import type { db, Tx } from "@/server/db";

type Client = Tx | typeof db;

export interface GeladenerVorgang extends VorgangKandidat {
  lage: Lage;
  geaendertAm: Date;
}

const EINHEIT = { select: { id: true, bezeichnung: true, wohnobjektId: true } } as const;

interface Frage {
  ids?: string[];
  lage?: Lage;
  nurOffene?: boolean;
  anzahl?: number;
}

/** Einheiten, die zur Lage passen: genau diese oder alle des Objekts */
const einheitBei = (l: Lage) => (l.wohnungId ? { id: l.wohnungId } : { wohnobjektId: l.wohnobjektId });
const objektOderEinheit = (l: Lage) => ({ OR: [{ wohnobjektId: l.wohnobjektId }, { wohnung: einheitBei(l) }] });
const grenze = (f: Frage) => ({ orderBy: [{ geaendertAm: "desc" as const }, { id: "asc" as const }], ...(f.anzahl ? { take: f.anzahl } : {}) });
const idsAus = (f: Frage) => (f.ids ? { id: { in: f.ids } } : {});

/** `bereich`: undefined = ohne Prüfung (nur für „passt das noch zum Ort?“, nie zur Anzeige) */
const LADEN: Record<VorgangArt, (c: Client, f: Frage, s: Sicht | null, recht: OrtRecht) => Promise<GeladenerVorgang[]>> = {
  async schaden(c, f, s, recht) {
    const basis: Prisma.SchadenWhereInput = { AND: [idsAus(f), f.lage ? objektOderEinheit(f.lage) : {}, f.nurOffene ? { status: { notIn: [...ABGESCHLOSSEN] } } : {}] };
    const liste = await c.schaden.findMany({ where: undBereich(basis, s ? objektOderWohnungBedingung(s, recht) : undefined), select: { id: true, titel: true, status: true, schadennummer: true, wohnobjektId: true, wohnung: EINHEIT, geaendertAm: true }, ...grenze(f) });
    return liste.map((x) => ({
      art: "schaden",
      id: x.id,
      titel: x.titel,
      stand: SCHADEN_STATUS_TEXT[x.status],
      offen: !(ABGESCHLOSSEN as readonly string[]).includes(x.status),
      href: vorgangHref({ art: "schaden", id: x.id }),
      kennungen: x.schadennummer ? [x.schadennummer] : [],
      lage: { wohnobjektId: x.wohnobjektId ?? x.wohnung!.wohnobjektId, wohnungId: x.wohnung?.id ?? null, mietverhaeltnisId: null },
      geaendertAm: x.geaendertAm,
    }));
  },
  async aufgabe(c, f, s, recht) {
    const basis: Prisma.AufgabeWhereInput = { AND: [idsAus(f), f.lage ? objektOderEinheit(f.lage) : {}, f.nurOffene ? { status: { not: "ERLEDIGT" } } : {}] };
    const liste = await c.aufgabe.findMany({ where: undBereich(basis, s ? objektOderWohnungBedingung(s, recht) : undefined), select: { id: true, titel: true, status: true, wohnobjektId: true, wohnung: EINHEIT, geaendertAm: true }, ...grenze(f) });
    return liste.map((x) => ({
      art: "aufgabe",
      id: x.id,
      titel: x.titel,
      stand: STATUS_BEZEICHNUNG[x.status],
      offen: x.status !== "ERLEDIGT",
      href: vorgangHref({ art: "aufgabe", id: x.id }),
      kennungen: [],
      lage: { wohnobjektId: x.wohnobjektId ?? x.wohnung!.wohnobjektId, wohnungId: x.wohnung?.id ?? null, mietverhaeltnisId: null },
      geaendertAm: x.geaendertAm,
    }));
  },
  async neuvermietung(c, f, s, recht) {
    const basis: Prisma.NeuvermietungWhereInput = { AND: [idsAus(f), f.lage ? { wohnung: einheitBei(f.lage) } : {}, f.nurOffene ? { abgeschlossenAm: null } : {}] };
    const liste = await c.neuvermietung.findMany({ where: undBereich(basis, s ? anWohnungBedingung(s, recht) : undefined), select: { id: true, begonnenAm: true, abgeschlossenAm: true, wohnung: EINHEIT, geaendertAm: true }, ...grenze(f) });
    return liste.map((x) => ({
      art: "neuvermietung",
      id: x.id,
      titel: `Neuvermietung ${x.wohnung.bezeichnung}`,
      stand: x.abgeschlossenAm ? `abgeschlossen am ${formatiereDatum(x.abgeschlossenAm)}` : `läuft seit ${formatiereDatum(x.begonnenAm)}`,
      offen: x.abgeschlossenAm === null,
      href: vorgangHref({ art: "neuvermietung", id: x.id }),
      kennungen: [],
      lage: { wohnobjektId: x.wohnung.wohnobjektId, wohnungId: x.wohnung.id, mietverhaeltnisId: null },
      geaendertAm: x.geaendertAm,
    }));
  },
  async interessent(c, f, s, recht) {
    const basis: Prisma.InteressentWhereInput = { AND: [idsAus(f), f.lage ? { wohnung: einheitBei(f.lage) } : {}, f.nurOffene ? { stand: { notIn: [...BEENDET] } } : {}] };
    // Name wie in der Liste der Interessenten; er steht nie im AuditLog.
    const liste = await c.interessent.findMany({ where: undBereich(basis, s ? anWohnungBedingung(s, recht) : undefined), select: { id: true, stand: true, wohnung: EINHEIT, geaendertAm: true, personen: { select: { vorname: true, name: true }, orderBy: { reihenfolge: "asc" } } }, ...grenze(f) });
    return liste.map((x) => ({
      art: "interessent",
      id: x.id,
      titel: interessentName(x.personen),
      stand: STAND_TEXT[x.stand],
      offen: !(BEENDET as readonly string[]).includes(x.stand),
      href: vorgangHref({ art: "interessent", id: x.id }),
      kennungen: [],
      lage: { wohnobjektId: x.wohnung.wohnobjektId, wohnungId: x.wohnung.id, mietverhaeltnisId: null },
      geaendertAm: x.geaendertAm,
    }));
  },
  async kuendigung(c, f, s, recht) {
    const tag = heute();
    const amMv: Prisma.MietverhaeltnisWhereInput = { AND: [f.lage ? { wohnung: einheitBei(f.lage), ...(f.lage.mietverhaeltnisId ? { id: f.lage.mietverhaeltnisId } : {}) } : {}, f.nurOffene ? { OR: [{ ende: null }, { ende: { gte: tag } }] } : {}] };
    const basis: Prisma.KuendigungWhereInput = { AND: [idsAus(f), { mietverhaeltnis: amMv }, f.nurOffene ? { status: { not: "ZURUECKGENOMMEN" } } : {}] };
    const liste = await c.kuendigung.findMany({ where: undBereich(basis, s ? anMietverhaeltnisBedingung(s, recht) : undefined), select: { id: true, von: true, status: true, zugangAm: true, geaendertAm: true, mietverhaeltnis: { select: { id: true, ende: true, wohnung: EINHEIT } } }, ...grenze(f) });
    return liste.map((x) => ({
      art: "kuendigung",
      id: x.id,
      titel: `Kündigung ${VON_GENITIV[x.von]} vom ${formatiereDatum(x.zugangAm)}`,
      stand: STATUS_TEXT[x.status],
      offen: x.status !== "ZURUECKGENOMMEN" && (x.mietverhaeltnis.ende === null || x.mietverhaeltnis.ende >= tag),
      href: vorgangHref({ art: "kuendigung", id: x.id }, x.mietverhaeltnis.id),
      kennungen: [],
      lage: { wohnobjektId: x.mietverhaeltnis.wohnung.wohnobjektId, wohnungId: x.mietverhaeltnis.wohnung.id, mietverhaeltnisId: x.mietverhaeltnis.id },
      geaendertAm: x.geaendertAm,
    }));
  },
};

/** Ein Vorgang im Bereich der Person (mit diesem Recht); null, wenn es ihn nicht gibt oder sie ihn nicht sehen darf. */
export async function ladeVorgang(c: Client, s: Sicht, v: Vorgang, recht: OrtRecht = "lesen"): Promise<GeladenerVorgang | null> {
  return (await LADEN[v.art](c, { ids: [v.id] }, s, recht))[0] ?? null;
}

/** Nur wo er liegt, ohne Prüfung der Rechte: für „passt er noch zum Ort?“ */
export async function ladeVorgangsLage(c: Client, v: Vorgang): Promise<Lage | null> {
  return (await LADEN[v.art](c, { ids: [v.id] }, null, "lesen"))[0]?.lage ?? null;
}

/** Vorgänge, die ein Ort anbietet (derselbe Ort, darüber, darunter), je Art höchstens `anzahl`, zuletzt geänderte zuerst. */
export async function ladeVorgaengeAmOrt(c: Client, s: Sicht, lage: Lage, recht: OrtRecht, o: { auchErledigte: boolean; anzahl: number }): Promise<{ liste: GeladenerVorgang[]; gekuerzt: boolean }> {
  const jeArt = await ladeZusammen(c, VORGANG_ARTEN.map((art) => () => LADEN[art](c, { lage, nurOffene: !o.auchErledigte, anzahl: o.anzahl + 1 }, s, recht)));
  return { liste: jeArt.flatMap((l) => l.slice(0, o.anzahl)), gekuerzt: jeArt.some((l) => l.length > o.anzahl) };
}

/** Angaben zu den Vorgängen vieler Einträge, je Art eine Abfrage. Was die Person nicht sehen darf, fehlt (Projektregel „Verweise in Antworten“). */
export async function vorgangsAngabenFuer(c: Client, s: Sicht, zeilen: readonly ({ id: string } & Partial<VorgangFelder>)[]): Promise<Map<string, VorgangAngabe>> {
  const ids = new Map<VorgangArt, Set<string>>();
  const jeZeile = zeilen.flatMap((z) => {
    const v = vorgangVon(z);
    if (!v) return [];
    ids.set(v.art, (ids.get(v.art) ?? new Set()).add(v.id));
    return [[z.id, v] as const];
  });
  if (jeZeile.length === 0) return new Map();
  const geladen = await ladeZusammen(c, [...ids].map(([art, menge]) => () => LADEN[art](c, { ids: [...menge] }, s, "lesen")));
  const nachSchluessel = new Map(geladen.flat().map((v) => [vorgangSchluessel(v), alsAngabe(v)]));
  return new Map(jeZeile.flatMap(([id, v]) => {
    const a = nachSchluessel.get(vorgangSchluessel(v));
    return a ? [[id, a] as const] : [];
  }));
}

/** „Schaden: Heizung tropft“ je Dokument bzw. E-Mail (Treffer der Suche); nur sichtbare Vorgänge */
export async function vorgangsTexteFuer(c: Client, s: Sicht, art: "dokument" | "email", ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const wo = { where: { id: { in: [...ids] } }, select: { id: true, ...VORGANG_SPALTEN } };
  const zeilen = art === "dokument" ? await c.dokument.findMany(wo) : await c.email.findMany(wo);
  return new Map([...(await vorgangsAngabenFuer(c, s, zeilen))].map(([id, v]) => [id, vorgangText(v)]));
}

export function alsAngabe({ art, id, titel, stand, offen, href }: VorgangAngabe): VorgangAngabe {
  return { art, id, titel, stand, offen, href };
}

export async function lageVonOrt(c: Client, ort: Ort): Promise<Lage | null> {
  const { art, id } = ort;
  if (art === "wohnobjekt") return (await c.wohnobjekt.count({ where: { id } })) > 0 ? { wohnobjektId: id, wohnungId: null, mietverhaeltnisId: null } : null;
  if (art === "wohnung") {
    const w = await c.wohnung.findUnique({ where: { id }, select: { wohnobjektId: true } });
    return w && { wohnobjektId: w.wohnobjektId, wohnungId: id, mietverhaeltnisId: null };
  }
  if (art === "mietverhaeltnis") {
    const m = await c.mietverhaeltnis.findUnique({ where: { id }, select: { wohnung: EINHEIT } });
    return m && { wohnobjektId: m.wohnung.wohnobjektId, wohnungId: m.wohnung.id, mietverhaeltnisId: id };
  }
  const a = await c.abrechnung.findUnique({ where: { id }, select: { mietverhaeltnisId: true, wohnung: EINHEIT } });
  return a && { wohnobjektId: a.wohnung.wohnobjektId, wohnungId: a.wohnung.id, mietverhaeltnisId: a.mietverhaeltnisId };
}

/** Einträge, deren Ort zu einem Vorgang passt: dieselbe Regel wie `passtZumOrt`, als Bedingung für E-Mails und Dokumente. */
export function anPassendemOrt(l: Lage) {
  const einheit = einheitBei(l);
  return {
    OR: [
      { wohnobjektId: l.wohnobjektId },
      { wohnung: einheit },
      { mietverhaeltnis: { wohnung: einheit, ...(l.mietverhaeltnisId ? { id: l.mietverhaeltnisId } : {}) } },
      { abrechnung: { wohnung: einheit, ...(l.mietverhaeltnisId ? { OR: [{ mietverhaeltnisId: null }, { mietverhaeltnisId: l.mietverhaeltnisId }] } : {}) } },
    ],
  };
}

/**
 * Was zu einem Vorgang bzw. einer Abrechnung gehört. Neben der Zuordnung zählen die Verweise, die es schon gab: die E-Mail, aus der eine Aufgabe
 * entstand, und Schreiben und Bestätigung einer Kündigung. Den Bereich der Person hängt der Dienst an.
 */
export function bezugBedingung(b: Bezug): { dokument: Prisma.DokumentWhereInput; email: Prisma.EmailWhereInput } {
  switch (b.art) {
    case "abrechnung":
      return { dokument: { abrechnungId: b.id }, email: { abrechnungId: b.id } };
    case "aufgabe":
      return { dokument: { aufgabeId: b.id }, email: { OR: [{ aufgabeId: b.id }, { aufgaben: { some: { id: b.id } } }] } };
    case "kuendigung":
      return { dokument: { OR: [{ kuendigungId: b.id }, { kuendigungen: { some: { id: b.id } } }, { kuendigungsBestaetigungen: { some: { id: b.id } } }] }, email: { kuendigungId: b.id } };
    default: {
      const w = { [VORGANG_FELD[b.art]]: b.id };
      return { dokument: w, email: w };
    }
  }
}

/** „mit Vorgang“ bzw. „ohne“; die Abrechnung als Ort zählt mit. */
export function mitVorgangBedingung(ja: boolean) {
  const ohne = { ...OHNE_VORGANG, abrechnungId: null };
  return ja ? { NOT: ohne } : ohne;
}
