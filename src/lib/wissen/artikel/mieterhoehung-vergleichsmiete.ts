import { quellenVom, type WissenArtikel } from "../typ";

const { bgb } = quellenVom("2026-12-26");

export const mieterhoehungVergleichsmiete: WissenArtikel = {
  id: "mieterhoehung-vergleichsmiete",
  thema: "miete",
  titel: "Mieterhöhung bis zur Vergleichsmiete",
  kurz: "Im laufenden Mietverhältnis brauchen Sie die Zustimmung des Mieters. Grenzen sind die ortsübliche Vergleichsmiete und die Kappungsgrenze; frühestens nach 15 Monaten gilt eine neue Miete.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Zwei Obergrenzen**
- **Vergleichsmiete:** höchstens die ortsübliche Vergleichsmiete. Sie wird aus den üblichen Mieten der letzten sechs Jahre für vergleichbaren Wohnraum gebildet (§ 558 Abs. 1 und 2 BGB).
- **Kappungsgrenze:** höchstens 20 Prozent in drei Jahren. In Gebieten, die das Land per Verordnung bestimmt hat, sind es 15 Prozent (§ 558 Abs. 3 BGB). Eine solche Verordnung gilt jeweils höchstens fünf Jahre.

**Zeitlicher Abstand.** Das Verlangen ist frühestens ein Jahr nach der letzten Erhöhung möglich, und die Miete muss beim Eintritt der Erhöhung 15 Monate unverändert sein (§ 558 Abs. 1 Satz 1 und 2 BGB).

**Was nicht zählt.** Erhöhungen wegen Modernisierung oder Betriebskosten (§§ 559 bis 560 BGB) bleiben bei Abstand und Kappungsgrenze außer Betracht.`,
    },
    {
      id: "ablauf",
      titel: "Form und Fristen",
      text: `**Textform mit Begründung.** Das Verlangen muss in Textform erklärt und begründet werden (§ 558a Abs. 1 BGB). Üblich sind Mietspiegel, Auskunft aus einer Mietdatenbank, Sachverständigengutachten oder mindestens drei vergleichbare Wohnungen (Abs. 2). Gibt es einen qualifizierten Mietspiegel mit Angaben für die Wohnung, müssen Sie diese immer mitteilen, auch wenn Sie anders begründen (Abs. 3).

**Bedenkzeit.** Der Mieter kann bis zum Ablauf des zweiten Kalendermonats nach dem Zugang zustimmen. Tut er es nicht, haben Sie drei weitere Monate Zeit für eine Klage auf Zustimmung (§ 558b Abs. 2 BGB).

**Beginn.** Stimmt er zu, gilt die neue Miete ab dem dritten Kalendermonat nach dem Zugang (§ 558b Abs. 1 BGB). Beispiel: Zugang am 18. Januar – Zustimmung bis 31. März – neue Miete ab 1. April.

**Sonderkündigung.** Der Mieter kann nach Zugang bis zum Ablauf des zweiten Monats außerordentlich zum Ablauf des übernächsten Monats kündigen; dann tritt die Erhöhung nicht ein (§ 561 Abs. 1 BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Zahlt der Mieter einfach weiter die alte Miete, ist das keine Zustimmung. Die neue Miete schuldet er erst, soweit er zustimmt.
- Eine Zustimmung nur zum Teil ist möglich; dann gilt der Teil.
- Einigen Sie sich frei auf eine höhere Miete, ist das jederzeit möglich (§ 557 Abs. 1 BGB). Halten Sie es schriftlich fest.
- Bei Index- oder Staffelmiete ist dieser Weg ausgeschlossen: [Index- und Staffelmiete](/wissen/index-und-staffelmiete).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Mietverhältnis im Reiter „Geld“ unter „Mietanpassung“ prüft die App beide Grenzen und die Fristen, zeigt den Rechenweg und erzeugt das Verlangen mit vorbereiteter Zustimmungserklärung ([Hilfe](/hilfe#mieterhoehung)). Vergleichsmiete und Kappungsgrenze tragen Sie am Wohnobjekt ein; die App schätzt nichts.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Ob in Ihrer Gemeinde 15 oder 20 Prozent gelten, steht in der Kappungsgrenzen-Verordnung des Landes. Suchen Sie auf den Seiten des Landes (Bau- oder Justizministerium) und achten Sie auf das Ablaufdatum.
- Einen Mietspiegel gibt es bei der Gemeinde oder den Interessenverbänden. Gemeinden mit mehr als 50.000 Einwohnern müssen einen haben (§ 558c Abs. 4 Satz 2 BGB).
- Nach einer Modernisierung gibt es einen eigenen Weg (§§ 559 ff. BGB), den dieser Artikel nicht behandelt.`,
    },
  ],
  quellen: [
    bgb("558", "Mieterhöhung bis zur ortsüblichen Vergleichsmiete", "Abs. 1–3"),
    bgb("558a", "Form und Begründung der Mieterhöhung", "Abs. 1–3"),
    bgb("558b", "Zustimmung zur Mieterhöhung", "Abs. 1 und 2"),
    bgb("558c", "Mietspiegel; Verordnungsermächtigung", "Abs. 1 und 4"),
    bgb("557", "Mieterhöhungen nach Vereinbarung oder Gesetz", "Abs. 1 und 3"),
    bgb("561", "Sonderkündigungsrecht des Mieters nach Mieterhöhung", "Abs. 1"),
  ],
};
