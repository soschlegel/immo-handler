import { describe, expect, it } from "vitest";
import { HEUTE, vollstaendig, werte } from "@/lib/mietvertrag/test-daten";
import { mietsacheKurz, setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mietvertragAlsPdf } from "./pdf";

const normal = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ");

describe("Mietvertrag als PDF", () => {
  it("erzeugt ein gültiges PDF: Hinweisblatt ohne Zählung, Vertrag mit Seite x von y, Umlaute, § und €", async () => {
    const w = werte(vollstaendig((a) => (a.sondervereinbarungen = "<script>alert('x')</script> & <b>fett</b>")));
    const v = setzeVertrag(w);
    const pdf = await mietvertragAlsPdf(v, { mietsache: mietsacheKurz(w), erstelltAm: HEUTE });
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const { seiten, titel, sprache } = await lesePdf(pdf);
    expect(titel).toBe("Mietvertrag über Wohnraum – WE 3 – Seeweg 1, Berlin");
    expect(sprache).toBe("de-DE");
    expect(seiten.length).toBe(6);
    expect(seiten[0]).toContain("nicht Teil des Mietvertrags");
    expect(seiten[0]).toContain("keine Rechtsberatung");
    expect(seiten[0]).not.toMatch(/Seite \d+ von/);
    const vertragsSeiten = seiten.slice(1);
    vertragsSeiten.forEach((s, i) => expect(s).toContain(`Seite ${i + 1} von ${vertragsSeiten.length}`));
    const text = normal(vertragsSeiten.join("\n"));
    for (const erwartet of ["Max Mustermann", "Anna Müller", "Jörg Weiß", "800,00 €", "950,00 €", "2.400,00 €", "01.02.2027", "§ 551 Abs. 2 BGB", "DE89 3704 0044 0532 0130 00", "Seeweg 1, 12345 Berlin"]) {
      expect(text).toContain(erwartet);
    }
    // Paragraphen fortlaufend und jeweils einmal
    const nummern = [...text.matchAll(/§ (\d+) (?=[A-ZÄÖÜ][a-zäöüß])/g)].map((m) => Number(m[1])).filter((n) => n <= v.paragraphen.length);
    expect([...new Set(nummern)]).toEqual(v.paragraphen.map((p) => p.nummer));
    // Freitext erscheint als Text
    expect(text).toContain("<script>alert('x')</script> & <b>fett</b>");
    expect(text).not.toMatch(/undefined|null|NaN|\[fehlt/);
  });

  it("hält Überschrift, „Ort, Datum“ und alle Unterschriftsfelder zusammen, auch bei drei Vermietern und vier Mietern", async () => {
    for (const n of [0, 10, 20, 30, 40]) {
      const w = werte(
        vollstaendig((a) => {
          a.weitereVermieter = [{ name: "Petra Beispiel", anschrift: "Ahornallee 1, 12345 Musterstadt" }, { name: "Grundbesitz Muster GbR", anschrift: "Birkenstraße 9, 54321 Beispielhausen" }];
          a.mieter = [...a.mieter, { name: "Hans Probe", geburtsdatum: "", anschrift: "" }, { name: "Lena Probe", geburtsdatum: "", anschrift: "" }];
          a.sondervereinbarungen = "Der Mieter darf im Hof ein Fahrrad abstellen. ".repeat(n);
        }),
      );
      const { seiten } = await lesePdf(await mietvertragAlsPdf(setzeVertrag(w), { mietsache: mietsacheKurz(w), erstelltAm: HEUTE }));
      const mitUnterschriften = seiten.map(normal).filter((s) => s.includes("Ort, Datum:"));
      expect(mitUnterschriften).toHaveLength(1);
      for (const name of ["Unterschriften", "Max Mustermann", "Grundbesitz Muster GbR", "Anna Müller", "Lena Probe"]) expect(mitUnterschriften[0]).toContain(name);
    }
  });
});
