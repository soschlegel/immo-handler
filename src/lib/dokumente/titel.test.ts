import { describe, expect, it } from "vitest";
import { lesbarerDateiname, schlageTitelVor, siehtNachDateinameAus, type TitelAngaben, type TitelOrt } from "./titel";

const mv: TitelOrt = { art: "mietverhaeltnis", name: "WE 12", mietbeginn: "2022-10-01" };
const we: TitelOrt = { art: "wohnung", name: "WE 12" };
const titel = (a: TitelAngaben) => schlageTitelVor(a)?.titel;

describe("Titelvorschlag", () => {
  const faelle: [string, TitelAngaben, string][] = [
    ["Jahr aus dem Dateinamen, nicht aus dem Datum", { kategorie: "ABRECHNUNG", datum: "2025-10-28", dateiname: "Nebenkostenabrechnung_2024.pdf", ort: mv }, "Nebenkostenabrechnung 2024 – WE 12"],
    ["Abrechnung als Korrespondenz abgelegt", { kategorie: "KORRESPONDENZ", dateiname: "Betriebskostenabrechnung_2025_Muster_WE_12.pdf", ort: mv }, "Betriebskostenabrechnung 2025 – WE 12"],
    ["ohne Jahr: Datum statt geratenem Jahr", { kategorie: "ABRECHNUNG", datum: "2024-12-28", dateiname: "scan_0001.pdf", ort: mv }, "Nebenkostenabrechnung vom 28.12.2024 – WE 12"],
    ["an der Abrechnung: Art und Jahr von dort", { kategorie: "ABRECHNUNG", dateiname: "IMG_2041.jpg", ort: { ...we, art: "abrechnung", abrechnung: { art: "HAUSGELD", jahr: 2024 } } }, "Hausgeldabrechnung 2024 – WE 12"],
    ["Rolle geht vor", { kategorie: "SONSTIGES", abrechnungsRolle: "HEIZKOSTENABRECHNUNG", dateiname: "x_1.pdf", ort: { ...we, art: "abrechnung", abrechnung: { art: "NEBENKOSTEN", jahr: 2024 } } }, "Heizkostenabrechnung 2024 – WE 12"],
    ["an der Einheit bleibt die Art offen", { kategorie: "ABRECHNUNG", dateiname: "scan_1.pdf", ort: we }, "Abrechnung – WE 12"],
    ["KI-Ergebnis nennt Jahr und Art", { kategorie: "ABRECHNUNG", dateiname: "scan_1.pdf", ort: we, ki: { dokumentArt: "HAUSGELDABRECHNUNG", jahr: 2023 } }, "Hausgeldabrechnung 2023 – WE 12"],
    ["Mietvertrag mit Mietbeginn", { kategorie: "MIETVERTRAG", datum: "2022-09-15", dateiname: "MV_Muster.pdf", ort: mv }, "Mietvertrag – WE 12 (ab 01.10.2022)"],
    ["Kaufvertrag", { kategorie: "KAUFVERTRAG", datum: "2020-03-10", dateiname: "scan.pdf", ort: we }, "Kaufvertrag – WE 12 (vom 10.03.2020)"],
    ["Rechnung mit Absender aus dem Dateinamen", { kategorie: "RECHNUNG", datum: "2026-03-12", dateiname: "Rechnung_Beispiel_GmbH_2026-03-12.pdf", ort: we }, "Rechnung Beispiel GmbH – 12.03.2026"],
    ["Rechnung ohne Absender", { kategorie: "RECHNUNG", datum: "2026-03-12", dateiname: "IMG_1.jpg", ort: we }, "Rechnung – WE 12 – 12.03.2026"],
    ["Schreiben mit sprechendem Dateinamen", { kategorie: "KORRESPONDENZ", dateiname: "Hausordnung_neu.pdf", ort: we }, "Hausordnung neu – WE 12"],
    ["Schreiben als Scan", { kategorie: "KORRESPONDENZ", datum: "2026-03-12", dateiname: "scan0001.pdf", ort: we }, "Schreiben vom 12.03.2026 – WE 12"],
    ["Protokoll", { kategorie: "PROTOKOLL", datum: "2026-03-12", dateiname: "Übergabe_WE12.pdf", ort: mv }, "Übergabeprotokoll vom 12.03.2026 – WE 12"],
    ["Foto ohne Angaben", { kategorie: "FOTO", dateiname: "IMG_2041.jpg" }, "Foto"],
    ["Ort steht schon im Dateinamen", { kategorie: "SONSTIGES", dateiname: "Wartung_WE_12.pdf", ort: we }, "Wartung WE 12"],
  ];
  it.each(faelle)("%s", (_, a, soll) => expect(titel(a)).toBe(soll));

  it("ein lesbarer Dateiname bleibt zweiter Vorschlag, ein technischer nicht", () => {
    expect(schlageTitelVor({ kategorie: "ABRECHNUNG", dateiname: "Nebenkosten 2024 Muster.pdf", ort: mv })?.zweiter).toBe("Nebenkosten 2024 Muster");
    expect(schlageTitelVor({ kategorie: "ABRECHNUNG", dateiname: "Nebenkostenabrechnung_2024.pdf", ort: mv })?.zweiter).toBeNull();
    expect(schlageTitelVor({ kategorie: "SONSTIGES", dateiname: "Kontoauszug.pdf" })).toEqual({ titel: "Kontoauszug", zweiter: null });
  });
});

it("lesbarer Dateiname", () => {
  expect(["Kontoauszug_2025.pdf", "hausordnung-neu-2024.pdf", "Foto WE-12 Bad.jpg", "IMG_2041.jpg", "20240312083211.pdf", "Fotos vom 24.12.2026.pdf", "Brief (2).pdf"].map(lesbarerDateiname)).toEqual([
    "Kontoauszug 2025",
    "hausordnung neu 2024",
    "Foto WE-12 Bad",
    null,
    null,
    null,
    "Brief",
  ]);
});

it("sieht nach Dateiname aus", () => {
  const ja = ["Nebenkostenabrechnung_2024", "Rechnung.pdf", "IMG 2041", "scan-2024-03-01", "20240312083211"];
  const nein = ["Mietvertrag", "WE-12", "Nebenkostenabrechnung 2024 – WE 12", "Mietvertrag Muster/Beispiel – WE 12 (ab 01.10.2022)", "Schadensfoto Bad WE 12 5/5 – Dusche"];
  expect(ja.filter((t) => !siehtNachDateinameAus(t))).toEqual([]);
  expect(nein.filter(siehtNachDateinameAus)).toEqual([]);
});
