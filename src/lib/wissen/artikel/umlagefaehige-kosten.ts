import { quellenVom, type WissenArtikel } from "../typ";

const { betrkv, bgb, sgb2, wogg } = quellenVom("2026-12-26");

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
      id: "strom",
      titel: "Strom für die Wohnung selbst",
      text: `Die Liste nennt nur Strom für gemeinsame Flächen und Anlagen. Haushaltsstrom der Wohnung kommt nicht vor.

Am einfachsten schließt der Mieter dafür einen eigenen Vertrag mit einem Stromanbieter. Läuft der Strom über Ihren Zähler, sollten Sie das klar vereinbaren und je Wohnung einen eigenen Zwischenzähler haben.

**Folgen bei Leistungen:** Jobcenter und Wohngeldbehörde zählen Haushaltsstrom nicht zur Miete (§ 20 Abs. 1 Satz 1 SGB II, § 9 Abs. 2 Satz 1 Nr. 3 WoGG). Weisen Sie ihn deshalb immer als eigenen Posten aus.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Prüfen Sie zuerst Ihren Mietvertrag: Welche Kosten sind vereinbart?
- „Sonstige Betriebskosten“ (Nr. 17) sollten im Vertrag einzeln genannt sein, etwa Wartung von Rauchmeldern oder Dachrinnenreinigung (übliche Praxis nach der Rechtsprechung, hier nicht nachgelesen).
- Übernehmen Sie als Wohnungseigentümer die Hausgeldabrechnung nicht im Ganzen: Verwaltung, Instandhaltung und Erhaltungsrücklage müssen Sie herausnehmen.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Jeder Posten einer [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN) kann eine Kostenart nach § 2 BetrKV tragen, und Posten der Hausgeldabrechnung lassen sich als „nicht umlagefähig“ kennzeichnen ([Hilfe](/hilfe#nebenkostenabrechnung)). Strom der Wohnung verteilt die App bei einem Mieterwechsel nach dem Stromzähler.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ob sich Haushaltsstrom als „sonstige Betriebskosten“ umlegen lässt und welche Pflichten nach dem Energierecht Sie als Stromlieferant treffen, ist hier nicht belegt. Holen Sie dazu Rat ein, bevor Sie so abrechnen.
- Wartung und Reparatur stehen oft auf einer Rechnung. Umlegen dürfen Sie nur den Wartungsteil; lassen Sie ihn getrennt ausweisen.`,
    },
  ],
  quellen: [
    betrkv("1", "Betriebskosten", "Abs. 1 Satz 1 und 2, Abs. 2 Nr. 1 und 2"),
    betrkv("2", "Aufstellung der Betriebskosten", "Satz 1 Nr. 1–17"),
    bgb("556", "Vereinbarungen über Betriebskosten", "Abs. 1 und 5"),
    sgb2("20", "Regelbedarf zur Sicherung des Lebensunterhalts", "Abs. 1 Satz 1"),
    wogg("9", "Miete", "Abs. 2 Satz 1 Nr. 3"),
  ],
};
