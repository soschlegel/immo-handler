// Eigentum eines neuen Wohnobjekts, das ein eingeschränkter Bearbeiter anlegt (Paket „zugang“): Das Objekt gehört in
// derselben Transaktion zu 100 % seinem Eigentümer. Gemeinsam für Wohnobjekt, Haus und Kaufkandidat (Paket „kaufrechner“).

import type { Akteur } from "@/server/access/regeln";
import { vergesseSicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import type { Tx } from "@/server/db";

export async function gibEigentum(tx: Tx, akteur: Akteur, eigentuemerId: string | null, wohnobjektId: string) {
  if (!eigentuemerId) return;
  await tx.eigentumsanteil.create({ data: { eigentuemerId, wohnobjektId, anteilProzent: "100" } });
  await auditEintrag(tx, akteur, "anteile-setzen", "Wohnobjekt", wohnobjektId, { anteile: [{ eigentuemerId, prozent: "100.00" }], grund: "neues Objekt" });
  vergesseSicht(akteur);
}

/** Gewählter Eigentümer aus der rohen Eingabe (`eigentuemerId`), ohne Prüfung. */
export const eigentuemerWahl = (eingabe: unknown) =>
  typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>).eigentuemerId : undefined;
