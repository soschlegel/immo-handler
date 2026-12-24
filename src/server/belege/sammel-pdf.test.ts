// Sammel-PDF (Paket „sicher“): `copyPages` von pdf-lib übernimmt Annotationen und Seiten-Aktionen samt JavaScript;
// die kopierten Seiten verlieren sie. Erst ohne Entfernen geprüft (Beleg), dann mit.

import { PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { entferneAktiveInhalte } from "@/server/pdf/aktive-inhalte";

async function pdfMitAktionen(): Promise<Uint8Array> {
  const q = await PDFDocument.create();
  const seite = q.addPage([200, 200]);
  const ctx = q.context;
  const js = ctx.obj({ S: "JavaScript", JS: PDFString.of("app.alert('BOESE')") });
  const link = ctx.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 100, 100], A: ctx.obj({ S: "URI", URI: PDFString.of("https://boese.example/") }) });
  const feld = ctx.obj({ Type: "Annot", Subtype: "Widget", FT: "Tx", T: PDFString.of("feld"), Rect: [0, 0, 50, 50], AA: ctx.obj({ K: js }) });
  const notiz = ctx.obj({ Type: "Annot", Subtype: "Text", Rect: [0, 0, 20, 20], Contents: PDFString.of("Notiz bleibt"), A: js });
  seite.node.set(PDFName.of("Annots"), ctx.obj([ctx.register(link), ctx.register(feld), ctx.register(notiz)]));
  seite.node.set(PDFName.of("AA"), ctx.obj({ O: js }));
  return q.save();
}

async function kopiere(entfernen: boolean): Promise<string> {
  const quelle = await PDFDocument.load(await pdfMitAktionen());
  const ziel = await PDFDocument.create();
  const [s] = await ziel.copyPages(quelle, [0]);
  if (entfernen) entferneAktiveInhalte(s);
  ziel.addPage(s);
  return Buffer.from(await ziel.save({ useObjectStreams: false })).toString("latin1");
}

describe("Sammel-PDF: aktive Inhalte kopierter Seiten", () => {
  it("Beleg: copyPages übernimmt Aktionen (JavaScript, Link, Formularfeld)", async () => {
    const roh = await kopiere(false);
    expect(roh).toContain("/JavaScript");
    expect(roh).toContain("/Widget");
    expect(roh).toContain("/Link");
  });

  it("nach entferneAktiveInhalte: kein JavaScript, keine Aktionen, kein Link oder Feld; Notiz bleibt ohne Aktion", async () => {
    const sauber = await kopiere(true);
    expect(sauber).not.toContain("/JavaScript");
    expect(sauber).not.toContain("BOESE");
    expect(sauber).not.toContain("/Widget");
    expect(sauber).not.toContain("/Link");
    expect(sauber).not.toMatch(/\/AA\b/);
    expect(sauber).toContain("Notiz bleibt");
  });
});
