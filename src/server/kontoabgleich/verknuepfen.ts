// Einen Umsatz mit vorhandenen Buchungen verknüpfen (Paket „abgleich“), in der Transaktion des Aufrufers: eine oder mehrere
// Buchungen, jede mit ihrem Anteil; mehrere Umsätze können sich eine Buchung teilen (12 Raten ↔ Jahresbuchung). Bucht nichts.
//
// Regeln:
// - Passen muss: Richtung (Eingang ↔ Einnahme, Ausgang ↔ Ausgabe), das Recht „ändern“ am Ort jeder Buchung, jeder Anteil
//   höchstens der Rest der Buchung (unter Zeilensperre), die Anteile zusammen höchstens der Betrag des Umsatzes.
// - Der Ort darf vom Vorschlag abweichen – der Mensch hat gewählt; die Antwort weist darauf hin. Ebenso ein anderes Jahr.
// - Ohne Anteile rechnet die App sie aus (`verteileAnteile`). Decken die Buchungen den Umsatz nicht ganz, wird abgelehnt,
//   außer der Aufrufer erlaubt den Rest ausdrücklich (`restOhneBuchung`).

import { euroText } from "@/lib/geld";
import { nenntRuecklage, verteileAnteile, vorgabenAus, type Anteil } from "@/lib/kontoabgleich/anteile";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import type { Tx } from "@/server/db";
import { schreibeAnteileInTx, sperreBuchungenInTx, type VerknuepfBuchung } from "./anteile";

export interface VerknuepfWunsch {
  buchungId: string;
  /** fehlt = die App rechnet den Anteil aus */
  cent?: number | null;
}

export interface Verknuepft {
  buchungen: VerknuepfBuchung[];
  anteile: Anteil[];
  ungedecktCent: number;
  hinweise: string[];
}

export async function verknuepfeInTx(
  tx: Tx,
  akteur: Akteur,
  u: { id: string; betragCent: number; datum: Date },
  v: Vorschlag,
  wunsch: readonly VerknuepfWunsch[],
  p: { restOhneBuchung?: boolean } = {},
): Promise<Verknuepft> {
  if (new Set(wunsch.map((w) => w.buchungId)).size !== wunsch.length) throw new RegelFehler("Jede Buchung nur einmal angeben.");
  const alle = await sperreBuchungenInTx(tx, akteur, wunsch.map((w) => w.buchungId));
  const richtung = u.betragCent > 0 ? "EINNAHME" : "AUSGABE";
  if (alle.some((b) => b.art !== richtung)) {
    throw new RegelFehler(richtung === "EINNAHME" ? "Ein Eingang lässt sich nur mit einer Einnahme verknüpfen." : "Ein Ausgang lässt sich nur mit einer Ausgabe verknüpfen.");
  }
  const betrag = Math.abs(u.betragCent);
  const fest = wunsch.flatMap((w) => (typeof w.cent === "number" ? [{ buchungId: w.buchungId, cent: w.cent }] : []));
  if (fest.some((a) => a.cent <= 0)) throw new RegelFehler("Jeder Anteil muss größer als 0 sein.");
  const festCent = fest.reduce((s, a) => s + a.cent, 0);
  if (festCent > betrag) throw new RegelFehler(`Die Anteile ergeben zusammen ${euroText(festCent)}, der Umsatz nur ${euroText(betrag)}.`);
  const frei = alle.filter((b) => !fest.some((a) => a.buchungId === b.id));
  if (frei.length > 0 && frei.every((b) => b.restCent === 0)) throw new RegelFehler("Diese Buchung ist schon ganz mit anderen Umsätzen verknüpft (Rest 0,00 €).");
  // Vorgaben aus dem Umsatz (Zins, Tilgung …) nur, wenn kein Anteil von Hand kommt
  const r = verteileAnteile(betrag - festCent, frei, fest.length === 0 ? vorgabenAus(v, frei) : []);
  if (r.ungedecktCent > 0 && !p.restOhneBuchung) {
    throw new RegelFehler(
      `Die gewählten Buchungen decken den Umsatz nicht ganz: Es fehlen ${euroText(r.ungedecktCent)}. Bitte weitere Buchungen wählen, die Buchung berichtigen oder den Rest ausdrücklich ohne Buchung lassen.`,
    );
  }
  const anteile = [...fest, ...r.anteile];
  await schreibeAnteileInTx(tx, u.id, anteile, alle);
  const benutzt = alle.filter((b) => anteile.some((a) => a.buchungId === b.id));
  return { buchungen: benutzt, anteile, ungedecktCent: r.ungedecktCent, hinweise: hinweiseZu(u, v, benutzt, r.ungedecktCent) };
}

function hinweiseZu(u: { datum: Date }, v: Vorschlag, buchungen: readonly VerknuepfBuchung[], ungedecktCent: number): string[] {
  const aus: string[] = [];
  const orte = v.aufteilung ? [...(v.aufteilung.zeilen ?? []), ...(v.aufteilung.orte ?? [])] : v.ziel.wohnungId || v.ziel.wohnobjektId ? [v.ziel] : [];
  const passt = (b: VerknuepfBuchung) => orte.some((o) => (o.wohnungId ? b.wohnungId === o.wohnungId || b.wohnungId === null : b.wohnobjektId === o.wohnobjektId));
  if (orte.length > 0 && buchungen.some((b) => !passt(b))) aus.push("Mindestens eine Buchung steht an einem anderen Ort als der Vorschlag.");
  if (buchungen.some((b) => b.datum.getUTCFullYear() !== u.datum.getUTCFullYear())) aus.push("Mindestens eine Buchung gehört in ein anderes Jahr als der Umsatz.");
  if (ungedecktCent > 0) aus.push(`${euroText(ungedecktCent)} des Umsatzes sind durch keine Buchung gedeckt.`);
  return aus;
}

/**
 * Rücklagenanteil laut Kontoauszug für den Steuer-Report: nur, wenn er im verknüpften Hausgeld steckt. Hat die Zuführung zur
 * Rücklage eine eigene Buchung (nicht steuerrelevant bzw. so beschrieben), würde sie sonst ein zweites Mal abgezogen.
 */
export function ruecklageAusVerknuepfung(v: Vorschlag, buchungen: readonly VerknuepfBuchung[]): { wohnungId: string | null; ruecklageCent: number | null } {
  if (v.art !== "HAUSGELD" || !v.ziel.wohnungId || buchungen.length === 0 || !buchungen.every((b) => b.kategorie === "HAUSGELD")) return { wohnungId: null, ruecklageCent: null };
  const getrennt = buchungen.length > 1 && buchungen.some((b) => !b.steuerrelevant || nenntRuecklage(b.beschreibung));
  return { wohnungId: v.ziel.wohnungId, ruecklageCent: getrennt ? null : (v.ziel.ruecklageCent ?? null) };
}
