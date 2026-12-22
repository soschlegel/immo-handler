// Verkleinerte Vorschau (ohne Datenbank): Verkleinern, Rückfall auf das Original ohne sharp, keine Vorschau bei zu
// großen Bildern, ETag und 304. `bildFuerPdf` ist nachgestellt (Verhalten mit und ohne sharp).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NichtGefundenFehler } from "@/server/access/fehler";

const bilder = vi.hoisted(() => ({ ergebnis: { daten: null as Uint8Array | null, bearbeitet: false, zuGross: false } }));
vi.mock("@/server/pdf/bilder", () => ({ bildFuerPdf: async () => bilder.ergebnis }));

const { verkleinere, vorschauAntwort, willVorschau } = await import("./bildvorschau");

const original = { inhalt: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), mimeTyp: "image/jpeg", dateiname: "Küche.jpg" };
const anfrage = (kopf: Record<string, string> = {}) => new Request("http://localhost/api/dokumente/x/datei?klein=1", { headers: kopf });

describe("Bildvorschau", () => {
  beforeEach(() => {
    bilder.ergebnis = { daten: null, bearbeitet: false, zuGross: false };
  });

  it("erkennt ?klein=1", () => {
    expect(willVorschau(anfrage())).toBe(true);
    expect(willVorschau(new Request("http://localhost/api/dokumente/x/datei"))).toBe(false);
  });

  it("liefert das verkleinerte JPEG mit privatem Cache-Kopf und ETag", async () => {
    bilder.ergebnis = { daten: new Uint8Array([9, 9]), bearbeitet: true, zuGross: false };
    const r = await vorschauAntwort(anfrage(), original);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    expect(r.headers.get("cache-control")).toBe("private, no-cache");
    expect(r.headers.get("etag")).toMatch(/^"k480-[0-9a-f]{40}"$/);
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([9, 9]);
    expect(r.headers.get("content-disposition")).toContain("Vorschau");
  });

  it("ohne sharp (unverändert): Rückfall auf das Original", async () => {
    bilder.ergebnis = { daten: original.inhalt, bearbeitet: false, zuGross: false };
    expect(await verkleinere(original)).toEqual({ art: "original" });
    const r = await vorschauAntwort(anfrage(), original);
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([...original.inhalt]);
  });

  it("andere Dateitypen bekommen das Original, zu große Bilder keine Vorschau (404)", async () => {
    expect(await verkleinere({ ...original, mimeTyp: "application/pdf" })).toEqual({ art: "original" });
    bilder.ergebnis = { daten: null, bearbeitet: false, zuGross: true };
    await expect(vorschauAntwort(anfrage(), original)).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("antwortet mit 304, wenn der ETag passt (ohne erneut zu verkleinern)", async () => {
    bilder.ergebnis = { daten: new Uint8Array([9]), bearbeitet: true, zuGross: false };
    const etag = (await vorschauAntwort(anfrage(), original)).headers.get("etag")!;
    bilder.ergebnis = { daten: null, bearbeitet: false, zuGross: true }; // würde 404 liefern, wenn neu gerechnet
    const r = await vorschauAntwort(anfrage({ "if-none-match": etag }), original);
    expect(r.status).toBe(304);
    expect(r.headers.get("etag")).toBe(etag);
  });
});
