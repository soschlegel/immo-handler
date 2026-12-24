// Verbrauch aus Zählerständen für die Aufteilung bei Mieterwechsel (Paket „nebenkosten“). Reine Funktionen;
// Stände in Tausendsteln (`inTausendstel` aus `src/lib/zaehler.ts`).
//
// Regeln:
// 1. Stand an einem Stichtag: ein Stand genau an diesem Tag, sonst der nächstgelegene höchstens 14 Tage davor oder
//    danach (bei gleichem Abstand der frühere). Der Beginn eines Zeitraums liest den Stand am Beginn, das Ende den
//    Stand am Ende (Übergabeprotokoll: Stand am Tag der Übergabe). Weicht der Tag ab, steht er im Vermerk.
// 2. Verbrauch eines Zählers in einem Zeitraum = Stand am Ende − Stand am Beginn; fehlt einer der beiden Stände
//    oder ist das Ende kleiner (Zählertausch), gibt es keinen Verbrauch für diesen Zeitraum.
// 3. Verbrauch einer Einheit = Summe über ihre Zähler der passenden Arten (z. B. Kalt- und Warmwasser); fehlt er bei
//    einem Zähler, fehlt er für die Einheit (kein halber Verbrauch). Ausgebaute oder später eingebaute Zähler zählen
//    nur, wenn sie im Zeitraum eingebaut waren.
// 4. Aufteilung nach Zählern: Gewicht jedes Mieter-Zeitraums = sein Verbrauch; Leerstand = Verbrauch des ganzen
//    Abrechnungszeitraums minus Verbrauch der Mieter (nie negativ). Fehlt ein Verbrauch, fällt die Aufteilung auf den
//    Ersatz zurück (Heizung: Gradtage, sonst Tage) und sagt warum.
// 5. Verbrauch trägt die Einheit der Zähler (m³, kWh, Einheiten; Paket „schreiben2“). Zähler mit verschiedenen Einheiten
//    werden nicht zusammengezählt; dann fehlt der Verbrauch.
//
// Beispiel: Wasserzähler 01.01.2025 = 100,000 m³, Übergabe 31.03.2025 = 112,500 m³, 31.12.2025 = 160,000 m³ →
// Mieter A 12,5 m³, Mieter B 47,5 m³; Gesamt 60 m³; Anteil A = 12,5/60.

import { formatiereDatum, TAG_MS } from "@/lib/datum";
import { inTausendstel } from "@/lib/zaehler";
import type { Zeitraum } from "./zeit";

export const TOLERANZ_TAGE = 14;

export interface ZaehlerMitStaenden {
  id: string;
  art: string;
  nummer: string;
  /** Mengeneinheit laut Zähler, z. B. „m³“ */
  einheit?: string;
  eingebautAm: Date | null;
  ausgebautAm: Date | null;
  staende: { datum: Date; stand: string | { toString(): string } }[];
}

export interface StandTreffer {
  datum: Date;
  tausendstel: number;
  /** Tage Abstand zum Stichtag (0 = genau) */
  abstand: number;
}

/** Stand an einem Stichtag (Regel 1). */
export function standAm(staende: ZaehlerMitStaenden["staende"], stichtag: Date): StandTreffer | null {
  let bester: StandTreffer | null = null;
  for (const s of staende) {
    const abstand = Math.round(Math.abs(s.datum.getTime() - stichtag.getTime()) / TAG_MS);
    if (abstand > TOLERANZ_TAGE) continue;
    if (!bester || abstand < bester.abstand || (abstand === bester.abstand && s.datum.getTime() < bester.datum.getTime())) {
      bester = { datum: s.datum, tausendstel: inTausendstel(s.stand), abstand };
    }
  }
  return bester;
}

/** Schreibweise der Mengeneinheit vereinheitlicht („m3“, „cbm“ → „m³“); leer → null. */
export function mengenEinheit(einheit: string | null | undefined): string | null {
  const e = einheit?.trim();
  if (!e) return null;
  if (/^(m3|m³|cbm|qbm)$/i.test(e)) return "m³";
  if (/^kwh$/i.test(e)) return "kWh";
  if (/^mwh$/i.test(e)) return "MWh";
  return e;
}

export interface Verbrauch {
  tausendstel: number;
  /** Einheit der Zähler (Regel 5); null ohne Angabe */
  einheit: string | null;
  /** abweichende Ablesetage, z. B. „Zähler 4711: Stand vom 02.04.2025“ */
  vermerke: string[];
}

export type VerbrauchsErgebnis = { ok: true; verbrauch: Verbrauch } | { ok: false; grund: string };

function eingebautIm(z: ZaehlerMitStaenden, zeitraum: Zeitraum): boolean {
  if (z.eingebautAm && z.eingebautAm.getTime() > zeitraum.bis.getTime()) return false;
  if (z.ausgebautAm && z.ausgebautAm.getTime() < zeitraum.von.getTime()) return false;
  return true;
}

/** Verbrauch der Einheit im Zeitraum über die Zähler der Arten (Regeln 2 und 3). */
export function verbrauchIm(zaehler: readonly ZaehlerMitStaenden[], arten: readonly string[], zeitraum: Zeitraum): VerbrauchsErgebnis {
  const passende = zaehler.filter((z) => arten.includes(z.art) && eingebautIm(z, zeitraum));
  if (passende.length === 0) return { ok: false, grund: "keine passenden Zähler an der Einheit" };
  const einheiten = [...new Set(passende.map((z) => mengenEinheit(z.einheit)))];
  if (einheiten.length > 1) return { ok: false, grund: `Zähler mit verschiedenen Einheiten (${einheiten.map((x) => x ?? "ohne Einheit").join(", ")})` };
  let summe = 0;
  const vermerke: string[] = [];
  for (const z of passende) {
    const a = standAm(z.staende, zeitraum.von);
    const e = standAm(z.staende, zeitraum.bis);
    if (!a || !e) {
      const fehlt = !a ? formatiereDatum(zeitraum.von) : formatiereDatum(zeitraum.bis);
      return { ok: false, grund: `Zähler ${z.nummer}: kein Stand am ${fehlt}` };
    }
    if (e.tausendstel < a.tausendstel) return { ok: false, grund: `Zähler ${z.nummer}: Stand am Ende kleiner als am Beginn` };
    if (a.abstand > 0) vermerke.push(`Zähler ${z.nummer}: Stand vom ${formatiereDatum(a.datum)} statt ${formatiereDatum(zeitraum.von)}`);
    if (e.abstand > 0) vermerke.push(`Zähler ${z.nummer}: Stand vom ${formatiereDatum(e.datum)} statt ${formatiereDatum(zeitraum.bis)}`);
    summe += e.tausendstel - a.tausendstel;
  }
  return { ok: true, verbrauch: { tausendstel: summe, einheit: einheiten[0], vermerke } };
}

export type ZaehlerGewichte =
  | { ok: true; gewichte: number[]; gesamt: number; /** Verbrauch je Mieter-Zeitraum, sonst null */ mieter: (number | null)[]; einheit: string | null; vermerke: string[] }
  | { ok: false; grund: string };

/**
 * Gewichte je Zeitraum einer Einheit nach Zählern (Regel 4): Mieter-Zeiträume mit ihrem Verbrauch, alle übrigen
 * (Leerstand, Selbstnutzung) teilen sich den Rest nach Tagen. Nicht ok, wenn ein Verbrauch fehlt oder der Rest
 * negativ wäre oder gar nichts verbraucht wurde.
 */
export function zaehlerGewichte(
  zaehler: readonly ZaehlerMitStaenden[],
  arten: readonly string[],
  zeitraum: Zeitraum,
  perioden: readonly (Zeitraum & { art: string; tage: number })[],
): ZaehlerGewichte {
  const gesamt = verbrauchIm(zaehler, arten, zeitraum);
  if (!gesamt.ok) return gesamt;
  const vermerke = [...gesamt.verbrauch.vermerke];
  const mieter: (number | null)[] = [];
  for (const p of perioden) {
    if (p.art !== "MIETE") {
      mieter.push(null);
      continue;
    }
    const v = verbrauchIm(zaehler, arten, p);
    if (!v.ok) return v;
    vermerke.push(...v.verbrauch.vermerke);
    mieter.push(v.verbrauch.tausendstel);
  }
  const summeMieter = mieter.reduce<number>((s, v) => s + (v ?? 0), 0);
  const rest = gesamt.verbrauch.tausendstel - summeMieter;
  if (rest < 0) return { ok: false, grund: "Verbrauch der Mieter größer als der Verbrauch im ganzen Zeitraum" };
  if (gesamt.verbrauch.tausendstel === 0) return { ok: false, grund: "im Zeitraum kein Verbrauch abgelesen" };
  const restTage = perioden.reduce((s, p, i) => s + (mieter[i] === null ? p.tage : 0), 0);
  // Rest nach Tagen auf die übrigen Zeiträume; als Gewichte in Tausendsteln × Tage, darum alle Gewichte × restTage.
  const faktor = restTage > 0 ? restTage : 1;
  const gewichte = perioden.map((p, i) => (mieter[i] !== null ? mieter[i]! * faktor : rest * p.tage));
  return { ok: true, gewichte, gesamt: gesamt.verbrauch.tausendstel, mieter, einheit: gesamt.verbrauch.einheit, vermerke: [...new Set(vermerke)] };
}
