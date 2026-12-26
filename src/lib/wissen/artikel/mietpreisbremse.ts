import { quellenVom, type WissenArtikel } from "../typ";

const { bgb, sgb2, andere } = quellenVom("2026-12-26");

export const mietpreisbremse: WissenArtikel = {
  id: "mietpreisbremse",
  thema: "miete",
  titel: "Mietpreisbremse bei der Neuvermietung",
  kurz: "In Gebieten, die das Land bestimmt hat, darf die Miete zu Beginn höchstens zehn Prozent über der Vergleichsmiete liegen. Wer sich auf eine Ausnahme beruft, muss sie vor dem Vertrag mitteilen.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Wo.** Nur in Gebieten mit angespanntem Wohnungsmarkt, die die Landesregierung per Verordnung bestimmt. Solche Verordnungen müssen spätestens am 31.12.2029 außer Kraft treten (§ 556d Abs. 2 BGB).

**Grenze.** Die Miete zu Beginn darf die ortsübliche Vergleichsmiete höchstens um 10 Prozent übersteigen (§ 556d Abs. 1 BGB).

**Ausnahmen**
- **Vormiete:** Hat der Vormieter zuletzt mehr geschuldet, dürfen Sie diese Miete wieder vereinbaren. Erhöhungen aus dem letzten Jahr vor seinem Auszug zählen nicht (§ 556e Abs. 1 BGB).
- **Modernisierung** in den letzten drei Jahren: ein Zuschlag ist möglich (§ 556e Abs. 2 BGB).
- **Neubau:** Wohnungen, die nach dem 1. Oktober 2014 erstmals genutzt und vermietet werden (§ 556f Satz 1 BGB).
- **Erste Vermietung nach umfassender Modernisierung** (§ 556f Satz 2 BGB).`,
    },
    {
      id: "auskunft",
      titel: "Auskunft vor dem Vertrag",
      text: `Stützen Sie die Miete auf eine dieser Ausnahmen, müssen Sie dem Mieter das **unaufgefordert und in Textform** mitteilen, bevor er den Vertrag erklärt – etwa die Höhe der Vormiete (§ 556g Abs. 1a Satz 1 und Abs. 4 BGB). Vergessen Sie es, können Sie sich zunächst nicht darauf berufen; holen Sie es nach, erst zwei Jahre später (Satz 2 und 3).

**Wenn die Miete zu hoch ist.** Die Vereinbarung ist nur im überhöhten Teil unwirksam (§ 556g Abs. 1 BGB). Zurückfordern kann der Mieter, wenn er den Verstoß gerügt hat. Rügt er mehr als 30 Monate nach Beginn, betrifft das nur die Miete, die danach fällig wird (§ 556g Abs. 2 BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Prüfen Sie vor jeder Neuvermietung, ob Ihre Gemeinde in der Landesverordnung steht.
- Ermitteln Sie die Vergleichsmiete und halten Sie fest, wie Sie darauf kommen.
- Heben Sie den alten Mietvertrag und die letzte Mieterhöhung auf: Damit belegen Sie die Vormiete.
- Bezieht der Mieter Leistungen vom Jobcenter, fordert das Amt ihn bei einem angenommenen Verstoß auf, die Miete zu rügen (§ 22 Abs. 1 Satz 8 Nr. 2 SGB II).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Am Wohnobjekt tragen Sie Vergleichsmiete und Mietpreisbremse ein; bei der Einheit rechnet die App die zulässige Miete für die Neuvermietung aus ([Hilfe](/hilfe#expose-vergleichsmiete)). Ob Ihre Gemeinde betroffen ist, weiß sie nicht.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Die Liste der Gemeinden steht in der Mietpreisbremse-Verordnung Ihres Landes. Notieren Sie sich unten Fundstelle und Ablaufdatum.
- Der Bundestag hat am 17.12.2026 Regeln für möblierte Wohnungen beschlossen: Ein Möblierungszuschlag muss vor dem Vertrag genannt werden. Am 26.12.2026 stand das noch nicht im Gesetz.
- Ob eine Modernisierung „umfassend“ war, ist häufig streitig.`,
    },
  ],
  quellen: [
    bgb("556d", "Zulässige Miethöhe bei Mietbeginn", "Abs. 1, Abs. 2 Satz 1 und 4"),
    bgb("556e", "Berücksichtigung der Vormiete oder einer durchgeführten Modernisierung", "Abs. 1 und 2"),
    bgb("556f", "Ausnahmen", "Satz 1 und 2"),
    bgb("556g", "Rechtsfolgen; Auskunft über die Miete", "Abs. 1, 1a, 2 und 4"),
    sgb2("22", "Bedarfe für Unterkunft und Heizung", "Abs. 1 Satz 8 Nr. 2"),
    andere("Deutscher Bundestag, Drucksache 21/9936 – Beschlussempfehlung zum Mietrecht", "Artikel 1 Nr. 7 (§ 556g Abs. 1b neu), Artikel 5", "https://dserver.bundestag.de/btd/21/099/2109936.pdf"),
  ],
};
