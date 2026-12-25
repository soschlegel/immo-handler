import { PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { testPdf } from "@/server/dienste/test-pdf";
import { pruefeFremdesPdf } from "./fremdes-pdf";
import { lesePdf } from "./test-hilfe";
import { wohnungsgeberbestaetigungPdf } from "./wohnungsgeberbestaetigung";

async function mit(aendere: (d: PDFDocument) => void | Promise<void>): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  d.addPage();
  await aendere(d);
  return d.save();
}
const pruefe = (b: Uint8Array) => pruefeFremdesPdf(b, 5);

describe("Fremde PDFs aus dem öffentlichen Formular", () => {
  it("nimmt ein gewöhnliches PDF an, auch mit Web-Verweis und Startseite", async () => {
    expect(await pruefe(testPdf("Lohnabrechnung"))).toEqual({ ok: true, seiten: 1 });
    const verweis = await mit((d) => {
      const ctx = d.context;
      d.getPage(0).node.set(PDFName.of("Annots"), ctx.obj([ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], A: { S: "URI", URI: PDFString.of("https://www.example.com") } }))]));
      d.catalog.set(PDFName.of("OpenAction"), ctx.obj([d.getPage(0).ref, "Fit"]));
    });
    expect((await pruefe(verweis)).ok).toBe(true);
  });
  it("lehnt Skripte, Start-Aktionen, Anhänge, XFA und Medien ab – auch in nicht erreichbaren Objekten", async () => {
    const faelle: [string, Uint8Array][] = [
      ["JavaScript beim Öffnen", await mit((d) => d.catalog.set(PDFName.of("OpenAction"), d.context.obj({ S: "JavaScript", JS: PDFString.of("app.alert(1)") })))],
      ["Skript im Namensbaum", await mit((d) => void d.addJavaScript("x", "app.alert(1)"))],
      ["Programm starten", await mit((d) => d.catalog.set(PDFName.of("AA"), d.context.obj({ WC: { S: "Launch", F: PDFString.of("calc.exe") } })))],
      ["Anhang", await mit(async (d) => void (await d.attach(new Uint8Array([1, 2, 3]), "x.exe")))],
      ["XFA", await mit((d) => d.catalog.set(PDFName.of("AcroForm"), d.context.obj({ XFA: PDFString.of("x") })))],
      ["Formular absenden (lose)", await mit((d) => void d.context.register(d.context.obj({ S: "SubmitForm" })))],
      ["Medien", await mit((d) => void d.context.register(d.context.obj({ Type: "Annot", Subtype: "RichMedia" })))],
    ];
    for (const [name, b] of faelle) {
      const r = await pruefe(b);
      expect(r.ok, name).toBe(false);
      if (!r.ok) expect(r.meldung, name).toContain("Skripte");
    }
  });
  it("lehnt Kaputtes und zu viele Seiten ab", async () => {
    expect((await pruefe(new TextEncoder().encode("%PDF-1.4 kaputt"))).ok).toBe(false);
    const lang = await mit((d) => void [1, 2, 3, 4, 5].forEach(() => d.addPage()));
    expect(await pruefe(lang)).toMatchObject({ ok: false, meldung: expect.stringContaining("6 Seiten") });
  });
  it("lehnt verschlüsselte PDFs ab", async () => {
    const d = await PDFDocument.create();
    d.addPage();
    d.encrypt({ userPassword: "geheim", ownerPassword: "geheim" });
    expect(await pruefe(await d.save())).toMatchObject({ ok: false, meldung: expect.stringContaining("Kennwort") });
  });
});

describe("Wohnungsgeberbestätigung als PDF", () => {
  it("eine Seite mit allen Angaben und Unterschriftszeile; beauftragte Person", async () => {
    const pdf = await wohnungsgeberbestaetigungPdf({
      wohnungsgeber: [{ name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig" }],
      eigentuemer: "Otto Eigentümer",
      einzug: new Date("2027-03-01"),
      wohnung: { strasse: "Seeweg 1, App. 3", plz: "12345", ort: "Berlin", lage: "2. OG" },
      personen: ["Mara Muster", "Kim Muster"],
      beauftragt: "Bea Beauftragt",
      datum: new Date("2027-03-02"),
    });
    const { seiten, text } = await lesePdf(pdf);
    expect(seiten).toHaveLength(1);
    for (const t of ["Wohnungsgeberbestätigung", "§ 19 des Bundesmeldegesetzes", "Einzug", "Vera Vermieter", "Musterweg 1, 04109 Leipzig", "Otto Eigentümer", "01.03.2027", "Seeweg 1, App. 3", "12345 Berlin", "Mara Muster", "Kim Muster", "Leipzig, 02.03.2027", "vom Wohnungsgeber beauftragten", "Bea Beauftragt"]) expect(text).toContain(t);
  });
});
