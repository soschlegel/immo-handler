// Pflichten beim Eigentümerwechsel (Paket „kauf3“) als Hinweis, keine Rechtsberatung.
//
// Stand 21.12.2026 nach dem Wissensstand des Agenten zum Gebäudeenergiegesetz (GEG, Fassung 2024) – vom Betreiber zu
// prüfen. Die App zeigt nur Punkte, die nach Art, Baujahr und den erfassten Zuständen **möglicherweise** greifen,
// immer mit „bitte prüfen“. Was der Agent nicht sicher weiß, steht als „prüfen“ im Text (siehe `sicher`).
//
// Grundlage (Agent):
// - § 47 GEG: zugängliche oberste Geschossdecken über beheizten Räumen müssen gedämmt sein (U-Wert höchstens
//   0,24 W/(m²·K)), wenn sie den Mindestwärmeschutz nicht erfüllen; alternativ ein gedämmtes Dach.
// - § 71 GEG (Fassung 2020; Nummer in der Fassung 2024 bitte prüfen): bisher ungedämmte, zugängliche Wärmeverteilungs-
//   und Warmwasserleitungen in unbeheizten Räumen sind zu dämmen.
// - § 72 GEG: Öl- und Gas-Heizkessel, die vor 1991 eingebaut wurden oder älter als 30 Jahre sind, dürfen nicht weiter
//   betrieben werden. Ausgenommen: Niedertemperatur- und Brennwertkessel sowie Anlagen unter 4 kW oder über 400 kW
//   Nennleistung.
// - § 73 GEG: Bei Wohngebäuden mit höchstens zwei Wohnungen, von denen der Eigentümer am 1. Februar 2002 eine selbst
//   bewohnt hat, gelten diese Pflichten erst nach einem Eigentümerwechsel – für den neuen Eigentümer, Frist zwei Jahre
//   ab dem ersten Eigentumsübergang.
// Bei Mehrfamilienhäusern und Eigentumswohnungen gelten die Pflichten unabhängig vom Kauf (Sache der Gemeinschaft);
// dort nennt die App nur einen allgemeinen Hinweis.

export const PFLICHTEN_STAND = "21.12.2026";

export interface PflichtDefinition {
  kennung: "geschossdecke" | "leitungen" | "heizkessel";
  titel: string;
  paragraph: string;
  text: string;
  frist: string;
  /** false: Angabe aus dem Wissen des Agenten nicht ganz sicher (z. B. Paragraphennummer) – im Text als „prüfen“ */
  sicher: boolean;
}

const FRIST = "zwei Jahre ab dem ersten Eigentumsübergang (§ 73 GEG)";

export const PFLICHTEN: readonly PflichtDefinition[] = [
  {
    kennung: "geschossdecke",
    titel: "Oberste Geschossdecke dämmen",
    paragraph: "§ 47 GEG",
    text: "Eine zugängliche oberste Geschossdecke über beheizten Räumen muss gedämmt sein (U-Wert höchstens 0,24 W/(m²·K)), wenn sie den Mindestwärmeschutz nicht erfüllt – alternativ ein gedämmtes Dach.",
    frist: FRIST,
    sicher: true,
  },
  {
    kennung: "leitungen",
    titel: "Heizungs- und Warmwasserleitungen dämmen",
    paragraph: "§ 71 GEG (Fassung 2020; Nummer in der Fassung 2024 bitte prüfen)",
    text: "Bisher ungedämmte, zugängliche Wärmeverteilungs- und Warmwasserleitungen in unbeheizten Räumen (z. B. Keller) sind zu dämmen.",
    frist: FRIST,
    sicher: false,
  },
  {
    kennung: "heizkessel",
    titel: "Alten Heizkessel austauschen",
    paragraph: "§ 72 GEG",
    text: "Öl- und Gas-Heizkessel, die vor 1991 eingebaut wurden oder älter als 30 Jahre sind, dürfen nicht weiter betrieben werden. Ausgenommen sind Niedertemperatur- und Brennwertkessel sowie Anlagen unter 4 kW oder über 400 kW Nennleistung. Für eine neue Heizung gelten die Anforderungen an den Anteil erneuerbarer Energien (bitte prüfen).",
    frist: FRIST,
    sicher: true,
  },
];

export const HINWEIS_PFLICHTEN =
  "Hinweis, keine Rechtsberatung: Die Punkte greifen nur bei Häusern mit höchstens zwei Wohnungen, die der bisherige Eigentümer am 1. Februar 2002 selbst bewohnt hat, und nur, wenn die Anforderung noch nicht erfüllt ist. Bitte mit einem Energieberater oder dem Schornsteinfeger prüfen.";

export const HINWEIS_WEG =
  "Bei einer Eigentumswohnung sind Nachrüstpflichten (Heizkessel, Dämmung) Sache der Gemeinschaft und gelten unabhängig vom Kauf – in den Protokollen der Eigentümerversammlungen nachsehen, ob sie erfüllt oder geplant sind.";

export interface PflichtRahmen {
  /** Haus (Ein- oder Zweifamilienhaus) – sonst Eigentumswohnung bzw. Mehrfamilienhaus */
  haus: boolean;
  baujahr: number | null;
  stichjahr: number;
  /** Zustand und Erneuerungsjahr je Bauteil (Kennungen wie in `bauteile.ts`) */
  zustaende: ReadonlyMap<string, { zustand: string; erneuertJahr: number | null }>;
}

export interface MoeglichePflicht extends PflichtDefinition {
  /** warum die App den Punkt zeigt */
  grund: string;
}

/** Punkte, die möglicherweise greifen (nur bei Häusern); leer bei Eigentumswohnungen (dann `HINWEIS_WEG`). */
export function moeglichePflichten(r: PflichtRahmen): MoeglichePflicht[] {
  if (!r.haus) return [];
  const liste: MoeglichePflicht[] = [];
  const def = (k: PflichtDefinition["kennung"]) => PFLICHTEN.find((p) => p.kennung === k)!;
  const decke = r.zustaende.get("geschossdecke");
  if (decke?.zustand !== "ERNEUERT") {
    liste.push({ ...def("geschossdecke"), grund: decke?.zustand === "GUT" ? "Zustand „gut“ – ob gedämmt, bitte prüfen." : "Keine Erneuerung der obersten Geschossdecke erfasst." });
  }
  const verteilung = r.zustaende.get("heizverteilung");
  if (verteilung?.zustand !== "ERNEUERT") {
    liste.push({ ...def("leitungen"), grund: "Keine Erneuerung der Heizungsleitungen erfasst." });
  }
  const heizung = r.zustaende.get("heizung");
  const einbau = heizung?.erneuertJahr ?? (heizung?.zustand === "ERNEUERT" ? null : r.baujahr);
  if (heizung?.zustand === "ERNEUERT" && heizung.erneuertJahr === null) return liste;
  if (einbau === null) {
    liste.push({ ...def("heizkessel"), grund: "Einbaujahr der Heizung unbekannt – Alter und Bauart bitte prüfen." });
  } else if (einbau < 1991 || r.stichjahr - einbau >= 30) {
    liste.push({ ...def("heizkessel"), grund: `Heizung vermutlich von ${einbau}${heizung?.erneuertJahr ? "" : " (Baujahr des Hauses)"}, also vor 1991 oder älter als 30 Jahre – Bauart (Brennwert, Niedertemperatur) bitte prüfen.` });
  }
  return liste;
}
