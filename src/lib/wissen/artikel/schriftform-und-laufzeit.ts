import { quellenVom, type WissenArtikel } from "../typ";

const { bgb } = quellenVom("2026-12-26");

export const schriftformUndLaufzeit: WissenArtikel = {
  id: "schriftform-und-laufzeit",
  thema: "vertrag",
  titel: "Schriftform und stillschweigende Verlängerung",
  kurz: "Ein Mietvertrag gilt auch mündlich. Wer sich länger als ein Jahr binden will, braucht aber Papier und Unterschriften – und wer Weiterwohnen nicht will, muss schnell widersprechen.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "schriftform",
      titel: "Schriftform bei langer Laufzeit",
      text: `Wird ein Mietvertrag für länger als ein Jahr nicht schriftlich geschlossen, gilt er auf unbestimmte Zeit. Gekündigt werden kann er dann frühestens zum Ablauf eines Jahres nach dem Einzug (§ 550 BGB). Der Vertrag bleibt also gültig; nur die lange Bindung fällt weg.

**Was „schriftlich“ heißt.** Beide unterschreiben eigenhändig auf derselben Urkunde, oder jeder unterschreibt das Exemplar für den anderen (§ 126 Abs. 1 und 2 BGB). Ersetzen lässt sich das durch die elektronische Form mit **qualifizierter** elektronischer Signatur (§ 126 Abs. 3, § 126a BGB). Ein Scan, ein Foto der Unterschrift oder eine E-Mail genügt nicht.

**Textform ist weniger.** Wo das Gesetz nur Textform verlangt, etwa beim Mieterhöhungsverlangen, reicht eine lesbare Erklärung mit Namen auf einem dauerhaften Datenträger, also auch eine E-Mail (§ 126b BGB).`,
    },
    {
      id: "weiterwohnen",
      titel: "Wenn der Mieter nach dem Ende bleibt",
      text: `Nutzt der Mieter die Wohnung nach Ablauf der Mietzeit einfach weiter, verlängert sich das Mietverhältnis auf unbestimmte Zeit, wenn nicht eine Seite innerhalb von **zwei Wochen** widerspricht. Für Sie läuft die Frist ab dem Zeitpunkt, in dem Sie vom Weiterwohnen erfahren (§ 545 BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Schließen Sie Mietverträge schriftlich mit beiden Unterschriften, auch Nachträge zu Miete, Stellplatz oder Laufzeit.
- Heften Sie Anlagen an und nennen Sie sie im Vertrag. Heben Sie das unterschriebene Exemplar auf.
- Weisen Sie bei Kündigung oder Fristablauf ausdrücklich darauf hin, dass Sie einer Verlängerung widersprechen. Ob ein früh erklärter Widerspruch reicht, beurteilen Gerichte nach den Umständen; wiederholen Sie ihn im Zweifel in den zwei Wochen nach dem Ende.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Die App erzeugt Mietvertrag und Nachträge als PDF zum Ausdrucken und hält fest, ob ein unterschriebenes Exemplar vorliegt ([Hilfe](/hilfe#mietvertrag)). Beim Mietende erinnert sie an die Aufgaben zum Auszug ([Hilfe](/hilfe#kuendigung)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Der Mietvertrag kann den § 545 BGB ausschließen. Ob das in Ihrem Vertrag wirksam geschehen ist, hängt von der Klausel ab.
- Ob Anlagen und Nachträge zusammen noch die Schriftform wahren, ist bei langen Bindungen oft streitig. Lassen Sie das vor dem Abschluss prüfen.`,
    },
  ],
  quellen: [
    bgb("550", "Form des Mietvertrags", "Satz 1 und 2"),
    bgb("126", "Schriftform", "Abs. 1–3"),
    bgb("126a", "Elektronische Form", "Abs. 1 und 2"),
    bgb("126b", "Textform", "Satz 1 und 2"),
    bgb("545", "Stillschweigende Verlängerung des Mietverhältnisses", "Satz 1 und 2"),
  ],
};
