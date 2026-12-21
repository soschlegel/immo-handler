import { describe, expect, it } from "vitest";
import { VERMERK_TEXT, vermerkGrundOhneTitel } from "./email-vermerke";

describe("vermerkGrundOhneTitel (ältere Vermerke mit Titel im Text)", () => {
  it("führt die bekannten Texte auf den festen Text ohne Titel zurück", () => {
    expect(vermerkGrundOhneTitel("schon vorhanden als „Geheimer Kaufvertrag“")).toBe(VERMERK_TEXT.vorhanden);
    expect(vermerkGrundOhneTitel("gleiches Bild schon vorhanden als „Logo „A“ B“ (z. B. Signatur oder zitiertes Bild)")).toBe(VERMERK_TEXT.bildVorhanden);
    expect(vermerkGrundOhneTitel("Inhalt auch an anderem Ort vorhanden („Mietvertrag Müller“)")).toBe(VERMERK_TEXT.auchAnderswo);
    expect(vermerkGrundOhneTitel("nachträglich entfernt: doppelt, gleicher Inhalt wie „Rechnung X“")).toBe(VERMERK_TEXT.bereinigtDoppelt);
  });
  it("unbekannte Texte: ohne den Teil ab dem Anführungszeichen; ohne Anführungszeichen unverändert", () => {
    expect(vermerkGrundOhneTitel("etwas anderes („Titel“)")).toBe("etwas anderes");
    expect(vermerkGrundOhneTitel("größer als 25 MB")).toBe("größer als 25 MB");
    expect(vermerkGrundOhneTitel(VERMERK_TEXT.bildVorhanden)).toBe(VERMERK_TEXT.bildVorhanden);
  });
});
