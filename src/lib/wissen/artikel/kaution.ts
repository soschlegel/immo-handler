import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, sgb2 } = quellenVom("2026-12-26");

export const kaution: WissenArtikel = {
  id: "kaution",
  thema: "nebenkosten",
  titel: "Kaution: Höhe, Raten, Anlage, Rückgabe",
  kurz: "Höchstens drei Kaltmieten, auf Wunsch des Mieters in drei Raten, getrennt vom eigenen Geld angelegt. Eine feste Frist für die Rückzahlung nennt das Gesetz nicht.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Höhe.** Höchstens das Dreifache der Monatsmiete ohne Betriebskosten, gleich ob Pauschale oder Vorauszahlung (§ 551 Abs. 1 BGB).

**Drei Raten.** Eine Geldsumme darf der Mieter in drei gleichen Monatsraten zahlen: die erste zu Beginn des Mietverhältnisses, die weiteren mit den beiden folgenden Mieten (Abs. 2).

**Anlage.** Sie müssen das Geld bei einem Kreditinstitut zum üblichen Zinssatz für Spareinlagen mit dreimonatiger Kündigungsfrist anlegen, getrennt von Ihrem Vermögen. Eine andere Anlageform können Sie vereinbaren. Zinsen und andere Erträge stehen dem Mieter zu und erhöhen die Sicherheit (Abs. 3).

**Keine Abweichung** zum Nachteil des Mieters (Abs. 4).`,
    },
    {
      id: "nicht-gezahlt",
      titel: "Wenn sie nicht gezahlt wird",
      text: `Ist der Mieter mit der Sicherheit in Höhe von zwei Monatsmieten ohne Betriebskosten im Verzug, ist das ein wichtiger Grund für eine fristlose Kündigung; eine Abmahnung ist dafür nicht nötig (§ 569 Abs. 2a BGB). Zahlt er vor der Kündigung alles nach, ist sie ausgeschlossen.`,
    },
    {
      id: "rueckgabe",
      titel: "Am Ende des Mietverhältnisses",
      text: `**Wann zurückzahlen?** Eine feste Frist steht nicht im Gesetz. Üblich ist, dass Sie nach der Rückgabe eine angemessene Zeit zum Prüfen haben und für eine noch offene Nebenkostenabrechnung einen angemessenen Teil behalten (Praxis nach der Rechtsprechung, hier nicht nachgelesen).

**Schäden schnell geltend machen.** Ansprüche wegen Verschlechterung der Wohnung verjähren in **sechs Monaten**, nachdem Sie die Wohnung zurückbekommen haben (§ 548 Abs. 1 BGB).

**Nach einem Verkauf** schuldet der neue Eigentümer die Rückgabe, hilfsweise der frühere (§ 566a BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Rechnen Sie die Grenze mit der Kaltmiete, nicht mit der Warmmiete.
- Machen Sie die Schlüsselübergabe nicht von der ganzen Kaution abhängig, wenn der Mieter in Raten zahlen will.
- Legen Sie das Geld auf ein eigenes Kautionskonto, nicht auf Ihr Girokonto.
- Zahlt das Jobcenter die Kaution, ist das in der Regel ein Darlehen an den Mieter und muss vorher zugesichert sein (§ 22 Abs. 6 SGB II).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Mietverhältnis sehen Sie vereinbarten Betrag, Raten mit Fälligkeit, Anlage, Zinsen und Einbehalte. „Kaution abrechnen“ führt beim Auszug durch die Abrechnung und erzeugt das Schreiben ([Hilfe](/hilfe#kaution)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Wie lange Sie prüfen und wie viel Sie für Nebenkosten behalten dürfen, hängt vom Einzelfall ab.
- Bei Bürgschaft oder Versicherung statt Geld gelten Höhe und Verbot der Abweichung ebenso; Raten und Anlage passen darauf nicht.
- Eine Kündigung wegen fehlender Kaution sollten Sie nicht ohne Rat aussprechen.`,
    },
  ],
  quellen: [
    bgb("551", "Begrenzung und Anlage von Mietsicherheiten", "Abs. 1–4"),
    bgb("569", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 2a"),
    bgb("543", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 2 Satz 2"),
    bgb("548", "Verjährung der Ersatzansprüche und des Wegnahmerechts", "Abs. 1"),
    bgb("566a", "Mietsicherheit", "Satz 1 und 2"),
    sgb2("22", "Bedarfe für Unterkunft und Heizung", "Abs. 6 Satz 1 und 3"),
  ],
};
