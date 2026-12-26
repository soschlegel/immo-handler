import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, bgh, andere } = quellenVom("2026-12-26");

export const schoenheitsreparaturen: WissenArtikel = {
  id: "schoenheitsreparaturen",
  thema: "vertrag",
  titel: "Schönheitsreparaturen: wer streicht",
  kurz: "Nach dem Gesetz ist Streichen Sache des Vermieters. Der Mietvertrag kann es auf den Mieter übertragen, aber nur in engen Grenzen – „alle drei Jahre“ geht nicht.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Ausgangspunkt.** Sie müssen die Wohnung während der Mietzeit in einem zum vertragsgemäßen Gebrauch geeigneten Zustand erhalten (§ 535 Abs. 1 Satz 2 BGB). Dazu gehören auch Schönheitsreparaturen. Normale Abnutzung muss der Mieter nicht ersetzen (§ 538 BGB).

**Was dazugehört.** Tapezieren und Streichen von Wänden und Decken, Streichen von Fußböden, Heizkörpern und Heizrohren, Innentüren sowie Fenstern und Außentüren von innen (§ 28 Abs. 4 Satz 3 der Zweiten Berechnungsverordnung). Der BGH wendet diese Beschreibung auch auf frei vermietete Wohnungen an; der Außenanstrich gehört nicht dazu (VIII ZR 210/08).

**Übertragung auf den Mieter.** Sie ist durch Vertrag möglich. Steht sie in einem Formular- oder Mustervertrag, darf sie den Mieter nicht unangemessen benachteiligen (§ 307 Abs. 1 BGB). Daran scheitern viele ältere Klauseln.`,
    },
    {
      id: "grenzen",
      titel: "Wo der BGH die Grenze zieht",
      text: `Unwirksam sind in Formularverträgen
- **starre Fristen:** Pflicht zum Streichen nach festen Jahren, ohne Rücksicht auf den Zustand (VIII ZR 361/03). Es genügt schon, dass die Fristen ohne jeden Zusatz genannt sind (VIII ZR 178/05).
- **Übertragung bei unrenoviert übergebener Wohnung,** wenn der Mieter dafür keinen angemessenen Ausgleich bekommt (VIII ZR 185/14). Maßgeblich ist der Gesamteindruck: Wirkt die Wohnung renoviert? Eine Absprache nur zwischen altem und neuem Mieter ändert daran nichts (VIII ZR 277/16).
- **anteilige Kosten beim Auszug** für noch nicht fällige Arbeiten, sogenannte Quotenabgeltung (VIII ZR 242/13).
- **Endrenovierung:** Renovieren beim Auszug, gleich wann zuletzt gestrichen wurde (VIII ZR 316/06).`,
    },
    {
      id: "folge",
      titel: "Wenn die Klausel unwirksam ist",
      text: `Der übrige Vertrag bleibt bestehen; an die Stelle der Klausel tritt das Gesetz (§ 306 Abs. 1 und 2 BGB). Dann sind **Sie** für Schönheitsreparaturen zuständig.

War die Wohnung beim Einzug unrenoviert, schulden Sie nur diesen Zustand. Hat er sich wesentlich verschlechtert, kann der Mieter eine Renovierung verlangen, muss sich dann aber angemessen beteiligen, in der Regel zur Hälfte (VIII ZR 163/18, VIII ZR 270/18).`,
    },
    {
      id: "kleinreparaturen",
      titel: "Kleinreparaturen sind etwas anderes",
      text: `Kleine Reparaturen an Dingen, die der Mieter ständig benutzt, etwa Wasserhähne, Schalter oder Fenstergriffe, kann der Mustervertrag auf ihn übertragen – aber nur die **Kosten**, und nur begrenzt. Ein Gesetz mit Beträgen gibt es nicht.
- **Zwei Grenzen sind Pflicht:** Die Klausel muss auf bestimmte Gegenstände und der Höhe nach beschränkt sein, sonst ist sie unwirksam (VIII ZR 343/08). Zur Höhe gehören eine Grenze je Reparatur und eine für das Jahr; das verlangt der BGH seit 1989 (BGHZ 108, 1).
- **Je Reparatur:** Einen Betrag in Euro hat der BGH nicht festgelegt. In der Praxis gelten 75 bis 100 € als üblich. Über 120 € haben Amtsgerichte verschieden geurteilt: Neukölln hielt den Betrag 2013 für zulässig, Bingen im selben Jahr für unwirksam.
- **Je Jahr:** Der BGH ließ die Höhe offen und nannte 1989 als Vorschläge des Schrifttums 300 DM bis 8 Prozent der Jahresmiete.

Die Beträge sind Richtwerte der Praxis, keine sicheren Grenzen. Die Urteile vor 2000 und die der Amtsgerichte lagen nur als Abschrift vor, nicht in der amtlichen Fassung.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Wer in einer früheren Wohnung „alle x Jahre“ streichen musste, hatte vermutlich eine starre Klausel. In einen neuen Vertrag gehört sie nicht.
- **Sie übergeben frisch renoviert?** Dann können Sie laufende Schönheitsreparaturen übertragen, fällig nach dem tatsächlichen Zustand.
- **Sie übergeben unrenoviert?** Dann bleibt das Streichen bei Ihnen, außer Sie gleichen es angemessen aus.
- Halten Sie den Zustand beim Einzug im Übergabeprotokoll und mit Fotos fest. Dass die Wohnung unrenoviert war, muss der Mieter beweisen, einen Ausgleich dagegen Sie (VIII ZR 185/14).
- Schäden sind etwas anderes als Abnutzung: Für sie haftet der Mieter unabhängig von dieser Klausel, wenn er sie zu vertreten hat.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Der Mietvertrag der App kennt zwei Fassungen ([Hilfe](/hilfe#mietvertrag)):
- **Gesetzliche Regelung** (Vorgabe): Sie sind zuständig, der Mieter muss nicht renovieren.
- **Mieter übernimmt laufende Schönheitsreparaturen:** nur wählbar, wenn die Wohnung renoviert übergeben wird. Fällig nach dem Grad der Abnutzung, ohne feste Fristen, ohne Endrenovierung und ohne anteilige Kosten.

Getrennt davon gibt es eine wahlweise Klausel für **Kleinreparaturen**, mit einer Grenze je Reparatur und einer je Jahr. Über 100 € je Reparatur und über 8 Prozent der Jahresgrundmiete warnt die App. Den Zustand beim Einzug hält das Übergabeprotokoll fest ([Hilfe](/hilfe#zaehler-uebergabe)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ob die Klausel in einem bestehenden oder übernommenen Vertrag wirksam ist, hängt vom genauen Wortlaut ab. Lassen Sie sie prüfen, bevor Sie vom Mieter eine Renovierung oder Geld verlangen.
- Wie hoch ein „angemessener Ausgleich“ sein muss, richtet sich nach dem Einzelfall.
- Welcher Betrag je Reparatur heute noch zulässig ist, hat der BGH nicht entschieden. Je niedriger, desto sicherer.
- Einzeln ausgehandelte Vereinbarungen werden anders beurteilt als Formulartexte. Die Hürden dafür sind hoch; auch der Mustervertrag der App ist ein Formulartext.`,
    },
  ],
  quellen: [
    bgb("535", "Inhalt und Hauptpflichten des Mietvertrags", "Abs. 1 Satz 2"),
    bgb("538", "Abnutzung der Mietsache durch vertragsgemäßen Gebrauch", "ganz"),
    bgb("306", "Rechtsfolgen bei Nichteinbeziehung und Unwirksamkeit", "Abs. 1 und 2"),
    bgb("307", "Inhaltskontrolle", "Abs. 1 und 2"),
    andere("§ 28 Zweite Berechnungsverordnung – Instandhaltungskosten", "Abs. 4 Satz 3", "https://www.gesetze-im-internet.de/bvo_2/__28.html"),
    bgh("VIII ZR 361/03", "23.06.2004", 2003, "starrer Fristenplan", "Leitsatz und Gründe zu § 307 BGB"),
    bgh("VIII ZR 178/05", "05.04.2006", 2005, "Fristen ohne jeden Zusatz", "Leitsatz a"),
    bgh("VIII ZR 316/06", "12.09.2007", 2006, "Endrenovierung", "Leitsatz, Rn. 12 und 13"),
    bgh("VIII ZR 210/08", "18.02.2009", 2008, "Begriff der Schönheitsreparaturen", "Leitsatz a"),
    bgh("VIII ZR 343/08", "10.02.2010", 2008, "Grenzen für Reparaturklauseln", "Rn. 36"),
    bgh("VIII ZR 185/14", "18.03.2015", 2014, "unrenoviert übergebene Wohnung", "Leitsätze a, b und d"),
    bgh("VIII ZR 242/13", "18.03.2015", 2013, "Quotenabgeltung", "Leitsatz"),
    bgh("VIII ZR 277/16", "22.08.2018", 2016, "Absprache zwischen altem und neuem Mieter", "Leitsatz"),
    bgh("VIII ZR 163/18", "08.07.2020", 2018, "Renovierung durch den Vermieter, Kostenbeteiligung", "Leitsätze a und b"),
    bgh("VIII ZR 270/18", "08.07.2020", 2018, "Renovierung durch den Vermieter, Kostenbeteiligung", "Leitsätze a und b"),
  ],
};
