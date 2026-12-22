// Offene Abrechnungsfrist eines Mietverhältnisses (Paket „steuer“ führt hier die Regeln der Pakete „nebenkosten“ und
// „erinnerungen“ zusammen: eine Stelle für die Anzeige „noch nicht versendet“ und für die Erinnerung). Reine Funktion.
//
// Regeln:
// 1. Abrechnungsjahr J = Vorjahr des Stichtags. Zeitraum = der einer vorhandenen Nebenkostenabrechnung J (auch ein
//    abweichender Abrechnungszeitraum), sonst das Kalenderjahr J.
// 2. Eine Abrechnung ist nötig, wenn im Zeitraum eine Vorauszahlung geschuldet war (Soll aus den Mietstufen samt
//    Anpassungen des Mietkontos > 0, `vorauszahlungenVorschlag`) – auch für ausgezogene Mieter.
// 3. Erledigt, sobald eine Abrechnung J „versendet“ oder „erledigt“ ist.
// 4. Frist = Ende des Zeitraums + 1 Jahr (§ 556 Abs. 3 Satz 2 BGB, `abrechnungsFrist`).
//    Beispiel: Stichtag 22.12.2026, Mietverhältnis seit 2024 mit 130 € Vorauszahlung, keine Abrechnung 2025 →
//    Frist 31.12.2026, 9 Tage.

import { kalenderjahr, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { jahrVon } from "@/lib/belege/jahr";
import { abrechnungsFrist, type Frist } from "./ergebnis";

type MvAngaben = Parameters<typeof vorauszahlungenVorschlag>[0];

export interface OffeneFrist extends Frist {
  jahr: number;
  zeitraum: { von: Date; bis: Date };
  /** vorhandene, noch nicht versendete Abrechnung J */
  abrechnungId: string | null;
}

export function offeneFrist(
  mv: MvAngaben & { abrechnungen: readonly { id: string; jahr: number; status: string; zeitraumVon: Date; zeitraumBis: Date }[] },
  stichtag: Date,
): OffeneFrist | null {
  const jahr = jahrVon(stichtag) - 1;
  const eigene = mv.abrechnungen.filter((a) => a.jahr === jahr);
  if (eigene.some((a) => a.status === "VERSENDET" || a.status === "ERLEDIGT")) return null;
  const entwurf = eigene[0] ?? null;
  const zeitraum = entwurf ? { von: entwurf.zeitraumVon, bis: entwurf.zeitraumBis } : kalenderjahr(jahr);
  if (mv.beginn.getTime() > zeitraum.bis.getTime() || (mv.ende && mv.ende.getTime() < zeitraum.von.getTime())) return null;
  if (vorauszahlungenVorschlag(mv, zeitraum) <= 0) return null;
  return { ...abrechnungsFrist(zeitraum.bis, stichtag), jahr, zeitraum, abrechnungId: entwurf?.id ?? null };
}
