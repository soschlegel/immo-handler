import { describe, expect, it } from "vitest";
import { MAX_GROESSE } from "@/server/speicher";
import {
  A4,
  einpassen,
  ergebnisText,
  istFoto,
  MAX_FOTOS,
  MAX_FOTOS_EINGABE,
  MELDUNG_DATEI_ZU_GROSS,
  MELDUNG_GEMISCHT,
  MELDUNG_ZU_VIELE,
  pdfDateiname,
  pruefeAuswahl,
  SEITENRAND,
  seitenFormat,
  verschiebe,
} from "./fotos-dokument";

const foto = (name = "a.jpg", groesse = 1000, typ = "image/jpeg") => ({ name, typ, groesse });

describe("Seitenformat und Einpassen", () => {
  it("quer, hoch, quadratisch", () => {
    expect(seitenFormat({ breite: 4000, hoehe: 3000 })).toEqual({ breite: A4.lang, hoehe: A4.kurz });
    expect(seitenFormat({ breite: 3000, hoehe: 4000 })).toEqual({ breite: A4.kurz, hoehe: A4.lang });
    expect(seitenFormat({ breite: 2000, hoehe: 2000 })).toEqual({ breite: A4.kurz, hoehe: A4.lang });
  });

  it("Beispiele aus dem Dateikopf; mittig, unverzerrt, Rand mindestens 10 mm", () => {
    for (const [b, h, w, hh] of [
      [4000, 3000, 718, 539],
      [3000, 4000, 539, 718],
      [200, 100, 144, 72],
      [1000, 6000, 131, 785],
    ]) {
      const bild = { breite: b, hoehe: h };
      const s = seitenFormat(bild);
      const l = einpassen(bild);
      expect([Math.round(l.breite), Math.round(l.hoehe)]).toEqual([w, hh]);
      expect(l.breite / l.hoehe).toBeCloseTo(b / h, 5);
      expect(l.x).toBeCloseTo(s.breite - l.x - l.breite, 5);
      expect(l.y).toBeCloseTo(s.hoehe - l.y - l.hoehe, 5);
      expect(Math.min(l.x, l.y)).toBeGreaterThanOrEqual(SEITENRAND - 0.001);
    }
  });
});

describe("Reihenfolge", () => {
  it("verschiebt, ohne die Vorlage zu ändern; außerhalb bleibt alles gleich", () => {
    const liste = ["a", "b", "c"];
    expect(verschiebe(liste, 2, 0)).toEqual(["c", "a", "b"]);
    expect(verschiebe(liste, 0, 1)).toEqual(["b", "a", "c"]);
    expect(verschiebe(liste, 0, -1)).toEqual(liste);
    expect(verschiebe(liste, 2, 3)).toEqual(liste);
    expect(liste).toEqual(["a", "b", "c"]);
  });
});

describe("Auswahl für ein Dokument", () => {
  it("leer, eine Datei, mehrere Fotos", () => {
    expect(pruefeAuswahl([])).toEqual({ art: "leer" });
    expect(pruefeAuswahl([foto()])).toEqual({ art: "einzeln" });
    expect(pruefeAuswahl([foto("a.pdf", 1, "application/pdf")])).toEqual({ art: "einzeln" });
    expect(pruefeAuswahl([foto(), foto("b.png", 1, "image/png"), foto("C.WEBP", 1, "")])).toEqual({ art: "fotos", seiten: 3 });
  });

  it("gemischt, zwei PDFs, TIFF und HEIC werden mit Meldung abgelehnt", () => {
    for (const zweite of [foto("b.pdf", 1, "application/pdf"), foto("b.tif", 1, "image/tiff"), foto("b.heic", 1, "image/heic"), foto("b.txt", 1, "")]) {
      expect(pruefeAuswahl([foto(), zweite])).toEqual({ art: "fehler", meldung: MELDUNG_GEMISCHT });
    }
    const pdf = foto("a.pdf", 1, "application/pdf");
    expect(pruefeAuswahl([pdf, pdf])).toEqual({ art: "fehler", meldung: MELDUNG_GEMISCHT });
    expect(istFoto({ name: "scan.pdf", typ: "" })).toBe(false);
  });

  it("Grenzen: Anzahl und Größe, genau an der Grenze erlaubt; dieselbe Grenze wie die Dateiablage", () => {
    expect(MAX_FOTOS_EINGABE).toBe(MAX_GROESSE);
    expect(pruefeAuswahl(Array.from({ length: MAX_FOTOS }, () => foto()))).toEqual({ art: "fotos", seiten: MAX_FOTOS });
    expect(pruefeAuswahl(Array.from({ length: MAX_FOTOS + 1 }, () => foto()))).toEqual({ art: "fehler", meldung: MELDUNG_ZU_VIELE });
    const halb = MAX_FOTOS_EINGABE / 2;
    expect(pruefeAuswahl([foto("a.jpg", halb), foto("b.jpg", halb)]).art).toBe("fotos");
    const zuGross = pruefeAuswahl([foto("a.jpg", halb), foto("b.jpg", halb + 1024 * 1024)]);
    expect(zuGross).toMatchObject({ art: "fehler", meldung: expect.stringContaining("zusammen 26 MB") });
    expect(pruefeAuswahl([foto("a.pdf", MAX_FOTOS_EINGABE + 1, "application/pdf")])).toEqual({ art: "fehler", meldung: MELDUNG_DATEI_ZU_GROSS });
  });

  it("Texte: Ergebnis und Dateiname", () => {
    expect(ergebnisText(3)).toBe("3 Fotos werden zu einem PDF mit 3 Seiten.");
    expect(pdfDateiname("Mietvertrag Müller 2026/27", "24.12.2026")).toBe("Mietvertrag Müller 2026 27.pdf");
    expect(pdfDateiname("  ", "24.12.2026")).toBe("Fotos vom 24.12.2026.pdf");
    expect(pdfDateiname(null, "24.12.2026")).toBe("Fotos vom 24.12.2026.pdf");
  });
});
