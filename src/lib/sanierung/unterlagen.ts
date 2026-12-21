// Unterlagenliste für einen Kaufkandidaten (Paket „kauf3“) als Daten.
//
// Regeln:
// - Welche Punkte gelten, hängt von der Art ab: mit WEG (Eigentumswohnung) die Unterlagen der Gemeinschaft, ohne WEG
//   (Haus) die Bauunterlagen; vermietete Objekte zusätzlich Mietvertrag, Mieterliste und Nebenkostenabrechnung.
// - Je Punkt ein Status (offen, angefordert, liegt vor, nicht nötig) und optional ein Dokument am Objekt. Ohne
//   gespeicherte Angabe gilt „offen“. Gespeicherte Punkte, die nach Art nicht mehr gelten, bleiben sichtbar.
// - Fortschritt = erledigt (liegt vor oder nicht nötig) / alle geltenden Punkte.

export const UNTERLAGE_STATUS = ["OFFEN", "ANGEFORDERT", "LIEGT_VOR", "NICHT_NOETIG"] as const;
export type UnterlageStatus = (typeof UNTERLAGE_STATUS)[number];

export const UNTERLAGE_STATUS_TEXT: Record<UnterlageStatus, string> = {
  OFFEN: "offen",
  ANGEFORDERT: "angefordert",
  LIEGT_VOR: "liegt vor",
  NICHT_NOETIG: "nicht nötig",
};

export interface UnterlageDefinition {
  schluessel: string;
  bezeichnung: string;
  /** gilt für: alle, nur mit WEG, nur ohne WEG (Haus), nur vermietet */
  fuer: "alle" | "weg" | "haus" | "vermietet";
  hinweis?: string;
}

export const UNTERLAGEN: readonly UnterlageDefinition[] = [
  { schluessel: "grundbuch", bezeichnung: "Grundbuchauszug (aktuell)", fuer: "alle", hinweis: "Belastungen in Abteilung II und III prüfen." },
  { schluessel: "energieausweis", bezeichnung: "Energieausweis", fuer: "alle" },
  { schluessel: "grundriss", bezeichnung: "Grundriss und Wohnflächenberechnung", fuer: "alle" },
  { schluessel: "teilungserklaerung", bezeichnung: "Teilungserklärung mit Gemeinschaftsordnung", fuer: "weg", hinweis: "Sondernutzungsrechte und Kostenverteilung." },
  { schluessel: "protokolle", bezeichnung: "Protokolle der letzten drei Eigentümerversammlungen", fuer: "weg", hinweis: "Sonderumlagen, geplante Maßnahmen, Streit." },
  { schluessel: "beschlusssammlung", bezeichnung: "Beschlusssammlung", fuer: "weg" },
  { schluessel: "wirtschaftsplan", bezeichnung: "Wirtschaftsplan (aktuell)", fuer: "weg" },
  { schluessel: "hausgeldabrechnungen", bezeichnung: "Letzte Hausgeldabrechnungen (zwei bis drei Jahre)", fuer: "weg" },
  { schluessel: "ruecklage", bezeichnung: "Stand der Erhaltungsrücklage", fuer: "weg" },
  { schluessel: "baugenehmigung", bezeichnung: "Baugenehmigung und Baupläne", fuer: "haus" },
  { schluessel: "lageplan", bezeichnung: "Lageplan bzw. Flurkarte", fuer: "haus" },
  { schluessel: "baulasten", bezeichnung: "Auskunft aus dem Baulastenverzeichnis", fuer: "haus" },
  { schluessel: "schornsteinfeger", bezeichnung: "Protokoll des Schornsteinfegers (Feuerstättenbescheid)", fuer: "haus" },
  { schluessel: "versicherung", bezeichnung: "Nachweis der Gebäudeversicherung", fuer: "alle" },
  { schluessel: "mietvertrag", bezeichnung: "Mietvertrag mit Nachträgen", fuer: "vermietet" },
  { schluessel: "mieterliste", bezeichnung: "Mieterliste mit Mieten und Kautionen", fuer: "vermietet" },
  { schluessel: "nebenkostenabrechnung", bezeichnung: "Letzte Nebenkostenabrechnung an den Mieter", fuer: "vermietet" },
];

const NACH_SCHLUESSEL = new Map(UNTERLAGEN.map((u) => [u.schluessel, u]));

export function unterlageDefinition(schluessel: string): UnterlageDefinition | undefined {
  return NACH_SCHLUESSEL.get(schluessel);
}

export interface UnterlagenRahmen {
  weg: boolean;
  vermietet: boolean;
}

/** Geltende Punkte nach Art des Objekts (Reihenfolge wie in der Liste). */
export function geltendeUnterlagen(r: UnterlagenRahmen): UnterlageDefinition[] {
  return UNTERLAGEN.filter((u) => u.fuer === "alle" || (u.fuer === "weg" && r.weg) || (u.fuer === "haus" && !r.weg) || (u.fuer === "vermietet" && r.vermietet));
}

export interface UnterlageAngabe {
  schluessel: string;
  status: UnterlageStatus;
}

export interface UnterlagenFortschritt {
  erledigt: number;
  gesamt: number;
}

export function istErledigt(status: UnterlageStatus): boolean {
  return status === "LIEGT_VOR" || status === "NICHT_NOETIG";
}

/** Fortschritt über die geltenden Punkte und gespeicherte Punkte außerhalb davon. */
export function unterlagenFortschritt(r: UnterlagenRahmen, angaben: readonly UnterlageAngabe[]): UnterlagenFortschritt {
  const status = new Map(angaben.map((a) => [a.schluessel, a.status]));
  const schluessel = new Set([...geltendeUnterlagen(r).map((u) => u.schluessel), ...angaben.map((a) => a.schluessel)]);
  let erledigt = 0;
  for (const s of schluessel) if (istErledigt(status.get(s) ?? "OFFEN")) erledigt += 1;
  return { erledigt, gesamt: schluessel.size };
}
