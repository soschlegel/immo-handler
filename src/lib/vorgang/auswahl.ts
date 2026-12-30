// Antwort der Vorgangsauswahl (Paket „vorgang“) für das Feld „Vorgang“: einfache Werte, gebaut in src/server/dienste/vorgaenge.ts.

import type { OrtsOption } from "@/lib/orts-optionen";
import { VORGANG_ARTEN, VORGANG_TEXT, type VorgangArt } from "./vorgang";
import type { VorgangsVorschlag } from "./vorschlag";

/** Wozu ein Vorgang gesucht wird; „eingang“: Datei im Eingang, die gerade zum Dokument wird */
export type VorgangEintragArt = "email" | "dokument" | "eingang";

export interface VorgangsAuswahl {
  optionen: { wert: string; art: VorgangArt; titel: string; stand: string }[];
  vorschlaege: VorgangsVorschlag[];
  /** bisheriger Vorgang; `passt: false` = gehört nicht zum gewählten Ort und wird beim Speichern gelöst */
  bisher: { wert: string; text: string; passt: boolean } | null;
  /** Es gibt einen Vorgang, den die Person nicht sehen darf (er bleibt, solange er zum Ort passt). */
  verborgen: { passt: boolean } | null;
  /** nicht alle Vorgänge stehen zur Wahl */
  gekuerzt: boolean;
}

/** Einträge für `Ortsauswahl`: je Art eine Überschrift, darunter die Vorgänge mit ihrem Stand. */
export function vorgangsOptionen(optionen: VorgangsAuswahl["optionen"]): OrtsOption[] {
  return VORGANG_ARTEN.flatMap((art) =>
    optionen
      .filter((o) => o.art === art)
      .map((o) => ({ wert: o.wert, text: `${VORGANG_TEXT[art].einzahl}: ${o.titel}`, ort: { gruppe: art, titel: VORGANG_TEXT[art].mehrzahl, einzahl: VORGANG_TEXT[art].einzahl, kurz: o.titel, zusatz: o.stand } })),
  );
}

