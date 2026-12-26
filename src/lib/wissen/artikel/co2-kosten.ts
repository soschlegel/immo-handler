import { quellenVom, type WissenArtikel } from "../typ";

const { co2, andere } = quellenVom("2026-12-26");

export const co2Kosten: WissenArtikel = {
  id: "co2-kosten",
  thema: "nebenkosten",
  titel: "CO2-Kosten aufteilen",
  kurz: "Den CO2-Preis fürs Heizen, etwa mit Öl oder Gas, teilen sich Vermieter und Mieter. Je schlechter das Haus, desto mehr tragen Sie – bis zu 95 Prozent.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Stufen für Wohngebäude.** Maßgeblich ist der CO2-Ausstoß je Quadratmeter Wohnfläche und Jahr (§ 5 CO2KostAufG und Anlage). Ihr Anteil als Vermieter:
- unter 12 kg: 0 %
- 12 bis unter 17 kg: 10 %
- 17 bis unter 22 kg: 20 %
- 22 bis unter 27 kg: 30 %
- 27 bis unter 32 kg: 40 %
- 32 bis unter 37 kg: 50 %
- 37 bis unter 42 kg: 60 %
- 42 bis unter 47 kg: 70 %
- 47 bis unter 52 kg: 80 %
- ab 52 kg: 95 %

**Zentralheizung.** Sie ermitteln die Stufe mit der Heizkostenabrechnung und weisen Anteil, Stufe und Berechnung darin aus (§ 5 Abs. 1, § 7 Abs. 3). Fehlt das, darf der Mieter seinen Anteil an den Heizkosten um 3 Prozent kürzen (§ 7 Abs. 4). Das gilt für Abrechnungszeiträume, die am 1. Januar 2023 oder später beginnen (§ 11 Abs. 2).

**Wann nicht.** Das Gesetz erfasst nur Brennstoffe mit festgelegtem CO2-Standardwert, etwa Erdgas, Heizöl, Flüssiggas und Kohle – nicht den Strom einer Wärmepumpe oder Holzpellets (§ 2 Abs. 1). Fernwärme gehört dazu, außer sie kommt aus einer Anlage im EU-Emissionshandel und das Haus wurde erst nach dem 1. Januar 2023 angeschlossen (§ 2 Abs. 4).

**Eigene Heizung des Mieters.** Kauft der Mieter das Gas selbst, rechnet er aus und verlangt Ihren Anteil zurück – in Textform, innerhalb von zwölf Monaten nach der Rechnung seines Lieferanten (§ 5 Abs. 3, § 6 Abs. 2). Sie können den Betrag mit der nächsten Betriebskostenabrechnung verrechnen. Kocht er auch mit Gas, sinkt sein Anspruch um 5 Prozent (§ 6 Abs. 3 Satz 2).

**Nicht zulasten des Mieters.** Eine Vereinbarung, nach der er mehr trägt, ist unwirksam (§ 6 Abs. 1).

**Einschränkungen.** Verhindern öffentlich-rechtliche Vorgaben wie Denkmalschutz eine wesentliche Verbesserung, halbiert sich Ihr Anteil oder entfällt; das müssen Sie nachweisen (§ 9).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Die nötigen Zahlen stehen auf der Rechnung des Brennstoff- oder Wärmelieferanten: Emissionen, CO2-Kosten, Energiegehalt (§ 3 Abs. 1). Geben Sie sie dem Messdienst.
- Legen Sie den CO2-Preis nicht einfach mit den Brennstoffkosten voll um.
- Beispiel mit erfundenen Zahlen: 200 € CO2-Kosten, 80 m², 2.400 kg CO2 – das sind 30 kg je m², also 40 Prozent. Sie tragen 80 €, der Mieter 120 €.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `An der Abrechnung tragen Sie CO2-Kosten und Ihren Anteil ein; das Schreiben an den Mieter weist sie mit der Stufe aus ([Hilfe](/hilfe#nebenkostenabrechnung)). Die Stufe selbst ermittelt der Messdienst. Fehlen die Angaben, weist die App an den Heizkosten darauf hin; Sie tragen sie nach oder wählen „Trifft nicht zu“ mit einem Grund. Die App kürzt nichts.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Für Gebäude, die nicht überwiegend dem Wohnen dienen, gilt die hälftige Teilung (§ 8 Abs. 1). Ein eigenes Stufenmodell ist im Gesetz angekündigt, stand am 26.12.2026 aber noch nicht darin.
- Wird eine neue Heizung für Gas, Öl oder Flüssiggas nach § 43 des Gebäudemodernisierungsgesetzes eingebaut, gilt ab 2028 in Wohngebäuden eine eigene hälftige Aufteilung von CO2-Kosten und Gas-Netzentgelten, ab 2029 auch von Kosten der vorgeschriebenen Brennstoffanteile (§ 5a, § 5b). Lassen Sie sich vor dem Einbau beraten; die App kennt diese Regel nicht.`,
    },
  ],
  quellen: [
    co2("2", "Anwendungsbereich", "Abs. 1 und 4"),
    co2("3", "Informationspflicht bei der Lieferung von Brennstoffen oder Wärme", "Abs. 1"),
    co2("5", "Aufteilung der Kohlendioxidkosten bei Wohngebäuden", "Abs. 1–3"),
    andere("Anlage zum CO2KostAufG – Einstufung der Gebäude oder der Wohnungen", "Tabelle", "https://www.gesetze-im-internet.de/co2kostaufg/anlage.html"),
    co2("5a", "Kostenverteilung bei Einbau und Betrieb einer Heizungsanlage in Bestandsgebäuden", "Abs. 1 und 3"),
    co2("5b", "Kostenverteilung bei Einbau und Betrieb einer Heizungsanlage in Neubauten", "Satz 1"),
    co2("6", "Begrenzung der Umlagefähigkeit; Erstattungsanspruch des Mieters", "Abs. 1–3"),
    co2("7", "Abrechnung des auf den Mieter entfallenden Anteils", "Abs. 3 und 4"),
    co2("8", "Nichtwohngebäude", "Abs. 1 und 4"),
    co2("9", "Beschränkungen bei energetischen Verbesserungen", "Abs. 1–3"),
    co2("11", "Übergangsregelungen", "Abs. 2"),
    andere("Anlage 2 zur EBeV 2030 – Ermittlung der Brennstoffemissionen", "Teil 4 (Standardwerte)", "https://www.gesetze-im-internet.de/ebev_2030/anlage_2.html"),
  ],
};
