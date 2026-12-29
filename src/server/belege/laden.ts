// Daten der Jahresmappe laden (Bereich, Buchungen, Abrechnungen, Dokumente des Jahres). Ohne Rechteprüfung –
// nur aus dem Dienst `src/server/dienste/belege.ts` aufrufen, der vorher prüft.
//
// Bereich (Paket „belege“): Einheit = ihre Buchungen, Abrechnungen und Dokumente samt Mietverhältnissen und
// Abrechnungen; hat ihr Wohnobjekt genau diese eine Einheit, auch die Buchungen und Dokumente am Objekt (wie Regel 6
// des Steuer-Reports). Wohnobjekt = seine Einträge und die aller Einheiten. Gesamt = alles mit einem Ort im Bestand
// (ohne Kaufkandidaten und verworfene Objekte, Paket „kaufrechner“).

import type { Prisma } from "@/generated/prisma/client";
import { abrechnungJahre, buchungJahr, dokumentJahr, type Sicht } from "@/lib/belege/jahr";
import { OHNE_KATEGORIEN } from "@/lib/belege/mappe";
import type { MappenBereich, MappenDaten, MappenOrt } from "@/lib/belege/typen";
import { formatiereDatum } from "@/lib/datum";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { BESTAND_AN_WOHNUNG, BESTAND_DOKUMENT, BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { db } from "@/server/db";
import { jahrBereich } from "@/server/dienste/buchung-filter";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export interface BereichInfo {
  titel: string;
  buchung: Prisma.BuchungWhereInput;
  abrechnung: Prisma.AbrechnungWhereInput;
  dokument: Prisma.DokumentWhereInput;
  /** Einheiten des Bereichs (für den Hinweis zur Selbstnutzung); null = alle */
  wohnungIds: string[] | null;
  /** Mappe einer Einheit in einem Objekt mit mehreren Einheiten: Id des Objekts (Hinweis auf Buchungen am Objekt) */
  objektOhneAufteilung: string | null;
  /** eingeschränkte Sicht: Bedingung für Buchungen (auch im Hinweis gezählt) */
  sichtBuchung?: Prisma.BuchungWhereInput;
}

const OHNE = { geschuetzt: false, kategorie: { notIn: [...OHNE_KATEGORIEN] } } satisfies Prisma.DokumentWhereInput;

/**
 * Eingeschränkte Sicht (Paket „zugang“): Bedingungen aus `src/server/access/sicht.ts`, die der Dienst übergibt.
 * Sie werden an jede Abfrage angehängt; „gesamt“ heißt dann „alles im Bereich“.
 */
export interface SichtFilter {
  buchung: Prisma.BuchungWhereInput;
  abrechnung: Prisma.AbrechnungWhereInput;
  dokument: Prisma.DokumentWhereInput;
  wohnungIds: string[];
}

export async function ladeBereich(bereich: MappenBereich, filter?: SichtFilter): Promise<BereichInfo> {
  const b = await ladeBereichOhneSicht(bereich);
  if (!filter) return b;
  return {
    ...b,
    buchung: { AND: [b.buchung, filter.buchung] },
    abrechnung: { AND: [b.abrechnung, filter.abrechnung] },
    dokument: { AND: [b.dokument, filter.dokument] },
    wohnungIds: (b.wohnungIds ?? filter.wohnungIds).filter((id) => filter.wohnungIds.includes(id)),
    sichtBuchung: filter.buchung,
  };
}

async function ladeBereichOhneSicht(bereich: MappenBereich): Promise<BereichInfo> {
  if (bereich.art === "gesamt") {
    return {
      titel: "Alle Objekte",
      // Paket „kaufrechner“: „gesamt“ heißt der Bestand; Kaufkandidaten und verworfene Objekte fehlen.
      buchung: BESTAND_OBJEKT_ODER_WOHNUNG,
      abrechnung: BESTAND_AN_WOHNUNG,
      dokument: {
        AND: [OHNE, BESTAND_DOKUMENT, { OR: [{ wohnobjektId: { not: null } }, { wohnungId: { not: null } }, { mietverhaeltnisId: { not: null } }, { abrechnungId: { not: null } }] }],
      },
      wohnungIds: null,
      objektOhneAufteilung: null,
    };
  }
  if (bereich.art === "wohnobjekt") {
    const o = await db.wohnobjekt.findUnique({ where: { id: bereich.id }, select: { id: true, name: true, wohnungen: { select: { id: true } } } });
    if (!o) throw new NichtGefundenFehler("Wohnobjekt nicht gefunden.");
    const inObjekt = { wohnobjektId: o.id };
    return {
      titel: o.name,
      buchung: { OR: [{ wohnobjektId: o.id }, { wohnung: inObjekt }] },
      abrechnung: { wohnung: inObjekt },
      dokument: {
        AND: [OHNE, { OR: [{ wohnobjektId: o.id }, { wohnung: inObjekt }, { mietverhaeltnis: { wohnung: inObjekt } }, { abrechnung: { wohnung: inObjekt } }] }],
      },
      wohnungIds: o.wohnungen.map((w) => w.id),
      objektOhneAufteilung: null,
    };
  }
  const w = await db.wohnung.findUnique({
    where: { id: bereich.id },
    select: { id: true, bezeichnung: true, wohnobjektId: true, wohnobjekt: { select: { name: true, wohnungen: { select: { id: true }, take: 2 } } } },
  });
  if (!w) throw new NichtGefundenFehler("Einheit nicht gefunden.");
  const einzige = w.wohnobjekt.wohnungen.length === 1;
  const amObjekt = einzige ? [{ wohnobjektId: w.wohnobjektId }] : [];
  return {
    titel: `${w.wohnobjekt.name} · ${w.bezeichnung}`,
    buchung: { OR: [{ wohnungId: w.id }, ...amObjekt] },
    abrechnung: { wohnungId: w.id },
    dokument: {
      AND: [OHNE, { OR: [{ wohnungId: w.id }, { mietverhaeltnis: { wohnungId: w.id } }, { abrechnung: { wohnungId: w.id } }, ...amObjekt] }],
    },
    wohnungIds: [w.id],
    objektOhneAufteilung: einzige ? null : w.wohnobjektId,
  };
}

const ORT_WOHNUNG = { select: { id: true, bezeichnung: true, wohnobjektId: true, wohnobjekt: { select: { name: true } } } } as const;
const ORT_OBJEKT = { select: { id: true, name: true } } as const;

type OrtWohnung = { id: string; bezeichnung: string; wohnobjektId: string; wohnobjekt: { name: string } };

function ortVon(wohnung: OrtWohnung | null | undefined, objekt: { id: string; name: string } | null | undefined): MappenOrt {
  if (wohnung) return { titel: `${wohnung.wohnobjekt.name} · ${wohnung.bezeichnung}`, wohnobjektId: wohnung.wohnobjektId, wohnungId: wohnung.id };
  return { titel: `${objekt?.name ?? ""} (am Objekt)`, wohnobjektId: objekt?.id ?? "", wohnungId: null };
}

const DOKUMENT_AUSWAHL = {
  id: true,
  titel: true,
  kategorie: true,
  datum: true,
  erstelltAm: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  sha256: true,
  abrechnungId: true,
  wohnobjekt: ORT_OBJEKT,
  wohnung: ORT_WOHNUNG,
  mietverhaeltnis: { select: { wohnung: ORT_WOHNUNG } },
  abrechnung: { select: { jahr: true, wohnung: ORT_WOHNUNG } },
  buchungen: { select: { id: true, datum: true } },
} satisfies Prisma.DokumentSelect;

/** Beleg einer Buchung samt den Angaben für ihr Jahr in der Sicht „angefallen“. */
const BELEG_AUSWAHL = { select: { id: true, titel: true, datum: true, abrechnung: { select: { jahr: true } } } } as const;

/** Buchungen (aller Jahre), deren Beleg ein Dokument der Abrechnung ist. */
const ZAHLUNGEN_AUSWAHL = { select: { buchungen: { select: { id: true, datum: true } } } } as const;

/**
 * Rohdaten eines Jahres als Kandidaten beider Sichten (die genaue Zuordnung macht baueJahresmappe): Buchungen mit
 * Zahlung im Jahr oder mit einem Beleg des Jahres, Abrechnungen des Jahres oder mit einer Zahlung im Jahr, Dokumente
 * des Jahres nach Abrechnung, Buchung, Belegdatum oder Tag des Hochladens.
 */
export async function ladeMappenDaten(b: BereichInfo, jahr: number): Promise<MappenDaten> {
  const bereich = jahrBereich(jahr);
  // Dokumente ohne Belegdatum: der Tag des Hochladens in Berlin kann vom UTC-Datum abweichen (± 1 Tag genügt)
  const hochgeladen = { gte: new Date(Date.UTC(jahr - 1, 11, 31)), lt: new Date(Date.UTC(jahr + 1, 0, 2)) };
  // Paket „steuer“: Abschreibungsreihen und Buchungen haben dieselben Ortsfelder (wohnobjektId/wohnungId samt
  // Beziehungen); die Bedingung des Bereichs (samt Bestand und Sicht) gilt darum unverändert für beide.
  const ortBedingung = b.buchung as Prisma.AbschreibungWhereInput;
  const [buchungen, abrechnungen, dokumente, hinweise, reihen, verteilte] = await Promise.all([
    db.buchung.findMany({
      where: { AND: [b.buchung, { OR: [{ datum: bereich }, { dokument: { OR: [{ abrechnung: { jahr } }, { datum: bereich }] } }] }] },
      select: {
        id: true,
        datum: true,
        art: true,
        kategorie: true,
        betragCent: true,
        beschreibung: true,
        steuerrelevant: true,
        steuerermaessigung: true,
        lohnanteilCent: true,
        wohnobjekt: ORT_OBJEKT,
        wohnung: ORT_WOHNUNG,
        mietverhaeltnis: { select: { mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
        dokument: BELEG_AUSWAHL,
      },
      orderBy: [{ datum: "asc" }, { id: "asc" }],
    }),
    db.abrechnung.findMany({
      where: { AND: [b.abrechnung, { OR: [{ jahr }, { dokumente: { some: { buchungen: { some: { datum: bereich } } } } }] }] },
      select: {
        id: true,
        art: true,
        jahr: true,
        zeitraumVon: true,
        zeitraumBis: true,
        status: true,
        gesamtCent: true,
        ergebnisCent: true,
        wohnung: ORT_WOHNUNG,
        posten: { where: { steuerermaessigung: { not: null } }, select: { betragCent: true, lohnanteilCent: true } },
        dokumente: ZAHLUNGEN_AUSWAHL,
      },
    }),
    db.dokument.findMany({
      where: {
        AND: [
          b.dokument,
          { OR: [{ abrechnung: { jahr } }, { buchungen: { some: { datum: bereich } } }, { datum: bereich }, { datum: null, erstelltAm: hochgeladen }] },
        ],
      },
      select: DOKUMENT_AUSWAHL,
    }),
    ladeHinweise(b, jahr),
    db.abschreibung.findMany({
      where: { AND: [ortBedingung, { beginn: { lte: new Date(Date.UTC(jahr, 11, 31)) } }] },
      select: { id: true, bezeichnung: true, bemessungCent: true, satzBp: true, beginn: true, ende: true, art: true, nutzungsdauerJahre: true, wohnobjekt: ORT_OBJEKT, wohnung: ORT_WOHNUNG },
      orderBy: [{ beginn: "asc" }, { id: "asc" }],
    }),
    db.buchung.findMany({
      where: {
        AND: [
          b.buchung,
          { steuerrelevant: true, verteilungJahre: { not: null }, datum: { gte: new Date(Date.UTC(jahr - 4, 0, 1)), lt: new Date(Date.UTC(jahr, 0, 1)) } },
        ],
      },
      select: { id: true, betragCent: true, datum: true, verteilungJahre: true, restAnsetzenJahr: true, beschreibung: true, wohnobjekt: ORT_OBJEKT, wohnung: ORT_WOHNUNG },
      orderBy: [{ datum: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    jahr,
    bereichTitel: b.titel,
    buchungen: buchungen.map((x) => ({
      id: x.id,
      datum: x.datum,
      art: x.art,
      kategorie: x.kategorie,
      betragCent: x.betragCent,
      beschreibung: x.beschreibung,
      steuerrelevant: x.steuerrelevant,
      steuerermaessigung: x.steuerermaessigung,
      lohnanteilCent: x.lohnanteilCent,
      ort: ortVon(x.wohnung, x.wohnobjekt),
      amObjekt: x.wohnung === null,
      mieter: x.mietverhaeltnis ? x.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || null : null,
      beleg: x.dokument
        ? { id: x.dokument.id, titel: x.dokument.titel, datum: x.dokument.datum, abrechnungJahr: x.dokument.abrechnung?.jahr ?? null }
        : null,
    })),
    abrechnungen: abrechnungen.map((a) => ({
      id: a.id,
      art: a.art,
      jahr: a.jahr,
      zeitraumVon: a.zeitraumVon,
      zeitraumBis: a.zeitraumBis,
      status: a.status,
      gesamtCent: a.gesamtCent,
      ergebnisCent: a.ergebnisCent,
      ort: ortVon(a.wohnung, null),
      posten35a: {
        anzahl: a.posten.length,
        betragCent: a.posten.reduce((s, p) => s + p.betragCent, 0),
        lohnanteilCent: a.posten.reduce((s, p) => s + (p.lohnanteilCent ?? 0), 0),
      },
      zahlungen: a.dokumente
        .flatMap((d) => d.buchungen)
        .sort((x, y) => x.datum.getTime() - y.datum.getTime() || (x.id < y.id ? -1 : 1)),
    })),
    dokumente: dokumente.map((d) => ({
      id: d.id,
      titel: d.titel,
      kategorie: d.kategorie,
      datum: d.datum,
      erstelltAm: d.erstelltAm,
      dateiname: d.dateiname,
      mimeTyp: d.mimeTyp,
      groesse: d.groesse,
      sha256: d.sha256,
      ort: ortVon(d.wohnung ?? d.mietverhaeltnis?.wohnung ?? d.abrechnung?.wohnung, d.wohnobjekt),
      abrechnungId: d.abrechnungId,
      abrechnungJahr: d.abrechnung?.jahr ?? null,
      buchungen: d.buchungen,
    })),
    hinweise,
    reihen: reihen.map(({ wohnung, wohnobjekt, ...r }) => ({ ...r, ort: ortVon(wohnung, wohnobjekt) })),
    verteilte: verteilte.map(({ wohnung, wohnobjekt, verteilungJahre, ...v }) => ({ ...v, verteilungJahre: verteilungJahre as number, ort: ortVon(wohnung, wohnobjekt) })),
  };
}

async function ladeHinweise(b: BereichInfo, jahr: number): Promise<string[]> {
  const hinweise: string[] = [];
  const beginn = new Date(Date.UTC(jahr, 0, 1));
  const ende = new Date(Date.UTC(jahr, 11, 31));
  const selbst = await db.selbstnutzung.findMany({
    where: {
      ...(b.wohnungIds ? { wohnungId: { in: b.wohnungIds } } : BESTAND_AN_WOHNUNG),
      beginn: { lte: ende },
      OR: [{ ende: null }, { ende: { gte: beginn } }],
    },
    select: { beginn: true, ende: true, wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } } },
    orderBy: [{ wohnung: { bezeichnung: "asc" } }, { beginn: "asc" }],
  });
  if (selbst.length > 0) {
    const teile = selbst.map((s) => {
      const von = s.beginn < beginn ? beginn : s.beginn;
      const bis = !s.ende || s.ende > ende ? ende : s.ende;
      return `${s.wohnung.wohnobjekt.name} · ${s.wohnung.bezeichnung} (${formatiereDatum(von)}–${formatiereDatum(bis)})`;
    });
    hinweise.push(`Selbst genutzt im Jahr: ${teile.join(", ")}. Die Beträge stehen voll in der Mappe; die Aufteilung macht der Steuer-Report.`);
  }
  if (b.objektOhneAufteilung) {
    const where = { wohnobjektId: b.objektOhneAufteilung, datum: jahrBereich(jahr) };
    const anzahl = await db.buchung.count({ where: b.sichtBuchung ? { AND: [where, b.sichtBuchung] } : where });
    if (anzahl > 0) hinweise.push(`${anzahl} Buchung(en) am Wohnobjekt sind hier nicht enthalten (mehrere Einheiten); sie stehen in der Mappe des Objekts.`);
  }
  return hinweise;
}

/** Jahre mit Einträgen im Bereich in der gewählten Sicht, neueste zuerst. */
export async function ladeJahre(b: BereichInfo, sicht: Sicht): Promise<number[]> {
  const [buchungen, abrechnungen, dokumente] = await Promise.all([
    db.buchung.findMany({
      where: b.buchung,
      select: { datum: true, dokument: { select: { datum: true, abrechnung: { select: { jahr: true } } } } },
      distinct: ["datum", "dokumentId"],
    }),
    db.abrechnung.findMany({ where: b.abrechnung, select: { jahr: true, dokumente: { select: { buchungen: { select: { datum: true } } } } } }),
    db.dokument.findMany({ where: b.dokument, select: { datum: true, erstelltAm: true, abrechnung: { select: { jahr: true } }, buchungen: { select: { datum: true } } } }),
  ]);
  const jahre = new Set<number>();
  for (const x of buchungen) {
    const beleg = x.dokument ? { datum: x.dokument.datum, abrechnungJahr: x.dokument.abrechnung?.jahr ?? null } : null;
    jahre.add(buchungJahr({ datum: x.datum, beleg }, sicht).jahr);
  }
  for (const a of abrechnungen) {
    for (const j of abrechnungJahre({ jahr: a.jahr, zahlungen: a.dokumente.flatMap((d) => d.buchungen) }, sicht)) jahre.add(j);
  }
  for (const d of dokumente) {
    const angaben = { datum: d.datum, erstelltAm: d.erstelltAm, abrechnungJahr: d.abrechnung?.jahr, buchungsDaten: d.buchungen.map((x) => x.datum) };
    for (const j of dokumentJahr(angaben, sicht).jahre) jahre.add(j);
  }
  return [...jahre].sort((a, x) => x - a);
}
