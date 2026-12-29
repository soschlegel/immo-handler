// Lader der Liste „Was noch fehlt“ (Paket „einstieg“): alle Angaben für die Prüfungen in src/lib/einrichtung/ in einer
// festen, kleinen Zahl von Abfragen – gesammelt, nie je Objekt oder Einheit. Ohne Akteur-Prüfung (das tut der Dienst
// src/server/dienste/einrichtung.ts vorher); die Sicht kommt nur aus sicht.ts, der Bestand nur aus bestand.ts.
//
// Abfragen (erste Runde parallel, zweite Runde braucht Ids aus der ersten): Wohnobjekte, Einheiten (mit
// Mietverhältnissen, Mietern, Selbstnutzungen, Energieausweis; Prisma löst die Beziehungen je Ebene in einer Abfrage),
// Zähler mit letztem Stand, Abschreibungen, Hausgeld des Vorjahres (gruppiert), Hausgeld-Abrechnungen und
// Wirtschaftspläne des Vorjahres, Mietbuchungen ohne Mietverhältnis, Mitteilungen der Person; zweite Runde: Umlage nach
// Personen (zwei Abfragen), wirksames Eigentum (`eigentumDerEinheiten`, nur Administratoren) und Mietkonten alter
// Mietverhältnisse (`ladeMietkonten`, feste Zahl); dritte Runde (Paket „einstieg2“, nur Administratoren): eigene Anteile
// der Objekte und eingeschränkte Zugänge. Die Zahl hängt nicht von der Zahl der Einheiten ab (Test in
// einrichtung.db.test.ts).

import { leseEinstellungen } from "@/lib/erinnerungen/einstellungen";
import type { EinheitArt, EinrichtungsDaten } from "@/lib/einrichtung/typen";
import type { ErsteSchritteEingabe } from "@/lib/einrichtung/erste-schritte";
import type { HausgeldAngabe } from "@/lib/steuer/ruecklage";
import { istHeizOderWarmwasser } from "@/lib/nebenkosten/kostenarten";
import { plusJahre } from "@/lib/datum";
import { BESTAND_AN_MIETVERHAELTNIS, BESTAND_AN_WOHNUNG, BESTAND_OBJEKT, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG, und } from "@/server/access/bestand";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import {
  anMietverhaeltnisBedingung,
  anWohnungBedingung,
  ladeSicht,
  objektEintraegeBedingung,
  objektOderWohnungBedingung,
  type Sicht,
  undBereich,
  wohnobjektBedingung,
  wohnungBedingung,
} from "@/server/access/sicht";
import { db } from "@/server/db";
import type { WirksameAnteile } from "@/lib/eigentum";
import { bankFuerSchreiben, type OrtsBank } from "@/lib/schreiben/bankverbindung";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { adminEmails } from "@/server/umgebung";
import { anteileDerObjekte, betreiberAngaben, eigentumDerEinheiten, vermieterAus, type EigentuemerAngaben, type WirksamerAnteil } from "@/server/eigentum/wirksam";
import { ladeOrtsBanken } from "@/server/schreiben/bank";
import { pushErlaubt } from "@/server/erinnerungen/push-stand";
import { wirksamerEndpunkt } from "@/server/ki/wirksam";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { texterkennungVerfuegbar } from "@/server/texterkennung/verfuegbar";
import { ruecklageAusKontoauszug } from "@/server/kontoabgleich/ruecklage";
import { ladeUnterschriftStaende } from "@/server/mietvertrag/unterschrift-stand";

const MIET_KATEGORIEN = ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] as const;

export async function ladeEinrichtungsDaten(akteur: Akteur, heute: Date): Promise<EinrichtungsDaten> {
  const s = await ladeSicht(akteur);
  const verwalten = darfVerwalten(akteur);
  const vorjahr = heute.getUTCFullYear() - 1;
  const vorjahrBereich = { gte: new Date(Date.UTC(vorjahr, 0, 1)), lt: new Date(Date.UTC(vorjahr + 1, 0, 1)) };
  const einheitenWo = und(wohnungBedingung(s), BESTAND_WOHNUNG);
  const nutzerId = akteur.nutzer.id;

  const [objekte, einheiten, zaehler, abschreibungen, hausgeld, hausgeldAbr, plaene, mietbuchungen, mitteilungen, automatik, betreiber] = await Promise.all([
    // Objekte, deren Einträge und Stammdaten zur Person gehören (Hüllen fremder Objekte fehlen)
    db.wohnobjekt.findMany({
      where: und(objektEintraegeBedingung(s), BESTAND_OBJEKT),
      select: {
        id: true,
        name: true,
        bundesland: true,
        baujahr: true,
        weg: true,
        fernablesbar: true,
        energieausweis: { select: { id: true } },
        wohnungen: { select: { art: true } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    db.wohnung.findMany({
      where: einheitenWo,
      select: {
        id: true,
        bezeichnung: true,
        art: true,
        wohnobjektId: true,
        wohnflaecheQm: true,
        ohneAbschreibung: true,
        version: true,
        wohnobjekt: { select: { name: true, weg: true } },
        energieausweis: { select: { id: true } },
        _count: { select: { zaehler: { where: { ausgebautAm: null } } } },
        selbstnutzungen: { select: { beginn: true, ende: true } },
        mietverhaeltnisse: {
          select: {
            id: true,
            beginn: true,
            ende: true,
            kautionCent: true,
            personen: true,
            kontoAb: true,
            mieter: { select: { name: true, email: true }, orderBy: MIETER_REIHENFOLGE },
          },
          orderBy: [{ beginn: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }, { id: "asc" }],
    }),
    db.zaehler.findMany({
      where: {
        ausgebautAm: null,
        OR: [
          { wohnung: und(wohnungBedingung(s), BESTAND_WOHNUNG) },
          { wohnobjekt: und(objektEintraegeBedingung(s), BESTAND_OBJEKT) },
        ],
      },
      select: { id: true, nummer: true, art: true, wohnungId: true, wohnobjektId: true, staende: { select: { datum: true }, orderBy: { datum: "desc" }, take: 1 } },
      orderBy: [{ nummer: "asc" }, { id: "asc" }],
    }),
    db.abschreibung.findMany({
      where: undBereich({ AND: [BESTAND_OBJEKT_ODER_WOHNUNG] }, objektOderWohnungBedingung(s)),
      select: { id: true, bezeichnung: true, bemessungCent: true, satzBp: true, beginn: true, ende: true, art: true, nutzungsdauerJahre: true, wohnungId: true, wohnobjektId: true },
      orderBy: [{ beginn: "asc" }, { id: "asc" }],
    }),
    // Regel des Steuer-Reports: steuerrelevantes Hausgeld je Einheit, Ausgaben minus Erstattungen
    db.buchung.groupBy({
      by: ["wohnungId", "art"],
      where: undBereich({ kategorie: "HAUSGELD" as const, steuerrelevant: true, datum: vorjahrBereich, wohnungId: { not: null }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)),
      _sum: { betragCent: true },
    }),
    db.abrechnung.findMany({
      where: undBereich({ art: "HAUSGELD" as const, jahr: vorjahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)),
      select: { id: true, wohnungId: true, ruecklageZufuehrungCent: true, ruecklageEntnahmeCent: true },
    }),
    db.ruecklagenplan.findMany({ where: undBereich({ jahr: vorjahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: { id: true, wohnungId: true, zufuehrungCent: true, version: true } }),
    db.buchung.findMany({
      where: undBereich(
        { mietverhaeltnisId: null, art: "EINNAHME" as const, kategorie: { in: [...MIET_KATEGORIEN] }, wohnungId: { not: null }, ...BESTAND_AN_WOHNUNG },
        anWohnungBedingung(s),
      ),
      select: { wohnungId: true, datum: true },
    }),
    Promise.all([
      pushErlaubt(),
      db.pushAbo.count({ where: { nutzerId, fuerMieter: false } }),
      db.user.findUnique({ where: { id: nutzerId }, select: { erinnerungsEinstellungen: true } }),
    ]),
    verwalten ? Promise.all([texterkennungVerfuegbar(), wirksamerEndpunkt(), db.gmailVerbindung.count()]) : null,
    verwalten ? betreiberAngaben(db) : null,
  ]);

  const objektIds = objekte.map((o) => o.id);
  const grenze = plusJahre(heute, -1).getTime();
  const alteMvIds = einheiten.flatMap((w) => w.mietverhaeltnisse.filter((m) => m.kontoAb === null && m.beginn.getTime() < grenze).map((m) => m.id));
  // Posten nach Personen und (Paket „stichtage“) umgelegte Heiz- oder Warmwasserkosten, zusammen in einer Abfrage je Art
  const gesucht = { OR: [{ umlageschluessel: "PERSONEN" as const }, { kostenart: { in: [4, 5, 6] } }] };
  const [hkPosten, abrPosten, eigentum, konten] = await Promise.all([
    objektIds.length
      ? db.hauskostenposten.findMany({
          where: { ...gesucht, hauskosten: { wohnobjektId: { in: objektIds } } },
          select: { umlageschluessel: true, kostenart: true, hauskosten: { select: { wohnobjektId: true } } },
          distinct: ["hauskostenId", "umlageschluessel", "kostenart"],
        })
      : [],
    objektIds.length
      ? db.abrechnungsposten.findMany({
          where: { OR: [gesucht.OR[0], { ...gesucht.OR[1], umlagefaehig: true }], abrechnung: { art: "NEBENKOSTEN", wohnung: { wohnobjektId: { in: objektIds } } } },
          select: { umlageschluessel: true, kostenart: true, abrechnung: { select: { wohnung: { select: { wohnobjektId: true } } } } },
          distinct: ["abrechnungId", "umlageschluessel", "kostenart"],
        })
      : [],
    verwalten ? eigentumDerEinheiten(db, einheiten.map((w) => w.id)) : new Map<string, WirksameAnteile<WirksamerAnteil>>(),
    ladeMietkonten(alteMvIds, { stichtag: heute }),
  ]);
  // Paket „einstieg2“: eigene Anteile der Objekte und eingeschränkte Zugänge (zwei Abfragen, nur Administratoren)
  const [objektAnteile, zugaenge, banken] = verwalten
    ? await Promise.all([anteileDerObjekte(db, objektIds), ladeZugaenge(), ladeOrtsBanken(db, einheiten)])
    : [null, undefined, new Map<string, OrtsBank>()];
  const posten = [...hkPosten.map((p) => ({ ...p, objekt: p.hauskosten.wohnobjektId })), ...abrPosten.map((p) => ({ ...p, objekt: p.abrechnung.wohnung.wohnobjektId }))];
  const personen = new Set(posten.filter((p) => p.umlageschluessel === "PERSONEN").map((p) => p.objekt));
  const heizkosten = new Set(posten.filter((p) => istHeizOderWarmwasser(p.kostenart)).map((p) => p.objekt));

  const hausgeldVorjahr = new Map<string, number>();
  for (const g of hausgeld) {
    if (!g.wohnungId) continue;
    const cent = g._sum?.betragCent ?? 0;
    hausgeldVorjahr.set(g.wohnungId, (hausgeldVorjahr.get(g.wohnungId) ?? 0) + (g.art === "AUSGABE" ? cent : -cent));
  }
  const angaben = new Map<string, HausgeldAngabe>();
  const angabe = (wohnungId: string) =>
    angaben.get(wohnungId) ??
    angaben.set(wohnungId, { wohnungId, abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: null, planCent: null }).get(wohnungId)!;
  for (const a of hausgeldAbr) Object.assign(angabe(a.wohnungId), { abrechnungId: a.id, zufuehrungCent: a.ruecklageZufuehrungCent, entnahmeCent: a.ruecklageEntnahmeCent });
  for (const p of plaene) Object.assign(angabe(p.wohnungId), { planId: p.id, planCent: p.zufuehrungCent, planVersion: p.version });
  // Paket „konto“: Rücklagenanteile aus den Hausgeld-Zahlungen laut Kontoauszug (vorläufig, nach dem Wirtschaftsplan)
  for (const [wohnungId, k] of await ruecklageAusKontoauszug([...hausgeldVorjahr.keys()], vorjahr)) Object.assign(angabe(wohnungId), { kontoauszugCent: k.cent, kontoauszugZahlungen: k.zahlungen });

  const kaution = await ladeKautionsAngaben(s, einheiten.flatMap((w) => w.mietverhaeltnisse.map((m) => m.id)));
  // Paket „vertrag“: Stand der Unterschriften (eine Abfrage mit festen Ebenen, Regel wie „Was steht an“)
  const mvIdsAlle = einheiten.flatMap((w) => w.mietverhaeltnisse.map((m) => m.id));
  const unterschriften = mvIdsAlle.length > 0 ? await ladeUnterschriftStaende({ id: { in: mvIdsAlle } }) : new Map();
  const [erlaubt, geraete, nutzer] = mitteilungen;
  return {
    heute,
    verwalten,
    objekte: objekte.map((o) => ({
      id: o.id,
      name: o.name,
      bundesland: o.bundesland,
      baujahr: o.baujahr,
      weg: o.weg,
      einheitenGesamt: o.wohnungen.length,
      arten: o.wohnungen.map((w) => w.art as EinheitArt),
      energieausweis: o.energieausweis !== null,
      personenUmlage: personen.has(o.id),
      fernablesbar: o.fernablesbar,
      heizkosten: heizkosten.has(o.id),
      ...(objektAnteile ? { eigeneAnteile: (objektAnteile.get(o.id) ?? []).length > 0 } : {}),
    })),
    einheiten: einheiten.map((w) => ({
      id: w.id,
      bezeichnung: w.bezeichnung,
      art: w.art as EinheitArt,
      wohnobjektId: w.wohnobjektId,
      objektName: w.wohnobjekt.name,
      objektWeg: w.wohnobjekt.weg,
      wohnflaeche: w.wohnflaecheQm !== null && Number(w.wohnflaecheQm) > 0,
      energieausweis: w.energieausweis !== null,
      zaehler: w._count.zaehler,
      ohneAbschreibung: w.ohneAbschreibung,
      version: w.version,
      anteile: (eigentum.get(w.id)?.anteile ?? []).map((a: { basispunkte: number }) => a.basispunkte),
      selbstnutzungen: w.selbstnutzungen,
      ...(verwalten ? { bank: bankAngabe(banken.get(w.id) ?? { einheit: null, objekt: null }, eigentum.get(w.id)?.anteile ?? [], betreiber) } : {}),
    })),
    mietverhaeltnisse: einheiten.flatMap((w) =>
      w.mietverhaeltnisse.map((m) => ({
        id: m.id,
        wohnungId: w.id,
        beginn: m.beginn,
        ende: m.ende,
        kautionCent: m.kautionCent,
        personen: m.personen,
        mieter: m.mieter.map((x) => ({ name: x.name, email: Boolean(x.email) })),
        kontoAb: m.kontoAb,
        rueckstandSeit: konten.get(m.id)?.rueckstandSeit ?? null,
      })),
    ),
    zaehler: zaehler.map((z) => ({ id: z.id, nummer: z.nummer, art: z.art, wohnungId: z.wohnungId, wohnobjektId: z.wohnobjektId, letzterStand: z.staende[0]?.datum ?? null })),
    mietbuchungenOhneMv: mietbuchungen.map((b) => ({ wohnungId: b.wohnungId as string, datum: b.datum })),
    abschreibungen,
    hausgeldVorjahr,
    hausgeldAngaben: [...angaben.values()],
    betreiber: verwalten ? { vorhanden: betreiber !== null } : null,
    ...(zugaenge ? { zugaenge } : {}),
    automatik: automatik ? { texterkennung: automatik[0].verfuegbar, ki: automatik[1].quelle !== "keine", gmail: automatik[2] > 0 } : null,
    mitteilungen: erlaubt ? { geraete, eingeschaltet: leseEinstellungen(nutzer?.erinnerungsEinstellungen).mitteilungen } : null,
    // Paket „konto“
    kontoauszug: darfSchreiben(akteur) ? { importe: await db.kontoimport.count({ where: { nutzerId } }) } : null,
    kaution,
    unterschriften,
  };
}

/** Paket „einstieg2“: Bankverbindung einer Einheit nach der Regel der Schreiben (Ort, dann `vermieterAus`; `bankFuerSchreiben`). */
function bankAngabe(ort: OrtsBank, anteile: readonly WirksamerAnteil[], betreiber: Omit<EigentuemerAngaben, "id"> | null) {
  const v = vermieterAus(anteile, betreiber);
  return {
    hinterlegt: bankFuerSchreiben(ort, v.vermieter) !== null,
    quelle: v.quelle,
    eigentuemer: v.quelle === "eigentuemer" ? v.vermieter.map((e) => ({ id: e.id, name: e.name })) : [],
  };
}

/** Paket „einstieg2“: Einladungen mit eingeschränkter Sicht (ohne Administratoren) mit der Zahl ihrer Zuordnungen. */
async function ladeZugaenge(): Promise<NonNullable<EinrichtungsDaten["zugaenge"]>> {
  const admins = new Set(adminEmails());
  const zeilen = await db.einladung.findMany({
    where: { eingeschraenkt: true, rolle: { notIn: ["ADMIN", "MIETER"] } },
    select: { id: true, email: true, _count: { select: { eigentuemer: true, freigaben: true } } },
    orderBy: [{ email: "asc" }, { id: "asc" }],
  });
  return zeilen
    .filter((z) => !admins.has(normalisiereEmail(z.email)))
    .map((z) => ({ id: z.id, email: z.email, eigentuemer: z._count.eigentuemer, freigaben: z._count.freigaben }));
}

/** Paket „kaution“: drei gesammelte Abfragen (Einzahlungen, Bürgschaften, Buchungen „Kaution“), unabhängig von der Zahl der Einheiten. */
async function ladeKautionsAngaben(s: Sicht, mvIds: string[]): Promise<NonNullable<EinrichtungsDaten["kaution"]>> {
  const [einzahlungen, buergschaften, buchungen] = await Promise.all([
    mvIds.length
      ? db.kautionsbewegung.groupBy({ by: ["mietverhaeltnisId"], where: { mietverhaeltnisId: { in: mvIds }, art: "EINZAHLUNG" }, _sum: { betragCent: true } })
      : [],
    mvIds.length ? db.kaution.findMany({ where: { mietverhaeltnisId: { in: mvIds }, anlage: "BUERGSCHAFT" }, select: { mietverhaeltnisId: true } }) : [],
    db.buchung.groupBy({
      by: ["wohnungId", "wohnobjektId"],
      where: undBereich({ kategorie: "SONSTIGE" as const, beschreibung: { contains: "kaution", mode: "insensitive" as const }, ...BESTAND_OBJEKT_ODER_WOHNUNG }, objektOderWohnungBedingung(s)),
      _count: { _all: true },
    }),
  ]);
  return {
    eingezahlt: new Map(einzahlungen.map((e) => [e.mietverhaeltnisId, e._sum.betragCent ?? 0])),
    buergschaft: new Set(buergschaften.map((b) => b.mietverhaeltnisId)),
    buchungen: buchungen.map((b) => ({ wohnungId: b.wohnungId, wohnobjektId: b.wohnobjektId, anzahl: b._count._all })),
  };
}

/** Wenige Zahlen für den geführten Einstieg (src/lib/einrichtung/erste-schritte.ts): fünf kleine Abfragen. */
export async function ladeErsteSchritteEingabe(akteur: Akteur): Promise<ErsteSchritteEingabe> {
  const s = await ladeSicht(akteur);
  const reihenfolge = [{ erstelltAm: "asc" as const }, { id: "asc" as const }];
  const [objekt, wohnung, mv, selbst, zahlung] = await Promise.all([
    db.wohnobjekt.findFirst({ where: und(wohnobjektBedingung(s), BESTAND_OBJEKT), select: { id: true }, orderBy: reihenfolge }),
    db.wohnung.findFirst({ where: und(wohnungBedingung(s), BESTAND_WOHNUNG), select: { id: true }, orderBy: reihenfolge }),
    db.mietverhaeltnis.findFirst({ where: undBereich({ ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: { id: true }, orderBy: reihenfolge }),
    db.selbstnutzung.findFirst({ where: undBereich({ ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: { id: true } }),
    db.buchung.findFirst({
      where: undBereich({ kategorie: { in: [...MIET_KATEGORIEN] }, art: "EINNAHME" as const, ...BESTAND_AN_MIETVERHAELTNIS }, anMietverhaeltnisBedingung(s)),
      select: { id: true },
    }),
  ]);
  return { objektId: objekt?.id ?? null, wohnungId: wohnung?.id ?? null, selbstnutzung: selbst !== null, mietverhaeltnisId: mv?.id ?? null, mietzahlung: zahlung !== null };
}
