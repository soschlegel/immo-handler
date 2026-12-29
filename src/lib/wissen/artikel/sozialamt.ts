import { quellenVom, type WissenArtikel } from "../typ";

const { sgb12, sgb2 } = quellenVom("2026-12-26");

export const sozialamt: WissenArtikel = {
  id: "sozialamt",
  thema: "leistungsbezieher",
  titel: "Sozialhilfe und Grundsicherung im Alter",
  kurz: "Für Rentner und dauerhaft Erwerbsgeminderte ist statt des Jobcenters das Sozialamt zuständig. Die Regeln zur Miete sind ähnlich, vor dem Vertrag aber etwas strenger.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Für wen.** Grundsicherung im Alter und bei Erwerbsminderung bekommt, wer die Altersgrenze erreicht hat oder dauerhaft voll erwerbsgemindert ist und nicht genug zum Leben hat (§ 19 Abs. 2 SGB XII). Zuständig sind in der Regel die kreisfreien Städte und Kreise (§ 3 Abs. 2 SGB XII).

**Miete.** Auch hier gilt: tatsächliche Kosten, soweit angemessen; ein Jahr Karenzzeit; keine Anerkennung über dem Eineinhalbfachen; Ausnahmen bei örtlicher Quadratmeter-Obergrenze und Verstoß gegen die Mietpreisbremse (§ 35 Abs. 1 Satz 1–3 und 7–9 SGB XII). Eine beim Jobcenter schon verbrauchte Karenzzeit wird angerechnet, wenn der Bezug höchstens zwei Jahre zurückliegt (Satz 6).

**Vor einem Umzug** muss die Person das Amt am neuen Wohnort informieren, bevor sie den Vertrag schließt. Ist die Miete zu hoch, wird nur der angemessene Teil anerkannt, außer das Amt hat vorher zugestimmt (§ 35a Abs. 2 Satz 1 und 2 SGB XII). Das gilt auch in der Karenzzeit (Satz 4).

**Kaution.** Sie kann nach vorheriger Zustimmung übernommen werden, in der Regel als Darlehen (§ 35a Abs. 2 Satz 5 SGB XII).

**Direktzahlung.** Auf Antrag der Person zahlt das Amt an den Vermieter; bei erheblichen Rückständen soll es das auch ohne Antrag (§ 35a Abs. 3 SGB XII).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Fragen Sie, **welche** Stelle zahlt: Jobcenter oder Sozialamt. Unterlagen und Ansprechpartner sind verschieden.
- Lassen Sie sich vor der Unterschrift die Zustimmung zeigen, wenn die Miete über der örtlichen Grenze liegt oder die Kaution übernommen werden soll.
- Erreicht ein Mieter die Altersgrenze, endet der Anspruch beim Jobcenter (§ 7 Abs. 1 Satz 1 Nr. 1 SGB II). Bitten Sie ihn, die Direktzahlung beim Sozialamt neu zu beantragen, und achten Sie in dieser Zeit auf den Zahlungseingang.`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Für die Vorlage beim Sozialamt erzeugt die App dieselben Unterlagen wie fürs Jobcenter: Mietangebot mit getrennten Beträgen und Entwurf fürs Amt (der Vertragstext ohne Unterschrift), beides an der Seite des Interessenten ([Hilfe](/hilfe#neuvermietung)).

Das Amt können Sie unter [Kontakte](/kontakte) mit Aktenzeichen in der Notiz anlegen, örtliche Obergrenzen unten als eigene Notiz.`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Das Amt kann statt der Einzelprüfung eine Pauschale für die Unterkunft festsetzen (§ 35 Abs. 4 SGB XII). Ob es das tut, erfahren Sie dort.
- Bei Wohngemeinschaften, Untermiete an Angehörige und besonderen Wohnformen gelten eigene Regeln (§ 42a SGB XII), die dieser Artikel nicht behandelt.`,
    },
  ],
  quellen: [
    sgb12("35", "Bedarfe für Unterkunft und Heizung", "Abs. 1 Satz 1–9, Abs. 4 Satz 1"),
    sgb12("35a", "Aufwendungen für Instandhaltung und Reparatur, Aufwendungen bei Wohnungswechsel, Direktzahlung", "Abs. 2 Satz 1, 2, 4 und 5, Abs. 3"),
    sgb12("19", "Leistungsberechtigte", "Abs. 1 und 2"),
    sgb12("42a", "Bedarfe für Unterkunft und Heizung", "Abs. 1 (Verweis auf §§ 35, 35a)"),
    sgb12("3", "Träger der Sozialhilfe", "Abs. 2 Satz 1"),
    sgb2("7", "Leistungsberechtigte", "Abs. 1 Satz 1 Nr. 1"),
  ],
};
