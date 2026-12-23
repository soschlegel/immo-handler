import { describe, expect, it } from "vitest";
import type { ProtokollAnsicht } from "@/server/dienste/uebergabe-ansicht";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { uebergabeprotokollAlsPdf, type ProtokollBilder } from "./pdf";

const normal = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ");

function ansicht(o: { fotos?: number; zaehler?: boolean; webp?: boolean } = {}): ProtokollAnsicht {
  const fotos = Array.from({ length: o.fotos ?? 0 }, (_, i) => ({
    id: `f${i}`,
    beschriftung: `Foto ${i + 1}`,
    dateiname: o.webp && i === 0 ? "handy.webp" : `foto${i + 1}.png`,
  }));
  return {
    id: "p1",
    mietverhaeltnisId: "mv1",
    art: "EINZUG",
    titel: "Übergabeprotokoll Einzug",
    status: "ABGESCHLOSSEN",
    datum: "19.12.2026",
    abgeschlossenAm: new Date("2026-12-19T13:05:00Z"),
    anwesende: "Vera Vermieter, Anna Müller",
    bemerkungen: "Rauchwarnmelder geprüft.",
    objekt: { name: "Haus am See", anschrift: "Seeweg 1, 12345 Berlin" },
    wohnung: { bezeichnung: "WE 3", lage: "2. OG links" },
    mieter: ["Anna Müller", "Jörg Weiß"],
    keineZaehler: o.zaehler === false,
    zaehler:
      o.zaehler === false
        ? []
        : [
            { zaehlerId: "z1", art: "Strom", nummer: "S-1", einheit: "kWh", lage: "Keller", stand: "1.000,5", notiz: null },
            { zaehlerId: "z2", art: "Kaltwasser", nummer: "W-1", einheit: "m³", lage: null, stand: "12,345", notiz: "Zähler getauscht" },
            { zaehlerId: "z3", art: "Gas", nummer: "G-7", einheit: "m³", lage: "Flur", stand: "4.321", notiz: null },
          ],
    schluessel: [
      { art: "Wohnungstür", anzahl: 2, notiz: null },
      { art: "Briefkasten", anzahl: 1, notiz: "neu" },
    ],
    raeume: [
      { index: 0, name: "Küche", zustand: "IN_ORDNUNG", zustandText: "In Ordnung", beschreibung: null, fotos: fotos.slice(0, Math.ceil(fotos.length / 2)) },
      { index: 1, name: "Bad", zustand: "MANGEL", zustandText: "Mangel", beschreibung: "Fliese über der Wanne gesprungen.", fotos: fotos.slice(Math.ceil(fotos.length / 2)) },
    ],
    fotosAllgemein: [],
    unterschriften: [
      { rolle: "vermieter", titel: "Vermieter", name: "Vera Vermieter", vorhanden: true },
      { rolle: "mieter", titel: "Mieter", name: "Anna Müller", vorhanden: true },
    ],
    papier: null,
    dokumentId: null,
  };
}

function bilder(a: ProtokollAnsicht): ProtokollBilder {
  const fotos = new Map<string, { inhalt: Uint8Array; mimeTyp: string }>();
  for (const r of a.raeume) {
    r.fotos.forEach((f, i) => {
      const webp = f.dateiname.endsWith(".webp");
      // abwechselnd hoch und quer
      fotos.set(f.id, webp ? { inhalt: Buffer.from("RIFF0000WEBPVP8 "), mimeTyp: "image/webp" } : { inhalt: testPng(i % 2 ? 40 : 30, i % 2 ? 30 : 40), mimeTyp: "image/png" });
    });
  }
  return { fotos, unterschriften: { vermieter: testPng(60, 20, [0, 0, 0]), mieter: testPng(60, 20, [0, 0, 120]) } };
}

describe("Übergabeprotokoll als PDF", () => {
  it("ohne Fotos: Angaben, Zählerstände mit Einheit, Raum mit Mangel, Unterschriften und Hinweis", async () => {
    const a = ansicht();
    const pdf = await uebergabeprotokollAlsPdf(a, bilder(a), { erstelltAm: new Date(0) });
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const { seiten, text, titel } = await lesePdf(pdf);
    expect(titel).toBe("Übergabeprotokoll Einzug – Haus am See · WE 3 – 19.12.2026");
    expect(seiten.length).toBe(1);
    expect(seiten[0]).toContain("Seite 1 von 1");
    const t = normal(text);
    for (const erwartet of [
      "Haus am See · WE 3 (2. OG links)",
      "Seeweg 1, 12345 Berlin",
      "Anna Müller, Jörg Weiß",
      "1.000,5 kWh",
      "12,345 m³",
      "Zähler getauscht",
      "Bad – Mangel",
      "Fliese über der Wanne gesprungen.",
      "Vera Vermieter",
      "Rauchwarnmelder geprüft.",
      "Abgeschlossen am 19.12.2026, 14:05",
      "keine qualifizierte elektronische Signatur",
    ]) {
      expect(t).toContain(erwartet);
    }
    expect(t).not.toMatch(/undefined|null|NaN/);
  });

  it("ohne Zähler: Hinweis statt Tabelle", async () => {
    const a = ansicht({ zaehler: false });
    const { text } = await lesePdf(await uebergabeprotokollAlsPdf(a, bilder(a)));
    expect(normal(text)).toContain("Keine Zähler in dieser Einheit.");
    expect(normal(text)).not.toContain("kWh");
  });

  it("mit vielen Fotos: mehrere Seiten, jede mit Kopf und Seitenzahl, alle Beschriftungen", async () => {
    const a = ansicht({ fotos: 24 });
    const pdf = await uebergabeprotokollAlsPdf(a, bilder(a));
    const { seiten, text } = await lesePdf(pdf);
    expect(seiten.length).toBeGreaterThan(1);
    seiten.forEach((s, i) => expect(s).toContain(`Seite ${i + 1} von ${seiten.length}`));
    for (let i = 1; i <= 24; i++) expect(normal(text)).toContain(`Foto ${i}`);
    // Die Unterschriften stehen nach allen Fotos.
    expect(normal(seiten.at(-1)!)).toContain("Unterschriften");
  });

  it("WebP-Fotos und unlesbare Bilder erscheinen als Platzhalter mit Dateiname", async () => {
    const a = ansicht({ fotos: 3, webp: true });
    const b = bilder(a);
    b.fotos.set("f1", { inhalt: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), mimeTyp: "image/jpeg" });
    const { text } = await lesePdf(await uebergabeprotokollAlsPdf(a, b));
    expect(normal(text)).toContain("WebP-Foto „handy.webp“ – im PDF nicht darstellbar");
    expect(normal(text)).toContain("Foto „foto2.png“ ließ sich nicht einbetten");
  });

  it("zu große Bilder (Paket „sicher“): Foto und Unterschrift mit sichtbarem Vermerk statt Bild", async () => {
    const a = ansicht({ fotos: 2 });
    const b = bilder(a);
    b.fotos.set("f1", { inhalt: null, mimeTyp: "image/png", zuGross: true });
    b.unterschriftenZuGross = { mieter: true };
    const { text } = await lesePdf(await uebergabeprotokollAlsPdf(a, b));
    expect(normal(text)).toContain("„foto2.png“: Bild zu groß, nicht im PDF");
    expect(normal(text)).toContain("(Unterschrift: Bild zu groß, nicht im PDF)");
  });

  it("Unterschriften auf Papier: Satz mit Datum und Scan, Hinweis, keine Unterschriftsfelder", async () => {
    const a = {
      ...ansicht(),
      unterschriften: ansicht().unterschriften.map((u) => ({ ...u, vorhanden: false })),
      papier: { am: "18.12.2026", hinweis: "Unterschrieben von Vera Vermieter und Anna Müller im Original.", dokument: { id: "d1", titel: "Scan Einzug" } },
    };
    const { text } = await lesePdf(await uebergabeprotokollAlsPdf(a, { fotos: new Map(), unterschriften: {} }));
    const t = normal(text);
    expect(t).toContain("Auf Papier unterschrieben am 18.12.2026 (siehe Dokument „Scan Einzug“).");
    expect(t).toContain("im Original.");
    expect(t).toContain("die Unterschriften liegen auf Papier vor");
    expect(t).not.toContain("keine qualifizierte elektronische Signatur");
  });

  it("eine unlesbare Unterschrift lässt die Erzeugung scheitern", async () => {
    const a = ansicht();
    const b = bilder(a);
    b.unterschriften.mieter = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    await expect(uebergabeprotokollAlsPdf(a, b)).rejects.toThrow(/Unterschrift „Mieter“/);
  });
});
