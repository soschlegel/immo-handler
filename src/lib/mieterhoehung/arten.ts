// Arten, Texte und Zustand der Mietanpassung (Paket „mieterhoehung“). Reine Daten und Funktionen.

import { formatiereDatum } from "@/lib/datum";

export const MIETANPASSUNG_ARTEN = ["VERGLEICHSMIETE", "INDEXMIETE", "STAFFELMIETE"] as const;
export type MietanpassungArt = (typeof MIETANPASSUNG_ARTEN)[number];

export const MIETANPASSUNG_TEXT: Record<MietanpassungArt, string> = {
  VERGLEICHSMIETE: "Vergleichsmiete (§ 558 BGB)",
  INDEXMIETE: "Indexmiete (§ 557b BGB)",
  STAFFELMIETE: "Staffelmiete (§ 557a BGB)",
};

/** Warum § 558 BGB nicht angeboten wird; null bei der Vergleichsmiete. */
export const AUSSCHLUSS_558: Record<MietanpassungArt, string | null> = {
  VERGLEICHSMIETE: null,
  INDEXMIETE: "Bei einer Indexmiete ist eine Erhöhung bis zur ortsüblichen Vergleichsmiete ausgeschlossen (§ 557b Abs. 2 BGB); die Miete folgt dem Verbraucherpreisindex.",
  STAFFELMIETE: "Während der Laufzeit einer Staffelmiete ist eine Erhöhung bis zur ortsüblichen Vergleichsmiete ausgeschlossen (§ 557a Abs. 2 BGB); es gelten die vereinbarten Staffeln.",
};

/** Warum die App hier kein Verlangen nach § 558 BGB anbietet (Art der Mietanpassung oder Stellplatz); sonst null. */
export function ausschluss558(art: MietanpassungArt, einheitArt: string): string | null {
  if (AUSSCHLUSS_558[art]) return AUSSCHLUSS_558[art];
  return einheitArt === "STELLPLATZ" ? "§ 558 BGB gilt für Wohnraum; für einen einzeln vermieteten Stellplatz bietet die App kein Mieterhöhungsverlangen an." : null;
}

export const BEGRUENDUNGEN = ["MIETSPIEGEL", "QUALIFIZIERTER_MIETSPIEGEL", "MIETDATENBANK", "GUTACHTEN", "VERGLEICHSWOHNUNGEN"] as const;
export type Begruendung = (typeof BEGRUENDUNGEN)[number];

export const BEGRUENDUNG_TEXT: Record<Begruendung, string> = {
  MIETSPIEGEL: "Mietspiegel",
  QUALIFIZIERTER_MIETSPIEGEL: "qualifizierter Mietspiegel",
  MIETDATENBANK: "Auskunft aus einer Mietdatenbank",
  GUTACHTEN: "Sachverständigengutachten",
  VERGLEICHSWOHNUNGEN: "drei Vergleichswohnungen",
};

export const ERHOEHUNG_ARTEN = ["VERGLEICHSMIETE", "INDEX"] as const;
export type ErhoehungArt = (typeof ERHOEHUNG_ARTEN)[number];
export const ERHOEHUNG_TEXT: Record<ErhoehungArt, string> = { VERGLEICHSMIETE: "Mieterhöhungsverlangen", INDEX: "Anpassung nach dem Verbraucherpreisindex" };

export type Ergebnis = "ZUGESTIMMT" | "UEBERNOMMEN" | "ABGELEHNT" | "ZURUECKGEZOGEN";

export type Zustand = "erzeugt" | "versendet" | "frist-abgelaufen" | "zu-uebernehmen" | "zugestimmt" | "uebernommen" | "abgelehnt" | "zurueckgezogen";

const ERGEBNIS_ZUSTAND: Record<Ergebnis, Zustand> = { ZUGESTIMMT: "zugestimmt", UEBERNOMMEN: "uebernommen", ABGELEHNT: "abgelehnt", ZURUECKGEZOGEN: "zurueckgezogen" };

export interface ZustandDaten {
  art: ErhoehungArt;
  versendetAm: Date | null;
  fristBis: Date | null;
  wirksamAb: Date;
  ergebnis: Ergebnis | null;
  ergebnisAm: Date | null;
}

/** Zustand eines Schreibens, gerechnet aus seinen Daten (nie gespeichert). */
export function zustandVon(m: ZustandDaten, heute: Date): Zustand {
  if (m.ergebnis) return ERGEBNIS_ZUSTAND[m.ergebnis];
  if (!m.versendetAm) return "erzeugt";
  if (m.art === "VERGLEICHSMIETE") return m.fristBis && m.fristBis.getTime() < heute.getTime() ? "frist-abgelaufen" : "versendet";
  return m.wirksamAb.getTime() <= heute.getTime() ? "zu-uebernehmen" : "versendet";
}

export function zustandText(m: ZustandDaten, heute: Date): string {
  const am = m.ergebnisAm ? ` am ${formatiereDatum(m.ergebnisAm)}` : "";
  switch (zustandVon(m, heute)) {
    case "erzeugt":
      return "erzeugt, noch nicht versendet";
    case "versendet":
      return `versendet am ${formatiereDatum(m.versendetAm)}`;
    case "frist-abgelaufen":
      return "Zustimmungsfrist abgelaufen";
    case "zu-uebernehmen":
      return "neue Miete noch nicht übernommen";
    case "zugestimmt":
      return `Zustimmung erhalten${am}`;
    case "uebernommen":
      return `übernommen${am}`;
    case "abgelehnt":
      return `abgelehnt${am}`;
    case "zurueckgezogen":
      return `zurückgezogen${am}`;
  }
}

export const offen = (m: { ergebnis: Ergebnis | null }) => m.ergebnis === null;

/** Tage vor dem Ende der Zustimmungsfrist bzw. vor der nächsten Staffel, ab denen die App erinnert. */
export const VORLAUF_FRIST_TAGE = 14;
export const VORLAUF_STAFFEL_TAGE = 30;
/** Angenommene Tage vom Datum des Schreibens bis zum Zugang */
export const ZUGANG_TAGE = 3;
