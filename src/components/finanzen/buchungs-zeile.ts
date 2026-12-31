// Angaben einer Buchung für die Tabelle im Browser (`BuchungsTabelle`): nur einfache Werte und nur, was die Zeile zeigt oder ihr Dialog
// vorbelegt. Leere Felder fehlen ganz, damit die Seite klein bleibt.

import type { BuchungsArt, BuchungsKategorie } from "@/lib/finanzen";
import type { Steuerermaessigung } from "@/lib/steuer-report";

export interface BuchungsZeile {
  id: string;
  version: number;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  datum: Date;
  beschreibung: string | null;
  steuerrelevant: boolean;
  /** § 35a (Paket „steuer“) */
  steuerermaessigung?: Steuerermaessigung | null;
  lohnanteilCent?: number | null;
  /** § 82b EStDV (Paket „steuer“) */
  verteilungJahre?: number | null;
  restAnsetzenJahr?: number | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  dokumentId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { mieter: { name: string }[] } | null;
  dokument: { id: string; titel: string } | null;
}

export interface Sperre {
  meldung: string;
  href: string | null;
}

export interface TabellenBuchung extends Omit<BuchungsZeile, "mietverhaeltnis"> {
  /** Namen der Mieter; leer auch bei einem Mietverhältnis ohne Mieter */
  mieter?: string;
  mitMietverhaeltnis?: true;
  sperre?: Sperre;
  /** Satz für die Rückfrage beim Löschen */
  hinweis?: string;
  /** Paket „abgleich“: noch nicht durch Kontoumsätze bezahlter Rest (nur, wenn mindestens einer verknüpft ist) */
  kontoRestCent?: number;
}

export function tabellenBuchung(b: BuchungsZeile, sperre?: Sperre, hinweis?: string, kontoRestCent?: number): TabellenBuchung {
  return {
    id: b.id,
    version: b.version,
    art: b.art,
    kategorie: b.kategorie,
    betragCent: b.betragCent,
    datum: b.datum,
    beschreibung: b.beschreibung,
    steuerrelevant: b.steuerrelevant,
    ...(b.steuerermaessigung && { steuerermaessigung: b.steuerermaessigung }),
    ...(b.lohnanteilCent != null && { lohnanteilCent: b.lohnanteilCent }),
    ...(b.verteilungJahre && { verteilungJahre: b.verteilungJahre }),
    ...(b.restAnsetzenJahr && { restAnsetzenJahr: b.restAnsetzenJahr }),
    wohnobjektId: b.wohnobjektId,
    wohnungId: b.wohnungId,
    mietverhaeltnisId: b.mietverhaeltnisId,
    dokumentId: b.dokumentId,
    wohnobjekt: b.wohnobjekt && { name: b.wohnobjekt.name },
    wohnung: b.wohnung && { bezeichnung: b.wohnung.bezeichnung, wohnobjekt: { name: b.wohnung.wohnobjekt.name } },
    dokument: b.dokument && { id: b.dokument.id, titel: b.dokument.titel },
    ...(b.mietverhaeltnis && { mitMietverhaeltnis: true as const, mieter: b.mietverhaeltnis.mieter.map((m) => m.name).join(", ") }),
    ...(sperre && { sperre: { meldung: sperre.meldung, href: sperre.href } }),
    ...(hinweis && { hinweis }),
    ...(kontoRestCent !== undefined && { kontoRestCent }),
  };
}
