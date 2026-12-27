import { describe, expect, it } from "vitest";
import { kiSendenSatz, MELDUNG_KI_UNTERSCHRIFT, planeKiSenden, type KiDokument } from "./ki-grundlage";

const ohneDateien = { art: "OPENAI_KOMPATIBEL", kannDateien: false } as const;
const mitDateien = { art: "OPENAI_KOMPATIBEL", kannDateien: true } as const;
const claude = { art: "ANTHROPIC", kannDateien: true } as const;

const dok = (d: Partial<KiDokument>): KiDokument => ({
  mimeTyp: "image/png",
  kategorie: "KORRESPONDENZ",
  text: null,
  textQuelle: null,
  ocrStatus: "KEINE",
  mitUnterschriftsbild: false,
  ...d,
});
const erkannt = { text: "Rechnung 123,45 €", textQuelle: "TEXTERKENNUNG", ocrStatus: "FERTIG" } as const;

describe("Was an die KI geht", () => {
  it("ein Schreiben mit Unterschriftsbild nie, weder als Datei noch als Text", () => {
    for (const e of [ohneDateien, mitDateien, claude]) {
      for (const d of [{ mimeTyp: "application/pdf", text: "Mahnung", textQuelle: "AUSZUG" }, { mimeTyp: "text/plain" }, erkannt] as const) {
        const plan = planeKiSenden(dok({ ...d, mitUnterschriftsbild: true }), e);
        expect(plan).toEqual({ ok: false, grund: "unterschrift", meldung: MELDUNG_KI_UNTERSCHRIFT });
        expect(kiSendenSatz(plan, "Testanbieter")).toBe("Gesendet wird nichts.");
      }
    }
  });

  it("Bild: mit Dateien die Datei, ohne Dateien der erkannte Text", () => {
    expect(planeKiSenden(dok(erkannt), mitDateien)).toEqual({ ok: true, grundlage: "DATEI" });
    expect(planeKiSenden(dok(erkannt), claude)).toEqual({ ok: true, grundlage: "DATEI" });
    expect(planeKiSenden(dok(erkannt), ohneDateien)).toEqual({ ok: true, grundlage: "TEXTERKENNUNG" });
  });

  it("PDF: Textebene als Text, Scan mit Dateien als Datei, ohne Dateien der erkannte Text", () => {
    const textPdf = dok({ mimeTyp: "application/pdf", text: "Hausgeld", textQuelle: "AUSZUG" });
    expect(planeKiSenden(textPdf, ohneDateien)).toEqual({ ok: true, grundlage: "TEXT" });
    expect(planeKiSenden(textPdf, mitDateien)).toEqual({ ok: true, grundlage: "TEXT" });
    expect(planeKiSenden(textPdf, claude)).toEqual({ ok: true, grundlage: "DATEI" });
    const scan = dok({ mimeTyp: "application/pdf", ...erkannt });
    expect(planeKiSenden(scan, mitDateien)).toEqual({ ok: true, grundlage: "DATEI" });
    expect(planeKiSenden(scan, ohneDateien)).toEqual({ ok: true, grundlage: "TEXTERKENNUNG" });
    // Text noch nicht ausgelesen: die Auswertung liest selbst
    expect(planeKiSenden(dok({ mimeTyp: "application/pdf" }), ohneDateien)).toEqual({ ok: true, grundlage: "TEXT" });
  });

  it("TIFF geht immer als erkannter Text; ohne Text Hinweis", () => {
    expect(planeKiSenden(dok({ mimeTyp: "image/tiff", ...erkannt }), claude)).toEqual({ ok: true, grundlage: "TEXTERKENNUNG" });
    const ohne = planeKiSenden(dok({ mimeTyp: "image/tiff", ocrStatus: "LAEUFT" }), claude);
    expect(ohne).toMatchObject({ ok: false, grund: "warten" });
  });

  it("ohne Text: abwarten, starten, gescheitert, nicht verfügbar, nichts gefunden, ungeeignet", () => {
    const grund = (d: Partial<KiDokument>) => {
      const p = planeKiSenden(dok(d), ohneDateien);
      return p.ok ? "ok" : p.grund;
    };
    expect(grund({ ocrStatus: "AUSSTEHEND" })).toBe("warten");
    expect(grund({ ocrStatus: "KEINE" })).toBe("starten");
    expect(grund({ ocrStatus: "FEHLER" })).toBe("gescheitert");
    expect(grund({ ocrStatus: "NICHT_VERFUEGBAR" })).toBe("nicht-verfuegbar");
    expect(grund({ ocrStatus: "FERTIG" })).toBe("kein-text");
    expect(grund({ kategorie: "FOTO" })).toBe("kein-text");
    expect(grund({ mimeTyp: "application/zip" })).toBe("typ");
    expect(grund({ mimeTyp: "application/pdf", ocrStatus: "LAEUFT" })).toBe("warten");
  });

  it("Satz vor dem Senden nennt den erkannten Text und mögliche Fehler", () => {
    expect(kiSendenSatz({ ok: true, grundlage: "TEXTERKENNUNG" }, "Ollama (llama3.2)")).toMatch(
      /per Texterkennung gelesene Text dieses Dokuments an Ollama \(llama3\.2\) \(nicht die Datei\) – er kann Fehler enthalten/,
    );
    expect(kiSendenSatz({ ok: true, grundlage: "DATEI" }, null)).toMatch(/als Datei;/);
  });
});
