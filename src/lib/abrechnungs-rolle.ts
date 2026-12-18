// Rolle eines Dokuments in der Abrechnung (Paket „Abrechnungsteile“). Reine Funktionen.

export const ABRECHNUNGS_ROLLEN = ["HAUSGELDABRECHNUNG", "HEIZKOSTENABRECHNUNG", "ANSCHREIBEN", "BELEG", "SONSTIGES"] as const;
export type AbrechnungsRolle = (typeof ABRECHNUNGS_ROLLEN)[number];

export const ROLLE_BEZEICHNUNG: Record<AbrechnungsRolle, string> = {
  HAUSGELDABRECHNUNG: "Hausgeldabrechnung",
  HEIZKOSTENABRECHNUNG: "Heizkostenabrechnung",
  ANSCHREIBEN: "Anschreiben",
  BELEG: "Beleg",
  SONSTIGES: "Sonstiges",
};

export const MELDUNG_ROLLE = "Eine Rolle gibt es nur für Dokumente an einer Abrechnung.";

export function istRolle(w: unknown): w is AbrechnungsRolle {
  return typeof w === "string" && (ABRECHNUNGS_ROLLEN as readonly string[]).includes(w);
}

/** Eine Rolle ist nur an Dokumenten erlaubt, die an einer Abrechnung hängen. */
export function rolleErlaubt(ortArt: string | null | undefined): boolean {
  return ortArt === "abrechnung";
}

/**
 * Rolle nach dem Ändern eines Dokuments: Beim Umhängen an einen Ort ohne Abrechnung fällt sie weg (auch wenn
 * das Formular sie noch mitschickt). Sonst gilt die Eingabe; ohne Eingabe (`undefined`) der gespeicherte Wert.
 * Eine Rolle an einem Dokument, das nicht an einer Abrechnung hängt und nicht gerade umgehängt wird, ist ein Fehler.
 */
export function rolleNachAenderung(
  eingabe: AbrechnungsRolle | null | undefined,
  alt: AbrechnungsRolle | null,
  zielArt: string | null | undefined,
  umgehaengt: boolean,
): { ok: true; rolle: AbrechnungsRolle | null } | { ok: false; meldung: string } {
  if (!rolleErlaubt(zielArt)) {
    if (eingabe && !umgehaengt) return { ok: false, meldung: MELDUNG_ROLLE };
    return { ok: true, rolle: null };
  }
  return { ok: true, rolle: eingabe === undefined ? alt : eingabe };
}

const REIHENFOLGE: Record<AbrechnungsRolle, number> = {
  HAUSGELDABRECHNUNG: 0,
  HEIZKOSTENABRECHNUNG: 1,
  ANSCHREIBEN: 2,
  BELEG: 3,
  SONSTIGES: 4,
};

/** Sortiert Dokumente nach Rolle (Hausgeld, Heizkosten, Anschreiben, Beleg, Sonstiges, ohne Rolle); sonst stabil. */
export function nachRolleSortiert<T extends { abrechnungsRolle?: string | null }>(dokumente: T[]): T[] {
  const rang = (d: T) => (istRolle(d.abrechnungsRolle) ? REIHENFOLGE[d.abrechnungsRolle] : 5);
  return dokumente
    .map((d, i) => ({ d, i }))
    .sort((a, b) => rang(a.d) - rang(b.d) || a.i - b.i)
    .map(({ d }) => d);
}
