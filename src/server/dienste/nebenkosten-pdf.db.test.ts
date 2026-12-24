// Schreiben zur Nebenkostenabrechnung als PDF (Paket „nebenkosten“) gegen DATABASE_URL_TEST: Anschreiben und
// Aufstellung, zwei Mieter, zwei Vermieter mit Bankverbindung, § 35a-Anlage, neue Vorauszahlung; Ablage an der
// Abrechnung ohne Freigabe für Mieter, AuditLog; nur Web-Sitzung. Legt das PDF zum Ansehen unter .agent-bilder ab.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "@cantoo/pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { holeAbrechnung, legeAbrechnungAn } from "./abrechnungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { erstelleNebenkostenabrechnung, setzeNebenkostenPosten, uebernimmNeueVorauszahlung } from "./nebenkosten";
import { erzeugeNebenkostenPdf } from "./nebenkosten-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

describe.skipIf(!hatTestDatenbank)("Schreiben zur Nebenkostenabrechnung (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-nebenkosten-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("PDF mit Anschreiben, Aufstellung und Anlage; Dokument an der Abrechnung; nur Web-Sitzung", async () => {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name: "WEG Lindenhof", strasse: "Lindenweg 5", plz: "04109", ort: "Leipzig", weg: "ja" });
    const wohnung = await legeWohnungAn(ad, objekt.id, { bezeichnung: "WE 3", wohnflaecheQm: "65,4" });
    const e1 = await db.eigentuemer.create({ data: { name: "Petra Eigen", anschrift: "Am Markt 1\n04109 Leipzig", iban: "DE89370400440532013000", kontoinhaber: "Petra Eigen", bank: "Testbank" } });
    const e2 = await db.eigentuemer.create({ data: { name: "Paul Eigen", anschrift: "Am Markt 1\n04109 Leipzig" } });
    await db.eigentumsanteil.createMany({ data: [{ eigentuemerId: e1.id, wohnobjektId: objekt.id, anteilProzent: 50 }, { eigentuemerId: e2.id, wohnobjektId: objekt.id, anteilProzent: 50 }] });
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-04-01", kaltmiete: "640", nebenkostenVorauszahlung: "100", mieter: [{ name: "Bernd Neu" }, { name: "Carla Neu" }] });
    await legeAbrechnungAn(ad, wohnung.id, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: [
        { bezeichnung: "Heizung", betrag: "1000", umlagefaehig: "ja" },
        { bezeichnung: "Hausmeister", betrag: "365", umlagefaehig: "ja", steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "300" },
        ...Array.from({ length: 14 }, (_, i) => ({ bezeichnung: `Sonstige Position ${i + 1}`, betrag: "36,5", umlagefaehig: "ja" })),
      ],
    });
    const r = await erstelleNebenkostenabrechnung(ad, mv.id, { jahr: "2025" });
    let a = await holeAbrechnung(ad, r.id);
    await setzeNebenkostenPosten(ad, r.id, a.version, { bezeichnung: "Grundsteuer", kostenart: "1", umlageschluessel: "DIREKT", gesamtbetrag: "365" });
    a = await holeAbrechnung(ad, r.id);
    await uebernimmNeueVorauszahlung(ad, r.id, a.version, { gueltigAb: "2026-03-01" });

    const ergebnis = await erzeugeNebenkostenPdf(ad, r.id, { datum: "2026-02-10", neueVorauszahlung: "ja" });
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: ergebnis.dokumentId } });
    expect(dok).toMatchObject({ abrechnungId: r.id, kategorie: "ABRECHNUNG", abrechnungsRolle: "ANSCHREIBEN", fuerMieter: false });
    expect(await db.auditLog.count({ where: { aktion: "exportieren", objektArt: "Abrechnung", objektId: r.id } })).toBe(1);

    const datei = await leseAbgelegteDatei(dok.sha256);
    const ordner = join(process.cwd(), ".agent-bilder");
    await mkdir(ordner, { recursive: true });
    await writeFile(join(ordner, "nebenkosten-weg-zwei-mieter.pdf"), datei);
    const pdf = await lesePdf(datei);
    const text = pdf.text.replace(/\s+/g, " ");
    expect(text).toContain("Guten Tag Bernd Neu und Carla Neu,");
    expect(text).toContain("Paul Eigen und Petra Eigen");
    expect(text).toContain("DE89 3704 0044 0532 0130 00");
    expect(text).toContain("§ 556 Abs. 4 BGB");
    expect(text).toContain("zwölften Monats nach Zugang");
    expect(text).toContain("§ 560 Abs. 4 BGB");
    expect(text).toContain("Aufstellung der Betriebskosten 01.04.2025 bis 31.12.2025");
    expect(text).toContain("Gradtage");
    expect(text).toContain("Haushaltsnahe Dienstleistungen und Handwerkerleistungen");
    // Version und Stand des Mustertexts nur in den Angaben des Dokuments, nicht auf dem Papier
    expect(text).not.toContain("Mustertext");
    expect((await PDFDocument.load(datei)).getKeywords()).toContain("Mustertext Betriebskostenabrechnung 2.0");
    expect(pdf.seiten.length).toBeGreaterThanOrEqual(3);

    // Assistenten (Key) erzeugen kein Schreiben
    const key = { ...ad, art: "key" as const, scope: "WRITE" as const, keyPraefix: "immo_test" };
    expect(await erzeugeNebenkostenPdf(key, r.id, {}).then(() => null, (e: unknown) => e)).toBeInstanceOf(VerbotenFehler);
  });
});
