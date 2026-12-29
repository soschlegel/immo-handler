import { quellenVom, type WissenArtikel } from "../typ";

const { sgb2 } = quellenVom("2026-12-26");

export const jobcenterVorDemVertrag: WissenArtikel = {
  id: "jobcenter-vor-dem-vertrag",
  thema: "leistungsbezieher",
  titel: "Jobcenter: was vor dem Vertrag zu klären ist",
  kurz: "Wer Grundsicherungsgeld bekommt, soll sich die Übernahme der Miete vor der Unterschrift zusichern lassen. Warten Sie mit der Unterschrift, bis die Zusicherung schriftlich vorliegt.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Zusicherung vor dem Vertrag.** Vor Abschluss des Mietvertrags soll die leistungsberechtigte Person die Zusicherung des Trägers einholen, der am Ort der neuen Wohnung zuständig ist (§ 22 Abs. 4 Satz 1 SGB II). Zieht sie in ein anderes Vergleichsgebiet, sagt dieser Träger die Übernahme zu, wenn die Aufwendungen angemessen sind (Satz 2).

**Höhere Miete als angemessen.** Nach einem Umzug wird sie nur anerkannt, wenn der Träger das vorher schriftlich zugesichert hat (Satz 3).

**Umzug im selben Gebiet.** War der Umzug nicht erforderlich, wird höchstens der bisherige Bedarf anerkannt (Satz 4) – auch wenn die neue Miete für sich genommen angemessen wäre.

**Unter 25 Jahren.** Ohne Zusicherung vor dem Vertrag werden Unterkunft und Heizung bis zum 25. Geburtstag grundsätzlich nicht anerkannt (§ 22 Abs. 5 Satz 1 SGB II; Ausnahmen in Satz 2 und 3).

**Kaution.** Sie kann als Bedarf anerkannt werden, wenn der Träger am neuen Wohnort das vorher zugesichert hat. In der Regel gibt es sie als Darlehen (§ 22 Abs. 6 Satz 1 und 3 SGB II).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Geben Sie der Person ein **Mietangebot mit getrennten Beträgen**: Kaltmiete, kalte Betriebskosten, Heizung und Warmwasser, dazu Wohnfläche, Zahl der Personen, Kaution und Beginn. Damit kann das Amt prüfen. Die App erzeugt es als PDF (siehe unten); viele Ämter haben zusätzlich einen eigenen Vordruck (übliche Praxis, nicht gesetzlich geregelt).
- Den Antrag stellt die Person, nicht Sie. Lassen Sie sich die Zusicherung zeigen: Welche Beträge sind genannt, ab wann, und umfasst sie die Kaution?
- Die Zusicherung ersetzt keinen Vertrag. Vertragspartner und Schuldner der Miete bleibt der Mieter.
- Zieht jemand mit eigenem Einkommen ein, gibt es nichts zuzusichern. Was gilt, wenn später Leistungen nötig werden, steht unter [Direktzahlung, Rückstände und späterer Leistungsbezug](/wissen/jobcenter-direktzahlung).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Die [Neuvermietung](/interessenten) begleitet den ganzen Weg ([Hilfe](/hilfe#neuvermietung)):
- **Angebot:** Kaltmiete, kalte Nebenkosten, Heizung mit Warmwasser und gegebenenfalls Haushaltsstrom stehen getrennt; die Bruttokaltmiete rechnet die App aus. Die Nebenkosten lassen sich aus der letzten Abrechnung ermitteln.
- **Mietangebot zur Vorlage beim Amt:** eine Seite als PDF, sobald die Person „will anmieten“ ist. Auf Wunsch gibt es auch den **Entwurf fürs Amt**: den Vertragstext, unverbindlich und ohne Unterschrift.
- **Schrittfolge:** Zahlt eine öffentliche Stelle, führt die Seite des Interessenten durch Mietangebot, Bescheid und Übernahme als Mieter. Den Bescheid lädt die Person über ihren Link hoch oder Sie selbst mit „Bescheid hochladen“.

Von selbst verschickt die App nichts; Mietangebot und Entwurf fürs Amt lassen sich nach einer Vorschau per E-Mail an die Person senden. Sie sagt nicht, ob das Amt zustimmt. Ansprechpartner und örtliche Vordrucke halten Sie am besten unten als eigene Notiz fest.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Welche Stelle vor Ort zuständig ist und welche Unterlagen sie verlangt, regelt jede Gegend selbst. Fragen Sie beim Jobcenter des neuen Wohnorts nach.
- „Soll einholen“ heißt: Ein Vertrag ohne Zusicherung ist nicht unwirksam. Das Risiko, dass das Amt weniger zahlt, liegt dann aber beim Mieter – und mittelbar bei Ihnen.
- Ob Sie den Vertrag vorab unter der Bedingung einer Zusage schließen können, ist nicht einfach; siehe [Befristung, Bedingung, Rücktritt](/wissen/zeitmietvertrag-und-bedingungen).`,
    },
  ],
  quellen: [
    sgb2("22", "Bedarfe für Unterkunft und Heizung", "Abs. 4 Satz 1–4, Abs. 5 Satz 1–3, Abs. 6 Satz 1–3"),
    sgb2("36", "Örtliche Zuständigkeit", "Abs. 1 Satz 2"),
  ],
};
