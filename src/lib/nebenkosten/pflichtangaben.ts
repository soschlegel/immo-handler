// Pflichtangaben der Nebenkostenabrechnung (Paket „co2angaben“), zweite Art von Regel neben den Stichtagen in `stichtage.ts`: Dort sind Kosten
// ab einem Tag nicht mehr umlagefähig, hier fehlt an der ganzen Abrechnung eine Angabe, die das Gesetz seit einem Tag verlangt. Reine Funktionen.
//
// Rechtsstand (CO2KostAufG und EBeV 2030, gelesen am 26.12.2026 auf gesetze-im-internet.de):
// - § 7 Abs. 3: Der Vermieter weist in der Heizkostenabrechnung den Anteil des Mieters an den CO2-Kosten, die Einstufung des Gebäudes oder der
//   Wohnung und die Berechnungsgrundlagen aus. § 8 Abs. 3 Satz 3: entsprechend in Nichtwohngebäuden.
// - § 7 Abs. 4: Bestimmt er den Anteil nicht oder fehlen die Angaben, darf der Mieter den laut Heizkostenabrechnung auf ihn entfallenden
//   Anteil an den Heizkosten um 3 % kürzen.
// - § 11 Abs. 2 Satz 1: nur Abrechnungszeiträume der Wärme- und Warmwasserkosten, die am oder nach dem 01.01.2023 BEGINNEN.
//   Satz 2: CO2-Kosten aus Brennstoff, der vor dem 01.01.2023 in Rechnung gestellt wurde, bleiben unberücksichtigt.
// - § 2 Abs. 1: Das Gesetz gilt für Brennstoffe mit Standardwert für den Emissionsfaktor nach der Verordnung zu § 7 Abs. 4 BEHG (EBeV 2030, Anlage 2
//   Teil 4: u. a. Heizöl, Flüssiggas, Erdgas, Kohle; Strom und Holzpellets stehen dort nicht), auch bei gewerblicher Wärmelieferung (Fernwärme).
//   Abs. 4 Satz 2: nicht für Wärme aus Anlagen im Europäischen Emissionshandel, wenn das Gebäude erstmals nach dem 01.01.2023 angeschlossen wurde.
// - § 5 Abs. 3, § 6 Abs. 2: Versorgt sich der Mieter selbst, ermittelt er die Aufteilung und verlangt Erstattung; eine Heizkostenabrechnung des
//   Vermieters gibt es dann nicht.
//
// Regeln:
// 1. Betroffen ist eine Nebenkostenabrechnung mit umlagefähigen Heiz- oder Warmwasserkosten (Kostenart 4–6; ohne Kostenart zählt der Vorschlag
//    aus der Bezeichnung), deren Abrechnungszeitraum am 01.01.2023 oder später beginnt. Maßgeblich ist der Zeitraum der Kosten, nicht die
//    Mietzeit: Einzug am 01.03.2023 bei einem Zeitraum 01.07.2022–30.06.2023 → nicht betroffen.
// 2. Es fehlt etwas, wenn die CO2-Kosten oder der Anteil des Vermieters nicht eingetragen sind (0 € CO2-Kosten brauchen keinen Anteil). Die Stufe
//    fragt der Dialog des Schreibens ab.
// 3. Ein Mensch kann „trifft nicht zu“ mit einem Grund aus der Liste wählen und das zurücknehmen. Ein unbekannter Grund zählt nicht.
// 4. Die App kürzt nie selbst. Eine versendete Abrechnung bleibt, wie sie ist.
//
// Nicht in der Liste: § 2 Abs. 7 (Ausnahme nach § 11 HeizkostenV) greift nicht, wenn die Abrechnung der Heizkosten vereinbart ist – und dann stünden
// hier keine. § 9 Abs. 2 (keine Aufteilung wegen öffentlich-rechtlicher Vorgaben) lässt die Pflicht aus § 7 Abs. 3 nicht ausdrücklich entfallen;
// dafür trägt man die CO2-Kosten mit 0 % Anteil des Vermieters ein.

import { co2AnteilWirksam, type Co2Angaben } from "@/lib/abrechnung";
import { euroText } from "@/lib/geld";
import { istHeizOderWarmwasser, kostenartAusText } from "./kostenarten";

/** erster Beginn eines Abrechnungszeitraums, für den die Pflicht gilt (§ 11 Abs. 2 Satz 1) */
export const CO2_PFLICHT_AB = new Date("2023-01-01T00:00:00.000Z");
export const CO2_FUNDSTELLE = "§ 7 Abs. 3 und 4, § 11 Abs. 2 CO2KostAufG";
export const CO2_WISSEN = "/wissen/co2-kosten";
export const CO2_TEXT_MAX = 300;

/** wie bei den Stichtagen (`hinweisVersendet`): Eine versendete Abrechnung bleibt, wie sie ist. */
export const VERSENDET_ZUSATZ = "Die Abrechnung ist schon versendet und bleibt unverändert.";

/** Gründe für „trifft nicht zu“ (Regel 3). Ids werden gespeichert, nie umbenennen. */
export const CO2_AUSNAHMEN = [
  // Praxisfall: Die Angaben stehen nicht in der App, aber in der beigelegten Abrechnung des Messdienstes.
  { id: "AUSGEWIESEN", text: "Steht in der beigelegten Abrechnung des Messdienstes, Anteil des Vermieters dort schon abgezogen", fundstelle: "§ 7 Abs. 3" },
  { id: "KEIN_CO2_BRENNSTOFF", text: "Heizung ganz ohne Brennstoff mit CO2-Kosten, z. B. Wärmepumpe oder Holzpellets", fundstelle: "§ 2 Abs. 1" },
  { id: "FERNWAERME_NEU", text: "Fernwärme aus dem EU-Emissionshandel, Gebäude erst nach dem 01.01.2023 angeschlossen", fundstelle: "§ 2 Abs. 4 Satz 2" },
  { id: "SELBSTVERSORGER", text: "Mieter kauft Gas oder Öl selbst; hier stehen nur Wartung oder Reinigung", fundstelle: "§ 5 Abs. 3, § 6 Abs. 2" },
  { id: "BRENNSTOFF_VOR_2023", text: "Nur Brennstoff, der vor dem 01.01.2023 in Rechnung gestellt wurde", fundstelle: "§ 11 Abs. 2 Satz 2" },
  { id: "ANDERER", text: "Anderer Grund (bitte begründen)", fundstelle: null },
] as const;
export type Co2AusnahmeId = (typeof CO2_AUSNAHMEN)[number]["id"];
export const CO2_AUSNAHME_IDS = CO2_AUSNAHMEN.map((a) => a.id) as [Co2AusnahmeId, ...Co2AusnahmeId[]];

export interface Co2PflichtEingabe extends Co2Angaben {
  art: string;
  posten: readonly { id: string; bezeichnung: string; kostenart: number | null; umlagefaehig: boolean }[];
  co2AusnahmeGrund: string | null;
  co2AusnahmeText: string | null;
}

export interface Co2Fund {
  /** nur „offen“ ist ein Hinweis */
  stand: "offen" | "trifft_nicht_zu";
  /** Heiz- und Warmwasserposten */
  postenIds: string[];
  /** kurz am Posten */
  kurz: string;
  /** ganzer Hinweis mit Fundstelle */
  text: string;
  /** gewählter Grund als Satz, nur bei „trifft nicht zu“ */
  begruendung: string | null;
}

/** Umlagefähige Heiz- und Warmwasserposten (Regel 1). */
export function heizPosten<P extends { bezeichnung: string; kostenart: number | null; umlagefaehig: boolean }>(posten: readonly P[]): P[] {
  return posten.filter((p) => p.umlagefaehig && istHeizOderWarmwasser(p.kostenart ?? kostenartAusText(p.bezeichnung)));
}

/** Was fehlt (Regel 2); leer = vollständig. */
export function fehlendeCo2Angaben(c: Co2Angaben): string[] {
  if (c.co2KostenCent === 0) return [];
  return [...(c.co2KostenCent === null ? ["CO2-Kosten"] : []), ...(co2AnteilWirksam(c) === null ? ["Anteil des Vermieters"] : [])];
}

/** Lohnt die Prüfung überhaupt? Ohne den Zeitraum der Kosten, damit der Normalfall ohne weitere Abfrage auskommt. */
export function co2AngabenFraglich(a: Co2PflichtEingabe): boolean {
  return a.art === "NEBENKOSTEN" && fehlendeCo2Angaben(a).length > 0 && heizPosten(a.posten).length > 0;
}

/** Regeln 1–3. `kostenBeginn`: Beginn des Abrechnungszeitraums der Kosten. */
export function co2Fund(a: Co2PflichtEingabe, kostenBeginn: Date): Co2Fund | null {
  if (!co2AngabenFraglich(a) || kostenBeginn.getTime() < CO2_PFLICHT_AB.getTime()) return null;
  const fehlt = fehlendeCo2Angaben(a);
  const grund = CO2_AUSNAHMEN.find((x) => x.id === a.co2AusnahmeGrund);
  const eingetragen = a.co2KostenCent === null ? "" : ` Eingetragen sind CO2-Kosten von ${euroText(a.co2KostenCent)}.`;
  return {
    stand: grund ? "trifft_nicht_zu" : "offen",
    postenIds: heizPosten(a.posten).map((p) => p.id),
    kurz: `CO2-Angaben fehlen: ${fehlt.join(" und ")}`,
    text:
      `Heizkosten ohne CO2-Angaben: Es ${fehlt.length > 1 ? "fehlen" : "fehlt"} ${fehlt.map((x) => `${x === "CO2-Kosten" ? "die" : "der"} ${x}`).join(" und ")}.${eingetragen} Die Abrechnung muss den Anteil des Mieters an den CO2-Kosten, die Einstufung des Gebäudes und die Berechnung nennen; ` +
      `sonst darf der Mieter seinen Anteil an den Heizkosten um 3 % kürzen (${CO2_FUNDSTELLE}). Die App kürzt nicht.`,
    begruendung: grund ? [grund.id === "ANDERER" ? null : `${grund.text}${grund.fundstelle ? ` (${grund.fundstelle} CO2KostAufG)` : ""}`, a.co2AusnahmeText].filter(Boolean).join(" – ") : null,
  };
}
