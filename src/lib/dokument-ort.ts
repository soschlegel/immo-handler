// Ort eines Dokuments: genau eines von Wohnobjekt, Wohnung, Mietverhältnis, Abrechnung. Reine Funktionen.

export const ORT_ARTEN = ["wohnobjekt", "wohnung", "mietverhaeltnis", "abrechnung"] as const;
export type OrtArt = (typeof ORT_ARTEN)[number];

export interface Ort {
  art: OrtArt;
  id: string;
}

export const ORT_FELD: Record<OrtArt, "wohnobjektId" | "wohnungId" | "mietverhaeltnisId" | "abrechnungId"> = {
  wohnobjekt: "wohnobjektId",
  wohnung: "wohnungId",
  mietverhaeltnis: "mietverhaeltnisId",
  abrechnung: "abrechnungId",
};

export const ORT_BEZEICHNUNG: Record<OrtArt, string> = {
  wohnobjekt: "Wohnobjekt",
  wohnung: "Wohnung",
  mietverhaeltnis: "Mietverhältnis",
  abrechnung: "Abrechnung",
};

export type OrtFelder = Record<(typeof ORT_FELD)[OrtArt], string | null>;

/** Wert für ein Auswahlfeld, z. B. „wohnung:abc123“. */
export function ortSchluessel(ort: Ort): string {
  return `${ort.art}:${ort.id}`;
}

function istOrtArt(wert: string): wert is OrtArt {
  return (ORT_ARTEN as readonly string[]).includes(wert);
}

function gueltigeId(wert: unknown): string | null {
  return typeof wert === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(wert.trim()) ? wert.trim() : null;
}

/**
 * Liest den Ort aus einer Eingabe: entweder `ort` („art:id“) oder genau eines der Felder
 * wohnobjektId, wohnungId, mietverhaeltnisId, abrechnungId. Null, wenn keiner oder mehrere angegeben sind.
 */
export function leseOrt(eingabe: Record<string, unknown>): Ort | null {
  const gefunden: Ort[] = [];
  if (typeof eingabe.ort === "string" && eingabe.ort.trim() !== "") {
    const [art, id, ...rest] = eingabe.ort.trim().split(":");
    const gid = gueltigeId(id);
    if (rest.length > 0 || !istOrtArt(art) || !gid) return null;
    gefunden.push({ art, id: gid });
  }
  for (const art of ORT_ARTEN) {
    const wert = eingabe[ORT_FELD[art]];
    if (wert === undefined || wert === null || wert === "") continue;
    const id = gueltigeId(wert);
    if (!id) return null;
    gefunden.push({ art, id });
  }
  if (gefunden.length !== 1) return null;
  return gefunden[0];
}

/** true, wenn in der Eingabe überhaupt ein Ort angegeben ist. */
export function hatOrtAngabe(eingabe: Record<string, unknown>): boolean {
  return ["ort", ...Object.values(ORT_FELD)].some((f) => eingabe[f] !== undefined && eingabe[f] !== "" && eingabe[f] !== null);
}

/** Prisma-Felder: genau eines gesetzt, die anderen null. */
export function ortFelder(ort: Ort): OrtFelder {
  return {
    wohnobjektId: ort.art === "wohnobjekt" ? ort.id : null,
    wohnungId: ort.art === "wohnung" ? ort.id : null,
    mietverhaeltnisId: ort.art === "mietverhaeltnis" ? ort.id : null,
    abrechnungId: ort.art === "abrechnung" ? ort.id : null,
  };
}

/** Seite des Orts (für Links und Weiterleitung nach dem Löschen). */
export function ortPfad(ort: Ort): string {
  switch (ort.art) {
    case "wohnobjekt":
      return `/wohnobjekte/${ort.id}`;
    case "wohnung":
      return `/wohnungen/${ort.id}?reiter=dokumente`;
    case "mietverhaeltnis":
      return `/mietverhaeltnisse/${ort.id}`;
    case "abrechnung":
      return `/abrechnungen/${ort.id}`;
  }
}

/** Ort eines gespeicherten Dokuments (oder null, wenn keiner gesetzt ist, z. B. E-Mail-Anhang). */
export function ortVon(d: Partial<OrtFelder>): Ort | null {
  for (const art of ORT_ARTEN) {
    const id = d[ORT_FELD[art]];
    if (id) return { art, id };
  }
  return null;
}
