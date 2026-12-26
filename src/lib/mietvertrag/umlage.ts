// Umlageschlüssel je Kostenart (Paket „bedingungen“): Texte, Vorschlag für die Vorgabe am Wohnobjekt und Vergleich der Abrechnung mit dem
// Vertrag. Reine Funktionen.
//
// Rechtsstand, im Original gelesen am 26.12.2026:
// - § 556a Abs. 1 BGB: ohne Vereinbarung Wohnfläche; Kosten nach erfasstem Verbrauch oder erfasster Verursachung danach.
// - § 556a Abs. 3 BGB: vermietetes Wohnungseigentum ohne Vereinbarung nach dem jeweils geltenden Maßstab der Wohnungseigentümer; widerspricht
//   er billigem Ermessen, gilt Abs. 1.
// - § 2, § 3, § 6 Abs. 1, § 7 Abs. 1, § 8 Abs. 1 HeizkostenV: Heizung und Warmwasser gehen vertraglichen Bestimmungen vor, auch in der
//   WEG. Kostenart 4–6 hat deshalb hier keinen wählbaren Schlüssel.
// - BGH, Urteil vom 17.04.2013, VIII ZR 252/12, Rn. 7 und 8: Kosten, die ein Dritter für die einzelne Wohnung erhebt (Grundsteuer), werden
//   nur weitergegeben; für einen gesetzlichen oder vereinbarten Schlüssel ist dabei kein Raum.
//
// Vorschlag (`umlageVorschlag`), nur aus Posten mit Kostenart außer 4–6:
// 1. WEG: Grundregel „wie in der Gemeinschaft“; Ausnahme nur „direkt“ (z. B. Grundsteuer laut Bescheid).
// 2. sonst: Grundregel Wohnfläche; je Kostenart der Schlüssel ihrer Posten, wenn alle denselben tragen und er nicht die Wohnfläche ist.
// 3. „laut Hausverwaltung“ entspricht der Grundregel der WEG; „eigener Anteil“ sagt nichts über den Maßstab. Ohne WEG ist beides unklar und wird
//    wie verschiedene Schlüssel derselben Kostenart gemeldet, nie geraten.
//   Beispiel: Müll nach Einheiten, Wasser nach Verbrauch, Versicherung nach Wohnfläche → 2 Verbrauch, 8 Einheiten.
//
// Vergleich (`schluesselAbweichungen`), nur Hinweis:
// 4. Nie gemeldet: Kostenart 4–6 oder keine, Verbrauch (geht nach dem Vertragstext vor), direkt zugeordnet (Rn. 7 und 8 oben), Vertrag
//    „wie in der Gemeinschaft“ (deren Maßstab kennt die App nicht).
// 5. „laut Hausverwaltung“ passt zu Miteigentum (Vertragstext: „wie es für die Wohnungseigentümergemeinschaft gilt“), zu nichts anderem.
// 6. Vertrag „Verbrauch“ und verteilt nach Wohnfläche passt (Ersatz laut Vertragstext, wenn kein Verbrauch erfasst ist).

import { istHeizOderWarmwasser, istKostenart, kostenartText } from "@/lib/nebenkosten/kostenarten";
import { SCHLUESSEL_TEXT, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { KOSTENART_SCHLUESSEL, umlageSchema, type Umlage } from "./angaben";

export type KostenartSchluessel = (typeof KOSTENART_SCHLUESSEL)[number];

/** Auswahl in Formular und Anzeige */
export const UMLAGE_TEXT: Record<KostenartSchluessel, string> = {
  WEG: "wie in der Eigentümergemeinschaft",
  WOHNFLAECHE: "Wohnfläche",
  MITEIGENTUM: "Miteigentumsanteile",
  PERSONEN: "Personen",
  EINHEITEN: "Einheiten (zu gleichen Teilen)",
  VERBRAUCH: "erfasster Verbrauch",
  DIREKT: "direkt für die Wohnung",
};

/** Vertragstext je Kostenart (Tabelle im Paragraphen „Betriebskosten“) */
export const UMLAGE_VERTRAGSTEXT: Record<KostenartSchluessel, string> = {
  WEG: "nach dem Maßstab, der jeweils zwischen den Wohnungseigentümern gilt",
  WOHNFLAECHE: "nach dem Anteil der Wohnfläche",
  MITEIGENTUM: "nach dem Verhältnis der Miteigentumsanteile",
  PERSONEN: "nach der Zahl der Bewohner und der Dauer ihres Wohnens im Abrechnungszeitraum",
  EINHEITEN: "zu gleichen Teilen je Wohneinheit",
  VERBRAUCH: "nach dem erfassten Verbrauch; soweit er nicht erfasst ist, nach dem Anteil der Wohnfläche",
  DIREKT: "in der Höhe, in der die Kosten für die Mietsache selbst erhoben werden",
};

/** Schlüssel einer Kostenart nach der Vereinbarung */
export function vereinbart(u: Umlage, nr: number): KostenartSchluessel {
  return u.jeKostenart.find((x) => x.nr === nr)?.schluessel ?? u.schluessel;
}

/** „Wohnfläche; Nr. 2 Wasserversorgung: erfasster Verbrauch“ */
export function umlageKurz(u: Umlage): string {
  return [UMLAGE_TEXT[u.schluessel], ...[...u.jeKostenart].sort((a, b) => a.nr - b.nr).map((x) => `${kostenartText(x.nr)}: ${UMLAGE_TEXT[x.schluessel]}`)].join("; ");
}

/** Gespeicherte Vorgabe des Wohnobjekts; null = keine */
export function leseUmlage(json: unknown): Umlage | null {
  return json === null || json === undefined ? null : umlageSchema.parse(json);
}

export interface SchluesselPosten {
  kostenart: number | null;
  umlageschluessel: string | null;
}

const waehlbar = (nr: number | null): nr is Umlage["jeKostenart"][number]["nr"] => istKostenart(nr) && !istHeizOderWarmwasser(nr);

/** Regeln 1–3; `unklar`: Kostenarten mit verschiedenen oder nicht übertragbaren Schlüsseln */
export function umlageVorschlag(weg: boolean, posten: readonly SchluesselPosten[]): { umlage: Umlage; unklar: number[] } {
  const schluessel: Umlage["schluessel"] = weg ? "WEG" : "WOHNFLAECHE";
  const jeKostenart: Umlage["jeKostenart"] = [];
  const unklar: number[] = [];
  for (const nr of [...new Set(posten.map((p) => p.kostenart))].filter(waehlbar).sort((a, b) => a - b)) {
    const arten = [...new Set(posten.filter((p) => p.kostenart === nr && p.umlageschluessel).map((p) => p.umlageschluessel!))];
    if (weg) {
      if (arten.length === 1 && arten[0] === "DIREKT") jeKostenart.push({ nr, schluessel: "DIREKT" });
      continue;
    }
    if (arten.length === 0) continue;
    const s = arten[0] as KostenartSchluessel;
    if (arten.length > 1 || !(KOSTENART_SCHLUESSEL as readonly string[]).includes(s)) unklar.push(nr);
    else if (s !== schluessel) jeKostenart.push({ nr, schluessel: s });
  }
  return { umlage: { schluessel, jeKostenart }, unklar };
}

/** Regeln 4–6: umlagefähige Posten, die anders verteilt sind, als der Vertrag es sagt */
export function schluesselAbweichungen<P extends SchluesselPosten & { bezeichnung: string; umlagefaehig: boolean }>(u: Umlage, posten: readonly P[]): { posten: P; vertrag: string; abrechnung: string }[] {
  return posten.flatMap((p) => {
    const ist = p.umlageschluessel as Umlageschluessel | null;
    if (!p.umlagefaehig || !waehlbar(p.kostenart) || !ist || ist === "VERBRAUCH" || ist === "DIREKT") return [];
    const soll = vereinbart(u, p.kostenart);
    if (soll === "WEG" || soll === ist || (soll === "MITEIGENTUM" && ist === "HAUSVERWALTUNG") || (soll === "VERBRAUCH" && ist === "WOHNFLAECHE")) return [];
    return [{ posten: p, vertrag: UMLAGE_TEXT[soll], abrechnung: SCHLUESSEL_TEXT[ist] }];
  });
}

/** Betriebskosten im Vertragsentwurf: Jahreszahlen am Ende einer Bezeichnung gehören nicht in den Vertrag. */
const ohneJahr = (s: string) => s.replace(/\s*[([]?\b(19|20)\d{2}\b[)\]]?\s*$/, "").trim();

/**
 * Vorschlag „Sonstige Betriebskosten“ (§ 2 Nr. 17 BetrKV): Bezeichnungen der umlagefähigen Posten mit Kostenart 17, die `gruppeVorschlag` zu den
 * kalten Nebenkosten zählt – Haushaltsstrom und Heizkosten also nie. Ohne Beträge, gleiche Bezeichnungen einmal, höchstens 1.000 Zeichen.
 *   Beispiel: „Wartung Rauchwarnmelder 2025“, „Dachrinnenreinigung“, „Strom Wohnung“ → „Wartung Rauchwarnmelder, Dachrinnenreinigung“.
 */
export function sonstigeVorschlag(posten: readonly { kostenart: number | null; bezeichnung: string; umlagefaehig: boolean; gruppe: "KALT" | "HEIZUNG" | "STROM" }[]): string {
  const namen = new Map<string, string>();
  for (const p of posten) {
    if (!p.umlagefaehig || p.kostenart !== 17 || p.gruppe !== "KALT") continue;
    const name = ohneJahr(p.bezeichnung);
    if (name && !/^sonstige/i.test(name) && !namen.has(name.toLowerCase())) namen.set(name.toLowerCase(), name);
  }
  return [...namen.values()].reduce((text, n) => (text.length + n.length + 2 > 1000 ? text : text ? `${text}, ${n}` : n), "");
}
