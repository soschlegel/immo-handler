// Prüfen und Übernehmen eines Exposé-Vorschlags (Paket „kauf2“): Zeilen für den Prüf-Dialog (Vorschlag mit Fundstelle
// neben dem heutigen Wert) und der Plan, was „Übernehmen“ mit den angekreuzten Zeilen schreibt. Reine Funktionen; der
// Dienst (`src/server/dienste/expose-uebernahme.ts`) rechnet und speichert mit genau diesen Funktionen.
//
// Regeln:
// - Eine Zeile je Angabe mit Wert; Ziel Objekt, erste Einheit, Hauptszenario, Energieausweis, Kontakt oder Notiz.
// - Vorangekreuzt, wo heute nichts steht (Platzhalter eines aus dem Exposé angelegten Kandidaten zählen als leer);
//   weicht der Vorschlag von einem vorhandenen Wert ab, bewusst nicht. Gleiche Werte: Zeile ohne Haken („gleich“).
// - Kaufpreis → Angebotspreis des Objekts und Kaufpreis des Szenarios. Hausgeld → laufende Kosten bei Eigennutzung
//   und, wenn das Exposé keinen nicht umlagefähigen Anteil nennt, auch nicht umlagefähige Kosten bei Vermietung
//   (wie beim Anlegen eines Kandidaten). Kaltmiete → geplante Miete; „vermietet“ → vermietet gekauft mit der Miete
//   als aktueller Miete (Kappungsgrenze).
// - Energieausweis nur, wenn noch keiner besteht (sonst keine Zeile, Hinweis). Anbieter als Kontakt am Objekt nur,
//   wenn es keinen mit gleichem Namen bzw. gleicher E-Mail gibt.
// - Angaben ohne eigenes Feld (Rücklage, Stellplatz, frei ab, Zustand, Baujahr der Heizung) als ein Absatz an die
//   Notiz des Objekts (höchstens 4000 Zeichen gesamt).

import { ENERGIEAUSWEIS_ART_TEXT } from "@/lib/expose";
import { EINHEIT_ART_TEXT } from "@/lib/nutzung";
import type { ExposeDaten, ExposeFeld } from "./expose-daten";
import { formatiereProzent } from "./format";
import { bundeslandZu } from "./grunderwerbsteuer";
import { euro } from "./rechnen";

/** Platzhalter eines aus einem Exposé angelegten Kandidaten (gelten als leer). */
export const VORLAEUFIG = { name: "Neuer Kandidat aus Exposé", strasse: "–", plz: "00000", ort: "–" } as const;

export interface StandObjekt {
  name: string;
  strasse: string;
  plz: string;
  ort: string;
  bundesland: string | null;
  baujahr: number | null;
  angebotspreisCent: number | null;
  notiz: string | null;
}

export interface StandEinheit {
  art: string;
  wohnflaecheQm: number | null;
  grundstuecksflaecheQm: number | null;
  zimmer: number | null;
  lage: string | null;
}

export interface StandSzenario {
  kaufpreisCent: number;
  maklerBp: number;
  kaltmieteMonatCent: number;
  nichtUmlagefaehigMonatCent: number;
  kostenMonatCent: number;
  vermietetBeiKauf: boolean;
}

export interface StandUebernahme {
  objekt: StandObjekt;
  einheit: StandEinheit | null;
  energieausweisVorhanden: boolean;
  /** null: es gibt kein Hauptszenario (wird angelegt) */
  szenario: StandSzenario | null;
  /** Namen und E-Mails der Kontakte am Objekt (klein geschrieben) */
  kontakte: string[];
}

export type Ziel = "objekt" | "einheit" | "szenario" | "energieausweis" | "kontakt" | "notiz";

export interface Zeile {
  schluessel: string;
  bezeichnung: string;
  ziel: Ziel;
  vorschlag: string;
  heute: string | null;
  fundstelle: string | null;
  /** vorangekreuzt */
  vorgabe: boolean;
  /** Vorschlag gleich dem heutigen Wert */
  gleich: boolean;
}

export const ZIEL_TEXT: Record<Ziel, string> = {
  objekt: "Objekt",
  einheit: "Einheit",
  szenario: "Hauptszenario",
  energieausweis: "Energieausweis",
  kontakt: "Kontakt",
  notiz: "Notiz",
};

function qm(x: number | null | undefined): string | null {
  return x === null || x === undefined ? null : `${String(x).replace(".", ",")} m²`;
}

function leer(text: string | null | undefined, platzhalter?: string): string | null {
  if (text === null || text === undefined || !text.trim() || text === platzhalter) return null;
  return text;
}

/** Angaben, die nur als Notiz übernommen werden. */
export function notizAbsatz(d: ExposeDaten, heute: string): string | null {
  const teile = [
    d.ruecklageCent != null ? `Instandhaltungsrücklage: ${euro(d.ruecklageCent)}` : null,
    d.stellplatzPreisCent != null ? `Stellplatz/Garage: ${euro(d.stellplatzPreisCent)}` : null,
    d.freiAb ? `frei ab: ${d.freiAb}` : null,
    d.heizungBaujahr != null ? `Baujahr der Heizung: ${d.heizungBaujahr}` : null,
    d.zustand && d.zustand.length > 0 ? `Zustand/Modernisierungen: ${d.zustand.join("; ")}` : null,
  ].filter((t): t is string => t !== null);
  return teile.length === 0 ? null : `Aus dem Exposé (${heute}): ${teile.join(" · ")}`;
}

function energieText(d: ExposeDaten): string | null {
  const teile = [
    d.energieausweisArt ? `${ENERGIEAUSWEIS_ART_TEXT[d.energieausweisArt]}sausweis` : null,
    d.energieKennwert != null ? `${String(d.energieKennwert).replace(".", ",")} kWh/(m²·a)` : null,
    d.energieEffizienzklasse ? `Klasse ${d.energieEffizienzklasse}` : null,
    d.energietraeger ?? null,
  ].filter(Boolean);
  return teile.length ? teile.join(", ") : null;
}

function anbieterText(d: ExposeDaten): string | null {
  const teile = [d.anbieterName, d.anbieterFirma, d.anbieterTelefon, d.anbieterEmail].filter(Boolean);
  return teile.length ? teile.join(", ") : null;
}

/** Zeilen für den Prüf-Dialog (Reihenfolge wie im Dialog). */
export function pruefZeilen(d: ExposeDaten, stand: StandUebernahme, heute: string): Zeile[] {
  const zeilen: Zeile[] = [];
  const f: Partial<Record<ExposeFeld, string>> = d.fundstellen ?? {};
  const add = (schluessel: string, bezeichnung: string, ziel: Ziel, vorschlag: string | null, heuteWert: string | null, fund: ExposeFeld[]) => {
    if (vorschlag === null) return;
    const gleich = heuteWert !== null && heuteWert === vorschlag;
    const fundstelle = fund.map((x) => f[x]).find((x) => !!x) ?? null;
    zeilen.push({ schluessel, bezeichnung, ziel, vorschlag, heute: heuteWert, fundstelle, gleich, vorgabe: heuteWert === null });
  };
  const o = stand.objekt;
  add("bezeichnung", "Bezeichnung", "objekt", d.bezeichnung ?? null, leer(o.name, VORLAEUFIG.name), ["bezeichnung"]);
  add("strasse", "Straße", "objekt", d.strasse ?? null, leer(o.strasse, VORLAEUFIG.strasse), ["strasse"]);
  add("plz", "PLZ", "objekt", d.plz ?? null, leer(o.plz, VORLAEUFIG.plz), ["plz"]);
  add("ort", "Ort", "objekt", d.ort ?? null, leer(o.ort, VORLAEUFIG.ort), ["ort"]);
  add("bundesland", "Bundesland", "objekt", d.bundesland ? (bundeslandZu(d.bundesland)?.name ?? d.bundesland) : null, o.bundesland ? (bundeslandZu(o.bundesland)?.name ?? o.bundesland) : null, ["bundesland"]);
  add("baujahr", "Baujahr", "objekt", d.baujahr != null ? String(d.baujahr) : null, o.baujahr != null ? String(o.baujahr) : null, ["baujahr"]);
  add("kaufpreis", "Kaufpreis (Angebot und Szenario)", "objekt", d.kaufpreisCent != null ? euro(d.kaufpreisCent) : null, o.angebotspreisCent != null ? euro(o.angebotspreisCent) : null, ["kaufpreisCent"]);

  const e = stand.einheit;
  if (e) {
    add("art", "Art", "einheit", d.art ? EINHEIT_ART_TEXT[d.art] : null, e.art in EINHEIT_ART_TEXT ? EINHEIT_ART_TEXT[e.art as keyof typeof EINHEIT_ART_TEXT] : null, ["art"]);
    add("wohnflaeche", "Wohnfläche", "einheit", qm(d.wohnflaecheQm), qm(e.wohnflaecheQm), ["wohnflaecheQm"]);
    add("grundstuecksflaeche", "Grundstücksfläche", "einheit", qm(d.grundstuecksflaecheQm), qm(e.grundstuecksflaecheQm), ["grundstuecksflaecheQm"]);
    add("zimmer", "Zimmer", "einheit", d.zimmer != null ? String(d.zimmer).replace(".", ",") : null, e.zimmer != null ? String(e.zimmer).replace(".", ",") : null, ["zimmer"]);
    add("lage", "Etage/Lage", "einheit", d.lage ?? null, leer(e.lage), ["lage"]);
  }

  const s = stand.szenario;
  const sz = (x: number | undefined, leerWenn0 = true) => (s === null || x === undefined || (leerWenn0 && x === 0) ? null : euro(x));
  add("provision", "Käuferprovision", "szenario", d.provisionBp != null ? formatiereProzent(d.provisionBp) : null, s && s.maklerBp > 0 ? formatiereProzent(s.maklerBp) : null, ["provisionBp"]);
  add("hausgeld", "Hausgeld im Monat", "szenario", d.hausgeldMonatCent != null ? euro(d.hausgeldMonatCent) : null, sz(s?.kostenMonatCent), ["hausgeldMonatCent"]);
  add("nichtUmlagefaehig", "davon nicht umlagefähig", "szenario", d.hausgeldNichtUmlagefaehigMonatCent != null ? euro(d.hausgeldNichtUmlagefaehigMonatCent) : null, sz(s?.nichtUmlagefaehigMonatCent), ["hausgeldNichtUmlagefaehigMonatCent"]);
  add("kaltmiete", "Kaltmiete im Monat", "szenario", d.kaltmieteMonatCent != null ? euro(d.kaltmieteMonatCent) : null, sz(s?.kaltmieteMonatCent), ["kaltmieteMonatCent"]);
  add("vermietet", "Beim Kauf vermietet", "szenario", d.vermietet != null ? (d.vermietet ? "ja" : "nein") : null, s && s.vermietetBeiKauf ? "ja" : null, ["vermietet"]);

  if (!stand.energieausweisVorhanden) {
    add("energie", "Energieausweis", "energieausweis", energieText(d), null, ["energieausweisArt", "energieKennwert", "energieEffizienzklasse", "energietraeger"]);
  }
  const anbieter = anbieterText(d);
  const bekannt = [d.anbieterName, d.anbieterEmail].some((x) => x && stand.kontakte.includes(x.toLowerCase()));
  if (anbieter && !bekannt) add("anbieter", "Anbieter als Kontakt am Objekt", "kontakt", anbieter, null, ["anbieterName", "anbieterFirma", "anbieterTelefon", "anbieterEmail"]);
  add("notiz", "Weitere Angaben an die Notiz", "notiz", notizAbsatz(d, heute), null, ["ruecklageCent", "stellplatzPreisCent", "freiAb", "zustand", "heizungBaujahr"]);
  return zeilen;
}

/** Was „Übernehmen“ schreibt (nur angekreuzte Zeilen mit Vorschlag). */
export interface UebernahmePlan {
  objekt: { name?: string; strasse?: string; plz?: string; ort?: string; bundesland?: string; baujahr?: number; angebotspreisCent?: number; notiz?: string };
  einheit: { art?: "WOHNUNG" | "HAUS" | "STELLPLATZ"; wohnflaecheQm?: number; grundstuecksflaecheQm?: number; zimmer?: number; lage?: string };
  energieausweis: { art: "BEDARF" | "VERBRAUCH" | null; kennwert: number | null; effizienzklasse: string | null; energietraeger: string | null; baujahr: number | null } | null;
  kontakt: { name: string | null; firma: string | null; telefon: string | null; email: string | null } | null;
  /** Teil-Eingaben des Hauptszenarios (je Block zusammenführen) */
  szenario: {
    kauf?: { kaufpreisCent?: number; maklerBp?: number };
    vermietung?: { kaltmieteMonatCent?: number; nichtUmlagefaehigMonatCent?: number };
    eigennutzung?: { kostenMonatCent?: number };
    miete?: { vermietetBeiKauf?: boolean; aktuelleKaltmieteMonatCent?: number | null };
  } | null;
  /** Schlüssel der tatsächlich übernommenen Zeilen */
  felder: string[];
}

export function planeUebernahme(d: ExposeDaten, stand: StandUebernahme, gewaehlt: readonly string[], heute: string): UebernahmePlan {
  const moeglich = new Set(pruefZeilen(d, stand, heute).map((z) => z.schluessel));
  const an = (k: string) => gewaehlt.includes(k) && moeglich.has(k);
  const plan: UebernahmePlan = { objekt: {}, einheit: {}, energieausweis: null, kontakt: null, szenario: null, felder: [] };
  const sz: NonNullable<UebernahmePlan["szenario"]> = {};
  const merke = (k: string) => plan.felder.push(k);

  if (an("bezeichnung") && d.bezeichnung) {

    plan.objekt.name = d.bezeichnung.slice(0, 200);

    merke("bezeichnung");

  }
  if (an("strasse") && d.strasse) {
    plan.objekt.strasse = d.strasse;
    merke("strasse");
  }
  if (an("plz") && d.plz) {
    plan.objekt.plz = d.plz;
    merke("plz");
  }
  if (an("ort") && d.ort) {
    plan.objekt.ort = d.ort;
    merke("ort");
  }
  if (an("bundesland") && d.bundesland) {
    plan.objekt.bundesland = d.bundesland;
    merke("bundesland");
  }
  if (an("baujahr") && d.baujahr != null) {
    plan.objekt.baujahr = d.baujahr;
    merke("baujahr");
  }
  if (an("kaufpreis") && d.kaufpreisCent != null) {
    plan.objekt.angebotspreisCent = d.kaufpreisCent;
    sz.kauf = { ...sz.kauf, kaufpreisCent: d.kaufpreisCent };
    merke("kaufpreis");
  }
  if (an("art") && d.art) {
    plan.einheit.art = d.art;
    merke("art");
  }
  if (an("wohnflaeche") && d.wohnflaecheQm != null) {
    plan.einheit.wohnflaecheQm = d.wohnflaecheQm;
    merke("wohnflaeche");
  }
  if (an("grundstuecksflaeche") && d.grundstuecksflaecheQm != null) {
    plan.einheit.grundstuecksflaecheQm = d.grundstuecksflaecheQm;
    merke("grundstuecksflaeche");
  }
  if (an("zimmer") && d.zimmer != null) {
    plan.einheit.zimmer = d.zimmer;
    merke("zimmer");
  }
  if (an("lage") && d.lage) {
    plan.einheit.lage = d.lage;
    merke("lage");
  }
  if (an("provision") && d.provisionBp != null) {
    sz.kauf = { ...sz.kauf, maklerBp: d.provisionBp };
    merke("provision");
  }
  if (an("hausgeld") && d.hausgeldMonatCent != null) {
    sz.eigennutzung = { kostenMonatCent: d.hausgeldMonatCent };
    if (d.hausgeldNichtUmlagefaehigMonatCent == null) sz.vermietung = { ...sz.vermietung, nichtUmlagefaehigMonatCent: d.hausgeldMonatCent };
    merke("hausgeld");
  }
  if (an("nichtUmlagefaehig") && d.hausgeldNichtUmlagefaehigMonatCent != null) {
    sz.vermietung = { ...sz.vermietung, nichtUmlagefaehigMonatCent: d.hausgeldNichtUmlagefaehigMonatCent };
    merke("nichtUmlagefaehig");
  }
  if (an("kaltmiete") && d.kaltmieteMonatCent != null) {
    sz.vermietung = { ...sz.vermietung, kaltmieteMonatCent: d.kaltmieteMonatCent };
    merke("kaltmiete");
  }
  if (an("vermietet") && d.vermietet != null) {
    sz.miete = { vermietetBeiKauf: d.vermietet, aktuelleKaltmieteMonatCent: d.vermietet ? (d.kaltmieteMonatCent ?? null) : null };
    merke("vermietet");
  }
  if (an("energie")) {
    plan.energieausweis = {
      art: d.energieausweisArt ?? null,
      kennwert: d.energieKennwert ?? null,
      effizienzklasse: d.energieEffizienzklasse ?? null,
      energietraeger: d.energietraeger ?? null,
      baujahr: d.baujahr ?? null,
    };
    merke("energie");
  }
  if (an("anbieter")) {
    plan.kontakt = { name: d.anbieterName ?? null, firma: d.anbieterFirma ?? null, telefon: d.anbieterTelefon ?? null, email: d.anbieterEmail ?? null };
    merke("anbieter");
  }
  const absatz = notizAbsatz(d, heute);
  if (an("notiz") && absatz) {
    plan.objekt.notiz = [stand.objekt.notiz, absatz].filter(Boolean).join("\n\n").slice(0, 4000);
    merke("notiz");
  }
  if (Object.keys(sz).length > 0) plan.szenario = sz;
  return plan;
}
