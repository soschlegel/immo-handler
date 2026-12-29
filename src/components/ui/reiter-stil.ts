import { cn } from "@/lib/cn";

/** Aussehen eines Reiters (Knopf oder Link). */
export function reiterKlassen(aktiv: boolean): string {
  return cn(
    "-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-2 text-sm font-medium whitespace-nowrap transition-colors sm:px-3",
    aktiv ? "border-akzent text-text" : "border-transparent text-gedaempft hover:border-rand-stark hover:text-text",
  );
}

/** Zielindex für Pfeiltasten, Pos1 und Ende in einer Reiterleiste (WAI-ARIA); `undefined` für andere Tasten. */
export function zielReiter(taste: string, index: number, anzahl: number): number | undefined {
  const ziele: Record<string, number> = {
    ArrowRight: (index + 1) % anzahl,
    ArrowLeft: (index - 1 + anzahl) % anzahl,
    Home: 0,
    End: anzahl - 1,
  };
  return ziele[taste];
}

/** Gültiger Reiter aus dem Suchparameter, sonst der erste der Liste (für Seiten mit `LinkReiter`). */
export function reiterAusSuche<T extends string>(wert: string | string[] | undefined, liste: readonly T[]): T {
  const w = Array.isArray(wert) ? wert[0] : wert;
  return liste.find((r) => r === w) ?? liste[0];
}
