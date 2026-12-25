import { describe, expect, it } from "vitest";
import { jahrAusTitel } from "@/lib/belege/jahr";
import { abschnittVon, listenJahr, type Abschnitt } from "./abschnitt";
import { eintrag } from "./beispiel";
import type { DokumentEintrag } from "./eintrag";

describe("Abschnitt", () => {
  const faelle: [Partial<DokumentEintrag>, Abschnitt][] = [
    [{ kategorie: "MIETVERTRAG", titel: "Mietvertrag" }, "vertraege"],
    [{ kategorie: "KAUFVERTRAG", titel: "Kaufvertrag" }, "vertraege"],
    [{ kategorie: "KORRESPONDENZ", titel: "Aufhebungsvertrag Erika Muster – WE 12" }, "vertraege"],
    [{ kategorie: "ABRECHNUNG", titel: "Messdienst" }, "abrechnungen"],
    [{ kategorie: "SONSTIGES", titel: "Beleg", ort: { art: "abrechnung", id: "a" } }, "abrechnungen"],
    [{ kategorie: "KORRESPONDENZ", titel: "Einzelabrechnung_Betriebskosten_12B" }, "abrechnungen"],
    [{ kategorie: "KORRESPONDENZ", titel: "Betriebs- und Heizkostenabrechnung 2024" }, "abrechnungen"],
    [{ kategorie: "KORRESPONDENZ", titel: "Widerspruch gegen die Nebenkostenabrechnung 2024" }, "schreiben"],
    [{ kategorie: "KORRESPONDENZ", titel: "Abrechnung der Mietkaution – Erika Muster" }, "schreiben"],
    [{ kategorie: "PROTOKOLL", titel: "Übergabeprotokoll" }, "fotos"],
    [{ kategorie: "SONSTIGES", titel: "Schadensfoto Bad", mimeTyp: "image/jpeg" }, "fotos"],
    [{ kategorie: "SONSTIGES", titel: "Hausbank: Jahreskontoauszug 2025" }, "sonstiges"],
    [{ kategorie: "RECHNUNG", titel: "Rechnung Beispiel GmbH" }, "rechnungen"],
    // Paket „nacharbeit8“: als Beleg verknüpft (Buchung oder Angebot/Rechnung am Schaden)
    [{ kategorie: "KORRESPONDENZ", titel: "Handwerkerrechnung Beispiel GmbH", beleg: true }, "rechnungen"],
    [{ kategorie: "SONSTIGES", titel: "Angebot Dachrinne", beleg: true }, "rechnungen"],
    [{ kategorie: "SONSTIGES", titel: "Kassenzettel", mimeTyp: "image/jpeg", beleg: true }, "rechnungen"],
    [{ kategorie: "RECHNUNG", titel: "Quittung", mimeTyp: "image/jpeg" }, "rechnungen"],
    // Gegenbeispiele
    [{ kategorie: "KORRESPONDENZ", titel: "Widerspruch gegen die Rechnung vom 03.02.2025" }, "schreiben"],
    [{ kategorie: "KORRESPONDENZ", titel: "Widerspruch gegen die Rechnung vom 03.02.2025", beleg: true }, "schreiben"],
    [{ kategorie: "KORRESPONDENZ", titel: "Rechnung zur Kenntnis" }, "schreiben"],
    [{ kategorie: "KORRESPONDENZ", titel: "Auftrag an Beispiel GmbH", beleg: true, vorgang: "Schaden:s:d" }, "schreiben"],
    [{ kategorie: "FOTO", titel: "Bad nach der Reparatur", mimeTyp: "image/jpeg", beleg: true }, "fotos"],
    [{ kategorie: "MIETVERTRAG", titel: "Mietvertrag", beleg: true }, "vertraege"],
    [{ kategorie: "ABRECHNUNG", titel: "Messdienst", beleg: true }, "abrechnungen"],
  ];
  it.each(faelle)("%o → %s", (a, soll) => expect(abschnittVon(eintrag({ id: "x", ...a }))).toBe(soll));
});

describe("Jahr in der Liste", () => {
  it("Abrechnungsjahr, sonst Jahr im Titel, sonst Datum; bei Schreiben zählt das Datum", () => {
    expect(listenJahr(eintrag({ id: "x", titel: "Abrechnung", kategorie: "ABRECHNUNG", abrechnungJahr: 2023 }))).toBe(2023);
    expect(listenJahr(eintrag({ id: "x", titel: "Nebenkostenabrechnung_2024", datum: "2025-10-26" }))).toBe(2024);
    expect(listenJahr(eintrag({ id: "x", titel: "Einzelabrechnung", datum: "2025-10-26" }))).toBe(2025);
    expect(listenJahr(eintrag({ id: "x", titel: "Widerspruch 2023", datum: "2025-10-26" }))).toBe(2025);
    expect(listenJahr(eintrag({ id: "x", titel: "Brief", datum: null, erstelltAm: "2026-02-01T10:00:00.000Z" }))).toBe(2026);
  });
  it("Jahr aus dem Titel", () => {
    expect(["Abrechnung_2024", "Abrechnung 2023/2024", "Abrechnung 28.12.2024", "Abrechnung 2023 vom 28.12.2024", "WE 2514"].map(jahrAusTitel)).toEqual([2024, null, null, 2023, null]);
  });
});
