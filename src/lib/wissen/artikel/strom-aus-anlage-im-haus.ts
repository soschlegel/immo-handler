import { quellenVom, type WissenArtikel } from "../typ";

const { andere, betrkv, bgb, enwg, heizkostenv, sgb2 } = quellenVom("2026-12-26");

export const stromAusAnlageImHaus: WissenArtikel = {
  id: "strom-aus-anlage-im-haus",
  thema: "nebenkosten",
  titel: "Strom aus einer Anlage des Hauses",
  kurz: "Kommt der Wohnungsstrom aus einem Blockheizkraftwerk oder einer Solaranlage im Haus, ist das eine Stromlieferung. Bei Solarstrom darf sie nicht im Mietvertrag stehen, für Blockheizkraftwerke ist das nicht ausdrücklich geregelt.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "worum",
      titel: "Worum es geht",
      text: `Der Strom der Wohnung kommt nicht von einem Versorger, sondern aus einer Anlage des Hauses: einem **Blockheizkraftwerk**, das beim Heizen Strom erzeugt, oder einer **Solaranlage**. Betreiber ist oft die Eigentümergemeinschaft. Gemessen wird am Zähler der Wohnung, berechnet wird der Strom dem Eigentümer über die Hausgeldabrechnung.

Er muss dann klären, auf welcher Grundlage der Mieter zahlt. Die Betriebskosten sind dafür nicht selbstverständlich der richtige Ort.`,
    },
    {
      id: "betriebskosten",
      titel: "Ist Haushaltsstrom Betriebskosten?",
      text: `Die Liste der Betriebskosten nennt Strom nur für die Heizungsanlage und andere Anlagen sowie für Außenflächen und gemeinsam genutzte Räume (§ 2 Nr. 4 und 11 BetrKV). **Strom für die Wohnung selbst steht nicht darin.**

Übrig bleibt die Auffangnummer 17, „sonstige Betriebskosten“. Auch dafür müssen es Kosten sein, die dem Eigentümer durch das Eigentum oder den bestimmungsmäßigen Gebrauch des Gebäudes und seiner Anlagen laufend entstehen (§ 1 Abs. 1 Satz 1 BetrKV, § 556 Abs. 1 BGB). Ob der eigene Verbrauch eines Mieters darunter fällt, sagt der Wortlaut nicht; eine Entscheidung des BGH dazu ist hier nicht belegt. Von diesen Regeln darf der Vertrag nicht zum Nachteil des Mieters abweichen (§ 556 Abs. 5 BGB).`,
    },
    {
      id: "solar",
      titel: "Solarstrom: eigener Vertrag, nie im Mietvertrag",
      text: `**Mieterstrom.** Gemeint ist Strom aus **Solaranlagen** am Gebäude oder im Quartier (§ 21 Abs. 3 EEG). Dafür gilt (§ 42a EnWG):
- Der Stromvertrag darf nicht Bestandteil des Mietvertrags über Wohnraum sein, sonst ist er nichtig (Abs. 2 Satz 1 und 2). Ausnahmen gibt es etwa für Wohnraum zum vorübergehenden Gebrauch.
- Er muss die ganze Versorgung abdecken, auch wenn die Anlage nichts liefert (Abs. 2 Satz 6).
- Er bindet einen Verbraucher höchstens zwei Jahre und endet mit der Rückgabe der Wohnung (Abs. 3).
- Der Preis darf höchstens 90 Prozent des Grundversorgungstarifs betragen (Abs. 4).

**Gemeinschaftliche Gebäudeversorgung.** Auch sie gibt es nur für Strom aus **solarer Strahlungsenergie** (§ 3 Nr. 53 EnWG). Nötig sind ein Gebäudestromnutzungsvertrag und eine Messung im Viertelstundentakt (§ 42b Abs. 1 EnWG). Den Reststrom kauft jeder Mieter bei einem Lieferanten seiner Wahl (§ 42b Abs. 3 EnWG). Das Verbot, den Vertrag in den Mietvertrag aufzunehmen, gilt entsprechend (§ 42b Abs. 4 Nr. 3 EnWG). In einer Eigentümergemeinschaft kann ein Beschluss den Vertrag ersetzen (§ 42b Abs. 6 EnWG).`,
    },
    {
      id: "bhkw",
      titel: "Blockheizkraftwerk: keine eigene Regel",
      text: `Ein Blockheizkraftwerk mit Gas oder einem anderen Brennstoff ist keine Solaranlage. § 42a und § 42b EnWG gelten dafür nach ihrem Wortlaut nicht. Auch die Begründung zum Mieterstromgesetz trennt: Sie nennt Blockheizkraftwerke als gängige Praxis, lässt den gesetzlichen Mieterstrom aber nur für Solaranlagen gelten.

**Daraus folgt keine Freigabe.** Es bleibt eine Stromlieferung an einen Verbraucher:
- Ein **Vertrag über die Lieferung von Strom** muss viele Angaben enthalten, darunter Preis und Preisanpassung, Laufzeit, Kündigung, Abrechnung, Lieferantenwechsel und Schlichtungsstelle (§ 41 Abs. 1 EnWG). Ein kurzer Absatz im Mietvertrag leistet das nicht.
- **Andere Fristen als bei den Betriebskosten:** Energielieferanten müssen mindestens jährlich abrechnen (§ 40b Abs. 1 EnWG), und zwar spätestens sechs Wochen nach Ende des Zeitraums; ein Guthaben ist mit dem nächsten Abschlag zu verrechnen oder binnen zwei Wochen auszuzahlen (§ 40c Abs. 2 und 3 EnWG). Für Betriebskosten sind es zwölf Monate (§ 556 Abs. 3 BGB).
- **Vorauszahlung:** Sie richtet sich nach dem Verbrauch des vorigen Zeitraums oder dem vergleichbarer Kunden (§ 41b Abs. 3 EnWG).
- **Wechsel des Lieferanten:** Er darf den Mieter nichts extra kosten (§ 20a Abs. 3 EnWG).
- **Freie Wahl des Lieferanten:** Leitungen im Haus gelten nur dann als Kundenanlage, wenn sie jedem Lieferanten unabhängig von der Wahl des Mieters unentgeltlich offenstehen (§ 3 Nr. 65 Buchstabe d EnWG).
- **Anzeige bei der Bundesnetzagentur:** Wer Haushalte beliefert, muss das anzeigen, außer er beliefert sie nur innerhalb einer Kundenanlage (§ 5 Abs. 1 EnWG).

Ob Sie als Vermieter überhaupt Energielieferant im Sinn dieser Regeln sind, hängt davon ab, ob Ihre Tätigkeit auf den Vertrieb von Strom an Letztverbraucher ausgerichtet ist (§ 3 Nr. 94 EnWG). Für den Fall, dass Sie nur weiterberechnen, was die Gemeinschaft berechnet, ist hier keine Entscheidung belegt.

Mit dem Verbot bei Solarstrom wollte der Gesetzgeber die Freiheit der Mieter schützen, ihren Stromvertrag selbst zu wählen. Ob ein Gericht diesen Gedanken auf andere Anlagen überträgt, ist offen.`,
    },
    {
      id: "heizung",
      titel: "Strom und Wärme trennen",
      text: `Ein Blockheizkraftwerk verbraucht einen Brennstoff für beides. In die Heizkosten gehören nur die Kosten des „zur Wärmeerzeugung“ verbrauchten Brennstoffs und des Betriebs der Heizungsanlage (§ 7 Abs. 2 HeizkostenV). Der Anteil für den Strom muss also vorher heraus.

Wie dieser Anteil bestimmt wird, steht nicht in der Verordnung. Auf anerkannte Regeln der Technik verweist sie nur für die Aufteilung zwischen Heizung und Warmwasser (§ 9 Abs. 1 HeizkostenV). Wer den Strom bezahlt und zugleich den vollen Brennstoff über die Heizkosten, zahlt doppelt.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Fragen Sie die Hausverwaltung: Wer ist Stromlieferant, die Gemeinschaft oder Sie? Gibt es ein Muster für den Vertrag mit Mietern? Wie sind Brennstoffkosten zwischen Strom und Wärme geteilt?
- Führen Sie den Strom in Angebot und Abrechnung als eigenen Posten, nie in den Heizkosten. Jobcenter und Sozialamt zählen ihn nicht zur Miete (§ 20 Abs. 1 Satz 1 SGB II).
- Der sichere Weg ist ein eigener Stromvertrag, aufgesetzt von jemandem, der sich mit Energierecht auskennt. Regeln Sie den Strom im Mietvertrag, tragen Sie das Risiko: Beanstandet der Mieter den Posten, können Sie auf den Kosten sitzen bleiben.
- Der Mieter soll wissen, dass er einen anderen Lieferanten wählen kann.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Das Angebot einer [Neuvermietung](/interessenten) führt Haushaltsstrom als eigenen Betrag ([Hilfe](/hilfe#neuvermietung)).

**Ohne weitere Wahl sagt der Mietvertrag dazu nichts.** Die App zieht den Betrag von der Vorauszahlung ab und weist vor dem Erzeugen darauf hin.

**Mit dem Schalter „Strom der Wohnung aus einer Anlage des Hauses“** in den Vertragsbedingungen oder im Mietvertrag ([Hilfe](/hilfe#mietvertrag)) ist der Strom in der Vorauszahlung auf Betriebskosten enthalten, nicht in der für Heizung und Warmwasser. Ein kurzer Absatz im Vertrag sagt das: Zähler der Wohnung, Abrechnung nach Verbrauch zu den berechneten Kosten, freie Wahl des Lieferanten.
- Der Text ist ein Muster und nicht anwaltlich geprüft. Die Angaben nach § 41 Abs. 1 EnWG enthält er nicht.
- Er behandelt den Strom wie Betriebskosten, obwohl die Verordnung ihn nicht nennt. Ob das einer Prüfung standhält, ist offen.
- Für Solaranlagen ist er nicht gedacht. Nennt die Bezeichnung eine, erzeugt die App keinen Vertrag; ohne Bezeichnung kann sie es nicht erkennen.

**Mietangebot fürs Amt:** Der Strom steht dann in den kalten Nebenkosten, mit Anmerkung; die Bruttokaltmiete rechnet ohne ihn.

**Abrechnung:** In der [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN) steht der Strom als eigener Posten zwischen den übrigen. Regelt der Vertrag, den die App kennt, ihn nicht, weist sie darauf hin. Die Frist von sechs Wochen überwacht sie nicht.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ob Haushaltsstrom als „sonstige Betriebskosten“ vereinbart werden kann.
- Ob Strom aus einem Blockheizkraftwerk im Mietvertrag geregelt werden darf, ob der Absatz der App einer Prüfung standhält und welche Pflichten den vermietenden Eigentümer als Lieferanten treffen, wenn er den Strom selbst von der Gemeinschaft bezieht.
- Ob die Leitungen Ihres Hauses eine Kundenanlage sind. Rechtsprechung dazu ist hier nicht nachgelesen.
- Umsatzsteuer, Einspeisung und Förderung behandelt dieser Artikel nicht.`,
    },
  ],
  quellen: [
    betrkv("1", "Betriebskosten", "Abs. 1 Satz 1"),
    betrkv("2", "Aufstellung der Betriebskosten", "Nr. 4 Buchstabe a, Nr. 11 und 17"),
    bgb("556", "Vereinbarungen über Betriebskosten", "Abs. 1, 3 und 5"),
    enwg("3", "Begriffsbestimmungen", "Nr. 53 (Gebäudestromanlage), Nr. 65 (Kundenanlage), Nr. 94 (Stromlieferanten)"),
    enwg("5", "Anzeige der Energiebelieferung von Haushaltskunden", "Abs. 1 Satz 1"),
    enwg("20a", "Lieferantenwechsel", "Abs. 3"),
    enwg("40b", "Rechnungs- und Informationszeiträume", "Abs. 1"),
    enwg("40c", "Zeitpunkt und Fälligkeit von Energierechnungen", "Abs. 2 und 3"),
    enwg("41", "Energielieferverträge mit Letztverbrauchern", "Abs. 1"),
    enwg("41b", "Energielieferverträge mit Haushaltskunden außerhalb der Grundversorgung", "Abs. 3"),
    enwg("42a", "Mieterstromverträge", "Abs. 1 bis 4"),
    enwg("42b", "Gemeinschaftliche Gebäudeversorgung", "Abs. 1, 3, 4 und 6"),
    andere("§ 21 EEG 2023 – Einspeisevergütung und Mieterstromzuschlag", "Abs. 3", "https://www.gesetze-im-internet.de/eeg_2014/__21.html"),
    heizkostenv("7", "Verteilung der Kosten der Versorgung mit Wärme", "Abs. 2"),
    heizkostenv("9", "Verteilung bei verbundenen Anlagen", "Abs. 1"),
    sgb2("20", "Regelbedarf zur Sicherung des Lebensunterhalts", "Abs. 1 Satz 1"),
    andere("Bundestags-Drucksache 18/12355 – Begründung zum Mieterstromgesetz", "S. 17 (Solaranlagen und Blockheizkraftwerke), S. 25 f. (§ 42a Abs. 2 EnWG)", "https://dserver.bundestag.de/btd/18/123/1812355.pdf"),
  ],
};
