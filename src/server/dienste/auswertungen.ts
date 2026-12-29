// Auswertungen (Paket „auswertungen“): lädt Bestand, Buchungen, Darlehen und Steuer-Reports einer Wahl und rechnet mit den reinen
// Funktionen aus `src/lib/auswertungen/`. Es wird nichts gespeichert. Seite, PDF, REST und MCP bekommen dieselben Daten.
//
// Rechte: Lesen ab VIEWER, auch per Lese-Key; eingeschränkte Personen nur ihr Bereich (Bausteine aus `sicht.ts`). Fremder Ort oder
// Eigentümer → 404. Ohne Ort zählt nur der Bestand; ein ausdrücklich gewählter Kaufkandidat wird gezeigt (wie in der Buchungsliste).
// Buchungen kommen in der Datenbank zusammengefasst an (gleicher Ort, gleiche Kategorie, gleicher Betrag), nie einzeln.

import { groessteGruppen, GROESSTE_POSTEN, rechneAusgaben } from "@/lib/auswertungen/ausgaben";
import { zaehleBewegungen, type Gezaehlt } from "@/lib/auswertungen/bewegungen";
import { rechneDarlehenVermoegen } from "@/lib/auswertungen/darlehen";
import { steuerUebersicht } from "@/lib/auswertungen/steuer";
import type { AusgabenDaten, Auswertung, AuswertungsDaten, Bewegung, DarlehenStamm, GroessterPosten, HausgeldJahr, Ort, Rahmen, Summe } from "@/lib/auswertungen/typen";
import { rechneUeberschuss, summen } from "@/lib/auswertungen/ueberschuss";
import { jahreListe, type AuswertungsWahl } from "@/lib/auswertungen/wahl";
import { jahrVon } from "@/lib/belege/jahr";
import { heute as heuteBerechnen } from "@/lib/datum";
import { anteilVon, centFuer, type Anteil } from "@/lib/eigentum";
import { hundertstelQm } from "@/lib/flaeche";
import { steuerReportFuerOrte } from "@/lib/steuer/report-objekt";
import { selbstAnteile } from "@/lib/steuer/selbst-anteile";
import { auswahlObjektBedingung, BESTAND_OBJEKT, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, eigentuemerBedingung, ladeSicht, objektEintraegeBedingung, objektOderWohnungBedingung, undBereich, wohnobjektBedingung, wohnungBedingung, type Sicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { auswertungsAnteile } from "@/server/eigentum/wirksam";
import { jahrBereich } from "./buchung-filter";
import { finanzJahre, ladeReportsFuerAuswertung } from "./steuer-report";

/** Titel des gewählten Umfangs; unbekannt oder außerhalb des Bereichs → 404 */
export interface Umfang {
  bereichTitel: string;
  eigentuemer: { id: string; name: string } | null;
  /** Wohnobjekt des Orts */
  wohnobjektId: string | null;
  bestand: boolean;
}

export async function ladeUmfang(akteur: Akteur, wahl: Pick<AuswertungsWahl, "ort" | "eigentuemerId">): Promise<Umfang> {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const eigentuemer = wahl.eigentuemerId
    ? await db.eigentuemer.findFirst({ where: undBereich({ id: wahl.eigentuemerId }, eigentuemerBedingung(sicht)), select: { id: true, name: true } })
    : null;
  if (wahl.eigentuemerId && !eigentuemer) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
  if (!wahl.ort) return { bereichTitel: "Alle Objekte", eigentuemer, wohnobjektId: null, bestand: true };
  if (wahl.ort.art === "wohnobjekt") {
    const o = await db.wohnobjekt.findFirst({ where: undBereich({ id: wahl.ort.id }, wohnobjektBedingung(sicht)), select: { id: true, name: true, status: true } });
    if (!o) throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
    return { bereichTitel: o.name, eigentuemer, wohnobjektId: o.id, bestand: o.status === "BESTAND" };
  }
  const w = await db.wohnung.findFirst({
    where: undBereich({ id: wahl.ort.id }, wohnungBedingung(sicht)),
    select: { bezeichnung: true, wohnobjekt: { select: { id: true, name: true, status: true } } },
  });
  if (!w) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
  return { bereichTitel: `${w.wohnobjekt.name} · ${w.bezeichnung}`, eigentuemer, wohnobjektId: w.wohnobjekt.id, bestand: w.wohnobjekt.status === "BESTAND" };
}

/** Bestand mit Nutzung und Kaufangaben, dazu Auswahl und Anteil des Eigentümers */
async function ladeRahmen(wahl: AuswertungsWahl, umfang: Umfang, sicht: Sicht, heute: Date): Promise<Rahmen> {
  const [einheiten, objekte, anteile] = await Promise.all([
    db.wohnung.findMany({
      where: undBereich(umfang.wohnobjektId ? { wohnobjektId: umfang.wohnobjektId } : BESTAND_WOHNUNG, wohnungBedingung(sicht)),
      select: {
        id: true,
        bezeichnung: true,
        art: true,
        wohnobjektId: true,
        wohnflaecheQm: true,
        kaufdatum: true,
        kaufpreisCent: true,
        wohnobjekt: { select: { name: true } },
        selbstnutzungen: { select: { beginn: true, ende: true } },
        mietverhaeltnisse: { select: { beginn: true, ende: true, mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } } } },
      },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    }),
    db.wohnobjekt.findMany({
      where: undBereich(umfang.wohnobjektId ? { id: umfang.wohnobjektId } : BESTAND_OBJEKT, objektEintraegeBedingung(sicht)),
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    umfang.eigentuemer ? auswertungsAnteile(db) : null,
  ]);
  const eigId = umfang.eigentuemer?.id;
  const anteileAm = (ort: Ort): Anteil[] => (ort.wohnungId ? anteile?.einheit.get(ort.wohnungId) : anteile?.objekt.get(ort.wohnobjektId ?? "")) ?? [];
  const seins = (ort: Ort) => !eigId || anteilVon(anteileAm(ort), eigId) > 0;
  const nurEinheit = wahl.ort?.art === "wohnung" ? wahl.ort.id : null;
  return {
    einheiten: einheiten.map((w) => ({
      id: w.id,
      titel: `${w.wohnobjekt.name} · ${w.bezeichnung}`,
      art: w.art,
      wohnobjektId: w.wohnobjektId,
      flaecheHundertstelQm: hundertstelQm(w.wohnflaecheQm),
      kaufdatum: w.kaufdatum,
      kaufpreisCent: w.kaufpreisCent,
      selbstnutzungen: w.selbstnutzungen,
      mietverhaeltnisse: w.mietverhaeltnisse.map((m) => ({ beginn: m.beginn, ende: m.ende, stufen: m.mietstufen })),
    })),
    objekte,
    gewaehlteEinheiten: new Set(einheiten.filter((w) => (!nurEinheit || w.id === nurEinheit) && seins({ wohnungId: w.id, wohnobjektId: null })).map((w) => w.id)),
    gewaehlteObjekte: new Set(nurEinheit ? [] : objekte.filter((o) => seins({ wohnungId: null, wohnobjektId: o.id })).map((o) => o.id)),
    teil: (cent, ort) => (eigId ? centFuer(cent, anteileAm(ort), eigId) : cent),
    heute,
  };
}

/** Objekte, deren Einträge „am Objekt“ zur Auswahl gehören: gewählte und die mit einer gewählten einzigen Einheit */
function objektIds(r: Rahmen): string[] {
  const { einzigeEinheit } = selbstAnteile(r.einheiten, r.objekte, r.heute.getUTCFullYear());
  return r.objekte.filter((o) => r.gewaehlteObjekte.has(o.id) || r.gewaehlteEinheiten.has(einzigeEinheit.get(o.id)?.id ?? "")).map((o) => o.id);
}

const amGewaehltenOrt = (r: Rahmen, sicht: Sicht) =>
  undBereich({ OR: [{ wohnungId: { in: [...r.gewaehlteEinheiten] } }, { wohnungId: null, wohnobjektId: { in: objektIds(r) } }] }, objektOderWohnungBedingung(sicht));

/** Buchungen je Jahr (bei einem einzelnen Jahr je Monat), in der Datenbank zusammengefasst */
async function ladeBewegungen(jahre: readonly number[], r: Rahmen, sicht: Sicht, jeMonat = jahre.length === 1): Promise<Bewegung[]> {
  const abschnitte =
    jeMonat
      ? Array.from({ length: 12 }, (_, monat) => ({ jahr: jahre[0], monat, datum: { gte: new Date(Date.UTC(jahre[0], monat, 1)), lt: new Date(Date.UTC(jahre[0], monat + 1, 1)) } }))
      : jahre.map((jahr) => ({ jahr, monat: null, datum: jahrBereich(jahr) }));
  const where = amGewaehltenOrt(r, sicht);
  const gruppen = await Promise.all(
    abschnitte.map(({ datum }) =>
      db.buchung.groupBy({ by: ["art", "kategorie", "betragCent", "wohnungId", "wohnobjektId"], where: { AND: [where, { datum }] }, _count: { _all: true } }),
    ),
  );
  return gruppen.flatMap((liste, i) => liste.map(({ _count, ...g }) => ({ ...g, jahr: abschnitte[i].jahr, monat: abschnitte[i].monat, anzahl: _count._all })));
}

async function ladeGroesste(gruppen: readonly Gezaehlt[], r: Rahmen): Promise<GroessterPosten[]> {
  if (gruppen.length === 0) return [];
  const buchungen = await db.buchung.findMany({
    where: { OR: gruppen.map((g) => ({ art: g.art, kategorie: g.kategorie, betragCent: g.betragCent, wohnungId: g.wohnungId, wohnobjektId: g.wohnobjektId, datum: jahrBereich(g.jahr) })) },
    select: { id: true, datum: true, kategorie: true, beschreibung: true, betragCent: true, wohnungId: true, wohnobjektId: true },
    orderBy: [{ datum: "desc" }, { id: "asc" }],
  });
  const schluessel = (b: Ort & { kategorie: string; betragCent: number }, jahr: number) => [jahr, b.kategorie, b.betragCent, b.wohnungId, b.wohnobjektId].join("|");
  const je = new Map(gruppen.map((g) => [schluessel(g, g.jahr), g.jeBuchungCent]));
  const titel = new Map<string, string>([...r.einheiten.map((e) => [e.id, e.titel] as const), ...r.objekte.map((o) => [o.id, `${o.name} (am Objekt)`] as const)]);
  return buchungen
    .map((b) => ({ buchungId: b.id, datum: b.datum, kategorie: b.kategorie, beschreibung: b.beschreibung, ort: titel.get((b.wohnungId ?? b.wohnobjektId) as string) ?? "", cent: je.get(schluessel(b, jahrVon(b.datum))) ?? 0 }))
    .sort((a, b) => b.cent - a.cent)
    .slice(0, GROESSTE_POSTEN);
}

/** Posten der Hausgeldabrechnungen nach „umlagefähig“, bei Selbstnutzung und Eigentümer anteilig wie die Buchungen */
async function ladeHausgeld(jahre: readonly number[], r: Rahmen, sicht: Sicht): Promise<HausgeldJahr[]> {
  const abrechnungen = await db.abrechnung.findMany({
    where: undBereich({ art: "HAUSGELD" as const, jahr: { in: [...jahre] }, wohnungId: { in: [...r.gewaehlteEinheiten] } }, anWohnungBedingung(sicht)),
    select: { jahr: true, wohnungId: true, posten: { select: { betragCent: true, umlagefaehig: true } } },
  });
  return jahre.flatMap((jahr) => {
    const eigene = abrechnungen.filter((a) => a.jahr === jahr && a.posten.length > 0);
    if (eigene.length === 0) return [];
    const { anteilig } = selbstAnteile(r.einheiten, r.objekte, jahr);
    const summe = (umlagefaehig: boolean) =>
      eigene.reduce((s, a) => {
        const ort = { wohnungId: a.wohnungId, wohnobjektId: null };
        return s + r.teil(anteilig(a.posten.reduce((x, p) => x + (p.umlagefaehig === umlagefaehig ? p.betragCent : 0), 0), ort).cent, ort);
      }, 0);
    return [{ jahr, abrechnungen: eigene.length, umlagefaehigCent: summe(true), nichtUmlagefaehigCent: summe(false) }];
  });
}

async function ladeDarlehen(r: Rahmen, sicht: Sicht): Promise<DarlehenStamm[]> {
  const liste = await db.darlehen.findMany({
    where: amGewaehltenOrt(r, sicht),
    select: { id: true, bank: true, betragCent: true, zinssatzProzent: true, zinsbindungBis: true, rateCent: true, beginn: true, ende: true, restschuldCent: true, restschuldStand: true, wohnungId: true, wohnobjektId: true },
    orderBy: [{ bank: "asc" }, { erstelltAm: "asc" }, { id: "asc" }],
  });
  return liste.map(({ zinssatzProzent, ...d }) => ({
    ...d,
    zinssatzTausendstel: zinssatzProzent === null ? null : Math.round(Number(zinssatzProzent.toString()) * 1000),
    ortTitel: d.wohnungId ? (r.einheiten.find((e) => e.id === d.wohnungId)?.titel ?? "") : `${r.objekte.find((o) => o.id === d.wohnobjektId)?.name ?? ""} (am Objekt)`,
  }));
}

function hinweiseZu(wahl: AuswertungsWahl, umfang: Umfang, r: Rahmen): string[] {
  const h: string[] = [];
  if (!umfang.bestand) h.push(wahl.thema === "steuer" ? "Dieses Objekt gehört nicht zum Bestand; der Steuer-Report zählt es nicht." : "Dieses Objekt gehört nicht zum Bestand und zählt in keiner Auswertung über alle Objekte.");
  if (wahl.ort?.art === "wohnung" && r.einheiten.length > 1) h.push("Buchungen und Darlehen am Wohnobjekt sind nicht auf seine Einheiten aufgeteilt und fehlen hier.");
  return h;
}

export async function ladeAuswertung(akteur: Akteur, wahl: AuswertungsWahl, heute: Date = heuteBerechnen()): Promise<Auswertung> {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const umfang = await ladeUmfang(akteur, wahl);
  const jahre = jahreListe(wahl);
  const r = await ladeRahmen(wahl, umfang, sicht, heute);
  let daten: AuswertungsDaten;
  let ohneEigentuemer: string[] = [];
  if (wahl.thema === "steuer") {
    const reports = await ladeReportsFuerAuswertung(akteur, jahre, wahl.eigentuemerId ?? undefined);
    const objekte = new Set(objektIds(r));
    const uebersicht = steuerUebersicht(wahl.ort ? reports.map((x) => steuerReportFuerOrte(x, r.gewaehlteEinheiten, objekte)) : reports);
    if (wahl.ort) uebersicht.ohneEigentuemer = [];
    ohneEigentuemer = uebersicht.ohneEigentuemer;
    daten = { thema: "steuer", ...uebersicht };
  } else {
    const bewegungen = await ladeBewegungen(jahre, r, sicht);
    const gezaehlt = zaehleBewegungen(bewegungen, r, { selbstnutzung: wahl.thema === "darlehen" ? "mitzaehlen" : "abziehen" });
    if (wahl.thema === "ueberschuss") daten = { thema: "ueberschuss", ...rechneUeberschuss(jahre, gezaehlt, r) };
    else if (wahl.thema === "ausgaben") {
      const [groesste, hausgeld]: [AusgabenDaten["groesste"], HausgeldJahr[]] = await Promise.all([ladeGroesste(groessteGruppen(gezaehlt), r), ladeHausgeld(jahre, r, sicht)]);
      daten = { thema: "ausgaben", ...rechneAusgaben(jahre, gezaehlt), groesste, hausgeld };
    } else daten = { thema: "darlehen", ...rechneDarlehenVermoegen(jahre, gezaehlt, await ladeDarlehen(r, sicht), r) };
  }
  const hinweise = hinweiseZu(wahl, umfang, r);
  if (ohneEigentuemer.length > 0) hinweise.push(`Ohne zugeordnete Eigentümer (bei niemandem gezählt): ${ohneEigentuemer.join(", ")}.`);
  return { wahl, bereichTitel: umfang.bereichTitel, eigentuemer: umfang.eigentuemer, stand: heute, laufendesJahr: wahl.bis >= heute.getUTCFullYear(), hinweise, daten };
}

/**
 * Überschuss des laufenden Jahres über alle Objekte für die Kachel der Startseite (Paket „feinschliff“): dieselben Buchungen und dieselbe Rechnung wie
 * `ladeAuswertung` zum Thema Überschuss, nur ohne Monate und Kennzahlen (eine Abfrage statt zwölf).
 */
export async function ladeUeberschussDiesesJahr(akteur: Akteur, heute: Date = heuteBerechnen()): Promise<Summe & { jahr: number }> {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const jahr = heute.getUTCFullYear();
  const wahl: AuswertungsWahl = { thema: "ueberschuss", von: jahr, bis: jahr, ort: null, eigentuemerId: null };
  const r = await ladeRahmen(wahl, await ladeUmfang(akteur, wahl), sicht, heute);
  return { jahr, ...summen(zaehleBewegungen(await ladeBewegungen([jahr], r, sicht, false), r, { selbstnutzung: "abziehen" })) };
}

/** Wohnobjekte mit Einheiten für den Filter; mit „auch Kaufkandidaten“ wie die Auswahl in den Finanzen */
export async function auswertungsOrte(akteur: Akteur, auchKandidaten = false) {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  return db.wohnobjekt.findMany({
    where: undBereich(auswahlObjektBedingung(auchKandidaten), wohnobjektBedingung(sicht)),
    select: { id: true, name: true, wohnungen: { where: wohnungBedingung(sicht), select: { id: true, bezeichnung: true }, orderBy: { bezeichnung: "asc" } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

/** Wählbare Jahre bis zum laufenden (neueste zuerst): `datenAb` ist das erste mit Buchungen oder Grundsteuer, davor Jahre von Darlehen und Käufen. */
export async function auswertungsJahre(akteur: Akteur, heute: Date = heuteBerechnen()): Promise<{ jahre: number[]; datenAb: number }> {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const laufend = heute.getUTCFullYear();
  const [mitDaten, darlehen, kauf] = await Promise.all([
    finanzJahre(akteur, heute),
    db.darlehen.aggregate({ where: undBereich(BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(sicht)), _min: { beginn: true } }),
    db.wohnung.aggregate({ where: undBereich(BESTAND_WOHNUNG, wohnungBedingung(sicht)), _min: { kaufdatum: true } }),
  ]);
  const datenAb = Math.min(laufend, ...mitDaten);
  const erstes = Math.max(laufend - 50, Math.min(datenAb, ...[darlehen._min.beginn, kauf._min.kaufdatum].flatMap((d) => (d ? [d.getUTCFullYear()] : []))));
  return { jahre: Array.from({ length: laufend - erstes + 1 }, (_, i) => laufend - i), datenAb };
}
