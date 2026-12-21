// Status eines Wohnobjekts (Paket „kaufrechner“): Bestand oder Kaufkandidat. Reine Regeln für Dienste und Oberfläche.
//
// - BESTAND ist die Vorgabe (alle Objekte vor dem Paket). Kandidat = alles außer BESTAND und VERWORFEN.
// - Kandidaten und verworfene Objekte samt allem, was daran hängt, zählen in keiner Auswertung (Baustein
//   `src/server/access/bestand.ts`).
// - Wechsel: zwischen den Kandidaten-Status und VERWORFEN frei (auch zurück); nach BESTAND nur über „Gekauft – in den
//   Bestand übernehmen“ (Web-Oberfläche, Mensch); aus BESTAND heraus gar nicht.

export const OBJEKT_STATUS = ["BESTAND", "ZU_PRUEFEN", "KAUFINTERESSE", "BESICHTIGT", "ANGEBOT", "VERWORFEN"] as const;
export type ObjektStatus = (typeof OBJEKT_STATUS)[number];

export const KANDIDATEN_STATUS = ["ZU_PRUEFEN", "KAUFINTERESSE", "BESICHTIGT", "ANGEBOT"] as const satisfies readonly ObjektStatus[];
/** Status, die ein Kandidat über Formular, REST und MCP annehmen kann (ohne BESTAND). */
export const WAEHLBARE_STATUS = [...KANDIDATEN_STATUS, "VERWORFEN"] as const;
export type WaehlbarerStatus = (typeof WAEHLBARE_STATUS)[number];

export const STATUS_BEZEICHNUNG: Record<ObjektStatus, string> = {
  BESTAND: "Bestand",
  ZU_PRUEFEN: "Zu prüfen",
  KAUFINTERESSE: "Kaufinteresse",
  BESICHTIGT: "Besichtigt",
  ANGEBOT: "Angebot abgegeben",
  VERWORFEN: "Verworfen",
};

export function istKandidat(status: string | null | undefined): boolean {
  return (KANDIDATEN_STATUS as readonly string[]).includes(status ?? "");
}

/** Filter der Listen „Bestand | Kandidaten | Verworfen | alle“ (Vorgabe Bestand). */
export const STATUS_FILTER = ["bestand", "kandidaten", "verworfen", "alle"] as const;
export type StatusFilter = (typeof STATUS_FILTER)[number];

export const STATUS_FILTER_BEZEICHNUNG: Record<StatusFilter, string> = {
  bestand: "Bestand",
  kandidaten: "Kandidaten",
  verworfen: "Verworfen",
  alle: "Alle",
};

export function leseStatusFilter(wert: unknown, vorgabe: StatusFilter = "bestand"): StatusFilter {
  return typeof wert === "string" && (STATUS_FILTER as readonly string[]).includes(wert) ? (wert as StatusFilter) : vorgabe;
}

/** Status, die ein Filter umfasst (null = alle). */
export function statusDesFilters(filter: StatusFilter): readonly ObjektStatus[] | null {
  if (filter === "bestand") return ["BESTAND"];
  if (filter === "kandidaten") return KANDIDATEN_STATUS;
  if (filter === "verworfen") return ["VERWORFEN"];
  return null;
}

/** Darf ein Objekt mit Status `von` über ein Formular/REST/MCP auf `nach` wechseln? (BESTAND nur per Übernahme) */
export function statusWechselErlaubt(von: ObjektStatus, nach: ObjektStatus): boolean {
  if (von === nach) return true;
  if (von === "BESTAND" || nach === "BESTAND") return false;
  return true;
}
