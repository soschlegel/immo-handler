import { quellenVom, type WissenArtikel } from "../typ";

const { andere, betrkv, bgb, bgh, heizkostenv, sgb2, wogg } = quellenVom("2026-12-26");

export const umlagefaehigeKosten: WissenArtikel = {
  id: "umlagefaehige-kosten",
  thema: "nebenkosten",
  titel: "Welche Kosten Sie umlegen dürfen",
  kurz: "Die Betriebskostenverordnung zählt 17 Kostenarten auf. Verwaltung, Reparaturen und Rücklagen gehören nie dazu.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "liste",
      titel: "Die Kostenarten im Überblick",
      text: `Nach § 2 BetrKV, verkürzt:
- Nr. 1: Grundsteuer
- Nr. 2 und 3: Wasser und Entwässerung
- Nr. 4 bis 6: Heizung und Warmwasser ([Heizkosten](/wissen/heizkosten))
- Nr. 7: Aufzug
- Nr. 8: Straßenreinigung und Müllbeseitigung
- Nr. 9: Gebäudereinigung und Ungezieferbekämpfung
- Nr. 10: Gartenpflege
- Nr. 11: Beleuchtung außen und in gemeinsamen Räumen
- Nr. 12: Schornsteinreinigung
- Nr. 13: Sach- und Haftpflichtversicherung des Gebäudes
- Nr. 14: Hauswart, ohne Reparaturen und Verwaltung
- Nr. 15: Antenne, Breitband, Glasfaser ([Kabelanschluss und Glasfaser](/wissen/kabel-und-glasfaser))
- Nr. 16: Waschküche und Wäschepflege
- Nr. 17: sonstige Betriebskosten`,
    },
    {
      id: "nicht",
      titel: "Was nicht dazugehört",
      text: `- **Verwaltungskosten**, auch der Wert Ihrer eigenen Verwaltungsarbeit (§ 1 Abs. 2 Nr. 1 BetrKV)
- **Instandhaltung und Instandsetzung**, also Reparaturen (§ 1 Abs. 2 Nr. 2 BetrKV)
- Kosten, die nicht laufend entstehen (§ 1 Abs. 1 Satz 1 BetrKV)

Von diesen Regeln darf der Vertrag nicht zum Nachteil des Mieters abweichen (§ 556 Abs. 5 BGB).

**Eigene Arbeit** wie Gartenpflege oder Treppenreinigung dürfen Sie mit dem Betrag ansetzen, den ein Dritter verlangen würde, aber ohne Umsatzsteuer (§ 1 Abs. 1 Satz 2 BetrKV).`,
    },
    {
      id: "sonstige",
      titel: "Sonstige und neue Betriebskosten",
      text: `**Was der Vertrag nennen muss.** Für die üblichen Kostenarten genügt die Vereinbarung, dass der Mieter „die Betriebskosten“ trägt (BGH, VIII ZR 137/15). **Sonstige Betriebskosten** (Nr. 17) müssen Sie dagegen **einzeln benennen**. Das steht nicht im Gesetz, der BGH verlangt es aber: Der Mieter muss erkennen können, welche Kosten auf ihn zukommen (VIII ZR 167/03, zur Dachrinnenreinigung).

**Rauchwarnmelder als Beispiel.** Die regelmäßige Prüfung ist als sonstige Betriebskosten umlagefähig (VIII ZR 117/21), die Miete der Geräte nicht (VIII ZR 379/20).

**Kosten, die erst später entstehen.** Zahlt der Mieter eine Pauschale, können Sie Erhöhungen umlegen, wenn der Vertrag das vorsieht (§ 560 Abs. 1 BGB). Für Vorauszahlungen steht im Gesetz nur, dass jede Seite nach einer Abrechnung ihre Höhe anpassen kann (§ 560 Abs. 4 BGB) – nicht, ob eine neue Kostenart dazukommen darf. Eine Klausel im Vertrag kann das regeln:
- **Kostenarten, die der Vertrag schon nennt:** Der BGH hat 2006 eine Klausel gelten lassen, nach der neu entstehende Betriebskosten umgelegt werden dürfen. Es ging um eine Versicherung, die der Vermieter erst während der Mietzeit abschloss; der Vertrag führte die Kostenart schon auf (VIII ZR 80/06).
- **Neue sonstige Betriebskosten (Nr. 17):** Ob eine Klausel dafür ausreicht, ist umstritten; der BGH hatte das 2022 noch nicht entschieden (VIII ZR 117/21, Rn. 55).`,
    },
    {
      id: "schluessel",
      titel: "Nach welchem Schlüssel",
      text: `- **Vereinbart ist vereinbart.** Steht im Vertrag nichts, gilt die Wohnfläche. Kosten nach erfasstem Verbrauch oder erfasster Verursachung verteilen Sie danach (§ 556a Abs. 1 BGB).
- **Vermietete Eigentumswohnung:** Ohne Vereinbarung gilt der Schlüssel, der jeweils zwischen den Wohnungseigentümern gilt, zum Beispiel Miteigentumsanteile. Nur wenn er billigem Ermessen widerspricht, bleibt es bei der Wohnfläche (§ 556a Abs. 3 BGB).
- **Heizung und Warmwasser:** Hier gilt immer die Heizkostenverordnung, auch wenn der Vertrag etwas anderes sagt; ausgenommen sind nur Häuser mit höchstens zwei Wohnungen, von denen Sie eine selbst bewohnen (§ 2 HeizkostenV).
- **Kosten nur für diese Wohnung,** zum Beispiel die Grundsteuer einer Eigentumswohnung laut eigenem Bescheid, geben Sie einfach weiter. Ein Schlüssel ist dafür nicht nötig, auch wenn der Vertrag einen nennt (BGH, VIII ZR 252/12).
- **Auf Verbrauch umstellen** dürfen Sie auch später, durch Erklärung in Textform vor Beginn eines Abrechnungszeitraums (§ 556a Abs. 2 BGB).

Passt der Vertrag zum Schlüssel der Hausgeldabrechnung, übernehmen Sie die Zahlen direkt. Schreibt er etwas anderes vor, müssen Sie umrechnen.`,
    },
    {
      id: "strom",
      titel: "Strom für die Wohnung selbst",
      text: `Die Liste nennt nur Strom für gemeinsame Flächen und Anlagen. Haushaltsstrom der Wohnung kommt nicht vor.

Am einfachsten schließt der Mieter dafür einen eigenen Vertrag mit einem Stromanbieter. Kommt der Strom aus einem Blockheizkraftwerk oder einer Solaranlage im Haus, lesen Sie [Strom aus einer Anlage des Hauses](/wissen/strom-aus-anlage-im-haus).

**Folgen bei Leistungen:** Jobcenter und Wohngeldbehörde zählen Haushaltsstrom nicht zur Miete (§ 20 Abs. 1 Satz 1 SGB II, § 9 Abs. 2 Satz 1 Nr. 3 WoGG). Weisen Sie ihn deshalb immer als eigenen Posten aus.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Prüfen Sie zuerst Ihren Mietvertrag: Welche Kosten sind vereinbart?
- Übernehmen Sie als Wohnungseigentümer die Hausgeldabrechnung nicht im Ganzen: Verwaltung, Instandhaltung und Erhaltungsrücklage müssen Sie herausnehmen.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Jeder Posten einer [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN) kann eine Kostenart nach § 2 BetrKV tragen, und Posten der Hausgeldabrechnung lassen sich als „nicht umlagefähig“ kennzeichnen ([Hilfe](/hilfe#nebenkostenabrechnung)). Strom der Wohnung verteilt die App bei einem Mieterwechsel nach dem Stromzähler; im Angebot einer Neuvermietung steht er als eigener Betrag ([Hilfe](/hilfe#neuvermietung)). 

Im Mietvertrag tragen Sie sonstige Betriebskosten einzeln ein; in den Vertragsbedingungen einer Neuvermietung schlägt die App sie aus der letzten Abrechnung vor. Als Schlüssel wählen Sie Wohnfläche, Miteigentumsanteile oder „wie in der Eigentümergemeinschaft“, dazu Ausnahmen je Kostenart. Eine Vorgabe dafür hinterlegen Sie am Wohnobjekt. Die Klausel für neu entstehende Kosten ist wählbar und gilt nur für Kostenarten, die der Vertrag nennt ([Hilfe](/hilfe#mietvertrag)). Weicht eine Abrechnung vom Schlüssel im Vertrag ab, weist die App darauf hin.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ob sich Haushaltsstrom als „sonstige Betriebskosten“ umlegen lässt, ist nicht belegt. Holen Sie dazu Rat ein, bevor Sie so abrechnen ([Strom aus einer Anlage des Hauses](/wissen/strom-aus-anlage-im-haus)).
- Wartung und Reparatur stehen oft auf einer Rechnung. Umlegen dürfen Sie nur den Wartungsteil; lassen Sie ihn getrennt ausweisen.`,
    },
  ],
  quellen: [
    betrkv("1", "Betriebskosten", "Abs. 1 Satz 1 und 2, Abs. 2 Nr. 1 und 2"),
    betrkv("2", "Aufstellung der Betriebskosten", "Satz 1 Nr. 1–17"),
    bgb("556", "Vereinbarungen über Betriebskosten", "Abs. 1 und 5"),
    bgb("556a", "Abrechnungsmaßstab für Betriebskosten", "Abs. 1–3"),
    heizkostenv("2", "Vorrang vor rechtsgeschäftlichen Bestimmungen", "ganz"),
    bgb("560", "Veränderungen von Betriebskosten", "Abs. 1 und 4"),
    bgh("VIII ZR 167/03", "07.04.2004", 2003, "sonstige Betriebskosten einzeln benennen", "Gründe zu Nr. 17 (Dachrinnenreinigung)"),
    andere("BGH, Urteil vom 27.09.2006, VIII ZR 80/06 – neu entstehende Betriebskosten", "Rn. 10–14", "https://www.bundesgerichtshof.de/SharedDocs/Entscheidungen/DE/Zivilsenate/VIII_ZS/2006/VIII_ZR__80-06.pdf?__blob=publicationFile"),
    bgh("VIII ZR 252/12", "17.04.2013", 2012, "Grundsteuer der einzelnen Wohnung", "Rn. 7 und 8"),
    bgh("VIII ZR 137/15", "10.02.2016", 2015, "„die Betriebskosten“ genügt", "Leitsatz"),
    bgh("VIII ZR 379/20", "11.05.2022", 2020, "Miete von Rauchwarnmeldern", "Leitsatz"),
    bgh("VIII ZR 117/21", "05.10.2022", 2021, "Prüfung von Rauchwarnmeldern, Neukostenklausel", "Leitsatz b, Rn. 55"),
    sgb2("20", "Regelbedarf zur Sicherung des Lebensunterhalts", "Abs. 1 Satz 1"),
    wogg("9", "Miete", "Abs. 2 Satz 1 Nr. 3"),
  ],
};
