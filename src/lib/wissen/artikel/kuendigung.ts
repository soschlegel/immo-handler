import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, bgh, andere } = quellenVom("2026-12-26");

export const kuendigung: WissenArtikel = {
  id: "kuendigung",
  thema: "vertrag",
  titel: "Kündigung: Form, Frist und Grund",
  kurz: "Eine Kündigung braucht Papier und Unterschrift. Der Mieter hat drei Monate Frist, für Sie werden es mit der Zeit bis zu neun – und Sie brauchen einen gesetzlichen Grund.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "form",
      titel: "Form",
      text: `Die Kündigung bedarf der Schriftform (§ 568 Abs. 1 BGB), also der eigenhändigen Unterschrift (§ 126 Abs. 1 BGB) – für beide Seiten. Eine E-Mail oder eine Nachricht im Messenger genügt nicht.

Kündigen Sie, sollen Sie rechtzeitig auf Möglichkeit, Form und Frist des Widerspruchs hinweisen (§ 568 Abs. 2 BGB). Der Widerspruch des Mieters braucht nur Textform (§ 574b Abs. 1 BGB).`,
    },
    {
      id: "frist",
      titel: "Frist",
      text: `**Grundregel.** Geht die Kündigung spätestens am dritten Werktag eines Monats zu, endet das Mietverhältnis mit Ablauf des übernächsten Monats (§ 573c Abs. 1 Satz 1 BGB). Beispiel: Zugang am 3. März, Ende am 31. Mai.

**Für Sie länger.** Fünf und acht Jahre nach dem Einzug verlängert sich Ihre Frist um jeweils drei Monate, also auf sechs und neun Monate (Satz 2). Für den Mieter bleibt es bei der Grundregel; eine Vereinbarung zu seinem Nachteil ist unwirksam (§ 573c Abs. 4 BGB).

**Es zählt der Zugang**, nicht das Datum auf dem Brief.`,
    },
    {
      id: "grund",
      titel: "Grund",
      text: `Der Mieter kann einen unbefristeten Vertrag ohne Grund kündigen (§ 542 Abs. 1 BGB). Sie brauchen ein berechtigtes Interesse, insbesondere (§ 573 Abs. 1 und 2 BGB):
- eine nicht unerhebliche schuldhafte Pflichtverletzung,
- Eigenbedarf für sich, Familien- oder Haushaltsangehörige,
- die Hinderung an einer angemessenen wirtschaftlichen Verwertung mit erheblichen Nachteilen.

Eine Kündigung, um die Miete zu erhöhen, ist ausgeschlossen. Die Gründe müssen im Kündigungsschreiben stehen (§ 573 Abs. 3 BGB).

**Ausnahme.** Wohnen Sie selbst im Haus und hat es höchstens zwei Wohnungen, können Sie ohne solchen Grund kündigen; die Frist verlängert sich dann um drei Monate, und das Schreiben muss sich darauf stützen (§ 573a BGB).

**Härte.** Der Mieter kann widersprechen, wenn das Ende für ihn eine nicht zu rechtfertigende Härte wäre (§ 574 BGB), in der Regel spätestens zwei Monate vor dem Ende (§ 574b Abs. 2 BGB).

**Fristlos** geht es nur aus wichtigem Grund, etwa wenn der Mieter an zwei aufeinanderfolgenden Terminen mit mehr als einer Monatsmiete oder über längere Zeit mit zwei Monatsmieten im Verzug ist (§ 543 Abs. 2 Satz 1 Nr. 3, § 569 Abs. 3 Nr. 1 BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Kündigt ein Mieter per E-Mail, bitten Sie gleich um einen unterschriebenen Brief. Sonst ist das Mietende unsicher – auch für Sie bei der Neuvermietung.
- Halten Sie den Tag des Zugangs fest.
- Schreiben Sie eine eigene Kündigung nicht ohne Rat. Fehler bei Grund, Form oder Empfängern machen sie leicht unwirksam.
- Einvernehmlich geht es schneller: Mit einem Aufhebungsvertrag können beide jedes Ende vereinbaren.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Mietverhältnis erfassen Sie eine Kündigung mit dem Tag des Zugangs. Die App rechnet das Mietende mit Rechenweg, erzeugt die Bestätigung und schlägt Aufgaben zum Auszug vor; auch einen Aufhebungsvertrag setzt sie auf ([Hilfe](/hilfe#kuendigung)). Ihr Mietvertrag nennt die gesetzlichen Fristen ab Vorlage 1.3 im Klartext. Ein Kündigungsschreiben erzeugt sie bewusst nicht.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Beim dritten Werktag zählt der Samstag mit, außer der letzte Tag der Frist fällt selbst auf ihn (BGH, VIII ZR 206/04). Die App rechnet so und weist auf diesen Fall hin. Am sichersten geht die Kündigung vorher zu.
- Der Bundestag hat am 17.12.2026 beschlossen, dass Mieter auch eine ordentliche Kündigung wegen Zahlungsverzugs einmal durch Nachzahlung abwenden können (mit einer Ausnahme für Vermieter mit höchstens drei Wohnungen außerhalb von Gebieten mit abgesenkter Kappungsgrenze). Am 26.12.2026 stand das noch nicht im Gesetz. Prüfen Sie vor einer Kündigung den aktuellen Stand.`,
    },
  ],
  quellen: [
    bgb("568", "Form und Inhalt der Kündigung", "Abs. 1 und 2"),
    bgb("126", "Schriftform", "Abs. 1"),
    bgb("573c", "Fristen der ordentlichen Kündigung", "Abs. 1 und 4"),
    bgb("542", "Ende des Mietverhältnisses", "Abs. 1"),
    bgb("573", "Ordentliche Kündigung des Vermieters", "Abs. 1–3"),
    bgb("573a", "Erleichterte Kündigung des Vermieters", "Abs. 1 und 3"),
    bgb("574", "Widerspruch des Mieters gegen die Kündigung", "Abs. 1 und 2"),
    bgb("574b", "Form und Frist des Widerspruchs", "Abs. 1 und 2"),
    bgb("543", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 2 Satz 1 Nr. 3"),
    bgb("569", "Außerordentliche fristlose Kündigung aus wichtigem Grund", "Abs. 3 Nr. 1"),
    bgh("VIII ZR 206/04", "27.04.2005", 2004, "Samstag als Werktag bei der Kündigungsfrist", "Leitsatz"),
    andere("Deutscher Bundestag, Drucksache 21/9936 – Beschlussempfehlung zum Mietrecht", "Artikel 1 Nr. 14 (§ 573 Abs. 4 neu)", "https://dserver.bundestag.de/btd/21/099/2109936.pdf"),
  ],
};
