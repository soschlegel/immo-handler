// Adressbuch (Paket „kontakte“): eine lesende Sicht über Kontakte, Mieter, Interessenten, Eigentümer und Hausverwaltungen. Gepflegt wird am
// Ursprung; die Tabellen bleiben getrennt.
//
// Rechte: Jede Quelle lädt mit den Bausteinen, die auch ihre eigene Seite nutzt (`kontaktBedingung`, `anMietverhaeltnisBedingung`,
// `hausverwaltungBedingung`; Eigentümer über `listeEigentuemer`, das bei fremden alles außer dem Namen leert). Orte werden nur
// genannt, soweit sie sichtbar sind. Vereinheitlichen, Suche, Zählung und Seiten macht danach src/lib/kontakte/adressbuch.ts auf
// diesen Zeilen (Begründung dort) – es gibt keine zweite Fassung der Sichtregeln in SQL.
//
// Bestand: Vorgabe ohne Personen, die nur an Kaufkandidaten oder verworfenen Objekten hängen (`kandidaten` nimmt sie auf);
// allgemeine Kontakte und Eigentümer stehen immer darin.

import { adressName, stelleAdressbuchZusammen, type AdressArt, type AdressOrt, type AdressZeile } from "@/lib/kontakte/adressbuch";
import { heute as heuteBerechnen } from "@/lib/datum";
import { personName } from "@/lib/interessenten/regeln";
import { mietStatus } from "@/lib/zeitraum";
import type { Prisma } from "@/generated/prisma/client";
import { BESTAND_AN_MIETVERHAELTNIS, BESTAND_AN_WOHNUNG, BESTAND_HAUSVERWALTUNG, BESTAND_KONTAKT, BESTAND_OBJEKT, BESTAND_WOHNUNG, und } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  ALLGEMEINER_KONTAKT,
  anMietverhaeltnisBedingung,
  anWohnungBedingung,
  eigentumsanteilBedingung,
  hausverwaltungBedingung,
  kontaktBedingung,
  kontaktObjektBedingung,
  ladeSicht,
  undBereich,
  verlangeOrt,
  verlangeWohnobjekt,
  wohnobjektBedingung,
  wohnungBedingung,
  type Sicht,
} from "@/server/access/sicht";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { seitenLage } from "./blatt";
import { listeEigentuemer } from "./eigentuemer";
import { holeEigentumAmOrt } from "./eigentum";
import { ortExistiert, type FinanzOrt } from "./finanz-ort";
import { OFFENER_INTERESSENT } from "./interessenten-filter";

export const PRO_SEITE = 50;

export interface AdressbuchFilter {
  /** leer = alle */
  arten?: AdressArt[];
  suche?: string;
  /** Wohnobjekt (mit allem darin) oder Einheit (nur was an ihr und ihren Mietverhältnissen hängt) */
  ort?: FinanzOrt;
  /** nur Kontakte, die für alle Objekte gelten */
  allgemein?: boolean;
  /** auch frühere Mieter */
  fruehere?: boolean;
  /** auch Personen an Kaufkandidaten und verworfenen Objekten */
  kandidaten?: boolean;
  seite?: number;
  offset?: number;
  proSeite?: number;
}

const LEER = { firma: null, bezeichnung: null, mobil: null, allgemein: false, stand: null, gewerke: [], bevorzugt: false };
const EINHEIT = { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } } as const;
const amMietverhaeltnis = (mv: { id: string; wohnung: { bezeichnung: string; wohnobjekt: { name: string } } }): AdressOrt => ({
  text: `${mv.wohnung.wohnobjekt.name} · ${mv.wohnung.bezeichnung}`,
  href: `/mietverhaeltnisse/${mv.id}`,
});

interface Rahmen {
  akteur: Akteur;
  s: Sicht;
  f: AdressbuchFilter;
  heute: Date;
}

async function kontakte({ s, f, heute }: Rahmen): Promise<AdressZeile[]> {
  const amOrt: Prisma.KontaktWhereInput | undefined = f.allgemein
    ? ALLGEMEINER_KONTAKT
    : f.ort?.art === "wohnobjekt"
      ? { OR: [{ objekte: { some: { wohnobjektId: f.ort.id } } }, { mietverhaeltnis: { wohnung: { wohnobjektId: f.ort.id } } }] }
      : f.ort && { mietverhaeltnis: { wohnungId: f.ort.id } };
  const liste = await db.kontakt.findMany({
    where: und(und(amOrt, f.kandidaten ? undefined : BESTAND_KONTAKT), kontaktBedingung(s)),
    select: {
      id: true,
      rolle: true,
      name: true,
      firma: true,
      bezeichnung: true,
      telefon: true,
      mobil: true,
      email: true,
      gewerke: true,
      bevorzugt: true,
      fuerAlleObjekte: true,
      objekte: { where: kontaktObjektBedingung(s), select: { wohnobjekt: { select: { id: true, name: true } } } },
      mietverhaeltnis: { select: { id: true, beginn: true, ende: true, wohnung: EINHEIT } },
    },
  });
  return liste.map(({ rolle, objekte, mietverhaeltnis: mv, fuerAlleObjekte, ...k }) => ({
    ...k,
    schluessel: `kontakt:${k.id}`,
    art: rolle,
    orte: mv
      ? [amMietverhaeltnis(mv)]
      : objekte.map((o) => ({ text: o.wohnobjekt.name, href: `/wohnobjekte/${o.wohnobjekt.id}` })).sort((a, b) => a.text.localeCompare(b.text, "de", { numeric: true })),
    allgemein: fuerAlleObjekte,
    stand: mv ? mietStatus(mv, heute) : null,
    href: `/kontakte/${k.id}`,
  }));
}

async function mieter({ s, f, heute }: Rahmen): Promise<AdressZeile[]> {
  if (f.allgemein) return [];
  const amOrt = f.ort && { mietverhaeltnis: f.ort.art === "wohnobjekt" ? { wohnung: { wohnobjektId: f.ort.id } } : { wohnungId: f.ort.id } };
  const liste = await db.mieter.findMany({
    where: und<Prisma.MieterWhereInput>(und<Prisma.MieterWhereInput>(amOrt, f.kandidaten ? undefined : BESTAND_AN_MIETVERHAELTNIS), anMietverhaeltnisBedingung(s)),
    select: { id: true, name: true, email: true, telefon: true, mietverhaeltnis: { select: { id: true, beginn: true, ende: true, wohnung: EINHEIT } } },
  });
  return liste.map(({ mietverhaeltnis: mv, ...m }) => ({
    ...LEER,
    ...m,
    schluessel: `mieter:${m.id}`,
    art: "MIETER",
    orte: [amMietverhaeltnis(mv)],
    stand: mietStatus(mv, heute),
    href: `/mietverhaeltnisse/${mv.id}`,
  }));
}

async function eigentuemer({ akteur, s, f }: Rahmen): Promise<AdressZeile[]> {
  if (f.allgemein) return [];
  const [liste, anteile] = await Promise.all([
    listeEigentuemer(akteur),
    db.eigentumsanteil.findMany({
      where: eigentumsanteilBedingung(s),
      select: { eigentuemerId: true, wohnobjekt: { select: { id: true, name: true } }, wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } } },
    }),
  ]);
  const orte = new Map<string, AdressOrt[]>();
  // An der Einheit die wirksamen Eigentümer (auch vom Objekt geerbt), am Objekt die mit einem Anteil an ihm oder einer Einheit.
  const amOrt = new Set<string>(f.ort?.art === "wohnung" ? (await holeEigentumAmOrt(akteur, { wohnungId: f.ort.id })).wirksam.map((x) => x.eigentuemerId) : []);
  for (const a of anteile) {
    const [text, href] = a.wohnobjekt ? [a.wohnobjekt.name, `/wohnobjekte/${a.wohnobjekt.id}`] : a.wohnung ? [`${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}`, `/wohnungen/${a.wohnung.id}`] : [null, null];
    if (!text) continue;
    orte.set(a.eigentuemerId, [...(orte.get(a.eigentuemerId) ?? []), { text, href }]);
    if (f.ort?.art === "wohnobjekt" && (a.wohnobjekt?.id ?? a.wohnung?.wohnobjekt.id) === f.ort.id) amOrt.add(a.eigentuemerId);
  }
  return liste
    .filter((e) => !f.ort || amOrt.has(e.id))
    .map((e) => ({
      ...LEER,
      schluessel: `eigentuemer:${e.id}`,
      id: e.id,
      art: "EIGENTUEMER",
      name: e.name,
      telefon: e.telefon,
      email: e.email,
      orte: (orte.get(e.id) ?? []).sort((a, b) => a.text.localeCompare(b.text, "de", { numeric: true })),
      href: `/eigentuemer/${e.id}`,
    }));
}

async function hausverwaltungen({ s, f }: Rahmen): Promise<AdressZeile[]> {
  if (f.allgemein || f.ort?.art === "wohnung") return [];
  const amOrt = f.ort && { wohnobjekte: { some: { id: f.ort.id } } };
  const liste = await db.hausverwaltung.findMany({
    where: und(und<Prisma.HausverwaltungWhereInput>(amOrt, f.kandidaten ? undefined : BESTAND_HAUSVERWALTUNG), hausverwaltungBedingung(s)),
    select: { id: true, name: true, ansprechpartner: true, telefon: true, email: true, wohnobjekte: { where: wohnobjektBedingung(s), select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] } },
  });
  return liste.map((h) => ({
    ...LEER,
    schluessel: `hausverwaltung:${h.id}`,
    id: h.id,
    art: "HAUSVERWALTUNG",
    // Der Name ist die Firma; der Ansprechpartner steht als Bezeichnung darunter.
    name: "",
    firma: h.name,
    bezeichnung: h.ansprechpartner,
    telefon: h.telefon,
    email: h.email,
    orte: h.wohnobjekte.map((w) => ({ text: w.name, href: `/wohnobjekte/${w.id}` })),
    href: `/hausverwaltungen/${h.id}`,
  }));
}

/** Paket „interessenten“: nur offene Vorgänge, je künftigem Vertragspartner eine Zeile. Namen können von Dritten stammen (Links). */
async function interessenten({ s, f }: Rahmen): Promise<AdressZeile[]> {
  if (f.allgemein) return [];
  const amOrt: Prisma.InteressentWhereInput = f.ort ? (f.ort.art === "wohnobjekt" ? { wohnung: { wohnobjektId: f.ort.id } } : { wohnungId: f.ort.id }) : {};
  const liste = await db.interessent.findMany({
    where: undBereich<Prisma.InteressentWhereInput>({ AND: [amOrt, OFFENER_INTERESSENT, f.kandidaten ? {} : BESTAND_AN_WOHNUNG] }, anWohnungBedingung(s)),
    select: { id: true, neuvermietungId: true, wohnung: EINHEIT, personen: { select: { id: true, vorname: true, name: true, telefon: true, email: true }, orderBy: { reihenfolge: "asc" } } },
  });
  return liste.flatMap((i) =>
    i.personen.map((p) => ({
      ...LEER,
      schluessel: `interessent:${p.id}`,
      id: i.id,
      art: "INTERESSENT" as const,
      name: personName(p),
      telefon: p.telefon,
      email: p.email,
      orte: [{ text: `Neuvermietung ${i.wohnung.wohnobjekt.name} · ${i.wohnung.bezeichnung}`, href: i.neuvermietungId ? `/neuvermietungen/${i.neuvermietungId}` : `/interessenten/${i.id}` }],
      href: `/interessenten/${i.id}`,
    })),
  );
}

/** Weitere Quellen hier ergänzen. */
const QUELLEN = [kontakte, mieter, interessenten, eigentuemer, hausverwaltungen];

/** Objekte und Einheiten für den Ort-Filter. */
export async function adressbuchOrte(akteur: Akteur, kandidaten = false) {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  const [objekte, wohnungen] = await Promise.all([
    db.wohnobjekt.findMany({ where: undBereich(kandidaten ? {} : BESTAND_OBJEKT, wohnobjektBedingung(s)), select: { id: true, name: true } }),
    db.wohnung.findMany({ where: undBereich(kandidaten ? {} : BESTAND_WOHNUNG, wohnungBedingung(s)), select: { id: true, bezeichnung: true, wohnobjektId: true, wohnobjekt: { select: { name: true } } } }),
  ]);
  return { objekte, wohnungen };
}

/** Eine Seite des Adressbuchs mit der Zahl aller Treffer; frühere Mieter, die der Filter ausblendet, werden gezählt genannt. */
export async function listeAdressbuch(akteur: Akteur, f: AdressbuchFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) {
    const meldung = ortGibtEsNicht(f.ort.art);
    if (!(await ortExistiert(db, f.ort.art, f.ort.id))) throw new NichtGefundenFehler(meldung);
    if (f.ort.art === "wohnobjekt") await verlangeWohnobjekt(akteur, f.ort.id, "lesen", meldung);
    else await verlangeOrt(akteur, { wohnungId: f.ort.id }, "lesen", meldung);
  }
  const rahmen: Rahmen = { akteur, s: await ladeSicht(akteur), f, heute: heuteBerechnen() };
  const { zeilen, ausgeblendet } = stelleAdressbuchZusammen(await Promise.all(QUELLEN.map((lade) => lade(rahmen))), f);
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = zeilen.length;
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  return { eintraege: zeilen.slice(ab, ab + proSeite).map((z) => ({ ...z, anzeige: adressName(z) })), gesamt, fruehereAusgeblendet: ausgeblendet, seite, seiten, ab, proSeite };
}

/** Ein Eintrag über seinen Schlüssel („mieter:<id>“, „kontakt:<id>“ …) mit denselben Rechten wie die Liste. */
export async function holeAdressbuchEintrag(akteur: Akteur, schluessel: string): Promise<AdressZeile> {
  verlangeLesen(akteur);
  const rahmen: Rahmen = { akteur, s: await ladeSicht(akteur), f: { fruehere: true, kandidaten: true }, heute: heuteBerechnen() };
  const zeile = (await Promise.all(QUELLEN.map((lade) => lade(rahmen)))).flat().find((z) => z.schluessel === schluessel);
  if (!zeile) throw new NichtGefundenFehler("Diesen Eintrag gibt es im Adressbuch nicht.");
  return zeile;
}
export type AdressbuchSeite = Awaited<ReturnType<typeof listeAdressbuch>>;
