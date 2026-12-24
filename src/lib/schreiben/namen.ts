// Namen in Schreiben (Paket „schreiben2“: aus nebenkosten/schreiben.ts gelöst, damit Anrede, Brief und Schreiben sie ohne
// Kreis-Import nutzen).

/** „A“, „A und B“, „A, B und C“; leere Namen entfallen. */
export function namenListe(namen: readonly string[]): string {
  const l = namen.map((n) => n.trim()).filter(Boolean);
  if (l.length <= 1) return l[0] ?? "";
  return `${l.slice(0, -1).join(", ")} und ${l.at(-1)}`;
}
