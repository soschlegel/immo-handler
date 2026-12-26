import { quellenVom, type WissenArtikel } from "../typ";

const { bgb } = quellenVom("2026-12-26");

export const eigentuemerwechsel: WissenArtikel = {
  id: "eigentuemerwechsel",
  thema: "vertrag",
  titel: "Vermietete Wohnung kaufen oder verkaufen",
  kurz: "Wer eine vermietete Wohnung kauft, übernimmt den Mietvertrag, wie er ist – samt Kaution. Ein neuer Vertrag ist weder nötig noch erzwingbar.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Kauf bricht nicht Miete.** Wird die Wohnung nach dem Einzug des Mieters veräußert, tritt der Erwerber an die Stelle des Vermieters. Er übernimmt die Rechte und Pflichten, die sich während der Dauer seines Eigentums ergeben (§ 566 Abs. 1 BGB).

**Ab wann.** Entscheidend ist das Eigentum, also die Eintragung im Grundbuch, nicht der Kaufvertrag (§ 873 Abs. 1 BGB). Der wirtschaftliche Übergang („Besitz, Nutzen, Lasten“) steht im Kaufvertrag und liegt meist früher; er wirkt zwischen Käufer und Verkäufer.

**Kaution.** Der Erwerber tritt auch in die Rechte und Pflichten aus der Mietsicherheit ein. Kann der Mieter sie am Ende von ihm nicht bekommen, muss der frühere Vermieter einstehen (§ 566a BGB).

**Haftung des Verkäufers.** Erfüllt der Käufer seine Pflichten nicht, haftet der Verkäufer wie ein Bürge. Davon wird er frei, wenn er dem Mieter den Eigentumsübergang mitteilt und dieser nicht zum ersten zulässigen Termin kündigt (§ 566 Abs. 2 BGB).

**Zahlung an den Falschen.** Weiß der Mieter noch nichts vom Verkauf, schützt ihn das Gesetz: Seine Zahlung an den alten Vermieter gilt für den Monat, in dem er davon erfährt, nach dem 15. auch für den Folgemonat (§ 566c BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `**Beim Kauf**
- Lassen Sie sich geben: Mietvertrag mit allen Nachträgen, Stand der Miete und letzte Erhöhung, Kautionsnachweis, letzte Nebenkostenabrechnungen, Zählerstände, laufende Mängel und Schriftwechsel.
- Regeln Sie im Kaufvertrag, wer welches Jahr abrechnet und wie die Kaution übergeben wird.
- Mündliche Absprachen und frühere Mieterhöhungen gelten weiter. Fristen für die nächste Erhöhung beginnen nicht neu.

**Beim Verkauf**
- Teilen Sie dem Mieter den Eigentumsübergang schriftlich mit, sobald er eingetragen ist, und geben Sie die Kaution nachweisbar weiter.

**In beiden Fällen:** Ein Schreiben, das Verkäufer und Käufer gemeinsam unterschreiben und das neue Konto nennt, erspart Rückfragen (übliche Praxis).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Einen übernommenen Vertrag kennzeichnen Sie am Mietverhältnis als außerhalb der App erstellt; dann fragt die App nicht nach einem neuen ([Hilfe](/hilfe#mietvertrag)). Als Mietbeginn tragen Sie den ursprünglichen ein, damit Kündigungs- und Erhöhungsfristen stimmen. Für das Mietkonto gibt es „Konto führen ab …“ ([Hilfe](/hilfe#miete-mietkonto)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Wer gegenüber dem Mieter ein Abrechnungsjahr abrechnen muss, das vor dem Eigentumswechsel endete, sagt § 566 BGB nicht ausdrücklich. Dazu gibt es Rechtsprechung; klären Sie es im Kaufvertrag oder mit einem Anwalt.
- Wird vor dem Einzug des Mieters verkauft, gilt die Regel nur, wenn der Käufer dem Verkäufer gegenüber die Pflichten aus dem Mietvertrag übernommen hat (§ 567a BGB).
- Wurde ein Mehrfamilienhaus nach dem Einzug des Mieters in Eigentumswohnungen aufgeteilt, gelten für Vorkaufsrecht und Kündigung eigene Regeln (§§ 577, 577a BGB; hier nicht behandelt).`,
    },
  ],
  quellen: [
    bgb("566", "Kauf bricht nicht Miete", "Abs. 1 und 2"),
    bgb("566a", "Mietsicherheit", "Satz 1 und 2"),
    bgb("566c", "Vereinbarung zwischen Mieter und Vermieter über die Miete", "Satz 1 und 2"),
    bgb("567a", "Veräußerung oder Belastung vor der Überlassung des Wohnraums", "ganz"),
    bgb("873", "Erwerb durch Einigung und Eintragung", "Abs. 1"),
  ],
};
