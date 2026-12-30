// Einträge der Ortsauswahl (Paket „optik“, Baustein `src/components/ui/ortsauswahl.tsx`): je Wohnobjekt eine Überschrift
// mit eingerückten Einheiten, die nur ihren Kurznamen zeigen. Reine Funktionen: Gruppen bilden, Kurznamen, Suche.
// `text` bleibt der volle Name (Titel des Felds, Meldungen); `ort` sagt, wo der Eintrag in der Liste steht.
//
// Mietverhältnisse (Paket „dokumente“) stehen eine Stufe tiefer direkt unter ihrer Einheit: das laufende zuerst, dann künftige, frühere
// zuletzt (jüngste vorn). Die Suche findet sie über den Namen und lässt die Einheit als Wegweiser stehen.

import type { AuswahlOption } from "@/components/ui/auswahl";
import { formatiereDatum, heute } from "@/lib/datum";

export interface OrtsAngabe {
  /** Schlüssel der Gruppe; Einträge mit demselben Schlüssel stehen zusammen */
  gruppe: string;
  /** Überschrift der Gruppe, z. B. der Name des Wohnobjekts */
  titel: string;
  /** Überschrift in der Einzahl, wo der Eintrag für sich steht (gewählt, vorgeschlagen), z. B. „Schaden“ statt „Schäden“ */
  einzahl?: string;
  /** Name innerhalb der Gruppe, z. B. „WE 2514“ */
  kurz: string;
  /** Der Eintrag ist selbst die Überschrift (das Wohnobjekt) */
  kopf?: boolean;
  /** Erklärung an der Überschrift, z. B. „mit allen Einheiten“, bzw. Zeitraum am Mietverhältnis */
  zusatz?: string;
  /** Mietverhältnis: Wert und Kurzname der Einheit, unter der es eingerückt steht */
  unter?: { wert: string; kurz: string };
}

export type OrtsOption = AuswahlOption & { ort?: OrtsAngabe };

/** Vorgeschlagener Ort (`Ortsauswahl`): Wert eines Eintrags und warum er naheliegt, z. B. „Absender ist Mieter“ */
export interface OrtsVorschlag {
  wert: string;
  grund: string;
}

export interface OrtsGruppe {
  schluessel: string;
  /** null: Einträge ohne Gruppe („Alle Objekte“, „übergreifend“) */
  titel: string | null;
  kopf: OrtsOption | null;
  eintraege: OrtsOption[];
}

/** Ab so vielen Einträgen hat die Auswahl ein Suchfeld. */
export const SUCHE_AB = 8;

const vergleiche = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true, sensitivity: "base" });

/** Bezeichnung einer Einheit ohne den Namen ihres Wohnobjekts davor („Lindenhof · WE 1“ → „WE 1“). */
export function kurzname(bezeichnung: string, objekt: string): string {
  const b = bezeichnung.trim();
  const o = objekt.trim();
  if (!o || b.length <= o.length || b.slice(0, o.length).toLowerCase() !== o.toLowerCase()) return b;
  // Nur an einer Trennstelle kürzen: Aus „Haus 41“ wird bei „Haus 4“ nicht „1“, und „Haus 4/13“ ist selbst der Kurzname.
  const rest = b.slice(o.length);
  if (!/^(\s|[·,:])/.test(rest)) return b;
  return rest.replace(/^[\s·/,:–-]+/, "") || b;
}

interface Objekt {
  id: string;
  name: string;
}
interface Einheit {
  id: string;
  bezeichnung: string;
  wohnobjektId?: string;
  wohnobjekt: { id?: string; name: string };
}
export interface OrtsMietverhaeltnis {
  id: string;
  wohnungId: string;
  beginn: Date;
  ende: Date | null;
  mieter: { name: string }[];
}

/** 0 = läuft am Stichtag, 1 = beginnt später, 2 = beendet */
function mietStand(m: OrtsMietverhaeltnis, stichtag: Date): 0 | 1 | 2 {
  if (m.ende && m.ende < stichtag) return 2;
  return m.beginn > stichtag ? 1 : 0;
}

/** „läuft seit 01.05.2022“, „ab 01.03.2027“, „früher: 01.05.2018 bis 30.04.2022“ */
function mietZeit(m: OrtsMietverhaeltnis, stichtag: Date): string {
  const stand = mietStand(m, stichtag);
  if (stand === 2) return `früher: ${formatiereDatum(m.beginn)} bis ${formatiereDatum(m.ende!)}`;
  return `${stand === 1 ? "künftig: ab" : "läuft seit"} ${formatiereDatum(m.beginn)}${m.ende ? ` bis ${formatiereDatum(m.ende)}` : ""}`;
}

/** Laufende zuerst, dann künftige (nächstes vorn), frühere zuletzt (jüngstes vorn). */
export function sortiereMietverhaeltnisse<T extends OrtsMietverhaeltnis>(mvs: readonly T[], stichtag: Date): T[] {
  return [...mvs].sort((a, b) => {
    const s = mietStand(a, stichtag);
    return s - mietStand(b, stichtag) || (s === 1 ? 1 : -1) * (a.beginn.getTime() - b.beginn.getTime()) || a.id.localeCompare(b.id);
  });
}

/**
 * Wohnobjekte mit ihren Einheiten, nach Namen sortiert. Ohne `objektWert` sind die Überschriften nicht wählbar (z. B. bei
 * „Einheit“). Nennt die Einheit nur den Namen ihres Wohnobjekts und gibt es den mehrfach, steht sie mit vollem Namen für
 * sich, statt womöglich unter dem falschen Objekt. Mit `mvs` stehen die Mietverhältnisse unter ihrer Einheit; fehlt diese in der Liste,
 * kommen sie am Ende unter „Mietverhältnisse“, damit keines verloren geht.
 */
export function ortsOptionen(
  a: { objekte: Objekt[]; wohnungen: Einheit[]; mvs?: OrtsMietverhaeltnis[] },
  o: { objektWert?: (id: string) => string; einheitWert?: (id: string) => string; zusatz?: string; mvWert?: (id: string) => string; stichtag?: Date } = {},
): OrtsOption[] {
  const stichtag = o.stichtag ?? heute();
  const mvWert = o.mvWert ?? ((id: string) => `mietverhaeltnis:${id}`);
  const jeEinheit = new Map<string, OrtsMietverhaeltnis[]>();
  for (const m of sortiereMietverhaeltnisse(a.mvs ?? [], stichtag)) jeEinheit.set(m.wohnungId, [...(jeEinheit.get(m.wohnungId) ?? []), m]);
  const einheitWert = o.einheitWert ?? ((id: string) => `wohnung:${id}`);
  const gruppen = new Map<string, { titel: string; objekt?: Objekt; einheiten: Einheit[] }>();
  const jeName = new Map<string, string[]>();
  for (const x of a.objekte) {
    gruppen.set(x.id, { titel: x.name, objekt: x, einheiten: [] });
    jeName.set(x.name, [...(jeName.get(x.name) ?? []), x.id]);
  }
  for (const w of a.wohnungen) {
    const id = w.wohnobjektId ?? w.wohnobjekt.id;
    const gleiche = jeName.get(w.wohnobjekt.name) ?? [];
    const schluessel = id ?? (gleiche.length === 1 ? gleiche[0]! : gleiche.length > 1 ? `einzeln:${w.id}` : `name:${w.wohnobjekt.name}`);
    const g = gruppen.get(schluessel) ?? { titel: w.wohnobjekt.name, einheiten: [] };
    g.einheiten.push(w);
    gruppen.set(schluessel, g);
  }
  const namen = (m: OrtsMietverhaeltnis) => m.mieter.map((x) => x.name).join(", ") || "ohne Mieter";
  const bekannt = new Set(a.wohnungen.map((w) => w.id));
  const uebrig = (a.mvs ?? []).filter((m) => !bekannt.has(m.wohnungId));
  const orte = [...gruppen]
    .sort(([, x], [, y]) => vergleiche(x.titel, y.titel))
    .flatMap(([gruppe, g]) => [
      ...(g.objekt && o.objektWert
        ? [{ wert: o.objektWert(g.objekt.id), text: g.titel, ort: { gruppe, titel: g.titel, kurz: g.titel, kopf: true, ...(o.zusatz ? { zusatz: o.zusatz } : {}) } }]
        : []),
      ...[...g.einheiten]
        .sort((x, y) => vergleiche(x.bezeichnung, y.bezeichnung))
        .flatMap((w): OrtsOption[] => {
          const kurz = kurzname(w.bezeichnung, g.titel);
          const wert = einheitWert(w.id);
          return [
            { wert, text: `${g.titel} · ${w.bezeichnung}`, ort: { gruppe, titel: g.titel, kurz } },
            ...(jeEinheit.get(w.id) ?? []).map((m) => ({
              wert: mvWert(m.id),
              text: `${g.titel} · ${w.bezeichnung} · ${namen(m)} (${mietZeit(m, stichtag)})`,
              ort: { gruppe, titel: g.titel, kurz: namen(m), zusatz: mietZeit(m, stichtag), unter: { wert, kurz } },
            })),
          ];
        }),
    ]);
  return [...orte, ...unterUeberschrift("Mietverhältnisse", uebrig.map((m) => ({ wert: mvWert(m.id), text: `${namen(m)} (${mietZeit(m, stichtag)})` })))];
}

/** Einträge unter einer gemeinsamen, nicht wählbaren Überschrift (z. B. „Mietverhältnisse“). */
export function unterUeberschrift(titel: string, optionen: AuswahlOption[]): OrtsOption[] {
  return optionen.map((x) => ({ wert: x.wert, text: `${titel} · ${x.text}`, ort: { gruppe: `art:${titel}`, titel, kurz: x.text } }));
}

/** Gruppen in der Reihenfolge ihres ersten Eintrags; Einträge ohne Gruppe stehen für sich, wo sie vorkommen. */
export function gruppiere(optionen: readonly OrtsOption[]): OrtsGruppe[] {
  const liste: OrtsGruppe[] = [];
  const jeSchluessel = new Map<string, OrtsGruppe>();
  for (const x of optionen) {
    if (!x.ort) {
      const letzte = liste.at(-1);
      if (letzte && letzte.titel === null) letzte.eintraege.push(x);
      else liste.push({ schluessel: `ohne:${x.wert}`, titel: null, kopf: null, eintraege: [x] });
      continue;
    }
    let g = jeSchluessel.get(x.ort.gruppe);
    if (!g) {
      g = { schluessel: x.ort.gruppe, titel: x.ort.titel, kopf: null, eintraege: [] };
      jeSchluessel.set(x.ort.gruppe, g);
      liste.push(g);
    }
    if (x.ort.kopf) g.kopf = x;
    else g.eintraege.push(x);
  }
  return liste;
}

/** Klein, ohne Akzente und Umlautpunkte, „ß“ als „ss“; Trennzeichen als Leerzeichen. */
function normal(s: string): string {
  return s
    .toLowerCase()
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[·/,:–-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Suche: Jedes Wort muss im Namen vorkommen, egal ob im Wohnobjekt oder in der Einheit. Passt das Wohnobjekt allein,
 * bleiben alle seine Einheiten stehen; passt nur eine Einheit, bleibt die Überschrift als Wegweiser (wählbar) dabei, passt nur ein
 * Mietverhältnis, dazu seine Einheit.
 */
export function sucheOrte(gruppen: readonly OrtsGruppe[], suche: string): OrtsGruppe[] {
  const worte = normal(suche).split(" ").filter(Boolean);
  if (worte.length === 0) return [...gruppen];
  const passt = (text: string) => {
    const n = normal(text);
    return worte.every((w) => n.includes(w));
  };
  return gruppen.flatMap((g) => {
    if (g.titel !== null && passt(g.titel)) return [g];
    const treffer = g.eintraege.filter((x) => passt(suchText(g, x)));
    const einheiten = new Set(treffer.map((x) => x.ort?.unter?.wert));
    const eintraege = g.eintraege.filter((x) => treffer.includes(x) || einheiten.has(x.wert));
    return eintraege.length ? [{ ...g, eintraege }] : [];
  });
}

const suchText = (g: OrtsGruppe, x: OrtsOption) => `${g.titel ?? ""} ${x.ort?.kurz ?? ""} ${x.text}`;

/**
 * Eintrag, den die Eingabetaste nach der Suche nimmt: die Einheit, wenn nur eine passt; das Mietverhältnis, wenn erst sein Name den
 * Treffer macht (die Einheit steht dann nur als Wegweiser darüber); sonst der oberste Eintrag.
 */
export function ersterTreffer(treffer: readonly OrtsGruppe[], suche: string): OrtsOption | undefined {
  const g = treffer[0];
  if (!g) return undefined;
  const worte = normal(suche).split(" ").filter(Boolean);
  const passt = (x: OrtsOption) => worte.every((w) => normal(suchText(g, x)).includes(w));
  const einheiten = g.eintraege.filter((x) => !x.ort?.unter && passt(x));
  if (einheiten.length === 1) return einheiten[0];
  if (einheiten.length === 0) return g.eintraege.find(passt) ?? waehlbare(treffer)[0];
  return waehlbare(treffer)[0];
}

/** Wählbare Einträge in der angezeigten Reihenfolge (für Pfeiltasten). */
export function waehlbare(gruppen: readonly OrtsGruppe[]): OrtsOption[] {
  return gruppen.flatMap((g) => [...(g.kopf ? [g.kopf] : []), ...g.eintraege]);
}
