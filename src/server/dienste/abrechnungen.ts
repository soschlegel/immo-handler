// Abrechnungen mit Posten (Entwurf Abschnitt 5): HAUSGELD je Wohnung und Jahr, NEBENKOSTEN je
// Mietverhältnis und Jahr. Summen und Ergebnis werden vorgeschlagen, wenn sie leer bleiben.

import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { formatiereDatum, heute } from "@/lib/datum";
import { findeUeberschneidung, ueberschneiden } from "@/lib/zeitraum";
import { co2AnteilVorschlag, ergaenzeVorschlaege, kalenderjahr, pruefeCo2Anteil, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt, verlangeZusatzrecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { aendereFesteInTx, verlangeAbrechnungLoeschbar } from "./abrechnung-fest";
import { bindendeMietzeit, vorauszahlungsAbweichung } from "@/lib/buchung-sperre";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { abrechnungszeitraum } from "@/lib/nebenkosten/fristen";
import { erledigeAppAufgabenInTx } from "./aufgaben-erledigen";
import { KOSTEN_AUSWAHL, verlangeKostenOderBestaetigung } from "@/server/nebenkosten/ohne-kosten";
import { ladeStichtagsFunde } from "@/server/nebenkosten/stichtage";
import { ladeCo2Fund } from "./nebenkosten-kontext";
import { gezahlteVorauszahlungen, mietzeitBeimVersand } from "./versand-mietzeit";
import { angabenAus, gleichePostenAb, MELDUNG_HERKUNFT } from "./abrechnungs-posten";
import { ABRECHNUNGS_ARTEN, ABRECHNUNGS_STATUS, abrechnungSchema, statusSchema, type AbrechnungDaten } from "./dokument-schemata";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

export type AbrechnungsFilter = {
  art?: string;
  status?: string;
  jahr?: number;
  wohnungId?: string;
  mietverhaeltnisId?: string;
};

const LISTEN_INCLUDE = {
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  mietverhaeltnis: { select: { id: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
  _count: { select: { posten: true, dokumente: true } },
} as const;

export async function listeAbrechnungen(akteur: Akteur, filter: AbrechnungsFilter = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const bereich = anWohnungBedingung(await ladeSicht(akteur));
  const where = undBereich({
      art: (ABRECHNUNGS_ARTEN as readonly string[]).includes(filter.art ?? "")
        ? (filter.art as (typeof ABRECHNUNGS_ARTEN)[number])
        : undefined,
      status: (ABRECHNUNGS_STATUS as readonly string[]).includes(filter.status ?? "")
        ? (filter.status as (typeof ABRECHNUNGS_STATUS)[number])
        : undefined,
      jahr: filter.jahr,
      wohnungId: filter.wohnungId,
      mietverhaeltnisId: filter.mietverhaeltnisId,
    }, bereich);
  await zaehleFuerBlatt(blatt, () => db.abrechnung.count({ where }));
  return db.abrechnung.findMany({
    where,
    include: LISTEN_INCLUDE,
    orderBy: [{ jahr: "desc" }, { art: "asc" }, { wohnung: { bezeichnung: "asc" } }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

/** Offene Abrechnungen für die Übersicht: ENTWURF, ERHALTEN, VERSENDET. */
export async function listeOffeneAbrechnungen(akteur: Akteur, anzahl = 6, { nurHausgeld = false, ausser = [] }: { nurHausgeld?: boolean; /** Ids, die die Übersicht schon als Frist zeigt */ ausser?: readonly string[] } = {}) {
  verlangeLesen(akteur);
  const offen = { status: { in: ["ENTWURF", "ERHALTEN", "VERSENDET"] as ("ENTWURF" | "ERHALTEN" | "VERSENDET")[] } };
  // Übersicht (Paket „kaufrechner“): nur Bestand.
  const where = undBereich({ ...offen, ...(nurHausgeld ? { art: "HAUSGELD" as const } : {}), ...(ausser.length ? { id: { notIn: [...ausser] } } : {}), ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(await ladeSicht(akteur)));
  const [liste, gesamt] = await Promise.all([
    db.abrechnung.findMany({ where, include: LISTEN_INCLUDE, orderBy: [{ jahr: "desc" }, { geaendertAm: "desc" }], take: anzahl }),
    db.abrechnung.count({ where }),
  ]);
  return { liste, gesamt };
}

export async function holeAbrechnung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { abrechnungId: id }, "lesen", UNBEKANNT);
  const a = await db.abrechnung.findUnique({
    where: { id },
    include: {
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      mietverhaeltnis: {
        select: {
          id: true,
          beginn: true,
          ende: true,
          nebenkostenVorauszahlungCent: true,
          // Paket „mietkonto“: Vorschlag der Vorauszahlungen aus den damals gültigen Stufen
          mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } },
          mietkontoAnpassungen: { select: { monat: true, nebenkostenVorauszahlungCent: true } },
          mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
        },
      },
      grundlage: {
        select: {
          id: true,
          jahr: true,
          gesamtCent: true,
          umlagefaehigCent: true,
          messdienst: true,
          co2KostenCent: true,
          co2AnteilVermieterProzent: true,
          co2AnteilVermieterCent: true,
        },
      },
      abgeleitete: { select: { id: true, jahr: true, art: true, status: true } },
      posten: {
        orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }],
        include: { dokument: { select: { id: true, titel: true } }, grundsteuer: { select: { jahr: true } } },
      },
      dokumente: {
        select: { id: true, titel: true, kiStatus: true, kiZusammenfassung: true, abrechnungsRolle: true },
        orderBy: { erstelltAm: "desc" },
      },
    },
  });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  // Paket „mietkonto“: tatsächlich gezahlte Vorauszahlungen im Zeitraum (nur zur Information neben dem Soll).
  const gezahlt = a.mietverhaeltnisId
    ? await db.buchung.aggregate({
        where: {
          mietverhaeltnisId: a.mietverhaeltnisId,
          art: "EINNAHME",
          kategorie: "NEBENKOSTEN_VORAUSZAHLUNG",
          datum: { gte: a.zeitraumVon, lte: a.zeitraumBis },
        },
        _sum: { betragCent: true },
      })
    : null;
  // Paket „kaution2“: weicht das heute Gezahlte vom Abgerechneten ab (Regel 9), und welche Mietzeit zählt (Regel 7)?
  const mv = a.mietverhaeltnis;
  const fest = istFesteAbrechnung(a) && mv !== null && a.mietverhaeltnisId !== null;
  return {
    ...a,
    vorauszahlungenGezahltCent: gezahlt ? (gezahlt._sum.betragCent ?? 0) : null,
    versandMietzeit: fest ? bindendeMietzeit(a, mv) : null,
    // Paket „stichtage“: Posten, deren Kosten nur bis zu einem gesetzlichen Stichtag umlagefähig sind
    stichtage: await ladeStichtagsFunde(db, a),
    // Paket „co2angaben“: Heizkosten ohne CO2-Angaben
    co2: await ladeCo2Fund(db, a),
    vorauszahlungAbweichung: fest ? vorauszahlungsAbweichung(a, await gezahlteVorauszahlungen(db, { ...a, mietverhaeltnisId: a.mietverhaeltnisId! }, mv)) : null,
  };
}

/** Auswahl für das Formular: Mietverhältnisse und Hausgeld-Abrechnungen der Wohnung. */
export async function abrechnungsAuswahl(akteur: Akteur, wohnungId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", "Diese Einheit gibt es nicht.");
  const [mvs, hausgeld] = await Promise.all([
    db.mietverhaeltnis.findMany({
      where: { wohnungId },
      select: { id: true, beginn: true, ende: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
      orderBy: { beginn: "desc" },
    }),
    db.abrechnung.findMany({
      where: { wohnungId, art: "HAUSGELD" },
      select: { id: true, jahr: true, messdienst: true, co2KostenCent: true, co2AnteilVermieterProzent: true, co2AnteilVermieterCent: true },
      orderBy: { jahr: "desc" },
    }),
  ]);
  return { mvs, hausgeld };
}

/**
 * Prüft die Fachregeln und berechnet die zu speichernden Werte (Zeitraum, Vorschläge).
 * `ohneId` ist die eigene Id beim Ändern.
 */
/** Paket „steuer“: Rücklagen-Felder; bei Nebenkosten leer, angegeben → Fehler. Fehlt = bleibt. */
function ruecklageFelder(d: AbrechnungDaten) {
  const werte = { ruecklageZufuehrungCent: d.ruecklageZufuehrung, ruecklageEntnahmeCent: d.ruecklageEntnahme, ruecklageStandCent: d.ruecklageStand };
  if (d.art !== "HAUSGELD") {
    const gesetzt = Object.entries(werte).find(([, w]) => w !== undefined && w !== null);
    if (gesetzt) throw new EingabeFehler({ [gesetzt[0].replace(/Cent$/, "")]: "Angaben zur Erhaltungsrücklage gibt es nur bei Hausgeld-Abrechnungen." });
    return { ruecklageZufuehrungCent: null, ruecklageEntnahmeCent: null, ruecklageStandCent: null };
  }
  return Object.fromEntries(Object.entries(werte).filter(([, w]) => w !== undefined)) as Partial<Record<keyof typeof werte, number | null>>;
}

async function bereiteVor(tx: Tx, wohnungId: string, d: AbrechnungDaten, ohneId?: string, vorherArt?: string) {
  const wohnung = await tx.wohnung.findUnique({
    where: { id: wohnungId },
    select: { id: true, wohnobjekt: { select: { weg: true } }, selbstnutzungen: { select: { beginn: true, ende: true } } },
  });
  if (!wohnung) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
  // Paket „Häuser“: Hausgeld gibt es nur mit WEG; vorhandene Hausgeld-Abrechnungen bleiben änderbar.
  if (d.art === "HAUSGELD" && !wohnung.wohnobjekt.weg && vorherArt !== "HAUSGELD") {
    throw new EingabeFehler({ art: "Dieses Wohnobjekt hat keine WEG; eine Hausgeld-Abrechnung gibt es nur mit WEG." });
  }

  const standard = kalenderjahr(d.jahr);
  const zeitraumVon = d.zeitraumVon ?? standard.von;
  const zeitraumBis = d.zeitraumBis ?? standard.bis;
  if (zeitraumBis.getTime() < zeitraumVon.getTime()) {
    throw new EingabeFehler({ zeitraumBis: "Das Ende darf nicht vor dem Beginn liegen." });
  }

  let vorauszahlungen: number | null = null;
  if (d.art === "HAUSGELD") {
    if (d.mietverhaeltnisId) {
      throw new EingabeFehler({ mietverhaeltnisId: "Eine Hausgeld-Abrechnung gehört zur Einheit, nicht zu einem Mietverhältnis." });
    }
    if (d.grundlageId) throw new EingabeFehler({ grundlageId: "Nur Nebenkostenabrechnungen haben eine Grundlage." });
  } else {
    if (!d.mietverhaeltnisId) {
      throw new EingabeFehler({ mietverhaeltnisId: "Eine Nebenkostenabrechnung braucht ein Mietverhältnis." });
    }
    const mv = await tx.mietverhaeltnis.findUnique({
      where: { id: d.mietverhaeltnisId },
      include: { mietstufen: true, mietkontoAnpassungen: true },
    });
    if (!mv || mv.wohnungId !== wohnungId) {
      throw new EingabeFehler({ mietverhaeltnisId: "Das Mietverhältnis gehört nicht zu dieser Einheit." });
    }
    // Paket „schnell“: kein Zeitraum, in dem das Mietverhältnis gar nicht lief (sonst Vorauszahlungen 0 ohne Warnung).
    if (!ueberschneiden({ beginn: zeitraumVon, ende: zeitraumBis }, mv)) {
      const laufzeit = mv.ende ? `${formatiereDatum(mv.beginn)} bis ${formatiereDatum(mv.ende)}` : `ab ${formatiereDatum(mv.beginn)}`;
      throw new EingabeFehler({
        [d.zeitraumVon || d.zeitraumBis ? "zeitraumVon" : "jahr"]:
          `Das Mietverhältnis bestand in diesem Zeitraum an keinem Tag (Laufzeit ${laufzeit}). Bitte ein Jahr oder einen Zeitraum wählen, in dem es bestand.`,
      });
    }
    // Paket „Häuser“: an Mieter wird nur für vermietete Zeiträume abgerechnet.
    const selbst = findeUeberschneidung(
      wohnung.selbstnutzungen.map((s, i) => ({ ...s, id: String(i) })),
      { beginn: zeitraumVon, ende: zeitraumBis },
    );
    if (selbst) {
      throw new EingabeFehler({
        zeitraumVon: `Der Zeitraum überschneidet sich mit der Selbstnutzung ab ${formatiereDatum(selbst.beginn)}. Eine Nebenkostenabrechnung umfasst nur vermietete Zeiträume.`,
      });
    }
    vorauszahlungen = vorauszahlungenVorschlag(mv, { von: zeitraumVon, bis: zeitraumBis });
    if (d.grundlageId) {
      const g = await tx.abrechnung.findUnique({ where: { id: d.grundlageId }, select: { art: true, wohnungId: true } });
      if (!g || g.art !== "HAUSGELD" || g.wohnungId !== wohnungId || d.grundlageId === ohneId) {
        throw new EingabeFehler({ grundlageId: "Grundlage muss eine Hausgeld-Abrechnung derselben Einheit sein." });
      }
    }
  }

  const posten = d.posten.map((p, i) => ({
    bezeichnung: p.bezeichnung,
    betragCent: p.betrag!,
    umlagefaehig: p.umlagefaehig,
    schluessel: p.schluessel,
    reihenfolge: i,
    steuerermaessigung: p.steuerermaessigung ?? null,
    lohnanteilCent: p.steuerermaessigung ? (p.lohnanteil ?? null) : null,
    ...angabenAus(p, null),
  }));
  // CO2: eingegebener Anteil hat Vorrang, sonst Kosten × Prozent.
  const co2AnteilVermieterCent = d.co2Anteil ?? co2AnteilVorschlag(d.co2Kosten, d.co2AnteilProzent);
  const betraege = ergaenzeVorschlaege(
    d.art,
    {
      gesamtCent: d.gesamt,
      umlagefaehigCent: d.umlagefaehig,
      nichtUmlagefaehigCent: d.nichtUmlagefaehig,
      vorauszahlungenCent: d.vorauszahlungen,
      ergebnisCent: d.ergebnis,
    },
    posten,
    vorauszahlungen,
    co2AnteilVermieterCent,
  );
  const co2Fehler = pruefeCo2Anteil(d.art, co2AnteilVermieterCent, d.co2Kosten, betraege.umlagefaehigCent);
  if (co2Fehler) throw new EingabeFehler({ co2Anteil: co2Fehler });
  const felder = {
    art: d.art,
    jahr: d.jahr,
    zeitraumVon,
    zeitraumBis,
    mietverhaeltnisId: d.art === "NEBENKOSTEN" ? d.mietverhaeltnisId : null,
    grundlageId: d.art === "NEBENKOSTEN" ? d.grundlageId : null,
    notiz: d.notiz,
    messdienst: d.messdienst,
    co2KostenCent: d.co2Kosten,
    co2AnteilVermieterProzent: d.co2AnteilProzent,
    co2AnteilVermieterCent,
    ...betraege,
    // Paket „nebenkosten“: fehlt = bleibt
    ...(d.personen !== undefined ? { personen: d.personen } : {}),
    ...(d.vorauszahlungGrundlage !== undefined ? { vorauszahlungGrundlage: d.vorauszahlungGrundlage } : {}),
    // Paket „steuer“: Erhaltungsrücklage nur bei Hausgeld (CHECK); fehlt = bleibt, bei Nebenkosten immer leer
    ...ruecklageFelder(d),
  };
  return { felder, posten };
}

/**
 * Paket „mietkonto“: Wird eine Abrechnung versendet (oder gleich erledigt), merkt sie sich den Tag (Vorgabe heute,
 * änderbar über `setzeAbrechnungsVersand`); zurück auf Entwurf/Erhalten entfällt er – das Ergebnis steht dann nicht
 * mehr im Mietkonto. Paket „sperre2“: Auch die eingetragene Fälligkeit entfällt dann; sie gehört zum alten Versand und
 * könnte sonst nach dem erneuten Versand vor diesem liegen. Paket „schreiben2“: Das Zahlungsziel eines erzeugten Schreibens steht
 * schon vor dem Versand an der Abrechnung; es bleibt beim Versenden und bei anderen Wechseln vor dem Versand stehen.
 */
function versandBeiStatus(status: string, versendetAm: Date | null, vorher?: string): { versendetAm?: Date | null; ergebnisFaelligAm?: null } {
  if (status === "VERSENDET" || status === "ERLEDIGT") return versendetAm ? {} : { versendetAm: heute() };
  return versendetAm || vorher === "VERSENDET" || vorher === "ERLEDIGT" ? { versendetAm: null, ergebnisFaelligAm: null } : {};
}

/**
 * Paket „kaution2“ (Regel 7 in `src/lib/buchung-sperre.ts`): Mietzeit beim Versand. Sie entsteht nur beim Übergang in einen
 * festen Status; war die Abrechnung schon fest, bleibt sie – auch „unbekannt“ –, zurück auf Entwurf/Erhalten entfällt sie.
 */
async function mietzeitBeiStatus(tx: Tx, status: string, a: Parameters<typeof mietzeitBeimVersand>[1], vorher: string | null) {
  if (!istFesteAbrechnung({ art: a.art, status })) return { versandMietzeitVon: null, versandMietzeitBis: null };
  return vorher !== null && istFesteAbrechnung({ art: a.art, status: vorher }) ? {} : mietzeitBeimVersand(tx, a);
}

/** Paket „luecken“: Ist die Nebenkostenabrechnung für den Zeitraum des Auszugs versendet, ist die Aufgabe der App dazu erledigt. */
async function erledigeNebenkostenAufgabe(tx: Tx, akteur: Akteur, id: string): Promise<void> {
  const a = await tx.abrechnung.findUniqueOrThrow({
    where: { id },
    select: { art: true, status: true, jahr: true, zeitraumVon: true, zeitraumBis: true, mietverhaeltnisId: true, mietverhaeltnis: { select: { ende: true } } },
  });
  const ende = a.mietverhaeltnis?.ende;
  if (a.art !== "NEBENKOSTEN" || !istFesteAbrechnung(a) || !a.mietverhaeltnisId || !ende) return;
  const grundlage = (await tx.abrechnung.findUniqueOrThrow({ where: { id }, select: { grundlage: { select: { zeitraumVon: true, zeitraumBis: true } } } })).grundlage;
  const z = abrechnungszeitraum({ ...a, grundlage }, a.jahr);
  if (z.von.getTime() <= ende.getTime() && ende.getTime() <= z.bis.getTime()) await erledigeAppAufgabenInTx(tx, akteur, a.mietverhaeltnisId, [{ auszugSchritt: "NEBENKOSTEN" }]);
}

function doppeltFehler(art: string): EingabeFehler {
  return new EingabeFehler({
    jahr:
      art === "HAUSGELD"
        ? "Für diese Einheit gibt es in diesem Jahr schon eine Hausgeld-Abrechnung."
        : "Für dieses Mietverhältnis gibt es in diesem Jahr schon eine Nebenkostenabrechnung.",
  });
}

export async function legeAbrechnungAn(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(abrechnungSchema, eingabe);
  const mitHerkunft = daten.posten.findIndex((p) => p.dokumentId);
  if (mitHerkunft >= 0) {
    throw new EingabeFehler({ [`posten.${mitHerkunft}.dokumentId`]: MELDUNG_HERKUNFT });
  }
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  try {
    return await db.$transaction(async (tx) => {
      const { felder, posten } = await bereiteVor(tx, wohnungId, daten);
      // Gleich als versendet angelegt (nur REST/MCP): wie beim Wechsel des Status, hier ohne Weg zum Bestätigen
      if (istFesteAbrechnung({ art: felder.art, status: daten.status ?? "ENTWURF" })) verlangeKostenOderBestaetigung(akteur, [{ id: "neu", ...felder }], {});
      const a = await tx.abrechnung.create({
        data: { ...felder, wohnungId, status: daten.status ?? "ENTWURF", ...versandBeiStatus(daten.status ?? "ENTWURF", null), ...(await mietzeitBeiStatus(tx, daten.status ?? "ENTWURF", felder, null)), posten: { create: posten } },
      });
      await auditEintrag(tx, akteur, "anlegen", "Abrechnung", a.id, { art: a.art, jahr: a.jahr, wohnungId, posten: posten.length });
      await erledigeNebenkostenAufgabe(tx, akteur, a.id);
      return a;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw doppeltFehler(daten.art);
    throw fehler;
  }
}

/**
 * Ändert Kopf, Beträge und Posten (Abgleich per Id, Herkunft bleibt). Status bleibt. Paket „sperre2“: An einer
 * versendeten bzw. erledigten Nebenkostenabrechnung nur die Notiz, sonst 422 (Regeln in `src/lib/abrechnung-sperre.ts`).
 */
export async function aendereAbrechnung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(abrechnungSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId: id }, "aendern", UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      const alt = await tx.abrechnung.findUnique({ where: { id }, include: { _count: { select: { abgeleitete: true } } } });
      if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
      if (istFesteAbrechnung(alt)) return aendereFesteInTx(tx, akteur, alt, version, daten);
      const { felder, posten } = await bereiteVor(tx, alt.wohnungId, daten, id, alt.art);
      if (felder.art !== "HAUSGELD" && alt._count.abgeleitete > 0) {
        throw new RegelFehler("Andere Abrechnungen bauen auf dieser Hausgeld-Abrechnung auf; die Art kann nicht geändert werden.", "art");
      }
      const { count } = await tx.abrechnung.updateMany({
        where: { id, version },
        data: { ...felder, version: { increment: 1 } },
      });
      await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
      const abgleich = await gleichePostenAb(tx, id, daten.posten);
      await auditEintrag(tx, akteur, "aendern", "Abrechnung", id, {
        art: felder.art,
        jahr: felder.jahr,
        posten: posten.length,
        postenEntfernt: abgleich.entfernt,
      });
      return tx.abrechnung.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw doppeltFehler(daten.art);
    throw fehler;
  }
}

export async function setzeAbrechnungsStatus(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { status, ...bestaetigung } = pruefe(statusSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId: id }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    // Paket „kaution2“: erst sperren, dann die Mietzeit lesen – eine gleichzeitige Änderung der Mietzeit wartet bzw. zählt mit.
    await tx.$queryRaw`SELECT id FROM "Abrechnung" WHERE id = ${id} FOR UPDATE`;
    const alt = await tx.abrechnung.findUnique({ where: { id }, select: { ...KOSTEN_AUSWAHL, status: true, versendetAm: true, mietverhaeltnisId: true, zeitraumVon: true, zeitraumBis: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    const { count } = await tx.abrechnung.updateMany({
      where: { id, version },
      data: { status, ...versandBeiStatus(status, alt.versendetAm, alt.status), ...(await mietzeitBeiStatus(tx, status, alt, alt.status)), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
    // Paket „wegweiser“: 0,00 € Kosten nur mit ausdrücklicher Bestätigung ins Mietkonto
    if (istFesteAbrechnung({ art: alt.art, status }) && !istFesteAbrechnung(alt)) verlangeKostenOderBestaetigung(akteur, [alt], bestaetigung);
    await auditEintrag(tx, akteur, "status", "Abrechnung", id, { von: alt.status, nach: status });
    await erledigeNebenkostenAufgabe(tx, akteur, id);
    return tx.abrechnung.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheAbrechnung(akteur: Akteur, id: string) {
  await verlangeZusatzrecht(akteur, { abrechnungId: id }, UNBEKANNT);
  return db.$transaction(async (tx) => {
    await verlangeAbrechnungLoeschbar(tx, akteur, id);
    const a = await tx.abrechnung.findUnique({
      where: { id },
      include: { _count: { select: { dokumente: true, emails: true } } },
    });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Die Abrechnung", [
      [a._count.dokumente, "Dokument", "Dokumente"],
      [a._count.emails, "E-Mail", "E-Mails"],
    ]);
    await tx.abrechnung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Abrechnung", id, { art: a.art, jahr: a.jahr, wohnungId: a.wohnungId });
    return { wohnungId: a.wohnungId };
  });
}
