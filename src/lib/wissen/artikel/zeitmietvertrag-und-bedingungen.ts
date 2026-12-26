import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, andere } = quellenVom("2026-12-26");

export const zeitmietvertragUndBedingungen: WissenArtikel = {
  id: "zeitmietvertrag-und-bedingungen",
  thema: "vertrag",
  titel: "Befristung, Bedingung, Rücktritt",
  kurz: "Einen Mietvertrag über Wohnraum können Sie nur mit einem gesetzlichen Grund befristen. Rücktritt und auflösende Bedingung helfen Ihnen nach dem Einzug nicht.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "befristung",
      titel: "Befristung nur mit Grund",
      text: `Eine Befristung ist nur zulässig, wenn Sie die Wohnung nach Ablauf
- für sich, Familien- oder Haushaltsangehörige als Wohnung nutzen wollen,
- zulässig beseitigen, wesentlich verändern oder instand setzen wollen und die Fortsetzung des Mietverhältnisses das erheblich erschweren würde, oder
- an jemanden vermieten wollen, der zur Dienstleistung verpflichtet ist (etwa einen Hausmeister).

Den Grund müssen Sie dem Mieter **bei Vertragsschluss schriftlich** mitteilen. Fehlt er, läuft der Vertrag unbefristet (§ 575 Abs. 1 BGB).

**Am Ende der Zeit.** Der Mieter kann frühestens vier Monate vorher fragen, ob der Grund noch besteht; Sie müssen binnen eines Monats antworten. Verspätung, späterer Eintritt oder Wegfall des Grundes geben ihm Anspruch auf Verlängerung. Beweisen müssen Sie den Grund (§ 575 Abs. 2 und 3 BGB).

**Während der Befristung** endet der Vertrag nur außerordentlich oder durch Zeitablauf; eine ordentliche Kündigung ist nicht vorgesehen (§ 542 Abs. 2 BGB). Das bindet beide Seiten.`,
    },
    {
      id: "ruecktritt",
      titel: "Rücktritt und auflösende Bedingung",
      text: `Nach dem Einzug können Sie sich nicht auf ein vereinbartes Rücktrittsrecht berufen. Auch eine Klausel, nach der das Mietverhältnis bei einem bestimmten Ereignis endet („auflösende Bedingung“), nützt Ihnen nichts, soweit sie den Mieter benachteiligt (§ 572 BGB).

Beispiel: „Der Vertrag endet, wenn das Jobcenter die Miete nicht mehr übernimmt“ – darauf können Sie sich nicht berufen. Bleibt die Miete aus, führt der Weg über die Kündigung.`,
    },
    {
      id: "aufschiebend",
      titel: "Aufschiebende Bedingung",
      text: `Allgemein erlaubt das Gesetz Verträge, die erst wirken, wenn ein Ereignis eintritt (§ 158 Abs. 1 BGB). § 572 BGB verbietet ausdrücklich nur die auflösende Bedingung zum Nachteil des Mieters und den Rücktritt nach der Überlassung.

**Offen:** Ob eine Klausel wie „Der Vertrag wird erst wirksam, wenn die Zusicherung des Amts vorliegt“ in einem Wohnraummietvertrag hält, steht nicht im Gesetz. Lassen Sie eine solche Klausel vorher anwaltlich prüfen. Sicherer ist: erst die schriftliche Zusicherung, dann die Unterschrift, dann die Schlüssel.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Der Mietvertrag der App lässt sich befristet und unbefristet erstellen und fragt bei einer Befristung nach dem Grund ([Hilfe](/hilfe#mietvertrag)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Wer nur sicherstellen will, dass beide Seiten eine Zeit lang nicht kündigen, denkt eher an einen Kündigungsausschluss. Für Staffelmieten begrenzt das Gesetz den Ausschluss für den Mieter auf vier Jahre (§ 557a Abs. 3 BGB); für andere Verträge richtet er sich nach der Rechtsprechung, die hier nicht nachgelesen ist.
- Für Wohnraum zum nur vorübergehenden Gebrauch gelten viele Schutzregeln nicht (§ 549 Abs. 2 Nr. 1 BGB). Der Bundestag hat am 17.12.2026 eine genauere Grenze von grundsätzlich sechs Monaten beschlossen; am 26.12.2026 stand sie noch nicht im Gesetz.`,
    },
  ],
  quellen: [
    bgb("575", "Zeitmietvertrag", "Abs. 1–3"),
    bgb("572", "Vereinbartes Rücktrittsrecht; Mietverhältnis unter auflösender Bedingung", "Abs. 1 und 2"),
    bgb("158", "Aufschiebende und auflösende Bedingung", "Abs. 1 und 2"),
    bgb("542", "Ende des Mietverhältnisses", "Abs. 1 und 2"),
    bgb("549", "Auf Wohnraummietverhältnisse anwendbare Vorschriften", "Abs. 2 Nr. 1"),
    bgb("557a", "Staffelmiete", "Abs. 3"),
    andere("Deutscher Bundestag, Drucksache 21/9936 – Beschlussempfehlung zum Mietrecht", "Artikel 1 Nr. 2 (§ 549 Abs. 2 Nr. 1), Artikel 5 (Inkrafttreten)", "https://dserver.bundestag.de/btd/21/099/2109936.pdf"),
  ],
};
