// Bezeichnungen, Formularfelder und Vorbelegung der Abrechnungen (Namen wie in dokument-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { ergaenzeVorschlaege, kalenderjahr, type AbrechnungsArt } from "@/lib/abrechnung";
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

export interface AbrechnungFelderOptionen {
  /** Auswahl der Wohnung (nur auf /abrechnungen, sonst fest). */
  wohnungen?: AuswahlOption[];
  mietverhaeltnisse: AuswahlOption[];
  hausgeld: AuswahlOption[];
  /** Art fest vorgegeben (z. B. NEBENKOSTEN am Mietverhältnis). */
  artFest?: boolean;
}

export function abrechnungFelder(o: AbrechnungFelderOptionen): FeldDefinition[] {
  const felder: FeldDefinition[] = [];
  if (o.wohnungen) {
    felder.push({ name: "wohnungId", beschriftung: "Wohnung", typ: "auswahl", optionen: o.wohnungen, pflicht: true, breit: true });
  }
  if (!o.artFest) felder.push({ name: "art", beschriftung: "Art", typ: "auswahl", optionen: ART_OPTIONEN, pflicht: true });
  felder.push(
    { name: "jahr", beschriftung: "Jahr", typ: "zahl", pflicht: true, platzhalter: "z. B. 2025" },
    { name: "zeitraumVon", beschriftung: "Zeitraum von", typ: "datum", hinweis: "Leer: 1. Januar" },
    { name: "zeitraumBis", beschriftung: "Zeitraum bis", typ: "datum", hinweis: "Leer: 31. Dezember" },
    {
      name: "mietverhaeltnisId",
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
    { name: "gesamt", beschriftung: "Gesamtkosten (€)", typ: "euro", platzhalter: "aus Posten" },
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
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  );
  return felder;
}

export interface PostenWerte {
  bezeichnung: string;
  betrag: string;
  umlagefaehig: boolean;
  schluessel: string;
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
  notiz: string | null;
  posten: { bezeichnung: string; betragCent: number; umlagefaehig: boolean; schluessel: string | null }[];
};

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
    notiz: a.notiz ?? "",
  };
}

export function postenWerte(posten: GespeicherteAbrechnung["posten"]): PostenWerte[] {
  return posten.map((p) => ({
    bezeichnung: p.bezeichnung,
    betrag: (p.betragCent < 0 ? "-" : "") + centZuEingabe(Math.abs(p.betragCent)),
    umlagefaehig: p.umlagefaehig,
    schluessel: p.schluessel ?? "",
  }));
}
