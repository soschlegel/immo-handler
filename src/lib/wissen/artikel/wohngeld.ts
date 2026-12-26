import { quellenVom, type WissenArtikel } from "../typ";

const { wogg, wogv, sgb2, andere } = quellenVom("2026-12-26");

export const wohngeld: WissenArtikel = {
  id: "wohngeld",
  thema: "leistungsbezieher",
  titel: "Wohngeld: wer zahlt und was Sie beitragen",
  kurz: "Wohngeld ist ein Zuschuss für Haushalte mit eigenem, aber geringem Einkommen. Es kommt von der Wohngeldbehörde, nicht vom Jobcenter, und schließt dessen Leistungen aus.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Andere Stelle.** Zuständig ist die Wohngeldbehörde; welche das ist, bestimmt das Land (§ 24 Abs. 1 WoGG). Der Antrag beim Jobcenter ersetzt den Wohngeldantrag nicht.

**Entweder oder.** Wer Grundsicherungsgeld, Hilfe zum Lebensunterhalt oder Grundsicherung im Alter bekommt und dabei Wohnkosten berücksichtigt werden, ist vom Wohngeld ausgeschlossen (§ 7 Abs. 1 Satz 1 WoGG). Umgekehrt muss Wohngeld beim Jobcenter nur vorgehen, wenn es die Hilfebedürftigkeit der ganzen Bedarfsgemeinschaft für mindestens drei Monate beseitigt (§ 12a Satz 2 Nr. 2 SGB II).

**Welche Miete zählt.** Die Miete einschließlich Umlagen, aber **ohne** Heizung und Warmwasser, Haushaltsenergie, Garage oder Stellplatz und Zusatzleistungen (§ 9 WoGG). Für die Heizung gibt es einen eigenen festen Betrag nach Haushaltsgröße (§ 12 Abs. 6 WoGG).

**Höchstbetrag.** Berücksichtigt wird die Miete nur bis zu einem Höchstbetrag. Er hängt von der Zahl der Haushaltsmitglieder und der Mietenstufe der Gemeinde ab, dazu kommt eine Klimakomponente (§ 11 Abs. 1, § 12 Abs. 1, 2 und 7 WoGG). Eine höhere Miete schließt Wohngeld nicht aus; der Teil darüber zählt nur nicht mit.

**Zeitraum.** Bewilligt wird in der Regel für zwölf Monate ab dem Monat des Antrags (§ 25 Abs. 1 und 2 WoGG).

**Wohin das Geld geht.** An die wohngeldberechtigte Person; mit deren schriftlicher Einwilligung oder wenn es im Einzelfall geboten ist, auch an den Vermieter (§ 26 Abs. 1 WoGG).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- **Mietbescheinigung.** Verlangt die Wohngeldbehörde Auskunft über Höhe und Zusammensetzung der Miete, müssen Sie sie geben (§ 23 Abs. 3 WoGG). In der Praxis bringt der Mieter dafür einen Vordruck „Mietbescheinigung“ mit; der Vordruck selbst ist nicht gesetzlich geregelt.
- Tragen Sie Kaltmiete, kalte Betriebskosten, Heizung, Warmwasser, Strom und Stellplatz einzeln ein. Was sich nicht trennen lässt, zieht die Behörde pauschal ab (§ 9 Abs. 2 Satz 2 WoGG).
- **Nach einer Mieterhöhung:** Steigt die zu berücksichtigende Miete um mehr als 10 Prozent, kann der Mieter im laufenden Zeitraum mehr Wohngeld beantragen (§ 27 Abs. 1 WoGG). Ein Hinweis darauf hilft beiden Seiten.`,
    },
    {
      id: "vergleich",
      titel: "Jobcenter und Wohngeld im Vergleich",
      text: `- **Wer:** Jobcenter – hilfebedürftige Haushalte (§ 7 Abs. 1 SGB II). Wohngeld – Haushalte, die ihren übrigen Lebensunterhalt selbst decken und für die Wohnung Unterstützung brauchen.
- **Was:** Jobcenter – Lebensunterhalt und anerkannte Wohnkosten. Wohngeld – ein Zuschuss zur Miete (§ 1 Abs. 2 WoGG).
- **Vor dem Einzug:** Jobcenter – Zusicherung einholen. Wohngeld – eine Zusicherung sieht das Gesetz nicht vor; berechtigt ist, wer Wohnraum gemietet hat und selbst nutzt (§ 3 Abs. 1 WoGG).
- **Ihre Unterlagen:** in beiden Fällen dieselben Zahlen, aber auf dem Vordruck der jeweiligen Stelle.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `**Vor dem Einzug:** Das Angebot der [Neuvermietung](/interessenten) führt kalte Nebenkosten, Heizung mit Warmwasser und Haushaltsstrom getrennt. Das Mietangebot als PDF nennt diese Beträge und hilft beim Schätzen; es ersetzt keine Mietbescheinigung ([Hilfe](/hilfe#neuvermietung)).

**Im laufenden Mietverhältnis:** Miete und Vorauszahlung stehen am Mietverhältnis, die Verteilung auf kalte Kosten und Heizung in der letzten [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN). Den Vordruck der Wohngeldbehörde füllt die App nicht aus.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Die Mietenstufe Ihrer Gemeinde steht in der Anlage zur Wohngeldverordnung, die Höchstbeträge in Anlage 1 zum Wohngeldgesetz. Ist die Gemeinde dort nicht genannt, gilt die Stufe des Kreises.
- Ob und wie viel Wohngeld herauskommt, hängt vor allem vom Einkommen ab. Dafür gibt es amtliche Wohngeldrechner; verbindlich ist nur der Bescheid.`,
    },
  ],
  quellen: [
    wogg("1", "Zweck des Wohngeldes", "Abs. 1 und 2"),
    wogg("3", "Wohngeldberechtigung", "Abs. 1 Satz 1"),
    wogg("7", "Ausschluss vom Wohngeld", "Abs. 1 Satz 1 Nr. 1, 5 und 6"),
    wogg("9", "Miete", "Abs. 1 und 2"),
    wogg("11", "Zu berücksichtigende Miete und Belastung", "Abs. 1 Satz 1"),
    wogg("12", "Höchstbeträge für Miete und Belastung", "Abs. 1, 2, 5, 6 und 7"),
    wogg("22", "Wohngeldantrag", "Abs. 1"),
    wogg("23", "Auskunftspflicht", "Abs. 3"),
    wogg("24", "Wohngeldbehörde und Entscheidung", "Abs. 1"),
    wogg("25", "Bewilligungszeitraum", "Abs. 1 und 2"),
    wogg("26", "Zahlung des Wohngeldes", "Abs. 1 Satz 1 und 2"),
    wogg("27", "Änderung des Wohngeldes", "Abs. 1 Satz 1 Nr. 2"),
    wogv("1", "Anwendungsbereich", "Abs. 3 (Mietenstufen in der Anlage)"),
    andere("Anlage zur Wohngeldverordnung – Mietenstufen der Gemeinden", "Vorbemerkung zu Gemeinden ohne eigene Zeile", "https://www.gesetze-im-internet.de/wogv/anlage.html"),
    sgb2("7", "Leistungsberechtigte", "Abs. 1 Satz 1"),
    sgb2("12a", "Vorrangige Leistungen", "Satz 2 Nr. 2"),
  ],
};
