import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, andere } = quellenVom("2026-12-29");

export const indexUndStaffelmiete: WissenArtikel = {
  id: "index-und-staffelmiete",
  thema: "miete",
  titel: "Index- und Staffelmiete",
  kurz: "Beide Formen legen künftige Änderungen schon im Vertrag fest. Eine Zustimmung ist dann nicht nötig, dafür entfällt die Erhöhung bis zur Vergleichsmiete.",
  stand: "2026-12-29",
  abschnitte: [
    {
      id: "staffel",
      titel: "Staffelmiete",
      text: `- Schriftlich vereinbart, mit der jeweiligen Miete oder Erhöhung **in Euro**, nicht in Prozent (§ 557a Abs. 1 BGB).
- Jede Staffel gilt mindestens ein Jahr. Erhöhungen auf die Vergleichsmiete und wegen Modernisierung sind solange ausgeschlossen (Abs. 2).
- Das Kündigungsrecht des Mieters kann höchstens vier Jahre ab der Vereinbarung ausgeschlossen werden (Abs. 3).
- Wo die Mietpreisbremse gilt, wird jede Staffel daran gemessen (Abs. 4).

Die neue Miete gilt mit ihrem Datum von selbst; ein Schreiben ist nicht vorgeschrieben.`,
    },
    {
      id: "index",
      titel: "Indexmiete",
      text: `- Schriftlich vereinbart; Maßstab ist der Preisindex des Statistischen Bundesamts für die Lebenshaltung aller privaten Haushalte (§ 557b Abs. 1 BGB), heute Verbraucherpreisindex genannt.
- Die Miete muss jeweils mindestens ein Jahr unverändert bleiben (Abs. 2 Satz 1). Ein Mindestabstand: Wer später anpasst, rechnet mit der ganzen Änderung seit dem letzten Stand. Eine Erhöhung nach § 558 BGB ist ausgeschlossen, eine wegen Modernisierung nur in engen Grenzen möglich (Abs. 2 Satz 2 und 3).
- Die Änderung tritt nicht von selbst ein: Sie erklären sie in Textform und nennen die Änderung des Index sowie die neue Miete oder die Erhöhung in Euro (Abs. 3 Satz 1 und 2).
- Zu zahlen ist sie ab dem übernächsten Monat nach dem Zugang (Abs. 3 Satz 3). Beispiel: Zugang am 18. Januar – neue Miete ab 1. März.
- Die Mietpreisbremse gilt nur für die Ausgangsmiete (Abs. 4).`,
    },
    {
      id: "aenderung",
      titel: "Beschlossen, aber noch nicht im Gesetz",
      text: `Der Bundestag hat am 17.12.2026 eine Begrenzung beschlossen: Steigt der Index innerhalb eines Jahres um mehr als 3 Prozent, zählt der Teil darüber nur zur Hälfte. Das soll in Gebieten mit abgesenkter Kappungsgrenze gelten. Rechenbeispiel: Aus 8 Prozent würden 5,5 Prozent.

Haben Sie länger als ein Jahr nicht angepasst, wirkt die Begrenzung nach der Begründung des Entwurfs für jedes Jahr einzeln, für angefangene Jahre anteilig. Wer wartet, steht also nicht schlechter da. Wie die Jahre zusammengerechnet werden, sagen weder der beschlossene Text noch die Begründung. Die App rechnet sie nacheinander, jedes auf dem Stand zu seinem Beginn – das ist eine **Annahme der App**. Prüfen Sie das Ergebnis selbst, bevor Sie die Erklärung verschicken.

Am 29.12.2026 stand die Regel noch nicht im Gesetzestext. Sie gilt erst nach der Verkündung; prüfen Sie das, bevor Sie eine größere Anpassung erklären.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- **Staffel:** planbar, aber starr. Setzen Sie die Beträge nicht zu knapp und nicht über dem, was die Mietpreisbremse erlaubt.
- **Index:** folgt der Inflation. Vergessen Sie die Erklärung nicht – rückwirkend geht es nicht.
- Prüfen Sie bei einem übernommenen Vertrag zuerst, welche Form vereinbart ist. Davon hängt ab, ob ein [Verlangen nach Vergleichsmiete](/wissen/mieterhoehung-vergleichsmiete) überhaupt möglich ist.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Mietverhältnis stellen Sie die Art der Mietanpassung ein. Staffeln erfassen Sie auf einmal als künftige Mietstufen; bei der Indexmiete rechnet die App aus zwei Indexständen die neue Miete und erzeugt die Erklärung ([Hilfe](/hilfe#mieterhoehung)). Die beschlossene Begrenzung ist vorbereitet und abgeschaltet, bis ein Administrator unter [Einstellungen](/einstellungen) das Datum einträgt.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Die aktuellen Indexwerte veröffentlicht das Statistische Bundesamt. Achten Sie auf dasselbe Basisjahr für beide Werte.
- Fehlerhafte Klauseln – etwa Staffeln in Prozent – sind in der Regel unwirksam. Was dann gilt, klärt ein Anwalt.`,
    },
  ],
  quellen: [
    bgb("557a", "Staffelmiete", "Abs. 1–5"),
    bgb("557b", "Indexmiete", "Abs. 1–5"),
    andere("Deutscher Bundestag, Drucksache 21/6807 – Gesetzentwurf zum Mietrecht", "Begründung zu Artikel 1 Nr. 9 Buchstabe b, S. 25 (je Jahr einzeln, anteilig)", "https://dserver.bundestag.de/btd/21/068/2106807.pdf"),
    andere("Deutscher Bundestag, Drucksache 21/9936 – Beschlussempfehlung zum Mietrecht", "Artikel 1 Nr. 9 (§ 557b Abs. 4 neu), Artikel 2 Nr. 1 Abs. 2, Artikel 5", "https://dserver.bundestag.de/btd/21/099/2109936.pdf"),
    andere("Deutscher Bundestag, Bericht zur Abstimmung vom 17.12.2026", "Annahme in der Fassung der Drucksache 21/9936", "https://www.bundestag.de/dokumente/textarchiv/2026/kw51-de-mietrecht-1245302"),
  ],
};
