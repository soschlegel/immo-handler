// Formulardaten → einfaches Objekt für die Dienste. Reine Funktion.

/**
 * Wandelt Einträge in ein Objekt mit Texten. Namen der Form „liste.0.feld“ werden zu Listen von Objekten
 * (Reihenfolge nach Index, Lücken entfallen). Dateien werden ignoriert.
 */
export function formularDaten(eintraege: Iterable<[string, FormDataEntryValue]>): Record<string, unknown> {
  const ergebnis: Record<string, unknown> = {};
  const listen: Record<string, Map<number, Record<string, string>>> = {};
  for (const [name, wert] of eintraege) {
    if (typeof wert !== "string") continue;
    const m = /^(\w+)\.(\d+)\.(\w+)$/.exec(name);
    if (m) {
      const [, liste, index, feld] = m;
      const eintraegeDerListe = (listen[liste] ??= new Map());
      const zeile = eintraegeDerListe.get(Number(index)) ?? {};
      zeile[feld] = wert;
      eintraegeDerListe.set(Number(index), zeile);
    } else {
      ergebnis[name] = wert;
    }
  }
  for (const [liste, zeilen] of Object.entries(listen)) {
    ergebnis[liste] = [...zeilen.entries()].sort(([a], [b]) => a - b).map(([, zeile]) => zeile);
  }
  return ergebnis;
}
