import { quellenVom, type WissenArtikel } from "../typ";

const { betrkv, tkg, bgb } = quellenVom("2026-12-26");

export const kabelUndGlasfaser: WissenArtikel = {
  id: "kabel-und-glasfaser",
  thema: "nebenkosten",
  titel: "Kabelanschluss und Glasfaser",
  kurz: "Die Grundgebühr für einen Kabelanschluss dürfen Sie seit dem 1. Juli 2024 nicht mehr umlegen. Umlegen lassen sich nur noch der Betriebsstrom und unter Bedingungen ein Entgelt für Glasfaser.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Kabel und Gemeinschaftsantenne.** Laufende Grundgebühren für Breitbandanschlüsse und Nutzungsentgelte waren nur bis zum 30. Juni 2024 Betriebskosten. Seitdem bleiben der Betriebsstrom und bei Gemeinschaftsantennen die regelmäßige Prüfung (§ 2 Satz 1 Nr. 15 Buchst. a und b BetrKV). Für Anlagen, die ab dem 1. Dezember 2021 errichtet wurden, gilt nicht einmal das (§ 2 Satz 2 BetrKV).

**Glasfaser.** Ist das Hausnetz vollständig aus Glasfaser und kann der Mieter seinen Anbieter frei wählen, sind der Betriebsstrom und ein **Bereitstellungsentgelt** umlagefähig (Buchst. c). Dieses Entgelt darf höchstens 60 € im Jahr und insgesamt 540 € je Wohnung betragen und in der Regel fünf, höchstens neun Jahre laufen (§ 72 Abs. 2 TKG). Erfasst sind Netze, die spätestens am 31. Dezember 2027 errichtet sind, unter eigenen Bedingungen auch ältere ab 2015 (§ 72 Abs. 7 TKG).

**Wirtschaftlichkeit.** Der Mieter trägt das Entgelt nur, wenn wirtschaftlich gehandelt wurde. Über 300 € Gesamtkosten müssen Sie vorher möglichst drei Angebote eingeholt haben (§ 556 Abs. 3a BGB, § 72 Abs. 2 Satz 4 TKG).

**Fernsehen über den Mietvertrag.** Stellen Sie selbst einen Telekommunikationsdienst zusammen mit der Wohnung bereit, kann der Mieter das beenden, wenn das Mietverhältnis mindestens 24 Monate besteht (§ 71 Abs. 2 Satz 3 TKG).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Streichen Sie Kabelgebühren aus der Abrechnung für Zeiträume ab dem 1. Juli 2024.
- Als Wohnungseigentümer: Stehen sie noch in der Hausgeldabrechnung, zahlen Sie sie selbst.
- Alte Sammelverträge aus der Zeit vor dem 1. Dezember 2021 waren wegen der Änderung ab dem 1. Juli 2024 ohne Frist kündbar, wenn nichts anderes vereinbart war (§ 230 Abs. 5 TKG). Prüfen Sie, ob noch einer läuft.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Posten dieser Art tragen in der [Nebenkostenabrechnung](/abrechnungen?art=NEBENKOSTEN) die Kostenart Nr. 15. Reicht der Zeitraum über den 30. Juni 2024 hinaus, weist die App am Posten darauf hin, auch in der Hausgeldabrechnung und in den Hauskosten. Liegt der Stichtag im Zeitraum, schlägt sie die Aufteilung nach Tagen vor. Sie entscheiden: aufteilen, aus der Umlage nehmen oder bestätigen, dass der Betrag umlagefähig ist ([Hilfe](/hilfe#nebenkostenabrechnung)). Ob die Anlage erst ab dem 1. Dezember 2021 errichtet wurde, weiß die App nicht.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Hat der Netzbetreiber ein Bereitstellungsentgelt vereinbart, muss seine Rechnung Höhe, Zeitraum und Gesamtkosten ausweisen (§ 72 Abs. 4 TKG). Fehlen die Angaben, fragen Sie nach, bevor Sie umlegen.
- In einer Eigentümergemeinschaft entscheidet die Gemeinschaft über den Anschluss; der einzelne Vermieter kann ihn nicht allein beauftragen (hier nicht im Einzelnen nachgelesen).`,
    },
  ],
  quellen: [
    betrkv("2", "Aufstellung der Betriebskosten", "Satz 1 Nr. 15 Buchst. a–c, Satz 2"),
    tkg("72", "Glasfaserbereitstellungsentgelt", "Abs. 1, 2, 4 und 7"),
    tkg("71", "Abweichende Vereinbarungen und Geltungsbereich Kundenschutz", "Abs. 2 Satz 3"),
    tkg("230", "Übergangsvorschriften", "Abs. 4 und 5"),
    bgb("556", "Vereinbarungen über Betriebskosten", "Abs. 3a"),
  ],
};
