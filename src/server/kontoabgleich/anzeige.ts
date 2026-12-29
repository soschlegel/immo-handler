// Anzeige der Ziele von Vorschlägen (Paket „konto“): Namen und Links der Mietverhältnisse, Darlehen, Einheiten,
// Abrechnungen und vorhandenen Buchungen – gesammelt je Seite (eine Abfrage je Tabelle) und nur im Bereich der Person.
// Ids außerhalb des Bereichs werden aus dem Vorschlag entfernt (gespeicherte Vorschläge nennen keine Titel; Verweise
// erscheinen nur, wenn sie selbst im Bereich liegen).

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { mvReiterHref } from "@/lib/mietverhaeltnis-reiter";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import type { Vorschlag, Ziel } from "@/lib/kontoabgleich/typen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, objektEintraegeBedingung, objektOderWohnungBedingung, undBereich, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export interface Verweis {
  id: string;
  text: string;
  href: string;
}

export interface ZielAnzeige {
  mietverhaeltnis?: Verweis;
  darlehen?: Verweis;
  wohnung?: Verweis;
  wohnobjekt?: Verweis;
  abrechnung?: Verweis;
  vorhandene: (Verweis & { datum: Date; betragCent: number; kategorie: string })[];
  /** Paket „aufteilen“: je Zeile bzw. Ort der Aufteilung (nur, wenn alle Orte im Bereich liegen) */
  zeilen?: { ort: Verweis; betragCent: number | null; befund?: "monat" | "jahresbetrag"; vorhandene: (Verweis & { datum: Date; betragCent: number; kategorie: string })[] }[];
}

const ids = (liste: (string | undefined)[]) => [...new Set(liste.filter((x): x is string => !!x))];

/** Bereinigt die Vorschläge (fremde Ids entfernt) und liefert die Anzeige je Vorschlag (gleiche Reihenfolge). */
export async function zieleFuer(akteur: Akteur, vorschlaege: readonly (Vorschlag | null)[]): Promise<{ vorschlag: Vorschlag | null; ziele: ZielAnzeige }[]> {
  const s = await ladeSicht(akteur);
  const v = vorschlaege.filter((x): x is Vorschlag => !!x);
  // Paket „aufteilen“: Orte und vorhandene Buchungen der Zeilen
  const aufOrte = v.flatMap((x) => [...(x.aufteilung?.zeilen ?? []), ...(x.aufteilung?.orte ?? [])]);
  const z = (k: keyof Ziel) => ids([...v.map((x) => x.ziel[k] as string | undefined), ...(k === "wohnungId" || k === "wohnobjektId" ? aufOrte.map((o) => o[k]) : [])]);
  const [mvs, dls, ws, os, abrs, bus] = await Promise.all([
    db.mietverhaeltnis.findMany({
      where: undBereich({ id: { in: z("mietverhaeltnisId") } }, anWohnungBedingung(s)),
      select: { id: true, beginn: true, wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } }, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
    }),
    db.darlehen.findMany({ where: undBereich({ id: { in: z("darlehenId") } }, objektOderWohnungBedingung(s)), select: { id: true, bank: true, darlehensnummer: true } }),
    db.wohnung.findMany({ where: undBereich({ id: { in: z("wohnungId") } }, wohnungBedingung(s)), select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } }),
    db.wohnobjekt.findMany({ where: undBereich({ id: { in: z("wohnobjektId") } }, objektEintraegeBedingung(s)), select: { id: true, name: true } }),
    db.abrechnung.findMany({ where: undBereich({ id: { in: z("abrechnungId") } }, anWohnungBedingung(s)), select: { id: true, art: true, jahr: true } }),
    db.buchung.findMany({
      where: undBereich({ id: { in: ids(v.flatMap((x) => [...(x.vorhandene ?? []), ...(x.aufteilung?.zeilen ?? []).flatMap((z) => z.vorhandene ?? [])])) } }, objektOderWohnungBedingung(s)),
      select: { id: true, datum: true, betragCent: true, kategorie: true, wohnungId: true, wohnobjektId: true },
    }),
  ]);
  const mv = new Map(mvs.map((m) => [m.id, { id: m.id, text: `${m.wohnung.wohnobjekt.name} · ${m.wohnung.bezeichnung}${m.mieter.length ? ` · ${m.mieter.map((x) => x.name).join(", ")}` : ""}`, href: mvReiterHref(m.id, "geld") }]));
  const dl = new Map(dls.map((d) => [d.id, { id: d.id, text: `${d.bank}${d.darlehensnummer ? ` (${d.darlehensnummer})` : ""}`, href: `/finanzen?reiter=darlehen` }]));
  const w = new Map(ws.map((x) => [x.id, { id: x.id, text: `${x.wohnobjekt.name} · ${x.bezeichnung}`, href: `/wohnungen/${x.id}` }]));
  const o = new Map(os.map((x) => [x.id, { id: x.id, text: x.name, href: `/wohnobjekte/${x.id}` }]));
  const ab = new Map(abrs.map((x) => [x.id, { id: x.id, text: `${x.art === "HAUSGELD" ? "Hausgeld-Abrechnung" : "Nebenkostenabrechnung"} ${x.jahr}`, href: `/abrechnungen/${x.id}` }]));
  const bu = new Map(
    bus.map((b) => [
      b.id,
      {
        id: b.id,
        datum: b.datum,
        betragCent: b.betragCent,
        kategorie: b.kategorie,
        text: KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie] ?? b.kategorie,
        href: b.wohnungId ? einheitReiterHref(b.wohnungId, "geld") : objektAbschnittHref(b.wohnobjektId!, "buchungen"),
      },
    ]),
  );
  return vorschlaege.map((x) => {
    if (!x) return { vorschlag: null, ziele: { vorhandene: [] } };
    const ziel: Ziel = { ...x.ziel };
    const pruefe = (k: "mietverhaeltnisId" | "darlehenId" | "wohnungId" | "wohnobjektId" | "abrechnungId", m: Map<string, unknown>) => {
      if (ziel[k] && !m.has(ziel[k]!)) delete ziel[k];
    };
    pruefe("mietverhaeltnisId", mv);
    pruefe("darlehenId", dl);
    pruefe("wohnungId", w);
    pruefe("wohnobjektId", o);
    pruefe("abrechnungId", ab);
    const vorhandene = (x.vorhandene ?? []).filter((id) => bu.has(id));
    // Paket „aufteilen“: Orte außerhalb des Bereichs → Aufteilung ohne Orte (von Hand neu wählen)
    let aufteilung = x.aufteilung;
    let zeilenAnzeige: ZielAnzeige["zeilen"];
    if (aufteilung) {
      const sichtbar = (p: { wohnungId?: string; wohnobjektId?: string }) => (p.wohnungId ? w.has(p.wohnungId) : !!p.wohnobjektId && o.has(p.wohnobjektId));
      const alle = [...(aufteilung.zeilen ?? []), ...(aufteilung.orte ?? [])];
      if (!alle.every(sichtbar)) {
        aufteilung = { ...aufteilung, zeilen: null, orte: [] };
      } else {
        const verweis = (p: { wohnungId?: string; wohnobjektId?: string }) => (p.wohnungId ? w.get(p.wohnungId)! : o.get(p.wohnobjektId!)!);
        zeilenAnzeige = aufteilung.zeilen
          ? aufteilung.zeilen.map((zl) => ({
              ort: verweis(zl),
              betragCent: zl.betragCent,
              ...(zl.befund ? { befund: zl.befund } : {}),
              vorhandene: (zl.vorhandene ?? []).filter((id) => bu.has(id)).map((id) => bu.get(id)!),
            }))
          : (aufteilung.orte ?? []).map((ort) => ({ ort: verweis(ort), betragCent: null, vorhandene: [] }));
      }
    }
    return {
      vorschlag: { ...x, ziel, ...(x.vorhandene ? { vorhandene } : {}), ...(aufteilung ? { aufteilung } : {}) },
      ziele: {
        mietverhaeltnis: ziel.mietverhaeltnisId ? mv.get(ziel.mietverhaeltnisId) : undefined,
        darlehen: ziel.darlehenId ? dl.get(ziel.darlehenId) : undefined,
        wohnung: ziel.wohnungId ? w.get(ziel.wohnungId) : undefined,
        wohnobjekt: ziel.wohnobjektId ? o.get(ziel.wohnobjektId) : undefined,
        abrechnung: ziel.abrechnungId ? ab.get(ziel.abrechnungId) : undefined,
        vorhandene: vorhandene.map((id) => bu.get(id)!),
        ...(zeilenAnzeige ? { zeilen: zeilenAnzeige } : {}),
      },
    };
  });
}
