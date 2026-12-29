// Aktive Filter einer Liste als Marken zum Entfernen (Paket „verdichten“, Baustein `FilterKlappe`). Eine Marke ist ein Link auf dieselbe
// Liste ohne diesen einen Filter; die Suchparameter heißen und wirken wie bisher.

export interface FilterMarke {
  text: string;
  href: string;
}

type Parameter = Record<string, string | readonly string[] | undefined>;

/**
 * @param parameter alle gesetzten Suchparameter der Liste, auch die versteckten (Reiter, Kaufkandidaten); leere entfallen, ohne Seitenzahl
 * @param aktive gesetzte Filter; bei mehreren Werten unter einem Namen nennt `wert`, welcher wegfällt; `statt` ist der Wert, der danach
 *   gilt, wenn Weglassen allein nicht zur Vorgabe führt (Jahr der Buchungen)
 */
export function filterMarken(basis: string, parameter: Parameter, aktive: readonly (false | { name: string; text: string; wert?: string; statt?: string })[]): FilterMarke[] {
  return aktive.flatMap((a) => {
    if (!a) return [];
    const p = new URLSearchParams();
    for (const [name, roh] of Object.entries(parameter)) {
      for (const w of typeof roh === "string" ? [roh] : (roh ?? [])) {
        if (w && !(name === a.name && (a.wert === undefined || a.wert === w))) p.append(name, w);
      }
    }
    if (a.statt) p.append(a.name, a.statt);
    return [{ text: a.text, href: p.size > 0 ? `${basis}?${p.toString()}` : basis }];
  });
}

/** Beschriftung eines gewählten Werts, z. B. „Status: erledigt“; unbekannte Werte erscheinen, wie sie sind. */
export function filterText(feld: string, optionen: readonly { wert: string; text: string }[], wert: string): string {
  return `${feld}: ${optionen.find((o) => o.wert === wert)?.text ?? wert}`;
}
