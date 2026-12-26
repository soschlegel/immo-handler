// Exposé einer Einheit für die Neuvermietung (Paket „Exposé“): Ausstattungsmerkmale, Energieausweis-Angaben mit den
// Pflichtangaben für Immobilienanzeigen (§ 87 GEG), Reihenfolge der Fotos, Rundgang-Link, Eckdaten. Reine Funktionen,
// genutzt von Oberfläche, Diensten und PDF.

import { formatiereDatum } from "./datum";
import { formatiereEuro } from "./geld";
import type { EinheitArt } from "./nutzung";

// ---------------------------------------------------------------------------
// Ausstattung
// ---------------------------------------------------------------------------

/** Feste Ausstattungsmerkmale (Schlüssel → Text); ein Eintrag je Zeile. */
export const MERKMALE = {
  BALKON: "Balkon",
  TERRASSE: "Terrasse",
  GARTEN: "Garten",
  EINBAUKUECHE: "Einbauküche",
  KELLER: "Keller",
  ABSTELLRAUM: "Abstellraum",
  AUFZUG: "Aufzug",
  STELLPLATZ: "Stellplatz",
  GARAGE: "Garage",
  BARRIEREARM: "Barrierearm",
  GAESTE_WC: "Gäste-WC",
  BADEWANNE: "Badewanne",
  DUSCHE: "Dusche",
  FUSSBODENHEIZUNG: "Fußbodenheizung",
  MOEBLIERT: "Möbliert",
  STROMANSCHLUSS: "Stromanschluss (z. B. zum Laden)",
} as const;
export type Merkmal = keyof typeof MERKMALE;
export const MERKMAL_SCHLUESSEL = Object.keys(MERKMALE) as Merkmal[];

export function istMerkmal(w: unknown): w is Merkmal {
  return typeof w === "string" && w in MERKMALE;
}

/** Ausstattung als Texte: feste Merkmale in fester Reihenfolge, dann die freien Punkte. */
export function ausstattungsListe(merkmale: readonly string[], frei: readonly string[]): string[] {
  const fest = MERKMAL_SCHLUESSEL.filter((m) => merkmale.includes(m)).map((m) => MERKMALE[m]);
  return [...fest, ...frei.map((f) => f.trim()).filter(Boolean)];
}

/** Freie Merkmale aus einem mehrzeiligen Text (eine Zeile je Punkt, leere Zeilen und Dubletten fallen weg). */
export function freieMerkmaleAusText(text: string): string[] {
  const zeilen = text
    .split(/\r?\n/)
    .map((z) => z.replace(/^[-–•*]\s*/, "").trim())
    .filter(Boolean);
  return [...new Set(zeilen)];
}

// ---------------------------------------------------------------------------
// Energieausweis (§ 87 GEG)
// ---------------------------------------------------------------------------

export const ENERGIEAUSWEIS_ARTEN = ["BEDARF", "VERBRAUCH"] as const;
export type EnergieausweisArt = (typeof ENERGIEAUSWEIS_ARTEN)[number];
export const ENERGIEAUSWEIS_ART_TEXT: Record<EnergieausweisArt, string> = {
  BEDARF: "Energiebedarfsausweis",
  VERBRAUCH: "Energieverbrauchsausweis",
};

export const EFFIZIENZKLASSEN = ["A+", "A", "B", "C", "D", "E", "F", "G", "H"] as const;

/** Vorschläge für den wesentlichen Energieträger (frei änderbar, wie im Ausweis genannt). */
export const ENERGIETRAEGER_VORSCHLAEGE = ["Gas", "Öl", "Fernwärme", "Strom", "Holz", "Pellets", "Wärmepumpe", "Solar", "Flüssiggas"];

export interface EnergieausweisAngaben {
  liegtVor: boolean;
  art: string | null;
  /** kWh/(m²·a) als Text mit Punkt („112.5“) oder Zahl */
  kennwert: string | number | null;
  energietraeger: string | null;
  baujahr: number | null;
  effizienzklasse: string | null;
  gueltigBis: Date | null;
}

/** Wohngebäude (Wohnung, Haus) brauchen Baujahr und Effizienzklasse; Stellplätze brauchen kein Exposé mit Ausweis. */
export function brauchtEnergieausweis(art: EinheitArt | string): boolean {
  return art !== "STELLPLATZ";
}

/** Wo der Ausweis einer Einheit liegt: beim Haus an der Einheit (das Haus ist das Gebäude), sonst am Wohnobjekt. */
export function energieausweisOrt(art: EinheitArt | string): "wohnung" | "wohnobjekt" {
  return art === "HAUS" ? "wohnung" : "wohnobjekt";
}

/**
 * Fehlende Pflichtangaben für eine Anzeige nach § 87 Abs. 1 GEG (Art, Endenergiekennwert, wesentlicher
 * Energieträger, bei Wohngebäuden Baujahr und Effizienzklasse). Liegt kein Ausweis vor, fehlt nichts – das Exposé
 * sagt „liegt noch nicht vor“. Ohne Angaben überhaupt: ein Eintrag.
 */
export function fehlendePflichtangaben(a: EnergieausweisAngaben | null, stichtag?: Date): string[] {
  if (!a) return ["Es sind keine Angaben zum Energieausweis hinterlegt."];
  if (!a.liegtVor) return [];
  const fehlt: string[] = [];
  if (!a.art) fehlt.push("Art des Energieausweises (Bedarf oder Verbrauch)");
  if (a.kennwert === null || a.kennwert === "") fehlt.push("Endenergiebedarf bzw. -verbrauch in kWh/(m²·a)");
  if (!a.energietraeger) fehlt.push("wesentlicher Energieträger der Heizung");
  if (a.baujahr === null) fehlt.push("Baujahr laut Energieausweis");
  if (!a.effizienzklasse) fehlt.push("Energieeffizienzklasse");
  if (stichtag && a.gueltigBis && a.gueltigBis.getTime() < stichtag.getTime()) {
    fehlt.push(`gültiger Energieausweis (der hinterlegte galt bis ${formatiereDatum(a.gueltigBis)})`);
  }
  return fehlt;
}

/** Kennwert deutsch mit Einheit, z. B. „112,5 kWh/(m²·a)“. */
export function kennwertText(kennwert: string | number | null): string {
  if (kennwert === null || kennwert === "") return "";
  const n = Number(kennwert);
  if (!Number.isFinite(n)) return "";
  return `${n.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kWh/(m²·a)`;
}

/** Zeilen „Bezeichnung – Wert“ für Ansicht und PDF. Ohne Angaben: ein Satz. */
export function energieausweisZeilen(a: EnergieausweisAngaben | null): [string, string][] {
  if (!a) return [["Energieausweis", "keine Angaben"]];
  if (!a.liegtVor) return [["Energieausweis", "liegt noch nicht vor"]];
  const art = a.art && a.art in ENERGIEAUSWEIS_ART_TEXT ? ENERGIEAUSWEIS_ART_TEXT[a.art as EnergieausweisArt] : "";
  const kennwertBezeichnung = a.art === "VERBRAUCH" ? "Endenergieverbrauch" : a.art === "BEDARF" ? "Endenergiebedarf" : "Endenergiekennwert";
  return [
    ["Art des Energieausweises", art || "–"],
    [kennwertBezeichnung, kennwertText(a.kennwert) || "–"],
    ["Wesentlicher Energieträger", a.energietraeger || "–"],
    ["Baujahr laut Ausweis", a.baujahr === null ? "–" : String(a.baujahr)],
    ["Energieeffizienzklasse", a.effizienzklasse || "–"],
    ["Gültig bis", formatiereDatum(a.gueltigBis) || "–"],
  ];
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------

/** Höchstzahl der Fotos je Einheit (wie im Übergabeprotokoll). */
export const MAX_FOTOS = 40;

/**
 * Fotos in der gespeicherten Reihenfolge; Fotos, die dort fehlen (neu hochgeladen), folgen nach dem Hochladen.
 * Ids in der Reihenfolge, zu denen es kein Foto mehr gibt, fallen weg.
 */
export function ordneFotos<T extends { id: string; erstelltAm: Date }>(fotos: readonly T[], reihenfolge: readonly string[]): T[] {
  const nachId = new Map(fotos.map((f) => [f.id, f]));
  const gesehen = new Set<string>();
  const vorne: T[] = [];
  for (const id of reihenfolge) {
    const f = nachId.get(id);
    if (f && !gesehen.has(id)) {
      vorne.push(f);
      gesehen.add(id);
    }
  }
  const rest = fotos
    .filter((f) => !gesehen.has(f.id))
    .sort((a, b) => a.erstelltAm.getTime() - b.erstelltAm.getTime() || a.id.localeCompare(b.id));
  return [...vorne, ...rest];
}

/** Titelbild: das gewählte, wenn es das Foto noch gibt, sonst das erste. */
export function titelbildVon<T extends { id: string }>(geordnet: readonly T[], titelbildId: string | null): T | null {
  return geordnet.find((f) => f.id === titelbildId) ?? geordnet[0] ?? null;
}

/** Verschiebt ein Foto um eine Stelle (−1 nach vorn, +1 nach hinten); liefert die neue Reihenfolge der Ids. */
export function verschiebe(ids: readonly string[], id: string, richtung: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + richtung;
  if (i < 0 || j < 0 || j >= ids.length) return [...ids];
  const neu = [...ids];
  [neu[i], neu[j]] = [neu[j], neu[i]];
  return neu;
}

// ---------------------------------------------------------------------------
// Rundgang, Eckdaten
// ---------------------------------------------------------------------------

export const MELDUNG_RUNDGANG = "Bitte eine vollständige https-Adresse angeben, z. B. https://rundgang.example.com/abc.";

/** Prüft den Link auf einen externen 3D-Rundgang: nur https, mit Host, ohne Zugangsdaten, höchstens 500 Zeichen. */
export function pruefeRundgangUrl(text: string): { ok: true; url: string } | { ok: false; meldung: string } {
  const t = text.trim();
  if (t.length > 500) return { ok: false, meldung: "Höchstens 500 Zeichen." };
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return { ok: false, meldung: MELDUNG_RUNDGANG };
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".")) return { ok: false, meldung: MELDUNG_RUNDGANG };
  if (url.username || url.password) return { ok: false, meldung: "Die Adresse darf keine Zugangsdaten enthalten." };
  return { ok: true, url: url.toString() };
}

/** Flächen und Zimmer deutsch, z. B. „65,5 m²“ bzw. „2,5“. */
export function zahlText(wert: string | number | null | undefined, einheit = ""): string {
  if (wert === null || wert === undefined || wert === "") return "";
  const n = Number(wert);
  if (!Number.isFinite(n)) return "";
  return `${n.toLocaleString("de-DE", { maximumFractionDigits: 2 })}${einheit ? ` ${einheit}` : ""}`;
}

export interface EckdatenQuelle {
  art: EinheitArt | string;
  lage: string | null;
  wohnflaecheQm: string | number | null;
  zimmer: string | number | null;
  grundstuecksflaecheQm: string | number | null;
  baujahr: number | null;
  kaltmieteCent: number | null;
  nebenkostenCent: number | null;
  kautionCent: number | null;
  /** in `nebenkostenCent` enthalten; nur, wenn die Aufteilung bekannt ist */
  heizkostenCent: number | null;
  freiAb: Date | null;
}

/** Eckdaten-Tabelle des Exposés (nur vorhandene Werte; Warmmiete als Summe, wenn beide Beträge da sind). */
export function eckdaten(q: EckdatenQuelle): [string, string][] {
  const zeilen: [string, string | null][] = [
    ["Art", q.art === "HAUS" ? "Haus" : q.art === "STELLPLATZ" ? "Stellplatz / Garage" : "Wohnung"],
    ["Lage", q.lage],
    ["Wohnfläche", zahlText(q.wohnflaecheQm, "m²")],
    ["Zimmer", zahlText(q.zimmer)],
    ["Grundstücksfläche", zahlText(q.grundstuecksflaecheQm, "m²")],
    ["Baujahr", q.baujahr === null ? null : String(q.baujahr)],
    ["Kaltmiete", q.kaltmieteCent === null ? null : `${formatiereEuro(q.kaltmieteCent)} monatlich`],
    ["Nebenkosten (Vorauszahlung)", q.nebenkostenCent === null ? null : `${formatiereEuro(q.nebenkostenCent)} monatlich${q.heizkostenCent === null ? "" : `, davon Heizkosten ${formatiereEuro(q.heizkostenCent)}`}`],
    [
      "Gesamtmiete",
      q.kaltmieteCent !== null && q.nebenkostenCent !== null ? `${formatiereEuro(q.kaltmieteCent + q.nebenkostenCent)} monatlich` : null,
    ],
    ["Kaution", q.kautionCent === null ? null : formatiereEuro(q.kautionCent)],
    ["Frei ab", q.freiAb ? formatiereDatum(q.freiAb) : "nach Vereinbarung"],
  ];
  return zeilen.filter((z): z is [string, string] => !!z[1]);
}

/** Dateiname des Exposés, z. B. „Exposé Whg 3 2026-12-20.pdf“ (ohne Zeichen, die Dateisysteme stören). */
export function exposeDateiname(bezeichnung: string, datum: string): string {
  return `Exposé ${bezeichnung} ${datum}.pdf`.replace(/[\\/:*?<>|"]/g, "-").replace(/\s+/g, " ");
}

// ---------------------------------------------------------------------------
// Dateitypen der Kategorien
// ---------------------------------------------------------------------------

const BILDER = ["image/jpeg", "image/png", "image/webp"];

/**
 * Fotos sind Bilder (JPEG, PNG, WebP), ein Grundriss ist ein Bild oder ein PDF. Liefert die Meldung, wenn der Typ
 * nicht zur Kategorie passt, sonst null.
 */
export function kategorieTypFehler(kategorie: string, mimeTyp: string): string | null {
  if (kategorie === "FOTO" && !BILDER.includes(mimeTyp)) return "Ein Foto muss ein Bild sein (JPEG, PNG oder WebP).";
  if (kategorie === "GRUNDRISS" && !BILDER.includes(mimeTyp) && mimeTyp !== "application/pdf") {
    return "Ein Grundriss muss ein Bild (JPEG, PNG, WebP) oder ein PDF sein.";
  }
  return null;
}
