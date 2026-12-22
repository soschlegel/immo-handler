// Regel „ohne Beleg“ (Lücke der Jahresmappe; Paket „beleg“: auch Filter und Knopf „Beleg hinzufügen“ der
// Buchungsliste): eine Ausgabe ohne verknüpften Beleg. Einnahmen wie Mieten haben üblicherweise keinen und zählen
// nicht. Eine Stelle für Jahresmappe, Filter und Liste.

/** Ausgabe ohne Beleg? */
export function istOhneBeleg(b: { art: string; hatBeleg: boolean }): boolean {
  return b.art === "AUSGABE" && !b.hatBeleg;
}

/** Dieselbe Regel als Bedingung für die Datenbank (Buchungen). */
export const OHNE_BELEG_BEDINGUNG = { art: "AUSGABE", dokumentId: null } as const;
