// Art „belege“ für REST und MCP (nur lesen): Jahresmappe („Belege nach Jahr“). Die Liste liefert die Einträge eines
// Jahres seitenweise (blaettern) mit Summen, Lücken und Hinweisen; der Einzelabruf mit dem Jahr als Id
// (get_belegmappe, GET /api/v1/belege/2025) nur die Übersicht. Sicht „steuerlich“ (Vorgabe) oder „angefallen“
// (Paket „sichten“). Kein Export: ZIP und Sammel-PDF gibt es nur in der Web-Oberfläche, Dateien über REST
// /api/v1/dokumente/{id}/datei.

import type { Jahresmappe, MappenDokument, MappenEintrag } from "@/lib/belege/typen";
import { abrechnungVermerke, buchungVermerke, dokumentVermerke } from "@/lib/belege/vermerke";
import { leseMappenWahl } from "@/lib/belege/wahl";
import { datumZuEingabe } from "@/lib/datum";
import { EingabeFehler } from "@/server/access/fehler";
import { belegJahre, ladeJahresmappe } from "@/server/dienste/belege";
import type { Art, Filter } from "./arten";
import { alsSeite, leseSeitenWahl } from "./seiten";

const FILTER_BEREICH = [
  {
    name: "sicht",
    typ: "text",
    beschreibung:
      "steuerlich (Standard; nach Zahlung: Buchungen und ihre Belege im Jahr der Zahlung, Abrechnungen zusätzlich im Jahr ihrer Nachzahlung) oder angefallen (nach Belegdatum bzw. Abrechnungsjahr; Buchungen beim Jahr ihres Belegs).",
  },
  { name: "wohnobjekt", typ: "id", beschreibung: "Bereich: dieses Wohnobjekt mit allen Einheiten (Id). Ohne wohnobjekt/wohnung: alle Objekte." },
  { name: "wohnung", typ: "id", beschreibung: "Bereich: diese Einheit samt Mietverhältnissen und Abrechnungen (Id)." },
  { name: "steuer", typ: "text", beschreibung: "alle (Standard), steuerrelevant oder 35a." },
  {
    name: "eigentuemer",
    typ: "id",
    beschreibung:
      "Nur Objekte und Einheiten mit Anteil dieses Eigentümers (Id); Einträge mit vollem Betrag und anteilProzent, Summen mit seinem Anteil.",
  },
] as const satisfies Art["filter"];

function wahlAus(f: Filter, jahrText: string) {
  const { wahl, fehler } = leseMappenWahl({ ...f, jahr: jahrText });
  if (wahl.jahr === null) fehler.jahr ??= "Bitte ein Jahr wie 2025 angeben.";
  const meldungen = Object.values(fehler).filter((m): m is string => Boolean(m));
  if (meldungen.length > 0) throw new EingabeFehler(fehler as Record<string, string>, meldungen.join(" "));
  return { ...wahl, jahr: wahl.jahr! };
}

function dokumentAus(d: MappenDokument) {
  return {
    typ: "dokument",
    id: d.id,
    titel: d.titel,
    kategorie: d.kategorie,
    datum: datumZuEingabe(d.datum),
    ohneBelegdatum: d.ohneBelegdatum,
    jahrNach: d.quelle,
    ort: d.ort,
    abrechnungId: d.abrechnungId,
    belegZu: d.belegZu,
    steuerrelevant: d.steuerrelevant,
    steuer35a: d.steuer35a,
    ohneZahlung: d.ohneZahlung,
    vermerke: dokumentVermerke(d).map((v) => v.text),
    dateiname: d.dateiname,
    mimeTyp: d.mimeTyp,
    groesse: d.groesse,
  };
}

function eintragAus(m: Jahresmappe, e: MappenEintrag, gruppe: string) {
  if (e.typ === "dokument") return { gruppe, ...dokumentAus(e) };
  if (e.typ === "abrechnung") {
    return {
      gruppe,
      typ: "abrechnung",
      id: e.id,
      art: e.art,
      jahr: e.jahr,
      zeitraumVon: datumZuEingabe(e.zeitraumVon),
      zeitraumBis: datumZuEingabe(e.zeitraumBis),
      status: e.status,
      gesamtCent: e.gesamtCent,
      ergebnisCent: e.ergebnisCent,
      ort: e.ort,
      posten35a: e.posten35a,
      zahlungen: e.zahlungen.map((z) => ({ id: z.id, datum: datumZuEingabe(z.datum) })),
      nachweisZahlung: e.nachweisZahlung,
      ohneZahlung: e.ohneZahlung,
      vermerke: abrechnungVermerke(e, m.sicht, m.jahr).map((v) => v.text),
      dokumente: e.dokumente.map(dokumentAus),
    };
  }
  return {
    gruppe,
    typ: "buchung",
    id: e.id,
    datum: datumZuEingabe(e.datum),
    art: e.art,
    kategorie: e.kategorie,
    betragCent: e.betragCent,
    beschreibung: e.beschreibung,
    steuerrelevant: e.steuerrelevant,
    steuerermaessigung: e.steuerermaessigung,
    lohnanteilCent: e.lohnanteilCent,
    ort: e.ort,
    amObjekt: e.amObjekt,
    beleg: e.beleg ? { id: e.beleg.id, titel: e.beleg.titel } : null,
    ohneBeleg: e.ohneBeleg,
    jahrNach: e.jahrNach,
    zahlungInAnderemJahr: e.zahlungInAnderemJahr,
    vermerke: buchungVermerke(e, m.sicht).map((v) => v.text),
  };
}

/** Paket „eigentuemer“: Anteil des gewählten Eigentümers am Ort des Eintrags (nur mit Eigentümer). */
function mitAnteil<T extends object>(daten: T, e: { anteilBasispunkte?: number }): T {
  return e.anteilBasispunkte === undefined ? daten : { ...daten, anteilProzent: e.anteilBasispunkte / 100 };
}

function uebersichtAus(m: Jahresmappe, jahre: number[]) {
  return {
    ...(m.eigentuemer ? { eigentuemer: m.eigentuemer, ohneEigentuemer: m.ohneEigentuemer ?? [] } : {}),
    jahr: m.jahr,
    sicht: m.sicht,
    bereich: m.bereichTitel,
    steuer: m.steuer,
    art: m.art,
    jahre,
    summen: m.summen,
    luecken: m.luecken,
    hinweise: m.hinweise,
    gruppen: m.gruppen.map((g) => ({ art: g.art, titel: g.titel, anzahl: g.eintraege.length })),
    dateien: m.dateien.length,
  };
}

export const belege: Art = {
  name: "belege",
  einzahl: "belegmappe",
  bezeichnung: "Belege nach Jahr (Jahresmappe)",
  filter: [
    { name: "jahr", typ: "text", beschreibung: "Pflicht: das Jahr, z. B. 2025." },
    ...FILTER_BEREICH,
    { name: "art", typ: "text", beschreibung: "Nur eine Art: buchung, rechnung, abrechnung, korrespondenz oder sonstiges." },
  ],
  blaettern: true,
  // Seite der Einträge (Dokumente einer Abrechnung stehen unter ihr) plus Summen, Lücken und Hinweise der Mappe.
  liste: async (a, f) => {
    const seite = leseSeitenWahl(f);
    const m = await ladeJahresmappe(a, wahlAus(f, String(f.jahr ?? "")));
    const alle = m.gruppen.flatMap((g) => g.eintraege.map((e) => mitAnteil(eintragAus(m, e, g.art), e)));
    return {
      ...alsSeite(alle.slice(seite.offset, seite.offset + seite.anzahl), alle.length, seite, "Einträge"),
      jahr: m.jahr,
      sicht: m.sicht,
      bereich: m.bereichTitel,
      ...(m.eigentuemer ? { eigentuemer: m.eigentuemer, ohneEigentuemer: m.ohneEigentuemer ?? [] } : {}),
      summen: m.summen,
      luecken: m.luecken,
      mappenHinweise: m.hinweise,
    };
  },
  holeOptionen: [...FILTER_BEREICH],
  hole: async (a, id, o = {}) => {
    const wahl = wahlAus(o, id);
    const [m, jahre] = await Promise.all([ladeJahresmappe(a, wahl), belegJahre(a, wahl.bereich, wahl.sicht)]);
    return uebersichtAus(m, jahre);
  },
};
