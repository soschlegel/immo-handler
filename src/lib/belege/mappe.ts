// Jahresmappe aus den Rohdaten bauen: Jahr der Dokumente bestimmen (jahr.ts), Filter steuerrelevant/§ 35a und Art,
// Gruppen nach Art, Sortierung nach Datum, Summen und Lücken. Reine Funktion; Daten lädt der Dienst
// `src/server/dienste/belege.ts`.
//
// Regeln (Paket „belege“):
// - Beträge erscheinen vollständig, nie anteilig gekürzt (Selbstnutzung, Buchungen am Objekt); die steuerliche
//   Rechnung macht der Steuer-Report (src/lib/steuer-report.ts). Die Mappe zeigt nur die Kennzeichen.
// - Filter „steuerrelevant“: Buchungen mit dem Haken, ihre Belege, alle Abrechnungen samt Dokumenten.
// - Filter „§ 35a“: gekennzeichnete Buchungen und ihre Belege, Abrechnungen mit gekennzeichneten Posten samt
//   Dokumenten.
// - Dokumente einer Abrechnung des Jahres stehen unter dieser Abrechnung (Gruppe Abrechnungen), sonst nach Kategorie:
//   RECHNUNG → Rechnungen, ABRECHNUNG → Abrechnungen, KORRESPONDENZ → Bescheide und Korrespondenz, Rest → Sonstiges.
// - Summen gelten für Jahr, Bereich und Steuer-Filter (nicht für den Art-Filter). Lücken: Ausgaben ohne Beleg
//   (Einnahmen wie Mieten haben üblicherweise keinen) und Dokumente ohne Belegdatum.

import { dokumentJahr } from "./jahr";
import {
  BELEG_ART_TITEL,
  BELEG_ARTEN,
  type BelegArt,
  type DokumentGruppe,
  type Jahresmappe,
  type MappenAbrechnung,
  type MappenBuchung,
  type MappenDaten,
  type MappenDokument,
  type MappenEintrag,
  type MappenSummen,
  type MappenWahl,
  type RohDokument,
} from "./typen";

/** Kategorien, die nicht in die Mappe gehören (Exposé-Material). */
export const OHNE_KATEGORIEN = ["FOTO", "GRUNDRISS", "EXPOSE"] as const;

export function gruppeNachKategorie(kategorie: string): DokumentGruppe {
  if (kategorie === "RECHNUNG") return "rechnung";
  if (kategorie === "ABRECHNUNG") return "abrechnung";
  if (kategorie === "KORRESPONDENZ") return "korrespondenz";
  return "sonstiges";
}

function vergleiche(a: { datum: Date; titel: string; id: string }, b: { datum: Date; titel: string; id: string }): number {
  return a.datum.getTime() - b.datum.getTime() || a.titel.localeCompare(b.titel, "de") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function sortierDaten(e: MappenEintrag): { datum: Date; titel: string; id: string } {
  if (e.typ === "buchung") return { datum: e.datum, titel: e.beschreibung ?? "", id: e.id };
  if (e.typ === "abrechnung") return { datum: e.datum, titel: e.art, id: e.id };
  return e;
}

export function leereSummen(): MappenSummen {
  return {
    einnahmenCent: 0,
    ausgabenCent: 0,
    steuerrelevantEinnahmenCent: 0,
    steuerrelevantAusgabenCent: 0,
    p35aBetragCent: 0,
    p35aLohnanteilCent: 0,
    p35aAbrechnungBetragCent: 0,
    p35aAbrechnungLohnanteilCent: 0,
    anzahlBuchungen: 0,
    anzahlAbrechnungen: 0,
    anzahlDokumente: 0,
  };
}

export function baueJahresmappe(daten: MappenDaten, wahl: Omit<MappenWahl, "jahr" | "bereich">): Jahresmappe {
  const { jahr } = daten;
  const buchungenAlle = daten.buchungen;
  const steuerBuchung = new Set(buchungenAlle.filter((b) => b.steuerrelevant).map((b) => b.id));
  const p35aBuchung = new Set(buchungenAlle.filter((b) => b.steuerermaessigung).map((b) => b.id));
  const jahresBuchung = new Set(buchungenAlle.map((b) => b.id));
  const abrechnungenAlle = daten.abrechnungen.filter((a) => a.jahr === jahr);
  const p35aAbrechnung = new Set(abrechnungenAlle.filter((a) => a.posten35a.anzahl > 0).map((a) => a.id));
  const jahresAbrechnung = new Set(abrechnungenAlle.map((a) => a.id));

  // Dokumente des Jahres mit Kennzeichen
  const dokumenteAlle: MappenDokument[] = [];
  for (const d of daten.dokumente) {
    if ((OHNE_KATEGORIEN as readonly string[]).includes(d.kategorie)) continue;
    const j = dokumentJahr({ datum: d.datum, erstelltAm: d.erstelltAm, abrechnungJahr: d.abrechnungJahr, buchungsDaten: d.buchungen.map((b) => b.datum) });
    if (!j.jahre.includes(jahr)) continue;
    dokumenteAlle.push(alsMappenDokument(d, j, jahr, { jahresBuchung, steuerBuchung, p35aBuchung, jahresAbrechnung, p35aAbrechnung }));
  }

  // Steuer-Filter
  const passt = (steuerrelevant: boolean, p35a: boolean) =>
    wahl.steuer === "alle" || (wahl.steuer === "steuerrelevant" ? steuerrelevant : p35a);
  const buchungen: MappenBuchung[] = buchungenAlle
    .filter((b) => passt(b.steuerrelevant, b.steuerermaessigung !== null))
    .map((b) => ({ ...b, typ: "buchung", ohneBeleg: b.art === "AUSGABE" && b.beleg === null }));
  const abrechnungen: MappenAbrechnung[] = abrechnungenAlle
    .filter((a) => passt(true, a.posten35a.anzahl > 0))
    .map((a) => ({ ...a, typ: "abrechnung", datum: a.zeitraumBis, dokumente: [] }));
  const dokumente = dokumenteAlle.filter((d) => passt(d.steuerrelevant, d.steuer35a));

  // Gruppen
  const nachArt = new Map<BelegArt, MappenEintrag[]>(BELEG_ARTEN.map((a) => [a, []]));
  nachArt.get("buchung")!.push(...buchungen);
  const abrechnungNachId = new Map(abrechnungen.map((a) => [a.id, a]));
  nachArt.get("abrechnung")!.push(...abrechnungen);
  for (const d of dokumente) {
    const a = d.abrechnungId ? abrechnungNachId.get(d.abrechnungId) : undefined;
    if (a) a.dokumente.push(d);
    else nachArt.get(d.gruppe)!.push(d);
  }
  for (const a of abrechnungen) a.dokumente.sort(vergleiche);
  const gruppen = BELEG_ARTEN.filter((art) => wahl.art === null || wahl.art === art)
    .map((art) => ({ art, titel: BELEG_ART_TITEL[art], eintraege: nachArt.get(art)!.sort((x, y) => vergleiche(sortierDaten(x), sortierDaten(y))) }))
    .filter((g) => g.eintraege.length > 0);

  return {
    jahr,
    bereichTitel: daten.bereichTitel,
    steuer: wahl.steuer,
    art: wahl.art,
    summen: summiere(buchungen, abrechnungen, dokumente.length),
    gruppen,
    luecken: {
      ausgabenOhneBeleg: buchungen.filter((b) => b.ohneBeleg).length,
      dokumenteOhneBelegdatum: dokumente.filter((d) => d.ohneBelegdatum).length,
    },
    hinweise: daten.hinweise,
    dateien: dateienFuerExport(gruppen, dokumenteAlle),
  };
}

interface Kennungen {
  jahresBuchung: Set<string>;
  steuerBuchung: Set<string>;
  p35aBuchung: Set<string>;
  jahresAbrechnung: Set<string>;
  p35aAbrechnung: Set<string>;
}

function alsMappenDokument(d: RohDokument, j: ReturnType<typeof dokumentJahr>, jahr: number, k: Kennungen): MappenDokument {
  const belegZu = d.buchungen.filter((b) => k.jahresBuchung.has(b.id) && b.datum.getUTCFullYear() === jahr).map((b) => b.id);
  const inAbrechnung = d.abrechnungId !== null && k.jahresAbrechnung.has(d.abrechnungId);
  return {
    typ: "dokument",
    id: d.id,
    titel: d.titel,
    kategorie: d.kategorie,
    datum: j.datum,
    ohneBelegdatum: j.ohneBelegdatum,
    quelle: j.quelle,
    dateiname: d.dateiname,
    mimeTyp: d.mimeTyp,
    groesse: d.groesse,
    sha256: d.sha256,
    ort: d.ort,
    abrechnungId: d.abrechnungId,
    gruppe: inAbrechnung ? "abrechnung" : gruppeNachKategorie(d.kategorie),
    belegZu,
    steuerrelevant: inAbrechnung || belegZu.some((id) => k.steuerBuchung.has(id)),
    steuer35a: (inAbrechnung && k.p35aAbrechnung.has(d.abrechnungId!)) || belegZu.some((id) => k.p35aBuchung.has(id)),
  };
}

function summiere(buchungen: MappenBuchung[], abrechnungen: MappenAbrechnung[], anzahlDokumente: number): MappenSummen {
  const s = leereSummen();
  for (const b of buchungen) {
    if (b.art === "EINNAHME") {
      s.einnahmenCent += b.betragCent;
      if (b.steuerrelevant) s.steuerrelevantEinnahmenCent += b.betragCent;
    } else {
      s.ausgabenCent += b.betragCent;
      if (b.steuerrelevant) s.steuerrelevantAusgabenCent += b.betragCent;
    }
    if (b.steuerermaessigung) {
      s.p35aBetragCent += b.betragCent;
      s.p35aLohnanteilCent += b.lohnanteilCent ?? 0;
    }
  }
  for (const a of abrechnungen) {
    s.p35aAbrechnungBetragCent += a.posten35a.betragCent;
    s.p35aAbrechnungLohnanteilCent += a.posten35a.lohnanteilCent;
  }
  s.anzahlBuchungen = buchungen.length;
  s.anzahlAbrechnungen = abrechnungen.length;
  s.anzahlDokumente = anzahlDokumente;
  return s;
}

/** Dateien der sichtbaren Gruppen (Abrechnungen mit ihren Dokumenten) und die Belege sichtbarer Buchungen. */
function dateienFuerExport(gruppen: { eintraege: MappenEintrag[] }[], dokumenteAlle: MappenDokument[]): MappenDokument[] {
  const nachId = new Map(dokumenteAlle.map((d) => [d.id, d]));
  const gesehen = new Set<string>();
  const dateien: MappenDokument[] = [];
  const nimm = (d: MappenDokument | undefined) => {
    if (d && !gesehen.has(d.id)) {
      gesehen.add(d.id);
      dateien.push(d);
    }
  };
  const belege: MappenDokument[] = [];
  for (const g of gruppen) {
    for (const e of g.eintraege) {
      if (e.typ === "dokument") nimm(e);
      else if (e.typ === "abrechnung") e.dokumente.forEach(nimm);
      else if (e.beleg) {
        const d = nachId.get(e.beleg.id);
        if (d) belege.push(d);
      }
    }
  }
  belege.sort(vergleiche).forEach(nimm);
  return dateien;
}
