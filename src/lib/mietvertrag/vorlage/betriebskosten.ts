// Kostenarten nach § 2 Betriebskostenverordnung (BetrKV), knapp in eigenen Worten. Maßgeblich ist der Wortlaut
// der Verordnung in der jeweils geltenden Fassung; die Liste nennt deshalb immer die Nummer.

export interface Kostenart {
  /** Nummer in § 2 BetrKV */
  nr: number;
  text: string;
  /** gehört zu Heizung bzw. Warmwasser (Nr. 4 bis 6) */
  waerme?: boolean;
}

export const KOSTENARTEN: Kostenart[] = [
  { nr: 1, text: "Laufende öffentliche Lasten des Grundstücks, vor allem die Grundsteuer" },
  { nr: 2, text: "Wasserversorgung (Wasserverbrauch, Grundgebühren, Zähler und ihre Ablesung, Wasseraufbereitung)" },
  { nr: 3, text: "Entwässerung (Gebühren für Haus- und Grundstücksentwässerung, Betrieb einer Entwässerungspumpe)" },
  { nr: 4, text: "Betrieb der zentralen Heizungsanlage samt Abgasanlage bzw. Wärmelieferung, einschließlich Wartung und Verbrauchserfassung", waerme: true },
  { nr: 5, text: "Betrieb der zentralen Warmwasserversorgung bzw. Lieferung von Warmwasser", waerme: true },
  { nr: 6, text: "Verbundene Heizungs- und Warmwasserversorgungsanlagen", waerme: true },
  { nr: 7, text: "Betrieb eines Personen- oder Lastenaufzugs" },
  { nr: 8, text: "Straßenreinigung und Müllbeseitigung" },
  { nr: 9, text: "Gebäudereinigung und Ungezieferbekämpfung" },
  { nr: 10, text: "Gartenpflege, einschließlich Spielplätzen und nicht öffentlichen Zufahrten" },
  { nr: 11, text: "Beleuchtung der Außenflächen und der gemeinsam genutzten Gebäudeteile" },
  { nr: 12, text: "Schornsteinreinigung, soweit nicht schon bei Nr. 4 erfasst" },
  { nr: 13, text: "Sach- und Haftpflichtversicherung für Gebäude und Grundstück" },
  { nr: 14, text: "Hauswart, soweit er keine Instandhaltung oder Verwaltung leistet" },
  { nr: 15, text: "Gemeinschafts-Antennenanlage bzw. gebäudeinterne Verteilanlage, soweit nach § 2 Nr. 15 BetrKV umlagefähig" },
  { nr: 16, text: "Einrichtungen für die Wäschepflege" },
];
