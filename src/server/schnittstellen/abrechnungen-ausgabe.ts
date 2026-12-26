// Ausgabe der Art „abrechnungen“ für REST und MCP (Paket „pflege3“: aus abrechnungen.ts gelöst): Abrechnung, Liste,
// Einzelheiten mit Posten und KI-Vorschläge. Reine Funktionen; nimmt die Ergebnisse der Dienste.

import { abweichungsMeldung } from "@/lib/buchung-sperre";
import { datumZuEingabe } from "@/lib/datum";
import type { kiVorschlaegeFuerAbrechnung } from "@/server/dienste/abrechnung-ki";
import type { Hinweis } from "@/server/dienste/nebenkosten-stand";
import type { holeAbrechnung, listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { tag } from "./gemeinsam";

const zahl = (d: { toString(): string } | null) => (d === null ? null : Number(d.toString()));

interface AbrechnungRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  art: string;
  jahr: number;
  zeitraumVon: Date;
  zeitraumBis: Date;
  wohnungId: string;
  mietverhaeltnisId: string | null;
  grundlageId: string | null;
  status: string;
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  messdienst: string | null;
  co2KostenCent: number | null;
  co2AnteilVermieterProzent: { toString(): string } | null;
  co2AnteilVermieterCent: number | null;
  notiz: string | null;
  personen?: number | null;
  vorauszahlungGrundlage?: string | null;
  vorauszahlungStufeId?: string | null;
  ruecklageZufuehrungCent?: number | null;
  ruecklageEntnahmeCent?: number | null;
  ruecklageStandCent?: number | null;
  versendetAm?: Date | null;
  ergebnisFaelligAm?: Date | null;
}

export function abrechnungAus(a: AbrechnungRoh) {
  return {
    id: a.id,
    version: a.version,
    erstelltAm: a.erstelltAm.toISOString(),
    geaendertAm: a.geaendertAm.toISOString(),
    art: a.art,
    jahr: a.jahr,
    zeitraumVon: tag(a.zeitraumVon),
    zeitraumBis: tag(a.zeitraumBis),
    wohnungId: a.wohnungId,
    mietverhaeltnisId: a.mietverhaeltnisId,
    grundlageId: a.grundlageId,
    status: a.status,
    gesamtCent: a.gesamtCent,
    umlagefaehigCent: a.umlagefaehigCent,
    nichtUmlagefaehigCent: a.nichtUmlagefaehigCent,
    vorauszahlungenCent: a.vorauszahlungenCent,
    ergebnisCent: a.ergebnisCent,
    messdienst: a.messdienst,
    co2KostenCent: a.co2KostenCent,
    co2AnteilVermieterProzent: zahl(a.co2AnteilVermieterProzent),
    co2AnteilVermieterCent: a.co2AnteilVermieterCent,
    notiz: a.notiz,
    // Paket „nebenkosten“
    personen: a.personen ?? null,
    vorauszahlungGrundlage: a.vorauszahlungGrundlage ?? null,
    vorauszahlungStufeId: a.vorauszahlungStufeId ?? null,
    // Paket „steuer“ (nur HAUSGELD)
    ruecklageZufuehrungCent: a.ruecklageZufuehrungCent ?? null,
    ruecklageEntnahmeCent: a.ruecklageEntnahmeCent ?? null,
    ruecklageStandCent: a.ruecklageStandCent ?? null,
    // Paket „schreiben2“ (nur lesen): Versand und Fälligkeit; vor dem Versand das Zahlungsziel des erzeugten Schreibens
    versendetAm: tag(a.versendetAm ?? null),
    ergebnisFaelligAm: tag(a.ergebnisFaelligAm ?? null),
  };
}

type ListeRoh = Awaited<ReturnType<typeof listeAbrechnungen>>[number];
type DetailRoh = Awaited<ReturnType<typeof holeAbrechnung>>;

export function abrechnungListeAus(a: ListeRoh) {
  return {
    ...abrechnungAus(a),
    wohnung: { id: a.wohnung.id, bezeichnung: a.wohnung.bezeichnung, wohnobjekt: a.wohnung.wohnobjekt },
    mieter: a.mietverhaeltnis?.mieter.map((m) => m.name) ?? [],
    anzahlPosten: a._count.posten,
    anzahlDokumente: a._count.dokumente,
  };
}

/** Paket „co2angaben“ (nur lesen): Hinweise wie in der Oberfläche; `posten` leer = die ganze Abrechnung. */
export function hinweisAus(h: Hinweis, posten: readonly { id: string; bezeichnung: string }[]) {
  return { kennung: h.kennung, art: h.ton, text: h.text, posten: posten.filter((p) => h.postenIds?.includes(p.id)).map((p) => ({ id: p.id, bezeichnung: p.bezeichnung })) };
}

export function abrechnungDetailAus(a: DetailRoh, hinweise: readonly Hinweis[] = []) {
  return {
    ...abrechnungAus(a),
    wohnung: { id: a.wohnung.id, bezeichnung: a.wohnung.bezeichnung, wohnobjekt: a.wohnung.wohnobjekt },
    mieter: a.mietverhaeltnis?.mieter.map((m) => m.name) ?? [],
    // Paket „kaution2“ (nur versendete und erledigte Nebenkostenabrechnungen): Mietzeit beim Versand (gespeichert: false =
    // unbekannt, heutige Mietzeit) und Abweichung der heute gezahlten von den abgerechneten Vorauszahlungen
    versandMietzeit: a.versandMietzeit ? { von: tag(a.versandMietzeit.von), bis: tag(a.versandMietzeit.bis), gespeichert: a.versandMietzeit.bekannt } : null,
    vorauszahlungAbweichung: a.vorauszahlungAbweichung ? { ...a.vorauszahlungAbweichung, hinweis: abweichungsMeldung(a.vorauszahlungAbweichung) } : null,
    abgeleitete: a.abgeleitete.map((x) => ({ id: x.id, art: x.art, jahr: x.jahr })),
    posten: a.posten.map((p) => ({
      id: p.id,
      bezeichnung: p.bezeichnung,
      betragCent: p.betragCent,
      umlagefaehig: p.umlagefaehig,
      schluessel: p.schluessel,
      dokumentId: p.dokumentId,
      steuerermaessigung: p.steuerermaessigung ?? null,
      lohnanteilCent: p.lohnanteilCent ?? null,
      // Paket „nebenkosten“: Angaben und Herkunft (nur lesen: buchungId, hauskostenpostenId, grundlagePostenId)
      kostenart: p.kostenart,
      umlageschluessel: p.umlageschluessel,
      gesamtbetragCent: p.gesamtbetragCent,
      anteilZaehler: zahl(p.anteilZaehler),
      anteilNenner: zahl(p.anteilNenner),
      aufteilung: p.aufteilung,
      zeitZaehler: zahl(p.zeitZaehler),
      zeitNenner: zahl(p.zeitNenner),
      aufteilungVermerk: p.aufteilungVermerk,
      // Paket „schreiben2“ (nur lesen: Betrag der Einheit im ganzen Zeitraum, Einheit des Verbrauchs im Zeitanteil)
      mengenEinheit: p.mengenEinheit,
      einheitBetragCent: p.einheitBetragCent,
      zeitEinheit: p.zeitEinheit,
      buchungId: p.buchungId,
      hauskostenpostenId: p.hauskostenpostenId,
      grundlagePostenId: p.grundlagePostenId,
    })),
    hinweise: hinweise.map((h) => hinweisAus(h, a.posten)),
    dokumente: a.dokumente.map((d) => ({
      id: d.id,
      titel: d.titel,
      abrechnungsRolle: d.abrechnungsRolle,
      kiStatus: d.kiStatus,
      kiZusammenfassung: d.kiZusammenfassung,
    })),
  };
}

/** Datumswerte in „JJJJ-MM-TT“ (KI-Vorschläge enthalten Zeiträume als Date). */
function ohneDate(wert: unknown): unknown {
  if (wert instanceof Date) return datumZuEingabe(wert);
  if (Array.isArray(wert)) return wert.map(ohneDate);
  if (wert && typeof wert === "object") return Object.fromEntries(Object.entries(wert).map(([k, v]) => [k, ohneDate(v)]));
  return wert;
}

type Vorschlag = Awaited<ReturnType<typeof kiVorschlaegeFuerAbrechnung>>[number];

export function kiVorschlagAus(v: Vorschlag) {
  return ohneDate({
    dokumentId: v.dokumentId,
    titel: v.titel,
    zusammenfassung: v.zusammenfassung,
    rolle: v.rolle,
    erkannteRolle: v.erkannteRolle,
    vorschlag: v.vorschlag,
    uebernahme: {
      art: v.plan.art,
      bereitsUebernommen: v.plan.bereitsUebernommen,
      aenderungen: v.plan.aenderungen,
      postenNeu: v.plan.neu,
      postenErsetzt: v.plan.entfernt.map((p) => p.id),
      rueckfrage: v.plan.rueckfrage,
      co2Fehler: v.plan.co2Fehler,
    },
  });
}
