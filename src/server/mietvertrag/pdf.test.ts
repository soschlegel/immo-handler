import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { AUFHEBUNG_HINWEISBLATT } from "@/lib/aufhebung/vorlage";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { HEUTE, vollstaendig, werte } from "@/lib/mietvertrag/test-daten";
import { mietsacheKurz, setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { mietvertragAlsPdf } from "./pdf";

const normal = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ");

describe("Mietvertrag als PDF", () => {
  it("erzeugt ein gültiges PDF: beginnt mit dem Vertrag (kein Hinweisblatt), Seite x von y, Umlaute, § und €", async () => {
    const w = werte(vollstaendig((a) => (a.sondervereinbarungen = "<script>alert('x')</script> & <b>fett</b>")));
    const v = setzeVertrag(w);
    const pdf = await mietvertragAlsPdf(v, { mietsache: mietsacheKurz(w), erstelltAm: HEUTE });
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const { seiten, titel, sprache } = await lesePdf(pdf);
    expect(titel).toBe("Mietvertrag über Wohnraum – WE 3 – Seeweg 1, Berlin");
    expect(sprache).toBe("de-DE");
    expect(seiten.length).toBe(5);
    expect(normal(seiten[0])).toContain("Zwischen Vermieter Max Mustermann");
    seiten.forEach((s, i) => expect(s).toContain(`Seite ${i + 1} von ${seiten.length}`));
    const text = normal(seiten.join("\n"));
    expect(text).not.toMatch(/Hinweisblatt|Vertragsmuster|keine Rechtsberatung|abtrennen/);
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

  it("nennt E-Mail und Telefon je Mieter im Vertragskopf, leere Felder nicht", async () => {
    const w = werte(vollstaendig((a) => Object.assign(a.mieter[0], { anschrift: "Altweg 2, 10115 Berlin", email: "anna@example.com", telefon: "0170 1234567" })));
    const { seiten } = await lesePdf(await mietvertragAlsPdf(setzeVertrag(w), { mietsache: mietsacheKurz(w), erstelltAm: HEUTE }));
    expect(normal(seiten[0])).toContain("bisherige Anschrift: Altweg 2, 10115 Berlin E-Mail: anna@example.com Telefon: 0170 1234567 Mieter 2 Jörg Weiß –");
  });

  it("ein anderes Muster (Aufhebungsvertrag) behält sein Hinweisblatt vor dem Vertrag, ohne Zählung", async () => {
    const w = werte(vollstaendig());
    const muster = { thema: "Aufhebungsvertrag", name: "Aufhebungsvertrag", hinweisblatt: AUFHEBUNG_HINWEISBLATT };
    const { seiten } = await lesePdf(await mietvertragAlsPdf(setzeVertrag(w), { mietsache: mietsacheKurz(w), erstelltAm: HEUTE, muster }));
    expect(seiten[0]).toContain("keine Rechtsberatung");
    expect(seiten[0]).toContain("nicht Teil des Aufhebungsvertrags");
    expect(seiten[0]).not.toMatch(/Seite \d+ von/);
    expect(seiten[1]).toContain(`Seite 1 von ${seiten.length - 1}`);
  });

  it("Unterschriftsbild: im Feld des Vermieters; ergänztes Datum gilt nur für ihn, der Mieter trägt seins selbst ein", async () => {
    const schluss = async (aendern: (a: Angaben) => void, mitBild = true) => {
      const w = werte(vollstaendig(aendern));
      const pdf = await mietvertragAlsPdf(setzeVertrag(w), { mietsache: mietsacheKurz(w), erstelltAm: HEUTE, unterschrift: mitBild ? { bild: testPng(600, 200), ortDatum: "Berlin, 19.12.2026" } : undefined });
      const { seiten } = await lesePdf(pdf);
      const bilder = (await PDFDocument.load(pdf)).getPages().map((s) => s.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys().length ?? 0);
      return { text: normal(seiten.find((s) => s.includes("Unterschriften"))!), bilder, seite: seiten.findIndex((s) => s.includes("Unterschriften")) };
    };
    const ohneDatum = await schluss((a) => (a.abschluss.datum = ""));
    expect(ohneDatum.text).toContain("Ort, Datum (Vermieter): Berlin, 19.12.2026");
    expect(ohneDatum.text).toMatch(/Ort, Datum \(Mieter\): _+/);
    expect(ohneDatum.bilder[ohneDatum.seite]).toBe(1);
    expect(ohneDatum.bilder.reduce((s, n) => s + n, 0)).toBe(1);
    expect((await schluss(() => {})).text).toContain("Ort, Datum: Berlin, 20.12.2026");
    expect((await schluss(() => {}, false)).bilder.every((n) => n === 0)).toBe(true);
  });

  it("hält Überschrift, „Ort, Datum“ und alle Unterschriftsfelder zusammen, auch bei drei Vermietern und vier Mietern", async () => {
    for (const n of [0, 10, 20, 30, 40]) {
      const w = werte(
        vollstaendig((a) => {
          a.weitereVermieter = [{ name: "Petra Beispiel", anschrift: "Ahornallee 1, 12345 Musterstadt" }, { name: "Grundbesitz Muster GbR", anschrift: "Birkenstraße 9, 54321 Beispielhausen" }];
          a.mieter = [...a.mieter, { name: "Hans Probe", geburtsdatum: "", anschrift: "", email: "", telefon: "" }, { name: "Lena Probe", geburtsdatum: "", anschrift: "", email: "", telefon: "" }];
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
