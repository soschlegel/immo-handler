// Dateien eines Formularfelds (Server Actions, REST) als Quellen, deren Inhalt erst beim Verarbeiten geladen wird.

import type { DateiQuelle } from "@/server/pdf/fotos-pdf";

export function quelleAus(datei: File): DateiQuelle {
  return { name: datei.name ?? "", groesse: datei.size, lese: async () => new Uint8Array(await datei.arrayBuffer()) };
}

/** Alle Dateien des Felds in der Reihenfolge des Formulars. */
export function dateienAus(daten: FormData, feld: string): DateiQuelle[] {
  return daten.getAll(feld).flatMap((w) => (w instanceof File ? [quelleAus(w)] : []));
}

/** Die erste Datei eines Felds mit Inhalt; null ohne Auswahl (z. B. der Zuschnitt zu einem Eintrag des Eingangs). */
export async function alsHochgeladen(quellen: readonly DateiQuelle[]): Promise<{ name: string; inhalt: Uint8Array } | null> {
  const q = quellen.find((x) => x.groesse > 0);
  return q ? { name: q.name, inhalt: await q.lese() } : null;
}
