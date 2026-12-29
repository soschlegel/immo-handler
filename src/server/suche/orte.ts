// Orte für die Suche: Filter nach Ort als Mengen von Ids (Wohnobjekt umfasst seine Wohnungen, deren
// Mietverhältnisse und Abrechnungen; Wohnung umfasst ihre Mietverhältnisse und Abrechnungen; Mietverhältnis
// umfasst seine Abrechnungen) und Bezeichnungen der Orte von Treffern. Rechte prüft der Dienst `suche`.

import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { abrechnungTitel, mvText } from "@/components/abrechnungen/felder";
import { ortGibtEsNicht, ortPfad } from "@/lib/dokument-ort";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";

export const SUCH_ORT_ARTEN = ["wohnobjekt", "wohnung", "mietverhaeltnis"] as const;
export type SuchOrtArt = (typeof SUCH_ORT_ARTEN)[number];

export interface SuchOrt {
  art: SuchOrtArt;
  id: string;
}

export interface Bereich {
  wohnobjekte: string[];
  wohnungen: string[];
  mietverhaeltnisse: string[];
  abrechnungen: string[];
  hausverwaltungen: string[];
}

/**
 * Eingeschränkte Sicht (Paket „zugang“) für die Suche als Id-Listen (aus `src/server/access/sicht.ts` geladen):
 * `wohnobjekte` = Objekte mit lesbaren Einträgen am Objekt, `huellen` = lesbare Wohnobjekte (Stammdaten, Kontakte),
 * `eigentuemer` = Eigentümer, für die die Person handelt, `nutzerId` = eigene, nicht zugeordnete E-Mails.
 */
export interface SuchSicht extends Bereich {
  huellen: string[];
  eigentuemer: string[];
  nutzerId: string;
}

const UNBEKANNT: Record<SuchOrtArt, string> = {
  wohnobjekt: ortGibtEsNicht("wohnobjekt"),
  wohnung: ortGibtEsNicht("wohnung"),
  mietverhaeltnis: ortGibtEsNicht("mietverhaeltnis"),
};

/** Ids im Bereich eines Orts. Unbekannter Ort → NichtGefundenFehler. */
export async function ladeBereich(ort: SuchOrt): Promise<Bereich> {
  const ids = (l: { id: string }[]) => l.map((x) => x.id);
  if (ort.art === "wohnobjekt") {
    const w = await db.wohnobjekt.findUnique({
      where: { id: ort.id },
      select: { hausverwaltungId: true, wohnungen: { select: { id: true, mietverhaeltnisse: { select: { id: true } }, abrechnungen: { select: { id: true } } } } },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT.wohnobjekt);
    return {
      wohnobjekte: [ort.id],
      wohnungen: ids(w.wohnungen),
      mietverhaeltnisse: w.wohnungen.flatMap((x) => ids(x.mietverhaeltnisse)),
      abrechnungen: w.wohnungen.flatMap((x) => ids(x.abrechnungen)),
      hausverwaltungen: w.hausverwaltungId ? [w.hausverwaltungId] : [],
    };
  }
  if (ort.art === "wohnung") {
    const w = await db.wohnung.findUnique({
      where: { id: ort.id },
      select: { mietverhaeltnisse: { select: { id: true } }, abrechnungen: { select: { id: true } } },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT.wohnung);
    return { wohnobjekte: [], wohnungen: [ort.id], mietverhaeltnisse: ids(w.mietverhaeltnisse), abrechnungen: ids(w.abrechnungen), hausverwaltungen: [] };
  }
  const mv = await db.mietverhaeltnis.findUnique({ where: { id: ort.id }, select: { abrechnungen: { select: { id: true } } } });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT.mietverhaeltnis);
  return { wohnobjekte: [], wohnungen: [], mietverhaeltnisse: [ort.id], abrechnungen: ids(mv.abrechnungen), hausverwaltungen: [] };
}

export type OrtVerweisArt = "wohnobjekt" | "wohnung" | "mietverhaeltnis" | "abrechnung" | "hausverwaltung";

export interface OrtVerweis {
  art: OrtVerweisArt;
  id: string;
}

export interface OrtAngabe extends OrtVerweis {
  bezeichnung: string;
  link: string;
}

export const ortSchluessel = (o: OrtVerweis) => `${o.art}:${o.id}`;

/** Bezeichnung und Link je Ort (in wenigen Abfragen für alle Treffer zusammen). */
export async function benenneOrte(verweise: OrtVerweis[]): Promise<Map<string, OrtAngabe>> {
  const ids = (art: OrtVerweisArt) => [...new Set(verweise.filter((v) => v.art === art).map((v) => v.id))];
  const leer = Promise.resolve([]);
  const [objekte, wohnungen, mvs, abrechnungen, hvs] = await Promise.all([
    ids("wohnobjekt").length ? db.wohnobjekt.findMany({ where: { id: { in: ids("wohnobjekt") } }, select: { id: true, name: true } }) : leer,
    ids("wohnung").length
      ? db.wohnung.findMany({ where: { id: { in: ids("wohnung") } }, select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } })
      : leer,
    ids("mietverhaeltnis").length
      ? db.mietverhaeltnis.findMany({
          where: { id: { in: ids("mietverhaeltnis") } },
          select: { id: true, beginn: true, wohnung: { select: { bezeichnung: true } }, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
        })
      : leer,
    ids("abrechnung").length
      ? db.abrechnung.findMany({ where: { id: { in: ids("abrechnung") } }, select: { id: true, art: true, jahr: true, wohnung: { select: { bezeichnung: true } } } })
      : leer,
    ids("hausverwaltung").length ? db.hausverwaltung.findMany({ where: { id: { in: ids("hausverwaltung") } }, select: { id: true, name: true } }) : leer,
  ]);
  const karte = new Map<string, OrtAngabe>();
  const setze = (art: OrtVerweisArt, id: string, bezeichnung: string, link: string) => karte.set(`${art}:${id}`, { art, id, bezeichnung, link });
  for (const o of objekte) setze("wohnobjekt", o.id, o.name, `/wohnobjekte/${o.id}`);
  for (const w of wohnungen) setze("wohnung", w.id, `${w.wohnobjekt.name} / ${w.bezeichnung}`, `/wohnungen/${w.id}`);
  for (const m of mvs) setze("mietverhaeltnis", m.id, `${m.wohnung.bezeichnung} – ${mvText(m)}`, ortPfad({ art: "mietverhaeltnis", id: m.id }));
  for (const a of abrechnungen) setze("abrechnung", a.id, `${abrechnungTitel(a)} – ${a.wohnung.bezeichnung}`, ortPfad({ art: "abrechnung", id: a.id }));
  for (const h of hvs) setze("hausverwaltung", h.id, h.name, `/hausverwaltungen/${h.id}`);
  return karte;
}
