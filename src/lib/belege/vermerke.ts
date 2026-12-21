// Vermerke an Einträgen der Jahresmappe, die von der Sicht abhängen (Paket „sichten“) – gemeinsam für die Seite,
// die Übersicht (CSV/PDF) und das Sammel-PDF. Reine Funktionen.

import { formatiereDatum } from "@/lib/datum";
import { jahrVon, type Sicht } from "./jahr";
import type { MappenAbrechnung, MappenBuchung, MappenDokument } from "./typen";

export interface Vermerk {
  text: string;
  /** Lücke bzw. offene Frage für den Steuerberater */
  warnung?: boolean;
  /** längere Erklärung (z. B. als title) */
  erklaerung?: string;
}

export const VERMERK_KEINE_ZAHLUNG = "keine Zahlung erfasst";

/** Vermerke einer Buchung zum Jahr (nicht die festen Kennzeichen wie steuerrelevant oder ohne Beleg). */
export function buchungVermerke(b: MappenBuchung, sicht: Sicht): Vermerk[] {
  const v: Vermerk[] = [];
  if (sicht === "angefallen" && b.jahrNach === "zahlung") {
    v.push({
      text: "nach Zahlungsdatum",
      erklaerung: b.beleg
        ? "Der Beleg hat kein Belegdatum; die Buchung steht im Jahr ihrer Zahlung."
        : "Ohne Beleg steht die Buchung im Jahr ihrer Zahlung.",
    });
  }
  if (b.zahlungInAnderemJahr) {
    v.push({
      text: `bezahlt am ${formatiereDatum(b.datum)}`,
      erklaerung: `Die Zahlung liegt im Jahr ${jahrVon(b.datum)}; die Buchung steht hier nach dem Jahr ihres Belegs.`,
    });
  }
  return v;
}

/** Vermerk „keine Zahlung erfasst“ nur an Rechnungen (an Protokollen oder Schreiben wäre er nur Rauschen). */
export function dokumentVermerke(d: MappenDokument): Vermerk[] {
  if (!d.ohneZahlung || d.kategorie !== "RECHNUNG") return [];
  return [
    {
      text: VERMERK_KEINE_ZAHLUNG,
      warnung: true,
      erklaerung: "Keine Buchung hat dieses Dokument als Beleg; es steht im Jahr seines Belegdatums.",
    },
  ];
}

function zahlungsDaten(a: MappenAbrechnung): string {
  return a.zahlungen.map((z) => formatiereDatum(z.datum)).join(", ");
}

/** Vermerke einer Abrechnung zur Zahlung von Nachzahlung bzw. Guthaben. */
export function abrechnungVermerke(a: MappenAbrechnung, sicht: Sicht, jahr: number): Vermerk[] {
  const ergebnis = a.ergebnisCent !== null && a.ergebnisCent !== 0 ? (a.ergebnisCent > 0 ? "Nachzahlung" : "Guthaben") : null;
  if (a.nachweisZahlung) {
    const hier = a.zahlungen.filter((z) => jahrVon(z.datum) === jahr).map((z) => formatiereDatum(z.datum));
    return [
      {
        text: `Zahlung am ${hier.join(", ")} · Abrechnung ${a.jahr}`,
        erklaerung: `Steht hier als Nachweis der Zahlung in ${jahr}; die Abrechnung selbst gehört zum Jahr ${a.jahr}.`,
      },
    ];
  }
  const v: Vermerk[] = [];
  if (a.zahlungen.length > 0) {
    const jahre = [...new Set(a.zahlungen.map((z) => jahrVon(z.datum)))];
    const steuerlichAnders = sicht === "steuerlich" && jahre.some((j) => j !== a.jahr);
    v.push({
      text: `${ergebnis ?? "Zahlung"} bezahlt am ${zahlungsDaten(a)}${steuerlichAnders ? ` – zählt steuerlich ${jahre.join(", ")}` : ""}`,
      erklaerung: steuerlichAnders
        ? `${ergebnis ?? "Die Zahlung"} zählt steuerlich im Jahr der Zahlung; dort steht die Abrechnung noch einmal als Nachweis.`
        : undefined,
    });
  } else if (sicht === "steuerlich" && ergebnis) {
    v.push({ text: `${ergebnis} zählt steuerlich im Jahr der Zahlung` });
    v.push({
      text: VERMERK_KEINE_ZAHLUNG,
      warnung: true,
      erklaerung: "Keine Buchung hat ein Dokument dieser Abrechnung als Beleg. Bitte die Zahlung mit der Abrechnung als Beleg erfassen.",
    });
  }
  return v;
}
