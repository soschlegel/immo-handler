// Bündelung der Liste „Bitte prüfen“ (Paket „hinweise“). Reine Funktion; Oberfläche und CSV nutzen dieselbe.
//
// Regeln:
// 1. Hinweise mit eigener Aktion bleiben je Einheit einzeln und bedienbar: Rücklage unbekannt bzw. vorläufig (Feld
//    für den Wirtschaftsplan) und Verteilungsrest („Rest in diesem Jahr ansetzen“), siehe `EINZELN`.
// 2. Alle anderen Arten werden je Art zu einer Zeile gebündelt, wenn es mehr als einen Hinweis dieser Art gibt. Die
//    Zeile steht an der Stelle des ersten Hinweises ihrer Art, die Fundstelle einmal; darunter stehen die betroffenen
//    Bereiche in der Reihenfolge der Liste. Sind die Texte gleich, steht der Text einmal an der Zeile, sonst je Bereich.
// 3. Gezählt werden Fälle, nicht Zeilen: `faelle` = Zahl aller Hinweise (je Einheit bzw. Bereich einer), auch wenn
//    sie in einer gebündelten Zeile stehen. Beispiel: 9 × „keine Abschreibung“ und 1 × „Rücklage unbekannt“ →
//    2 Zeilen, 10 Fälle.
// 4. Ein einzelner Hinweis einer Art bleibt eine einfache Zeile (keine Gruppe mit einem Eintrag).

import type { PruefArt, PruefPunkt } from "./pruefen";

/** Arten mit eigener Aktion je Einheit – nie gebündelt (Regel 1). */
export const EINZELN: readonly PruefArt[] = ["ruecklageUnbekannt", "ruecklageVorlaeufig", "verteilungsrest"];

export type HinweisZeile =
  | { typ: "einzeln"; punkt: PruefPunkt }
  | {
      typ: "gruppe";
      art: PruefArt;
      /** z. B. „9 vermietete Einheiten ohne Abschreibung“ */
      titel: string;
      /** gemeinsamer Text, wenn alle Hinweise der Gruppe denselben haben (Regel 2), sonst null */
      text: string | null;
      fundstelle: string | null;
      punkte: PruefPunkt[];
    };

export interface GebuendelteHinweise {
  zeilen: HinweisZeile[];
  /** Regel 3 */
  faelle: number;
}

function anzahl(n: number, einzahl: string, mehrzahl: string): string {
  return `${n} ${n === 1 ? einzahl : mehrzahl}`;
}

/** Titel einer gebündelten Zeile je Art. */
export function gruppenTitel(art: PruefArt, n: number): string {
  switch (art) {
    case "afaFehlt":
      return `${anzahl(n, "vermietete Einheit", "vermietete Einheiten")} ohne Abschreibung`;
    case "anschaffungsnah":
      return `${anzahl(n, "Bereich", "Bereiche")} mit möglicherweise anschaffungsnahen Herstellungskosten`;
    case "verbilligt":
      return `${anzahl(n, "Einheit", "Einheiten")} mit Kaltmiete unter 66 % der Vergleichsmiete`;
    case "ruecklageHoeher":
      return `${anzahl(n, "Einheit", "Einheiten")} mit Zuführung zur Rücklage höher als das Hausgeld`;
    case "tilgung":
      return `${anzahl(n, "Tilgung", "Tilgungen")} als steuerrelevant markiert`;
    case "grundsteuerAbweichung":
      return `${anzahl(n, "Einheit", "Einheiten")}, deren Grundsteuer-Buchungen vom erfassten Jahresbetrag abweichen`;
    case "abgangRestwert":
      return `${anzahl(n, "Wirtschaftsgut", "Wirtschaftsgüter")} abgegangen mit Restwert`;
    default:
      return anzahl(n, "Hinweis", "Hinweise");
  }
}

export function buendleHinweise(punkte: readonly PruefPunkt[]): GebuendelteHinweise {
  const jeArt = new Map<PruefArt, PruefPunkt[]>();
  for (const p of punkte) if (!EINZELN.includes(p.art)) jeArt.set(p.art, [...(jeArt.get(p.art) ?? []), p]);
  const zeilen: HinweisZeile[] = [];
  const erledigt = new Set<PruefArt>();
  for (const p of punkte) {
    const gruppe = jeArt.get(p.art);
    if (!gruppe || gruppe.length < 2) {
      zeilen.push({ typ: "einzeln", punkt: p });
      continue;
    }
    if (erledigt.has(p.art)) continue;
    erledigt.add(p.art);
    const gleich = gruppe.every((g) => g.text === gruppe[0].text);
    const fundstellen = new Set(gruppe.map((g) => g.fundstelle));
    zeilen.push({
      typ: "gruppe",
      art: p.art,
      titel: gruppenTitel(p.art, gruppe.length),
      text: gleich ? gruppe[0].text : null,
      fundstelle: fundstellen.size === 1 ? gruppe[0].fundstelle : null,
      punkte: gruppe,
    });
  }
  return { zeilen, faelle: punkte.length };
}

/** Überschrift der Liste (Regel 3): „Bitte prüfen (10 Fälle)“. */
export function pruefenUeberschrift(faelle: number): string {
  return `Bitte prüfen (${anzahl(faelle, "Fall", "Fälle")})`;
}
