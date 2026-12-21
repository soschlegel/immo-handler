// Bestand für Datenbank-Tests der Jahresmappe. Nur in *.test.ts verwenden.
// Haus am See (WE 1 mit Mietverhältnis, WE 2) und ein Haus mit genau einer Einheit; Belege 2024/2025.

import PDFDocument from "pdfkit";
import type { Akteur } from "@/server/access/regeln";
import { legeAbrechnungAn } from "@/server/dienste/abrechnungen";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { testPng } from "@/server/pdf/test-hilfe";

/** PDF mit `seiten` Seiten; mit Passwort verschlüsselt, wenn `passwort` gesetzt ist. */
export function testPdf(text: string, seiten = 1, passwort?: string): Promise<Uint8Array> {
  return new Promise((ok, fehler) => {
    const doc = new PDFDocument({ size: "A4", ...(passwort ? { userPassword: passwort, ownerPassword: `${passwort}!` } : {}) });
    const teile: Buffer[] = [];
    doc.on("data", (t: Buffer) => teile.push(t));
    doc.on("end", () => ok(new Uint8Array(Buffer.concat(teile))));
    doc.on("error", fehler);
    for (let i = 0; i < seiten; i++) {
      if (i > 0) doc.addPage();
      doc.text(`${text} Seite ${i + 1}`);
    }
    doc.end();
  });
}

export async function belegBestand(a: Akteur) {
  const { objekt, wohnungA, wohnungB, mvA } = await finanzBestand(a);
  const haus = await legeWohnobjektAn(a, { name: "Haus Solo", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
  const hausEinheit = await legeWohnungAn(a, haus.id, { bezeichnung: "Haus" });

  const rechnung = await legeDokumentAn(
    a,
    { wohnungId: wohnungA.id, kategorie: "RECHNUNG", titel: "Rechnung Heizung", datum: "2024-12-20" },
    { name: "heizung.pdf", inhalt: await testPdf("Rechnung Heizung", 2) },
  );
  const bescheid = await legeDokumentAn(
    a,
    { wohnungId: wohnungA.id, kategorie: "KORRESPONDENZ", titel: "Grundsteuerbescheid", datum: "2025-02-01" },
    { name: "bescheid.png", inhalt: new Uint8Array(testPng(120, 160)) },
  );
  const notiz = await legeDokumentAn(a, { mietverhaeltnisId: mvA.id, kategorie: "SONSTIGES", titel: "Zahlungsnachweis" }, {
    name: "nachweis.txt",
    inhalt: new TextEncoder().encode("Überweisung vom 03.02.2025"),
  });
  const geheim = await legeDokumentAn(
    a,
    { wohnungId: wohnungA.id, kategorie: "RECHNUNG", titel: "Rechnung verschlüsselt", datum: "2025-05-05" },
    { name: "geheim.pdf", inhalt: await testPdf("Geheim", 1, "geheim") },
  );
  const fremd = await legeDokumentAn(
    a,
    { wohnungId: wohnungB.id, kategorie: "RECHNUNG", titel: "Rechnung WE 2", datum: "2025-06-01" },
    { name: "we2.pdf", inhalt: await testPdf("WE 2") },
  );
  const hausRechnung = await legeDokumentAn(
    a,
    { wohnobjektId: haus.id, kategorie: "RECHNUNG", titel: "Dachrinne", datum: "2025-08-01" },
    { name: "dach.pdf", inhalt: await testPdf("Dach") },
  );

  const hausgeld = await legeAbrechnungAn(a, wohnungA.id, {
    art: "HAUSGELD",
    jahr: 2025,
    status: "ERHALTEN",
    posten: [
      { bezeichnung: "Hausmeister", betrag: "300,00", umlagefaehig: true, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "250,00" },
      { bezeichnung: "Versicherung", betrag: "200,00", umlagefaehig: true },
    ],
  });
  const abrechnungDok = await legeDokumentAn(
    a,
    { abrechnungId: hausgeld.id, kategorie: "ABRECHNUNG", titel: "Hausgeldabrechnung 2025", datum: "2026-04-15" },
    { name: "hausgeld.pdf", inhalt: await testPdf("Hausgeld", 3) },
  );

  const b = (z: Record<string, string>) => legeBuchungAn(a, { art: "AUSGABE", kategorie: "INSTANDHALTUNG", ...z });
  await b({ wohnungId: wohnungA.id, betrag: "238,50", datum: "2025-01-10", beschreibung: "Heizung", dokumentId: rechnung.id });
  await legeBuchungAn(a, { wohnungId: wohnungA.id, mietverhaeltnisId: mvA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2025-02-03" });
  await b({ wohnungId: wohnungA.id, betrag: "100", datum: "2025-03-03", beschreibung: "ohne Beleg" });
  await b({ wohnungId: wohnungB.id, betrag: "500", datum: "2025-06-02", beschreibung: "Bad WE 2", steuerrelevant: "nein", steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: "200" });
  await b({ wohnobjektId: objekt.id, betrag: "50", datum: "2025-04-01", beschreibung: "Treppenhaus" });
  await b({ wohnobjektId: haus.id, betrag: "75", datum: "2025-08-02", beschreibung: "Dachrinne", dokumentId: hausRechnung.id });
  await b({ wohnungId: wohnungA.id, betrag: "10", datum: "2024-07-01", beschreibung: "alt" });

  return { objekt, wohnungA, wohnungB, mvA, haus, hausEinheit, hausgeld, dok: { rechnung, bescheid, notiz, geheim, fremd, hausRechnung, abrechnungDok } };
}
