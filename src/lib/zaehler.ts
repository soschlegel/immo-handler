// Zähler und Zählerstände (Paket „Zähler und Übergabeprotokoll“): Arten, Einheiten, Quellen, Lesen und Rechnen mit
// Ständen. Reine Funktionen. Stände werden als Text mit Punkt geführt („1234.5“, höchstens 3 Nachkommastellen, wie
// Decimal(14,3) in der Datenbank); gerechnet wird in ganzen Tausendsteln, damit nichts gerundet wird.

export const ZAEHLER_ARTEN = [
  // Ein Eintrag je Zeile (Reihenfolge = Anzeige).
  "STROM",
  "GAS",
  "WASSER_KALT",
  "WASSER_WARM",
  "WAERME",
  "HEIZKOSTENVERTEILER",
  "SONSTIGE",
] as const;
export type ZaehlerArt = (typeof ZAEHLER_ARTEN)[number];

export const ZAEHLER_ART_BEZEICHNUNG: Record<ZaehlerArt, string> = {
  STROM: "Strom",
  GAS: "Gas",
  WASSER_KALT: "Kaltwasser",
  WASSER_WARM: "Warmwasser",
  WAERME: "Wärme",
  HEIZKOSTENVERTEILER: "Heizkostenverteiler",
  SONSTIGE: "Sonstiger Zähler",
};

/** Vorgabe der Einheit je Art (überschreibbar). */
export const EINHEIT_VORGABE: Record<ZaehlerArt, string> = {
  STROM: "kWh",
  GAS: "m³",
  WASSER_KALT: "m³",
  WASSER_WARM: "m³",
  WAERME: "kWh",
  HEIZKOSTENVERTEILER: "Einheiten",
  SONSTIGE: "Einheiten",
};

export const ZAEHLERSTAND_QUELLEN = ["UEBERGABE", "ABLESUNG", "ABRECHNUNG", "MANUELL"] as const;
export type ZaehlerstandQuelle = (typeof ZAEHLERSTAND_QUELLEN)[number];

export const QUELLE_BEZEICHNUNG: Record<ZaehlerstandQuelle, string> = {
  UEBERGABE: "Übergabe",
  ABLESUNG: "Ablesung",
  ABRECHNUNG: "Abrechnung",
  MANUELL: "Manuell",
};

/** Quellen, die man von Hand (Web, REST, MCP) erfassen darf; UEBERGABE entsteht nur beim Abschluss eines Protokolls. */
export const ERFASSBARE_QUELLEN = ["ABLESUNG", "ABRECHNUNG", "MANUELL"] as const satisfies readonly ZaehlerstandQuelle[];

/** Größter Stand bei Decimal(14,3): 11 Stellen vor dem Komma. */
const MAX_TAUSENDSTEL = 99_999_999_999_999;

export const MELDUNG_STAND = "Bitte einen Zählerstand wie 12345,6 angeben (höchstens drei Nachkommastellen).";
export const MELDUNG_NIEDRIGER =
  "Der Stand ist niedriger als der letzte frühere. Bei Zählertausch oder Überlauf bitte in der Notiz begründen.";

/**
 * Liest einen Stand: „12345“, „12345,678“, „12.345,6“ (Punkte als Tausender, wenn ein Komma folgt oder mehrere Punkte
 * stehen) oder „12345.6“ (ein einzelner Punkt gilt als Dezimalpunkt, so liefern ihn REST und MCP). Ergebnis „12345.6“
 * ohne überflüssige Nullen, oder null.
 */
export function leseStand(eingabe: string | number): string | null {
  let text = typeof eingabe === "number" ? (Number.isFinite(eingabe) ? String(eingabe) : "") : eingabe.trim().replace(/\s/g, "");
  if (!text) return null;
  if (text.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(text)) return null;
    text = text.replace(/\./g, "").replace(",", ".");
  } else if ((text.match(/\./g) ?? []).length > 1) {
    if (!/^\d{1,3}(\.\d{3})+$/.test(text)) return null;
    text = text.replace(/\./g, "");
  }
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const nachkomma = (m[2] ?? "").replace(/0+$/, "");
  if (nachkomma.length > 3) return null;
  const tausendstel = inTausendstel(`${m[1]}.${nachkomma}`);
  if (tausendstel > MAX_TAUSENDSTEL) return null;
  return ausTausendstel(tausendstel);
}

/** „1234.5“ (oder Decimal.toString()) → 1234500. */
export function inTausendstel(stand: string | { toString(): string }): number {
  const [ganz, nachkomma = ""] = stand.toString().split(".");
  return Number(ganz) * 1000 + Number((nachkomma + "000").slice(0, 3));
}

/** 1234500 → „1234.5“. */
export function ausTausendstel(n: number): string {
  const vorzeichen = n < 0 ? "-" : "";
  const b = Math.abs(n);
  const ganz = Math.floor(b / 1000);
  const rest = String(b % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${vorzeichen}${ganz}${rest ? `.${rest}` : ""}`;
}

/** true, wenn `neu` kleiner ist als `frueher`. */
export function istNiedriger(neu: string | { toString(): string }, frueher: string | { toString(): string }): boolean {
  return inTausendstel(neu) < inTausendstel(frueher);
}

/** Verbrauch zwischen zwei Ständen („nachher − vorher“); null, wenn der spätere kleiner ist (Tausch, Überlauf). */
export function verbrauch(vorher: string | { toString(): string }, nachher: string | { toString(): string }): string | null {
  const d = inTausendstel(nachher) - inTausendstel(vorher);
  return d < 0 ? null : ausTausendstel(d);
}

/** Anzeige deutsch: „1234.5“ → „1.234,5“. */
export function formatiereStand(stand: string | { toString(): string } | null | undefined): string {
  if (stand === null || stand === undefined) return "";
  const [ganz, nachkomma] = ausTausendstel(inTausendstel(stand)).split(".");
  const mitPunkten = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return nachkomma ? `${mitPunkten},${nachkomma}` : mitPunkten;
}

/** Stand für ein Eingabefeld: „1234.5“ → „1234,5“. */
export function standZuEingabe(stand: string | { toString(): string } | null | undefined): string {
  if (stand === null || stand === undefined) return "";
  return ausTausendstel(inTausendstel(stand)).replace(".", ",");
}

export interface StandEintrag {
  datum: Date;
  stand: string | { toString(): string };
}

/** Letzter Stand mit Datum vor `datum` (gleicher Tag zählt nicht), oder null. */
export function letzterFruehererStand<T extends StandEintrag>(staende: readonly T[], datum: Date): T | null {
  let bester: T | null = null;
  for (const s of staende) {
    if (s.datum.getTime() >= datum.getTime()) continue;
    if (!bester || s.datum.getTime() > bester.datum.getTime()) bester = s;
  }
  return bester;
}

/** Erster Stand mit Datum nach `datum`, oder null (für die Prüfung „späterer Stand wird dadurch niedriger“). */
export function erstesSpaeteresStand<T extends StandEintrag>(staende: readonly T[], datum: Date): T | null {
  let bester: T | null = null;
  for (const s of staende) {
    if (s.datum.getTime() <= datum.getTime()) continue;
    if (!bester || s.datum.getTime() < bester.datum.getTime()) bester = s;
  }
  return bester;
}

/** Braucht ein neuer Stand eine Notiz? Ja, wenn er niedriger ist als der letzte frühere. */
export function brauchtNotiz(staende: readonly StandEintrag[], datum: Date, stand: string): boolean {
  const vorher = letzterFruehererStand(staende, datum);
  return vorher !== null && istNiedriger(stand, vorher.stand);
}

/**
 * Stände neueste zuerst, je Stand der Verbrauch seit dem vorherigen (älteren) und die Kennzeichnung „niedriger als
 * zuvor“. Bei mehreren Ständen am selben Tag gilt die Reihenfolge der Eingabe als zweites Merkmal (stabil).
 */
export function mitVerbrauch<T extends StandEintrag>(staende: readonly T[]): (T & { verbrauch: string | null; niedriger: boolean })[] {
  const sortiert = [...staende].sort((a, b) => b.datum.getTime() - a.datum.getTime());
  return sortiert.map((s, i) => {
    const vorher = sortiert.slice(i + 1).find((v) => v.datum.getTime() < s.datum.getTime()) ?? null;
    if (!vorher) return { ...s, verbrauch: null, niedriger: false };
    const niedriger = istNiedriger(s.stand, vorher.stand);
    return { ...s, verbrauch: niedriger ? null : verbrauch(vorher.stand, s.stand), niedriger };
  });
}
