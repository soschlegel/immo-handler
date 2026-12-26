import { quellenVom, type WissenArtikel } from "../typ";

const { sgb2 } = quellenVom("2026-12-26");

export const jobcenterAngemesseneMiete: WissenArtikel = {
  id: "jobcenter-angemessene-miete",
  thema: "leistungsbezieher",
  titel: "Welche Miete das Jobcenter anerkennt",
  kurz: "Anerkannt wird die tatsächliche Miete, soweit sie angemessen ist. Im ersten Jahr gilt eine Karenzzeit – seit der Änderung 2026 aber mit einer Obergrenze beim Eineinhalbfachen.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Grundsatz.** Unterkunft und Heizung werden in tatsächlicher Höhe anerkannt, soweit sie angemessen sind (§ 22 Abs. 1 Satz 1 SGB II). Was angemessen ist, bestimmt der örtliche Träger; Zahlen stehen nicht im Gesetz.

**Drei getrennte Töpfe**
- **Unterkunft:** Miete ohne Heizung. Viele Träger vergleichen dafür die Bruttokaltmiete, also Kaltmiete plus kalte Betriebskosten, mit ihrer Obergrenze (übliche Praxis; das Wort steht nicht im Gesetz).
- **Heizung:** wird für sich geprüft. Erlaubt ist auch eine gemeinsame Grenze für beides (§ 22 Abs. 10 Satz 1 SGB II).
- **Haushaltsstrom:** gehört nicht zur Unterkunft. Er ist mit dem Regelbedarf abgegolten (§ 20 Abs. 1 Satz 1 SGB II).`,
    },
    {
      id: "karenzzeit",
      titel: "Karenzzeit und ihre Grenzen",
      text: `**Ein Jahr Karenzzeit.** Ab dem Monat des ersten Leistungsbezugs wird die tatsächliche Miete ein Jahr lang anerkannt (§ 22 Abs. 1 Satz 2 und 3). Das gilt nur für die Unterkunft, nicht für die Heizung. Eine Unterbrechung von mindestens einem Monat verlängert die Zeit; eine neue beginnt erst nach drei Jahren ohne Leistungen nach dem SGB II oder SGB XII (Satz 4 und 5).

**Grenze beim Eineinhalbfachen.** Auch in der Karenzzeit wird nicht anerkannt, was mehr als eineinhalbmal so hoch ist wie die abstrakt angemessenen Aufwendungen (Satz 6). Im Einzelfall kann mehr anerkannt werden, wenn die Kosten unabweisbar sind oder Kinder zur Bedarfsgemeinschaft gehören (Satz 7).

**Keine Karenzzeit** gibt es, soweit
- vor Ort eine Obergrenze je Quadratmeter bestimmt ist und die Miete darüber liegt (Satz 8 Nr. 1) oder
- die Miete die Mietpreisbremse verletzt; dann fordert der Träger den Mieter auf, das zu rügen (Satz 8 Nr. 2). Mehr dazu: [Mietpreisbremse](/wissen/mietpreisbremse).

**Nach der Karenzzeit** wird eine zu hohe Miete noch so lange anerkannt, wie der Haushalt die Kosten nicht senken kann oder muss, in der Regel höchstens sechs Monate (Satz 9 und 10). Zieht der Haushalt um, zählt die Regel zur [Zusicherung](/wissen/jobcenter-vor-dem-vertrag).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Rechnen Sie die Miete nicht nur warm: Nennen Sie Kaltmiete, kalte Betriebskosten und Heizung einzeln.
- Vergleichen Sie Ihre Bruttokaltmiete mit der örtlichen Tabelle für die Haushaltsgröße. Liegt sie darüber, ist die Lücke spätestens nach der Karenzzeit das Problem des Mieters.
- Ein Rechenbeispiel mit erfundenen Zahlen: Angemessen wären 600 €. In der Karenzzeit werden dann in der Regel höchstens 900 € für die Unterkunft anerkannt, danach auf Dauer 600 €.
- Rechnen Sie Strom für die Wohnung nicht in die Betriebskosten ein: Das Amt zählt ihn nicht zur Unterkunft. Einfacher ist ein eigener Stromvertrag des Mieters.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Im Angebot einer [Neuvermietung](/interessenten) stehen kalte Nebenkosten, Heizung mit Warmwasser und Haushaltsstrom getrennt; Kaltmiete plus kalte Nebenkosten zeigt die App als **Bruttokaltmiete**. „Nebenkosten ermitteln“ teilt die letzte versendete Nebenkostenabrechnung der Einheit in diese drei Gruppen, mit Rechenweg und zum Umschieben ([Hilfe](/hilfe#neuvermietung)). Die Werte zeigen den Verbrauch des bisherigen Haushalts.

Bei einem laufenden Mietverhältnis kennt die App nur die Vorauszahlung insgesamt; die Aufteilung lesen Sie an den Posten der letzten [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN) ab.

Die Tabelle Ihres Jobcenters tragen Sie unten als eigene Notiz mit „Prüfen am“ ein; solche Werte ändern sich.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Die örtlichen Obergrenzen finden Sie beim Jobcenter oder beim Landkreis bzw. der kreisfreien Stadt, meist unter „Kosten der Unterkunft“ oder „Mietobergrenzen“.
- Wer schon früher Leistungen bezogen hat, kann die Karenzzeit ganz oder teilweise verbraucht haben. Das weiß nur die Person selbst oder das Amt.
- Über den einzelnen Fall entscheidet der Bescheid. Die App rechnet keine Ansprüche aus.`,
    },
  ],
  quellen: [
    sgb2("22", "Bedarfe für Unterkunft und Heizung", "Abs. 1 Satz 1–10, Abs. 10 Satz 1 (Fassung nach der Änderung 2026)"),
    sgb2("20", "Regelbedarf zur Sicherung des Lebensunterhalts", "Abs. 1 Satz 1"),
    sgb2("6", "Träger der Grundsicherung für Arbeitsuchende", "Abs. 1 Satz 1 Nr. 2"),
  ],
};
