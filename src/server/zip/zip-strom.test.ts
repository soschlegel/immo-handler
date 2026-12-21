import { describe, expect, it } from "vitest";
import { leseZip, stromZuBytes } from "./test-hilfe";
import { pruefeZipName, zipStrom, type ZipEintrag } from "./zip-strom";

const text = (s: string) => async () => new TextEncoder().encode(s);

describe("ZIP als Datenstrom", () => {
  it("schreibt Einträge mit UTF-8-Namen, Größe und Prüfsumme; lädt erst beim Lesen", async () => {
    const geladen: string[] = [];
    const eintraege: ZipEintrag[] = [
      { name: "Uebersicht.csv", inhalt: text("a;b\r\n") },
      {
        name: "Rechnungen/2025-03-01_Müller.pdf",
        inhalt: async () => {
          geladen.push("pdf");
          return new Uint8Array(70_000).fill(7);
        },
      },
      { name: "Leer.txt", inhalt: async () => new Uint8Array(0) },
    ];
    const strom = zipStrom(eintraege);
    expect(geladen).toEqual([]);
    const zip = await stromZuBytes(strom);
    const dateien = leseZip(zip);
    expect([...dateien.keys()]).toEqual(["Uebersicht.csv", "Rechnungen/2025-03-01_Müller.pdf", "Leer.txt"]);
    expect(dateien.get("Uebersicht.csv")!.toString()).toBe("a;b\r\n");
    expect(dateien.get("Rechnungen/2025-03-01_Müller.pdf")!.length).toBe(70_000);
    expect(geladen).toEqual(["pdf"]);
  });

  it("lehnt Pfade mit .., führendem / oder Backslash und doppelte Namen ab", async () => {
    for (const n of ["../x", "/x", "a\\b", "a//b", ""]) expect(() => pruefeZipName(n)).toThrow();
    await expect(stromZuBytes(zipStrom([{ name: "a", inhalt: text("1") }, { name: "a", inhalt: text("2") }]))).rejects.toThrow(/Doppelter/);
  });
});
