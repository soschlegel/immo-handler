import { describe, expect, it } from "vitest";
import { FOTO_MAX_PIXEL, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";
import { bildFuerPdf, ladeSharp } from "./bilder";
import { riesenPng, testPng } from "./test-hilfe";

/** Großes Bild mit Rauschen (gleichfarbige Flächen komprimieren zu gut, um etwas zu zeigen). */
async function rauschen(breite: number, hoehe: number, format: "png" | "webp"): Promise<Uint8Array> {
  const sharp = (await import("sharp")).default;
  const roh = Buffer.alloc(breite * hoehe * 3);
  for (let i = 0; i < roh.length; i++) roh[i] = (i * 7919) % 251;
  const b = sharp(roh, { raw: { width: breite, height: hoehe, channels: 3 } });
  return new Uint8Array(await (format === "png" ? b.png() : b.webp()).toBuffer());
}

describe("Bilder fürs PDF", () => {
  it("andere Typen sind nicht einbettbar", async () => {
    expect(await bildFuerPdf(new Uint8Array([1, 2]), "application/pdf")).toEqual({ daten: null, bearbeitet: false });
  });

  it("verkleinert große Bilder auf die längste Kante und wandelt WebP in JPEG", async () => {
    if (!(await ladeSharp())) return; // ohne sharp: nichts zu prüfen (Rückfall siehe nächster Test)
    const sharp = (await import("sharp")).default;
    const gross = await rauschen(2400, 1200, "png");
    const r = await bildFuerPdf(gross, "image/png", { kante: 800 });
    expect(r.bearbeitet).toBe(true);
    const meta = await sharp(r.daten!).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 800, 400]);
    expect(r.daten!.length).toBeLessThan(gross.length);

    const webp = await bildFuerPdf(await rauschen(300, 200, "webp"), "image/webp");
    expect(webp.bearbeitet).toBe(true);
    expect((await sharp(webp.daten!).metadata()).format).toBe("jpeg");
  });

  it("kleine Bilder bleiben unverändert, wenn das Neukodieren nichts spart", async () => {
    const klein = testPng(20, 10);
    const r = await bildFuerPdf(klein, "image/png");
    expect(r.daten).toBe(klein);
    expect(r.bearbeitet).toBe(false);
  });
});

describe("Maßgrenzen (Paket „sicher“)", () => {
  it("Pixelbombe: Maße aus dem Kopf über der Grenze → nicht eingebettet, als zu groß gemeldet", async () => {
    const bombe = riesenPng();
    expect(bombe.length).toBeLessThan(100);
    expect(masseAmInhalt(bombe)).toEqual({ breite: 20_000, hoehe: 20_000 });
    expect(20_000 * 20_000).toBeGreaterThan(FOTO_MAX_PIXEL);
    expect(await bildFuerPdf(bombe, "image/png")).toEqual({ daten: null, bearbeitet: false, zuGross: true });
  });

  it("unlesbare Maße → nicht eingebettet", async () => {
    expect(await bildFuerPdf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), "image/png")).toMatchObject({ daten: null, zuGross: true });
  });

  it("Original unbearbeitet nur unter ORIGINAL_MAX_PIXEL: auch wenn sharp scheitert, nie das große Original", async () => {
    // 10 000 × 6 000 = 60 MP: unter der Fotogrenze, über der Grenze fürs Original; Daten kaputt → sharp scheitert
    const gross = riesenPng(10_000, 6_000);
    expect(10_000 * 6_000).toBeGreaterThan(ORIGINAL_MAX_PIXEL);
    expect(await bildFuerPdf(gross, "image/png")).toMatchObject({ daten: null, zuGross: true });
    // 4 000 × 3 000 = 12 MP mit kaputten Daten: Original darf (wie bisher) eingebettet werden
    const mittel = riesenPng(4_000, 3_000);
    expect((await bildFuerPdf(mittel, "image/png")).daten).toBe(mittel);
  });
});

describe("TIFF", () => {
  it("Vorschau: erste Seite als JPEG; im PDF nur nach Umwandlung", async () => {
    const { tiffVorschau } = await import("./bilder");
    if (!(await ladeSharp())) {
      // Rückfall ohne sharp: keine Vorschau, im PDF nicht einbettbar
      expect(await tiffVorschau(new Uint8Array([0x49, 0x49, 0x2a, 0]))).toBeNull();
      return;
    }
    const sharp = (await import("sharp")).default;
    const roh = Buffer.alloc(400 * 300 * 3, 200);
    const tiff = new Uint8Array(await sharp(roh, { raw: { width: 400, height: 300, channels: 3 } }).tiff({ compression: "lzw" }).toBuffer());
    const v = await tiffVorschau(tiff);
    expect(v).not.toBeNull();
    expect((await sharp(v!).metadata()).format).toBe("jpeg");
    expect((await bildFuerPdf(tiff, "image/tiff")).bearbeitet).toBe(true);
    expect(await tiffVorschau(new Uint8Array([0x49, 0x49, 0x2a, 0, 1, 2]))).toBeNull();
  });
});
