import { describe, expect, it } from "vitest";
import { EingabeFehler } from "@/server/access/fehler";
import { pruefeFoto } from "@/server/dienste/uebergabe-dateien";
import { riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { pruefeFotoMasse } from "./foto-masse";

describe("Maße hochgeladener Fotos (Paket „sicher“)", () => {
  it("lehnt Fotos mit riesigen Maßen im Kopf mit klarer Meldung ab", () => {
    const f = (() => {
      try {
        pruefeFotoMasse(riesenPng());
        return null;
      } catch (e) {
        return e;
      }
    })();
    expect(f).toBeInstanceOf(EingabeFehler);
    expect((f as EingabeFehler).feldFehler.datei).toContain("20000 × 20000 Pixeln zu groß (höchstens 250 Megapixel)");
    expect(() => pruefeFoto({ name: "bombe.png", inhalt: riesenPng() })).toThrow(EingabeFehler);
  });

  it("lässt übliche Fotos durch, auch 200-MP-Maße", () => {
    expect(() => pruefeFotoMasse(testPng(40, 30))).not.toThrow();
    expect(() => pruefeFotoMasse(riesenPng(16_320, 12_240))).not.toThrow();
    expect(() => pruefeFoto({ name: "foto.png", inhalt: testPng(40, 30) })).not.toThrow();
  });
});
