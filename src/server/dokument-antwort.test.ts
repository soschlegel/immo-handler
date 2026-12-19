import { describe, expect, it } from "vitest";
import { dateiAntwort, disposition } from "./dokument-antwort";

const inhalt = new TextEncoder().encode("%PDF-1.4 test");

describe("dateiAntwort", () => {
  it("PDF inline: Typ, Länge, nosniff, kein Cache, nicht einbettbar, keine Sandbox", async () => {
    const a = dateiAntwort({ inhalt, mimeTyp: "application/pdf", dateiname: "Vertrag.pdf" }, false);
    expect(a.headers.get("Content-Type")).toBe("application/pdf");
    expect(a.headers.get("Content-Length")).toBe(String(inhalt.length));
    expect(a.headers.get("Content-Disposition")).toMatch(/^inline; filename="Vertrag.pdf"/);
    expect(a.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(a.headers.get("Cache-Control")).toBe("private, no-store");
    expect(a.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
    expect(new Uint8Array(await a.arrayBuffer())).toEqual(inhalt);
  });

  it("Bild inline in einer Sandbox", () => {
    const a = dateiAntwort({ inhalt, mimeTyp: "image/png", dateiname: "foto.png" }, false);
    expect(a.headers.get("Content-Disposition")).toMatch(/^inline;/);
    expect(a.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(a.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("PDF als Download (?download) bekommt ebenfalls die Sandbox", () => {
    const a = dateiAntwort({ inhalt, mimeTyp: "application/pdf", dateiname: "Vertrag.pdf" }, true);
    expect(a.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    expect(a.headers.get("Content-Security-Policy")).toContain("sandbox");
  });

  it("nicht anzeigbare Typen nur als Download, mit Sandbox", () => {
    const a = dateiAntwort({ inhalt, mimeTyp: "text/html", dateiname: "x.html" }, false);
    expect(a.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    expect(a.headers.get("Content-Security-Policy")).toContain("sandbox");
  });
});

describe("disposition", () => {
  it("ASCII-Ersatz und UTF-8-Name, keine Anführungszeichen oder Semikolons im einfachen Namen", () => {
    expect(disposition("inline", 'Über "a";b\\c.pdf')).toBe(
      `inline; filename="_ber _a__b_c.pdf"; filename*=UTF-8''${encodeURIComponent('Über "a";b\\c.pdf')}`,
    );
  });
});
