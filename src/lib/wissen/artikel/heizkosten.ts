import { quellenVom, type WissenArtikel } from "../typ";

const { heizkostenv } = quellenVom("2026-12-26");

export const heizkosten: WissenArtikel = {
  id: "heizkosten",
  thema: "nebenkosten",
  titel: "Heizkosten nach Verbrauch",
  kurz: "Bei einer Zentralheizung müssen Sie den Verbrauch erfassen und 50 bis 70 Prozent der Kosten danach verteilen. Geräte, die nicht aus der Ferne ablesbar sind, müssen bis Ende 2026 ersetzt sein.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Wann.** Die Verordnung gilt für zentrale Heizungs- und Warmwasseranlagen und für gelieferte Wärme (§ 1 Abs. 1 HeizkostenV), auch für vermietete Eigentumswohnungen (§ 1 Abs. 2 Nr. 3). Sie geht dem Mietvertrag vor – außer in Häusern mit höchstens zwei Wohnungen, von denen Sie eine selbst bewohnen (§ 2).

**Erfassen und verteilen.** Der Verbrauch jeder Wohnung ist zu erfassen (§ 4 Abs. 1). Mindestens 50 und höchstens 70 Prozent der Kosten werden nach Verbrauch verteilt, der Rest nach Fläche oder umbautem Raum (§ 7 Abs. 1, für Warmwasser § 8 Abs. 1). In Gebäuden, die den Wärmeschutz von 1994 nicht erreichen, eine Öl- oder Gasheizung und überwiegend gedämmte Leitungen haben, sind es genau 70 Prozent (§ 7 Abs. 1 Satz 2).

**Mieterwechsel.** Beim Auszug ist zwischenzulesen (§ 9b Abs. 1). Der Rest wird nach Gradtagen oder Tagen aufgeteilt (Abs. 2).

**Gerät ausgefallen.** Der Verbrauch wird aus Vergleichswerten ermittelt. Betrifft das mehr als 25 Prozent der Fläche, wird ganz nach Fläche verteilt (§ 9a).`,
    },
    {
      id: "fernablesung",
      titel: "Fernablesbare Geräte und monatliche Information",
      text: `**Frist Ende 2026.** Zähler und Heizkostenverteiler, die nicht aus der Ferne ablesbar sind, müssen bis zum **31. Dezember 2026** nachgerüstet oder ersetzt sein. Ausnahmen gibt es, wenn es technisch unmöglich ist oder zu einem unangemessenen Aufwand führen würde (§ 5 Abs. 3 HeizkostenV).

**Monatliche Information.** Sind fernablesbare Geräte eingebaut, bekommen die Nutzer jeden Monat ihren Verbrauch mitgeteilt (§ 6a Abs. 1 Nr. 2).

**Kürzungsrecht.** Der Nutzer darf seinen Anteil kürzen
- um 15 Prozent, wenn nicht nach Verbrauch abgerechnet wird,
- um 3 Prozent, wenn vorgeschriebene fernablesbare Geräte fehlen,
- um 3 Prozent, wenn die Informationen nach § 6a fehlen oder unvollständig sind (§ 12 Abs. 1 Satz 1–3).

**Eigentumswohnung.** Zwischen Ihnen und der Gemeinschaft gelten diese Kürzungen nicht (§ 12 Abs. 1 Satz 4). Ihrem Mieter gegenüber stehen Sie aber dem Gebäudeeigentümer gleich (§ 1 Abs. 2 Nr. 3); er darf kürzen. Über Anbringung und Auswahl der Geräte entscheidet die Gemeinschaft nach ihren Regeln (§ 3).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Fragen Sie den Messdienst oder die Hausverwaltung schriftlich, ob alle Geräte fernablesbar sind und wer die monatliche Information verschickt.
- Heizt jede Wohnung mit eigener Therme und eigenem Gasvertrag, brauchen Sie keine Heizkostenabrechnung. Eine Rolle spielt dann der [Anteil an den CO2-Kosten](/wissen/co2-kosten).
- Lassen Sie sich bei einem Mieterwechsel die Zwischenablesung bestätigen.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Wohnobjekt, Reiter „Geld“, halten Sie fest, ob die Verbrauchserfassung fernablesbar ist und wer die monatliche Information verschickt. Solange das offen ist, steht es unter „Was noch fehlt“ und an den Heizkosten der Nebenkostenabrechnung; gekürzt wird nie von selbst ([Hilfe](/hilfe#nebenkostenabrechnung)).

Die Verteilung nach Verbrauch rechnet der Messdienst; seine Abrechnung übernehmen Sie als Posten und hängen sie an ([Hilfe](/hilfe#nebenkostenabrechnung)). Bei einem Mieterwechsel teilt die App Heizkosten nach Zählerständen auf, ersatzweise nach Gradtagen. Für eine Neuvermietung ermittelt sie den Monatsbetrag für Heizung und Warmwasser aus der letzten Abrechnung ([Hilfe](/hilfe#neuvermietung)). Zählerstände erfassen Sie an der Einheit ([Hilfe](/hilfe#zaehler-uebergabe)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ausnahmen gibt es unter anderem für Gebäude mit sehr geringem Heizwärmebedarf und bei unverhältnismäßig hohen Kosten der Erfassung (§ 11). Ob sie für Ihr Haus gelten, klärt eine Fachkraft.
- Wärmepumpen: Seit Oktober 2025 muss der Verbrauch auch hier erfasst werden (§ 12 Abs. 3). Die Übergangsregeln sind für den Einzelfall zu prüfen.`,
    },
  ],
  quellen: [
    heizkostenv("1", "Anwendungsbereich", "Abs. 1 und 2"),
    heizkostenv("2", "Vorrang vor rechtsgeschäftlichen Bestimmungen", "ganz"),
    heizkostenv("3", "Anwendung auf das Wohnungseigentum", "Satz 2"),
    heizkostenv("4", "Pflicht zur Verbrauchserfassung", "Abs. 1 und 2"),
    heizkostenv("5", "Ausstattung zur Verbrauchserfassung", "Abs. 2 und 3"),
    heizkostenv("6a", "Abrechnungs- und Verbrauchsinformationen", "Abs. 1 Nr. 2"),
    heizkostenv("7", "Verteilung der Kosten der Versorgung mit Wärme", "Abs. 1"),
    heizkostenv("8", "Verteilung der Kosten der Versorgung mit Warmwasser", "Abs. 1"),
    heizkostenv("9a", "Kostenverteilung in Sonderfällen", "Abs. 1 und 2"),
    heizkostenv("9b", "Kostenaufteilung bei Nutzerwechsel", "Abs. 1 und 2"),
    heizkostenv("11", "Ausnahmen", "Abs. 1 Nr. 1"),
    heizkostenv("12", "Kürzungsrecht, Übergangsregelung", "Abs. 1, Abs. 3 Satz 1"),
  ],
};
