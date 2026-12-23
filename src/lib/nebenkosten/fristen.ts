// Offene Abrechnungsfrist eines Mietverhältnisses (Paket „steuer“ führt hier die Regeln der Pakete „nebenkosten“ und
// „erinnerungen“ zusammen: eine Stelle für die Anzeige „noch nicht versendet“ und für die Erinnerung). Reine Funktion.
//
// Regeln:
// 1. Abrechnungsjahr J = Vorjahr des Stichtags. Zeitraum = der Abrechnungszeitraum (Zeitraum der Kosten), nicht die
//    Mietzeit des Mieters darin: das Kalenderjahr J; bei einer vorhandenen Nebenkostenabrechnung J der Zeitraum ihrer
//    Grundlage (Hausgeldabrechnung), sonst das Kalenderjahr, wenn ihr eigener Zeitraum darin liegt (ihr Zeitraum ist
//    dann nur die Mietzeit), sonst ihr eigener Zeitraum (abweichender Abrechnungszeitraum).
//    Korrektur vom 23.12.2026: Vorher zählte bei einem Entwurf dessen Zeitraum-Ende, also der Auszug – ein am
//    31.03.2025 ausgezogener Mieter bekam die Frist 31.03.2026 statt 31.12.2026.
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

/** Regel 1: Zeitraum der Kosten, auf den sich die Frist bezieht (nicht die Mietzeit des Mieters darin). */
export function abrechnungszeitraum(
  entwurf: { zeitraumVon: Date; zeitraumBis: Date; grundlage?: { zeitraumVon: Date; zeitraumBis: Date } | null } | null,
  jahr: number,
): { von: Date; bis: Date } {
  const kj = kalenderjahr(jahr);
  if (!entwurf) return kj;
  if (entwurf.grundlage) return { von: entwurf.grundlage.zeitraumVon, bis: entwurf.grundlage.zeitraumBis };
  if (entwurf.zeitraumVon.getTime() >= kj.von.getTime() && entwurf.zeitraumBis.getTime() <= kj.bis.getTime()) return kj;
  return { von: entwurf.zeitraumVon, bis: entwurf.zeitraumBis };
}

export function offeneFrist(
  mv: MvAngaben & {
    abrechnungen: readonly { id: string; jahr: number; status: string; zeitraumVon: Date; zeitraumBis: Date; grundlage?: { zeitraumVon: Date; zeitraumBis: Date } | null }[];
  },
  stichtag: Date,
): OffeneFrist | null {
  const jahr = jahrVon(stichtag) - 1;
  const eigene = mv.abrechnungen.filter((a) => a.jahr === jahr);
  if (eigene.some((a) => a.status === "VERSENDET" || a.status === "ERLEDIGT")) return null;
  const entwurf = eigene[0] ?? null;
  const zeitraum = abrechnungszeitraum(entwurf, jahr);
  if (mv.beginn.getTime() > zeitraum.bis.getTime() || (mv.ende && mv.ende.getTime() < zeitraum.von.getTime())) return null;
  if (vorauszahlungenVorschlag(mv, zeitraum) <= 0) return null;
  return { ...abrechnungsFrist(zeitraum.bis, stichtag), jahr, zeitraum, abrechnungId: entwurf?.id ?? null };
}
