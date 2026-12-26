import { quellenVom, type WissenArtikel } from "../typ";

const { sgb2, bgb } = quellenVom("2026-12-26");

export const jobcenterDirektzahlung: WissenArtikel = {
  id: "jobcenter-direktzahlung",
  thema: "leistungsbezieher",
  titel: "Direktzahlung, Rückstände und späterer Leistungsbezug",
  kurz: "Auf Antrag des Mieters zahlt das Jobcenter direkt an Sie, bei Rückständen soll es das auch von sich aus tun. Schuldner der Miete bleibt immer der Mieter.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Auf Antrag des Mieters.** Beantragt es die leistungsberechtigte Person, geht der Betrag für Unterkunft und Heizung an den Vermieter (§ 22 Abs. 7 Satz 1 SGB II).

**Ohne Antrag.** Das Amt soll direkt zahlen, wenn die Miete sonst nicht sicher ankommt, insbesondere bei Mietrückständen, die eine außerordentliche Kündigung erlauben (Satz 2 und 3 Nr. 1). Der Mieter wird darüber schriftlich unterrichtet (letzter Satz des Absatzes).

**Nur, was bewilligt ist.** Gezahlt wird, soweit Leistungen für die Unterkunft bewilligt sind. Bei eigenem Einkommen oder einer Miete über der Grenze ist das weniger als die ganze Miete.

**Rückstände.** Mietschulden können übernommen werden, um die Wohnung zu sichern; droht sonst Wohnungslosigkeit, sollen sie es – in der Regel als Darlehen (§ 22 Abs. 8 SGB II).`,
    },
    {
      id: "spaeter",
      titel: "Wenn ein Mieter erst später Leistungen braucht",
      text: `Beispiel: Der Mieter zahlt zunächst selbst und braucht nach einigen Monaten Unterstützung, etwa weil das Einkommen in der Elternzeit sinkt.

- **Rechtzeitig beantragen.** Leistungen gibt es nicht für Zeiten vor dem Antrag; er wirkt auf den Ersten des Monats zurück (§ 37 Abs. 2 Satz 1 und 2 SGB II).
- **Karenzzeit.** Sie beginnt mit dem ersten Monat des Leistungsbezugs, nicht mit dem Mietbeginn. Danach und beim Eineinhalbfachen gelten die Grenzen aus [Welche Miete das Jobcenter anerkennt](/wissen/jobcenter-angemessene-miete).
- **Zusicherung.** Sie betrifft Personen, die beim Abschluss des Vertrags leistungsberechtigt sind. Ist der Bedarf schon absehbar, soll die Person vorher beim Amt nachfragen. Wer unter 25 ist und in der Absicht umzieht, Leistungen zu bekommen, geht leer aus (§ 22 Abs. 5 Satz 4 SGB II).
- **Wohngeld prüfen.** Reicht das Einkommen fast, kann [Wohngeld](/wissen/wohngeld) der passende Weg sein.`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Bitten Sie den Mieter, die Direktzahlung im Antrag anzukreuzen oder nachträglich zu beantragen. Lassen Sie sich eine Kopie geben.
- Eine Direktzahlung ist keine Bürgschaft des Amts: Endet die Leistung oder sinkt sie, muss der Mieter den Rest selbst zahlen (§ 535 Abs. 2 BGB).
- Prüfen Sie jeden Monat den Eingang. Reagieren Sie bei der ersten Lücke, nicht erst, wenn zwei Mieten fehlen.
- Kündigen Sie wegen Rückstands fristlos, kann die volle Zahlung oder die Verpflichtung einer öffentlichen Stelle die Kündigung noch unwirksam machen – bis zwei Monate, nachdem die Räumungsklage rechtshängig geworden ist (§ 569 Abs. 3 Nr. 2 BGB; nicht, wenn das in den zwei Jahren davor schon einmal so war).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Das Mietkonto am Mietverhältnis (Reiter „Geld“) zeigt je Monat Soll, Eingang und Rückstand, auch wenn Amt und Mieter getrennt zahlen ([Hilfe](/hilfe#miete-mietkonto)). Zahlungserinnerung und Mahnung erzeugt die App als PDF ([Hilfe](/hilfe#mahnwesen)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Das Gesetz nennt den Antrag des Mieters. Ein eigenes Antragsrecht des Vermieters steht dort nicht; üblich ist, das Amt auf Rückstände hinzuweisen (Praxis, nicht gesetzlich geregelt). Ob ein Vermieter daraus eigene Ansprüche hat, ist eine Frage für einen Anwalt.
- Welche Auskünfte das Amt Ihnen geben darf und von wem es zu viel gezahltes Geld zurückfordert, ist hier nicht nachgelesen.`,
    },
  ],
  quellen: [
    sgb2("22", "Bedarfe für Unterkunft und Heizung", "Abs. 5 Satz 4, Abs. 7 Satz 1–5, Abs. 8 Satz 1, 2 und 4"),
    sgb2("37", "Antragserfordernis", "Abs. 2 Satz 1 und 2"),
    bgb("535", "Inhalt und Hauptpflichten des Mietvertrags", "Abs. 2"),
    bgb("543", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 2 Satz 1 Nr. 3"),
    bgb("569", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 3 Nr. 2"),
  ],
};
