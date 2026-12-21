// Pflichten beim Eigentümerwechsel (Paket „kauf3“) als Hinweis, keine Rechtsberatung.
//
// Stand 21.12.2026, am Gesetzestext nachgelesen (gesetze-im-internet.de): Das Gebäudeenergiegesetz heißt seit dem
// 29.07.2026 Gebäudemodernisierungsgesetz (GModG). Die App zeigt nur Punkte, die nach Art und den erfassten Zuständen
// **möglicherweise** greifen, immer mit „bitte prüfen“.
//
// Grundlage:
// - § 35 GModG (früher § 47 GEG): oberste Geschossdecken müssen den Mindestwärmeschutz erfüllen, sonst U-Wert höchstens
//   0,24 W/(m²·K); alternativ ein entsprechend gedämmtes Dach. Bei Wohngebäuden mit höchstens zwei Wohnungen, von denen
//   der Eigentümer am 1. Februar 2002 eine selbst bewohnt hat, erst nach einem Eigentümerwechsel – Frist zwei Jahre ab
//   dem ersten Eigentumsübergang (Abs. 3). Abs. 4: gilt nicht, soweit sich der Aufwand bei einem selbst bewohnten Ein-
//   oder Zweifamilienhaus nicht in angemessener Frist erwirtschaften lässt.
// - § 69 GModG (früher § 71 GEG 2020): bisher ungedämmte, zugängliche Wärmeverteilungs- und Warmwasserleitungen
//   außerhalb beheizter Räume sind zu dämmen (Abs. 2); dieselbe Regel zum Eigentümerwechsel mit zwei Jahren Frist
//   (Abs. 3 und 4).
// - Das Betriebsverbot für alte Heizkessel (früher § 72 GEG, 30 Jahre) und das 65-Prozent-Erfordernis (früher § 71 GEG)
//   sind mit dem GModG weggefallen; die App nennt dazu keine Pflicht mehr.
// Bei Mehrfamilienhäusern und Eigentumswohnungen gelten die Pflichten unabhängig vom Kauf (Sache der Gemeinschaft);
// dort nennt die App nur einen allgemeinen Hinweis.

export const PFLICHTEN_STAND = "21.12.2026";

export interface PflichtDefinition {
  kennung: "geschossdecke" | "leitungen";
  titel: string;
  paragraph: string;
  text: string;
  frist: string;
}

export const PFLICHTEN: readonly PflichtDefinition[] = [
  {
    kennung: "geschossdecke",
    titel: "Oberste Geschossdecke dämmen",
    paragraph: "§ 35 GModG",
    text: "Die oberste Geschossdecke muss gedämmt sein (U-Wert höchstens 0,24 W/(m²·K)), wenn sie den Mindestwärmeschutz nicht erfüllt – alternativ ein gedämmtes Dach. Ausnahme, soweit sich der Aufwand bei einem selbst bewohnten Ein- oder Zweifamilienhaus nicht in angemessener Zeit rechnet.",
    frist: "zwei Jahre ab dem ersten Eigentumsübergang (§ 35 Abs. 3 GModG)",
  },
  {
    kennung: "leitungen",
    titel: "Heizungs- und Warmwasserleitungen dämmen",
    paragraph: "§ 69 GModG",
    text: "Bisher ungedämmte, zugängliche Wärmeverteilungs- und Warmwasserleitungen außerhalb beheizter Räume (z. B. im Keller) sind zu dämmen.",
    frist: "zwei Jahre ab dem ersten Eigentumsübergang (§ 69 Abs. 4 GModG)",
  },
];

export const HINWEIS_PFLICHTEN =
  "Hinweis, keine Rechtsberatung: Die Frist ab dem Kauf greift bei Häusern mit höchstens zwei Wohnungen, die der bisherige Eigentümer am 1. Februar 2002 selbst bewohnt hat, und nur, wenn die Anforderung noch nicht erfüllt ist; sonst gilt die Pflicht schon heute. Eine Austauschpflicht für alte Heizkessel gibt es seit dem Gebäudemodernisierungsgesetz (29.07.2026) nicht mehr. Bitte mit einem Energieberater oder dem Schornsteinfeger prüfen.";

export const HINWEIS_WEG =
  "Bei einer Eigentumswohnung sind Nachrüstpflichten (Dämmung der obersten Geschossdecke und der Leitungen) Sache der Gemeinschaft und gelten unabhängig vom Kauf – in den Protokollen der Eigentümerversammlungen nachsehen, ob sie erfüllt oder geplant sind.";

export interface PflichtRahmen {
  /** Haus (Ein- oder Zweifamilienhaus) – sonst Eigentumswohnung bzw. Mehrfamilienhaus */
  haus: boolean;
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
  return liste;
}
