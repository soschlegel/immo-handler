// Grunddaten des Browser-Durchlaufs: Namen und Adressen, die e2e/grunddaten.ts vor dem Lauf über die Dienste in die
// Vorlage-Datenbank legt. Jede Gruppe bekommt eine Kopie davon (e2e/lauf.mjs) und verändert nur ihre eigene.
// Die Gruppe „anlegen“ beginnt bewusst mit einer leeren Datenbank und nutzt diese Werte nicht.

/**
 * Kennung des Laufs für eindeutige Namen. Sie besteht nur aus Ziffern und Mitlauten ohne „d“: So kann sie Kurznamen wie
 * „EG“, „OG“, „DG“ oder „WE“ nie zufällig enthalten (Playwright sucht ohne `exact` nach Teiltexten, ohne Groß-/
 * Kleinschreibung). Bleibt mit parseInt(lauf, 36) lesbar.
 */
export const lauf = process.env.DURCHLAUF_KENNUNG ?? "";
if (!lauf) throw new Error("Der Browser-Durchlauf startet über „npm run test:browser“ (e2e/lauf.mjs).");

export const objektName = `Haus Durchlauf ${lauf}`;
export const wohnungName = `WE ${lauf}`;
export const mieterName = `Mara Durchlauf${lauf}`;
export const mieterEmail = `mara-${lauf}@example.com`;
export const mieterPasswort = "Mara wohnt im Durchlauf";
export const dokumentTitel = `Mietvertrag ${lauf}`;
export const dokumentInhalt = Buffer.from(`Mietvertrag ${lauf}\nNur ein Test des Browser-Durchlaufs.\n`, "utf8");
export const eigentuemerNamen = [`Vera Eigen ${lauf}`, `Udo Eigen ${lauf}`];
/** Selbst genutztes Haus: für andere Sichten das „fremde“ Objekt. */
export const hausName = `Haus am Waldrand ${lauf}`;
export const nachbarName = `Nachbarhaus ${lauf}`;

/** Adressen der angelegten Einheit und ihres Mietverhältnisses (leer in der Gruppe „anlegen“). */
export interface GrundlagenPfade {
  wohnungPfad: string;
  mietverhaeltnisPfad: string;
}
export const { wohnungPfad, mietverhaeltnisPfad } = JSON.parse(process.env.DURCHLAUF_GRUNDLAGE || '{"wohnungPfad":"","mietverhaeltnisPfad":""}') as GrundlagenPfade;
