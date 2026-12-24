// Bezeichnungen, Formularfelder und Vorbelegung der Abrechnungen (Namen wie in dokument-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { co2AnteilVorschlag, ergaenzeVorschlaege, kalenderjahr, type AbrechnungsArt } from "@/lib/abrechnung";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { centZuEingabe, formatiereEuro } from "@/lib/geld";

export const ART_BEZEICHNUNG: Record<string, string> = {
  HAUSGELD: "Hausgeld",
  NEBENKOSTEN: "Nebenkosten",
};

export const STATUS: Record<string, { text: string; ton: AbzeichenTon }> = {
  ENTWURF: { text: "Entwurf", ton: "neutral" },
  ERHALTEN: { text: "Erhalten", ton: "akzent" },
  VERSENDET: { text: "Versendet", ton: "warnung" },
  ERLEDIGT: { text: "Erledigt", ton: "erfolg" },
};

export const ART_OPTIONEN: AuswahlOption[] = Object.entries(ART_BEZEICHNUNG).map(([wert, text]) => ({ wert, text }));
export const STATUS_OPTIONEN: AuswahlOption[] = Object.entries(STATUS).map(([wert, s]) => ({ wert, text: s.text }));

export function abrechnungTitel(a: { art: string; jahr: number }): string {
  return `${a.art === "HAUSGELD" ? "Hausgeld" : "Nebenkosten"} ${a.jahr}`;
}

/** Ergebnis lesbar: „Nachzahlung 120,00 €“ bzw. „Guthaben 30,00 €“. */
export function ergebnisText(cent: number | null): string {
  if (cent === null) return "";
  if (cent === 0) return "ausgeglichen";
  return cent > 0 ? `Nachzahlung ${formatiereEuro(cent)}` : `Guthaben ${formatiereEuro(-cent)}`;
}

export function mvText(mv: { beginn: Date; ende?: Date | null; mieter: { name: string }[] }): string {
  const namen = mv.mieter.map((m) => m.name).join(", ") || "ohne Mieter";
  return `${namen} (ab ${formatiereDatum(mv.beginn)}${mv.ende ? ` bis ${formatiereDatum(mv.ende)}` : ""})`;
}

/** Auswahl „§ 35a“ an Posten (Paket „Häuser“). */
export const STEUERERMAESSIGUNG_OPTIONEN: AuswahlOption[] = [
  { wert: "HAUSHALTSNAHE_DIENSTLEISTUNG", text: "Haushaltsnahe Dienstleistung" },
  { wert: "HANDWERKERLEISTUNG", text: "Handwerkerleistung" },
];

export interface AbrechnungFelderOptionen {
  /** Auswahl der Wohnung (nur auf /abrechnungen, sonst fest). */
  wohnungen?: AuswahlOption[];
  mietverhaeltnisse: AuswahlOption[];
  hausgeld: AuswahlOption[];
  /** Art fest vorgegeben (z. B. NEBENKOSTEN am Mietverhältnis). */
  artFest?: boolean;
  /** Ohne WEG keine Hausgeld-Abrechnung zur Auswahl (Paket „Häuser“); Standard: mit WEG. */
  ohneHausgeld?: boolean;
  /** Paket „steuer“: Felder zur Erhaltungsrücklage (nur Hausgeld); Standard: wenn Hausgeld wählbar ist */
  mitRuecklage?: boolean;
}

export function abrechnungFelder(o: AbrechnungFelderOptionen): FeldDefinition[] {
  const felder: FeldDefinition[] = [];
  if (o.wohnungen) {
    felder.push({ name: "wohnungId", beschriftung: "Einheit", typ: "ort", auswahlTitel: "Einheit wählen", optionen: o.wohnungen, pflicht: true, breit: true });
  }
  if (!o.artFest) {
    const optionen = o.ohneHausgeld ? ART_OPTIONEN.filter((a) => a.wert !== "HAUSGELD") : ART_OPTIONEN;
    felder.push({ name: "art", beschriftung: "Art", typ: "auswahl", optionen, pflicht: true });
  }
  felder.push(
    { name: "jahr", beschriftung: "Jahr", typ: "zahl", pflicht: true, platzhalter: "z. B. 2025" },
    { name: "zeitraumVon", beschriftung: "Zeitraum von", typ: "datum", hinweis: "Leer: 1. Januar" },
    { name: "zeitraumBis", beschriftung: "Zeitraum bis", typ: "datum", hinweis: "Leer: 31. Dezember" },
    {
      name: "mietverhaeltnisId",
      abschnitt: "Mietverhältnis und Grundlage",
      beschriftung: "Mietverhältnis",
      typ: "auswahl",
      optionen: o.mietverhaeltnisse,
      leer: "– nur bei Nebenkosten –",
      hinweis: "Pflicht bei Nebenkostenabrechnungen",
      breit: true,
    },
    {
      name: "grundlageId",
      beschriftung: "Grundlage (Hausgeld-Abrechnung)",
      typ: "auswahl",
      optionen: o.hausgeld,
      leer: "Keine",
      hinweis: "Nur bei Nebenkosten",
      breit: true,
    },
    { name: "gesamt", beschriftung: "Gesamtkosten (€)", abschnitt: "Beträge", typ: "euro", platzhalter: "aus Posten" },
    { name: "umlagefaehig", beschriftung: "davon umlagefähig (€)", typ: "euro", platzhalter: "aus Posten" },
    { name: "nichtUmlagefaehig", beschriftung: "davon nicht umlagefähig (€)", typ: "euro", platzhalter: "aus Posten" },
    { name: "vorauszahlungen", beschriftung: "Vorauszahlungen (€)", typ: "euro", platzhalter: "bei Nebenkosten aus Miete" },
    {
      name: "ergebnis",
      beschriftung: "Ergebnis (€)",
      typ: "euro",
      platzhalter: "berechnet",
      hinweis: "Positiv = Nachzahlung, negativ = Guthaben. Leere Beträge werden vorgeschlagen.",
      breit: true,
    },
  );
  if (o.mitRuecklage ?? (!o.artFest && !o.ohneHausgeld)) {
    // Paket „steuer“: Anteil der Einheit laut Hausgeld-Abrechnung (BFH, Urteil vom 14.01.2025, IX R 19/24)
    felder.push(
      {
        name: "ruecklageZufuehrung",
        abschnitt: "Erhaltungsrücklage",
        beschriftung: "Zuführung zur Erhaltungsrücklage (€)",
        typ: "euro",
        hinweis: "Nur Hausgeld: Anteil der Einheit. Der Steuer-Report zieht ihn vom Hausgeld ab.",
      },
      {
        name: "ruecklageEntnahme",
        beschriftung: "Aus der Rücklage bezahlte Erhaltung (€)",
        typ: "euro",
        hinweis: "Nur Hausgeld: Anteil der Einheit an Maßnahmen, die die Gemeinschaft aus der Rücklage bezahlt hat.",
      },
      { name: "ruecklageStand", beschriftung: "Stand der Rücklage am Jahresende (€)", typ: "euro", hinweis: "Nur Anzeige" },
    );
  }
  felder.push({ name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, abschnitt: "Weiteres" });
  felder[0] = { ...felder[0], abschnitt: "Art und Zeitraum" };
  return felder;
}

export interface PostenWerte {
  /** Id eines gespeicherten Postens (leer bei neuen); hält Id und Herkunft beim Ändern. */
  id?: string;
  /** Titel des Dokuments, aus dem der Posten stammt (nur Anzeige). */
  herkunft?: string;
  bezeichnung: string;
  betrag: string;
  umlagefaehig: boolean;
  schluessel: string;
  /** § 35a EStG: "", HAUSHALTSNAHE_DIENSTLEISTUNG oder HANDWERKERLEISTUNG (Paket „Häuser“) */
  steuerermaessigung: string;
  /** Lohnanteil in Euro (Text), nur mit Kennzeichen */
  lohnanteil: string;
}

/** CO2-Angaben im Formular (Namen wie in dokument-schemata.ts). */
export interface Co2Werte {
  messdienst: string;
  co2Kosten: string;
  co2AnteilProzent: string;
  co2Anteil: string;
}

/** CO2-Werte einer Hausgeld-Abrechnung als Vorschlag für eine darauf aufbauende Nebenkostenabrechnung. */
export interface Co2Vorlage extends Co2Werte {
  id: string;
  titel: string;
}

type GespeicherteAbrechnung = {
  art: AbrechnungsArt;
  jahr: number;
  zeitraumVon: Date;
  zeitraumBis: Date;
  mietverhaeltnisId: string | null;
  grundlageId: string | null;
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
  ruecklageZufuehrungCent?: number | null;
  ruecklageEntnahmeCent?: number | null;
  ruecklageStandCent?: number | null;
  posten: {
    id: string;
    bezeichnung: string;
    betragCent: number;
    umlagefaehig: boolean;
    schluessel: string | null;
    steuerermaessigung?: string | null;
    lohnanteilCent?: number | null;
    dokument?: { titel: string } | null;
  }[];
};

/** Prozent für die Eingabe: „40.5“ → „40,5“. */
export function prozentZuEingabe(p: { toString(): string } | null): string {
  if (p === null) return "";
  return String(Number(p.toString())).replace(".", ",");
}

/** CO2-Werte zum Vorbelegen; der Anteil bleibt leer, wenn er genau dem Vorschlag aus Kosten × Prozent entspricht. */
export function co2Werte(a: Pick<GespeicherteAbrechnung, "messdienst" | "co2KostenCent" | "co2AnteilVermieterProzent" | "co2AnteilVermieterCent">): Co2Werte {
  const prozent = a.co2AnteilVermieterProzent?.toString() ?? null;
  const vorschlag = co2AnteilVorschlag(a.co2KostenCent, prozent);
  return {
    messdienst: a.messdienst ?? "",
    co2Kosten: centZuEingabe(a.co2KostenCent),
    co2AnteilProzent: prozentZuEingabe(a.co2AnteilVermieterProzent),
    co2Anteil: a.co2AnteilVermieterCent !== null && a.co2AnteilVermieterCent === vorschlag ? "" : centZuEingabe(a.co2AnteilVermieterCent),
  };
}

/** Hausgeld-Abrechnungen mit CO2-Angaben als Vorlagen für das Formular (nur Werte, keine Decimal-Objekte). */
export function co2Vorlagen(
  hausgeld: {
    id: string;
    jahr: number;
    messdienst: string | null;
    co2KostenCent: number | null;
    co2AnteilVermieterProzent: { toString(): string } | null;
    co2AnteilVermieterCent: number | null;
  }[],
): Co2Vorlage[] {
  return hausgeld
    .filter((h) => h.co2KostenCent !== null || h.co2AnteilVermieterProzent !== null || h.co2AnteilVermieterCent !== null)
    .map((h) => ({ id: h.id, titel: `Hausgeld ${h.jahr}`, ...co2Werte(h) }));
}

/**
 * Vorbelegung zum Bearbeiten. Beträge, die genau dem Vorschlag aus den Posten entsprechen, bleiben leer,
 * damit sie bei geänderten Posten weiter automatisch folgen.
 */
export function abrechnungWerte(a: GespeicherteAbrechnung, vorauszahlungenVorschlag: number | null): Record<string, string> {
  const ohnePosten = ergaenzeVorschlaege(
    a.art,
    { gesamtCent: null, umlagefaehigCent: null, nichtUmlagefaehigCent: null, vorauszahlungenCent: null, ergebnisCent: null },
    a.posten,
    vorauszahlungenVorschlag,
  );
  const vorschlag = ergaenzeVorschlaege(
    a.art,
    { ...ohnePosten, gesamtCent: a.gesamtCent, umlagefaehigCent: a.umlagefaehigCent, vorauszahlungenCent: a.vorauszahlungenCent, ergebnisCent: null },
    [],
    null,
    a.co2AnteilVermieterCent,
  );
  const wert = (gespeichert: number | null, vorgeschlagen: number | null) =>
    gespeichert !== null && gespeichert === vorgeschlagen ? "" : centZuEingabe(gespeichert);
  const jahr = kalenderjahr(a.jahr);
  return {
    art: a.art,
    jahr: String(a.jahr),
    zeitraumVon: a.zeitraumVon.getTime() === jahr.von.getTime() ? "" : datumZuEingabe(a.zeitraumVon),
    zeitraumBis: a.zeitraumBis.getTime() === jahr.bis.getTime() ? "" : datumZuEingabe(a.zeitraumBis),
    mietverhaeltnisId: a.mietverhaeltnisId ?? "",
    grundlageId: a.grundlageId ?? "",
    gesamt: wert(a.gesamtCent, ohnePosten.gesamtCent),
    umlagefaehig: wert(a.umlagefaehigCent, ohnePosten.umlagefaehigCent),
    nichtUmlagefaehig: wert(a.nichtUmlagefaehigCent, ohnePosten.nichtUmlagefaehigCent),
    vorauszahlungen: wert(a.vorauszahlungenCent, ohnePosten.vorauszahlungenCent),
    ergebnis: wert(a.ergebnisCent, vorschlag.ergebnisCent),
    ruecklageZufuehrung: centZuEingabe(a.ruecklageZufuehrungCent ?? null),
    ruecklageEntnahme: centZuEingabe(a.ruecklageEntnahmeCent ?? null),
    ruecklageStand: centZuEingabe(a.ruecklageStandCent ?? null),
    notiz: a.notiz ?? "",
  };
}

export function postenWerte(posten: GespeicherteAbrechnung["posten"]): PostenWerte[] {
  return posten.map((p) => ({
    id: p.id,
    herkunft: p.dokument?.titel,
    bezeichnung: p.bezeichnung,
    betrag: (p.betragCent < 0 ? "-" : "") + centZuEingabe(Math.abs(p.betragCent)),
    umlagefaehig: p.umlagefaehig,
    schluessel: p.schluessel ?? "",
    steuerermaessigung: p.steuerermaessigung ?? "",
    lohnanteil: p.lohnanteilCent === null || p.lohnanteilCent === undefined ? "" : centZuEingabe(p.lohnanteilCent),
  }));
}
