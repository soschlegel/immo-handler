// Übernehmen des KI-Vorschlags eines Dokuments in die Abrechnung (Paket „Abrechnungsteile“). Reine Funktionen:
// berechnet, welche Kopf-Felder und Posten sich ändern, ohne etwas zu speichern. Dieselbe Rechnung dient der
// Vorschau und dem Speichern.

import {
  co2AnteilVorschlag,
  co2AnteilWirksam,
  ergebnisVorschlag,
  prozentZuHundertstel,
  pruefeCo2Anteil,
  summenAusPosten,
  type AbrechnungsArt,
} from "@/lib/abrechnung";
import type { AbrechnungsRolle } from "@/lib/abrechnungs-rolle";
import type { AbrechnungsVorschlag, PostenVorschlag } from "./vorschlag";

/** Kopf-Felder der Abrechnung, die eine Übernahme ändern kann. */
export interface AbrechnungsKopf {
  zeitraumVon: Date;
  zeitraumBis: Date;
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  messdienst: string | null;
  co2KostenCent: number | null;
  /** Prozent als Text mit Punkt („40.5“). */
  co2AnteilVermieterProzent: string | null;
  co2AnteilVermieterCent: number | null;
  /** Paket „steuer“: nur an Hausgeld-Abrechnungen aus einer Hausgeldabrechnung */
  ruecklageZufuehrungCent: number | null;
  ruecklageEntnahmeCent: number | null;
}

export type KopfFeld = keyof AbrechnungsKopf;

export const KOPF_FELDER: KopfFeld[] = [
  "zeitraumVon",
  "zeitraumBis",
  "gesamtCent",
  "umlagefaehigCent",
  "nichtUmlagefaehigCent",
  "vorauszahlungenCent",
  "messdienst",
  "co2KostenCent",
  "co2AnteilVermieterProzent",
  "co2AnteilVermieterCent",
  "ergebnisCent",
  "ruecklageZufuehrungCent",
  "ruecklageEntnahmeCent",
];

export interface VorhandenerPosten {
  id: string;
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: boolean;
  schluessel: string | null;
  dokumentId: string | null;
}

/**
 * Was ein Dokument übernimmt: HAUSGELD = Zeitraum, Summen, Vorauszahlungen (nur an HAUSGELD-Abrechnungen),
 * Posten; HEIZKOSTEN = Messdienst, CO2-Felder, Posten; NUR_POSTEN = nur Posten.
 */
export type UebernahmeArt = "HAUSGELD" | "HEIZKOSTEN" | "NUR_POSTEN";

/**
 * Gesetzte Rolle des Dokuments, sonst die von der KI erkannte; ältere Ergebnisse ohne erkannte Art, die eine
 * Abrechnung sind, gelten wie bisher als Hausgeldabrechnung (Zeitraum, Summen, Posten).
 */
export function uebernahmeArt(rolle: AbrechnungsRolle | null, v: AbrechnungsVorschlag): UebernahmeArt {
  const wirksam = rolle ?? v.dokumentArt ?? (v.art ? "HAUSGELDABRECHNUNG" : null);
  if (wirksam === "HAUSGELDABRECHNUNG") return "HAUSGELD";
  if (wirksam === "HEIZKOSTENABRECHNUNG") return "HEIZKOSTEN";
  return "NUR_POSTEN";
}

export interface Feldaenderung {
  feld: KopfFeld;
  vorher: Date | number | string | null;
  nachher: Date | number | string | null;
}

/** Position eines Postens nach der Übernahme: vorhandener Posten (Id) oder neuer Posten (Index in `neu`). */
export type PostenPlatz = { id: string } | { neu: number };

export interface UebernahmePlan {
  art: UebernahmeArt;
  /** Die Abrechnung entspricht schon diesem Vorschlag (gleiche Felder, gleiche eigene Posten). */
  bereitsUebernommen: boolean;
  /** Nur die geänderten Kopf-Felder. */
  kopf: Partial<AbrechnungsKopf>;
  aenderungen: Feldaenderung[];
  /** Posten dieses Dokuments, die ersetzt werden. */
  entfernt: VorhandenerPosten[];
  neu: PostenVorschlag[];
  reihenfolge: PostenPlatz[];
  /** Ersetzen eigener Posten braucht eine Bestätigung. */
  rueckfrage: boolean;
  /** Verstoß gegen die Grenzen des CO2-Anteils nach der Übernahme. */
  co2Fehler: string | null;
}

function gleich(a: Date | number | string | null, b: Date | number | string | null, feld: KopfFeld): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (feld === "co2AnteilVermieterProzent") return prozentZuHundertstel(a as string | null) === prozentZuHundertstel(b as string | null);
  return a === b;
}

export function planeUebernahme(
  abrechnungsArt: AbrechnungsArt,
  alt: AbrechnungsKopf,
  posten: VorhandenerPosten[],
  dokumentId: string,
  rolle: AbrechnungsRolle | null,
  v: AbrechnungsVorschlag,
): UebernahmePlan {
  const art = uebernahmeArt(rolle, v);
  const neu: AbrechnungsKopf = { ...alt };

  // Posten: eigene ersetzen (an der Stelle des ersten eigenen, sonst am Ende), andere bleiben stehen.
  const mitPosten = v.posten.length > 0;
  const eigene = posten.filter((p) => p.dokumentId === dokumentId);
  let reihenfolge: PostenPlatz[] = posten.map((p) => ({ id: p.id }));
  if (mitPosten) {
    const erste = posten.findIndex((p) => p.dokumentId === dokumentId);
    const rest = posten.filter((p) => p.dokumentId !== dokumentId);
    const stelle = erste < 0 ? rest.length : posten.slice(0, erste).filter((p) => p.dokumentId !== dokumentId).length;
    reihenfolge = [
      ...rest.slice(0, stelle).map((p) => ({ id: p.id })),
      ...v.posten.map((_, i) => ({ neu: i })),
      ...rest.slice(stelle).map((p) => ({ id: p.id })),
    ];
  }
  const nachher = reihenfolge.map((platz) => ("id" in platz ? posten.find((p) => p.id === platz.id)! : v.posten[platz.neu]));

  if (art === "HEIZKOSTEN") {
    if (v.messdienst) neu.messdienst = v.messdienst;
    if (v.co2KostenCent !== null) neu.co2KostenCent = v.co2KostenCent;
    if (v.co2AnteilVermieterProzent !== null) neu.co2AnteilVermieterProzent = v.co2AnteilVermieterProzent;
    if (v.co2AnteilVermieterCent !== null) neu.co2AnteilVermieterCent = v.co2AnteilVermieterCent;
    else if (v.co2KostenCent !== null || v.co2AnteilVermieterProzent !== null) {
      neu.co2AnteilVermieterCent = co2AnteilVorschlag(neu.co2KostenCent, neu.co2AnteilVermieterProzent) ?? neu.co2AnteilVermieterCent;
    }
  }

  if (art === "HAUSGELD") {
    const von = v.zeitraumVon ?? alt.zeitraumVon;
    const bis = v.zeitraumBis ?? alt.zeitraumBis;
    if (bis.getTime() >= von.getTime()) {
      neu.zeitraumVon = von;
      neu.zeitraumBis = bis;
    }
    // Vorauszahlungen der Hausgeldabrechnung sind die des Eigentümers, nicht die des Mieters.
    if (abrechnungsArt === "HAUSGELD" && v.vorauszahlungenCent !== null) neu.vorauszahlungenCent = v.vorauszahlungenCent;
    // Paket „steuer“: Erhaltungsrücklage nur an Hausgeld-Abrechnungen und nur, wenn ausgewiesen
    if (abrechnungsArt === "HAUSGELD" && v.ruecklageZufuehrungCent != null) neu.ruecklageZufuehrungCent = v.ruecklageZufuehrungCent;
    if (abrechnungsArt === "HAUSGELD" && v.ruecklageEntnahmeCent != null) neu.ruecklageEntnahmeCent = v.ruecklageEntnahmeCent;
    if (nachher.length === 0) {
      neu.gesamtCent = v.gesamtCent ?? neu.gesamtCent;
      neu.umlagefaehigCent = v.umlagefaehigCent ?? neu.umlagefaehigCent;
      neu.nichtUmlagefaehigCent = v.nichtUmlagefaehigCent ?? neu.nichtUmlagefaehigCent;
    }
  }

  // Summen aus allen Posten neu, wenn sich die Posten ändern.
  if (mitPosten) Object.assign(neu, summenAusPosten(nachher));

  // Ergebnis neu vorschlagen, wenn sich eine seiner Grundlagen geändert hat.
  const anteil = co2AnteilWirksam(neu);
  const grundlageGeaendert = (["gesamtCent", "umlagefaehigCent", "vorauszahlungenCent", "co2AnteilVermieterCent"] as const).some(
    (k) => neu[k] !== alt[k],
  );
  const berechnet = ergebnisVorschlag(abrechnungsArt, { ...neu, co2AnteilVermieterCent: anteil });
  if (grundlageGeaendert && berechnet !== null) neu.ergebnisCent = berechnet;
  else if (art === "HAUSGELD" && abrechnungsArt === "HAUSGELD" && berechnet === null && v.ergebnisCent !== null) {
    neu.ergebnisCent = v.ergebnisCent;
  }

  const kopf: Partial<AbrechnungsKopf> = {};
  const aenderungen: Feldaenderung[] = [];
  for (const feld of KOPF_FELDER) {
    if (!gleich(alt[feld], neu[feld], feld)) {
      (kopf as Record<string, unknown>)[feld] = neu[feld];
      aenderungen.push({ feld, vorher: alt[feld], nachher: neu[feld] });
    }
  }

  const entfernt = mitPosten ? eigene : [];
  const gleichePosten =
    entfernt.length === v.posten.length &&
    entfernt.every(
      (p, i) =>
        p.bezeichnung === v.posten[i].bezeichnung &&
        p.betragCent === v.posten[i].betragCent &&
        p.umlagefaehig === v.posten[i].umlagefaehig &&
        p.schluessel === v.posten[i].schluessel,
    );
  return {
    art,
    bereitsUebernommen: aenderungen.length === 0 && gleichePosten,
    kopf,
    aenderungen,
    entfernt,
    neu: v.posten,
    reihenfolge,
    rueckfrage: entfernt.length > 0,
    co2Fehler: pruefeCo2Anteil(abrechnungsArt, anteil, neu.co2KostenCent, neu.umlagefaehigCent),
  };
}
