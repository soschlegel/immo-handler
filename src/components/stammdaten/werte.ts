// Vorbelegung der Formulare aus gespeicherten Daten (alles als Text, leer statt null).

import { kilometerText } from "@/lib/fahrten/anfahrt";
import { datumZuEingabe } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";

type Text = string | null;

/** Dezimalzahl (Prisma.Decimal oder Text) deutsch, z. B. „65,5“. */
export function dezimal(wert: { toString(): string } | null): string {
  return wert === null ? "" : wert.toString().replace(".", ",");
}

export function hausverwaltungWerte(hv: {
  name: string;
  ansprechpartner: Text;
  email: Text;
  telefon: Text;
  anschrift: Text;
  notiz: Text;
}): Record<string, string> {
  return {
    name: hv.name,
    ansprechpartner: hv.ansprechpartner ?? "",
    email: hv.email ?? "",
    telefon: hv.telefon ?? "",
    anschrift: hv.anschrift ?? "",
    notiz: hv.notiz ?? "",
  };
}

export function wohnobjektWerte(w: {
  name: string;
  strasse: string;
  plz: string;
  ort: string;
  baujahr: number | null;
  hausverwaltungId: Text;
  weg: boolean;
  notiz: Text;
  bundesland?: Text;
  angebotspreisCent?: number | null;
  anzeigeUrl?: Text;
  entfernungZehntelKm?: number | null;
  meldebehoerdeUrl?: Text;
}): Record<string, string> {
  return {
    meldebehoerdeUrl: w.meldebehoerdeUrl ?? "",
    entfernung: w.entfernungZehntelKm ? kilometerText(w.entfernungZehntelKm) : "",
    name: w.name,
    strasse: w.strasse,
    plz: w.plz,
    ort: w.ort,
    baujahr: w.baujahr === null ? "" : String(w.baujahr),
    hausverwaltungId: w.hausverwaltungId ?? "",
    weg: w.weg ? "ja" : "nein",
    notiz: w.notiz ?? "",
    bundesland: w.bundesland ?? "",
    angebotspreis: centZuEingabe(w.angebotspreisCent ?? null),
    anzeigeUrl: w.anzeigeUrl ?? "",
  };
}

interface WohnungDaten {
  art: string;
  bezeichnung: string;
  lage: Text;
  wegNummer: Text;
  miteigentumsanteil: Text;
  wohnflaecheQm: { toString(): string } | null;
  zimmer: { toString(): string } | null;
  grundstuecksflaecheQm: { toString(): string } | null;
  kaufdatum: Date | null;
  kaufpreisCent: number | null;
  notar: Text;
  grundbuch: Text;
  notiz: Text;
  anschriftStrasse: Text;
  anschriftZusatz: Text;
}

export function wohnungWerte(w: WohnungDaten): Record<string, string> {
  return {
    art: w.art,
    bezeichnung: w.bezeichnung,
    lage: w.lage ?? "",
    anschriftStrasse: w.anschriftStrasse ?? "",
    anschriftZusatz: w.anschriftZusatz ?? "",
    wegNummer: w.wegNummer ?? "",
    miteigentumsanteil: w.miteigentumsanteil ?? "",
    wohnflaecheQm: dezimal(w.wohnflaecheQm),
    zimmer: dezimal(w.zimmer),
    grundstuecksflaecheQm: dezimal(w.grundstuecksflaecheQm),
    notiz: w.notiz ?? "",
  };
}

export function selbstnutzungWerte(s: { beginn: Date; ende: Date | null; notiz: Text }): Record<string, string> {
  return { beginn: datumZuEingabe(s.beginn), ende: datumZuEingabe(s.ende), notiz: s.notiz ?? "" };
}

export function kaufWerte(w: WohnungDaten): Record<string, string> {
  return {
    kaufdatum: datumZuEingabe(w.kaufdatum),
    kaufpreis: centZuEingabe(w.kaufpreisCent),
    notar: w.notar ?? "",
    grundbuch: w.grundbuch ?? "",
  };
}

export function mietverhaeltnisWerte(mv: {
  beginn: Date;
  ende: Date | null;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
  kautionCent: number | null;
  notiz: Text;
  personen?: number | null;
  anschriftNachAuszugStrasse?: string | null;
  anschriftNachAuszugPlz?: string | null;
  anschriftNachAuszugOrt?: string | null;
}): Record<string, string> {
  return {
    beginn: datumZuEingabe(mv.beginn),
    ende: datumZuEingabe(mv.ende),
    kaltmiete: centZuEingabe(mv.kaltmieteCent),
    nebenkostenVorauszahlung: centZuEingabe(mv.nebenkostenVorauszahlungCent),
    kaution: centZuEingabe(mv.kautionCent),
    personen: mv.personen ? String(mv.personen) : "",
    anschriftNachAuszugStrasse: mv.anschriftNachAuszugStrasse ?? "",
    anschriftNachAuszugPlz: mv.anschriftNachAuszugPlz ?? "",
    anschriftNachAuszugOrt: mv.anschriftNachAuszugOrt ?? "",
    notiz: mv.notiz ?? "",
  };
}

export function mieterWerte(mieter: { id: string; name: string; email: Text; telefon: Text; anrede: Text; anredeNachname: Text; anredeFrei: Text; geburtsdatum: Date | null; bisherigeAnschrift: Text }[]) {
  return mieter.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email ?? "",
    telefon: m.telefon ?? "",
    anrede: m.anrede ?? "",
    anredeNachname: m.anredeNachname ?? "",
    anredeFrei: m.anredeFrei ?? "",
    geburtsdatum: datumZuEingabe(m.geburtsdatum),
    bisherigeAnschrift: m.bisherigeAnschrift ?? "",
  }));
}

/** Paket „kaution2“: einfache Werte für die Rückfrage beim Ändern der Mietzeit (`MietzeitFrage`). */
export function mietzeitFrageDaten(
  mv: { beginn: Date; ende: Date | null },
  abrechnungen: { jahr: number; status: string; zeitraumVon: Date; zeitraumBis: Date; versandMietzeitVon: Date | null; versandMietzeitBis: Date | null; vorauszahlungGrundlage: string | null }[],
) {
  return {
    beginn: datumZuEingabe(mv.beginn),
    ende: datumZuEingabe(mv.ende),
    abrechnungen: abrechnungen.map((a) => ({
      jahr: a.jahr,
      status: a.status,
      zeitraumVon: datumZuEingabe(a.zeitraumVon),
      zeitraumBis: datumZuEingabe(a.zeitraumBis),
      versandMietzeitVon: datumZuEingabe(a.versandMietzeitVon),
      versandMietzeitBis: datumZuEingabe(a.versandMietzeitBis),
      vorauszahlungGrundlage: a.vorauszahlungGrundlage,
    })),
  };
}
