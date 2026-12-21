// Auswahl der Jahresmappe aus Abfrageparametern (Seite /belege, Export-Route, REST, MCP) und zurück. Reine Funktionen.
// Parameter: jahr (JJJJ), sicht (steuerlich|angefallen; Vorgabe steuerlich), wohnobjekt oder wohnung (Id; keiner =
// gesamt), steuer (alle|steuerrelevant|35a), art (buchung|rechnung|abrechnung|korrespondenz|sonstiges; leer = alle),
// eigentuemer (Id; leer = alle; Paket „eigentuemer“).

import { SICHTEN, type Sicht } from "./jahr";
import { BELEG_ARTEN, STEUER_FILTER, type BelegArt, type MappenBereich, type SteuerFilter } from "./typen";

export interface GeleseneWahl {
  /** null = nicht angegeben (die Seite nimmt dann das neueste Jahr) */
  jahr: number | null;
  sicht: Sicht;
  bereich: MappenBereich;
  steuer: SteuerFilter;
  art: BelegArt | null;
  /** Paket „eigentuemer“: Id oder null (alle) */
  eigentuemer: string | null;
}

export type WahlFehler = Partial<Record<"jahr" | "sicht" | "bereich" | "steuer" | "art" | "eigentuemer", string>>;

/** Vorgabe der Sicht überall (Seite, Export, REST, MCP): die Mappe für Steuererklärung und Steuerberater. */
export const VORGABE_SICHT: Sicht = "steuerlich";

export const MELDUNG_JAHR = "Bitte ein Jahr wie 2025 angeben.";
export const MELDUNG_BEREICH = "Höchstens ein Bereich: wohnobjekt oder wohnung (Id).";
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Liest die Auswahl; ungültige Angaben stehen in `fehler` (die Werte fallen dann auf die Vorgabe zurück). */
export function leseMappenWahl(roh: Record<string, unknown>): { wahl: GeleseneWahl; fehler: WahlFehler } {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : typeof roh[k] === "number" ? String(roh[k]) : "");
  const fehler: WahlFehler = {};
  const wahl: GeleseneWahl = { jahr: null, sicht: VORGABE_SICHT, bereich: { art: "gesamt" }, steuer: "alle", art: null, eigentuemer: null };

  const jahr = text("jahr");
  if (jahr) {
    if (/^\d{4}$/.test(jahr) && Number(jahr) >= 1900 && Number(jahr) <= 2200) wahl.jahr = Number(jahr);
    else fehler.jahr = MELDUNG_JAHR;
  }
  const sicht = text("sicht");
  if (sicht) {
    if ((SICHTEN as readonly string[]).includes(sicht)) wahl.sicht = sicht as Sicht;
    else fehler.sicht = "Sicht: steuerlich oder angefallen.";
  }
  // Formular der Seite: eine Auswahl `bereich` mit „gesamt“, „wohnobjekt:Id“ oder „wohnung:Id“
  const bereich = /^(wohnobjekt|wohnung):(.+)$/.exec(text("bereich"));
  const objekt = text("wohnobjekt") || (bereich?.[1] === "wohnobjekt" ? bereich[2] : "");
  const wohnung = text("wohnung") || (bereich?.[1] === "wohnung" ? bereich[2] : "");
  if (objekt && wohnung) fehler.bereich = MELDUNG_BEREICH;
  else if (objekt) {
    if (ID.test(objekt)) wahl.bereich = { art: "wohnobjekt", id: objekt };
    else fehler.bereich = MELDUNG_BEREICH;
  } else if (wohnung) {
    if (ID.test(wohnung)) wahl.bereich = { art: "wohnung", id: wohnung };
    else fehler.bereich = MELDUNG_BEREICH;
  }
  const steuer = text("steuer");
  if (steuer) {
    if ((STEUER_FILTER as readonly string[]).includes(steuer)) wahl.steuer = steuer as SteuerFilter;
    else fehler.steuer = "Filter steuer: alle, steuerrelevant oder 35a.";
  }
  const art = text("art");
  if (art && art !== "alle") {
    if ((BELEG_ARTEN as readonly string[]).includes(art)) wahl.art = art as BelegArt;
    else fehler.art = `Filter art: ${BELEG_ARTEN.join(", ")}.`;
  }
  const eigentuemer = text("eigentuemer");
  if (eigentuemer) {
    if (ID.test(eigentuemer)) wahl.eigentuemer = eigentuemer;
    else fehler.eigentuemer = "eigentuemer: Id eines Eigentümers.";
  }
  return { wahl, fehler };
}

/** Abfrageparameter einer Auswahl (ohne Vorgaben, aber immer mit der Sicht), z. B. für Links und Export. */
export function mappenParameter(w: {
  jahr: number | null;
  sicht: Sicht;
  bereich: MappenBereich;
  steuer: SteuerFilter;
  art: BelegArt | null;
  eigentuemer?: string | null;
}): URLSearchParams {
  const p = new URLSearchParams();
  if (w.jahr !== null) p.set("jahr", String(w.jahr));
  p.set("sicht", w.sicht);
  if (w.bereich.art !== "gesamt") p.set(w.bereich.art, w.bereich.id);
  if (w.steuer !== "alle") p.set("steuer", w.steuer);
  if (w.art) p.set("art", w.art);
  if (w.eigentuemer) p.set("eigentuemer", w.eigentuemer);
  return p;
}
