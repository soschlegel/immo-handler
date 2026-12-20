// Datenbank-Tests (Paket „Protokoll über MCP“): Entwurf über einen Key-Akteur mit allen Inhalten anlegen und ändern,
// Kennzeichnung aus dem AuditLog; Abschließen, Unterschreiben, Verwerfen, Fotos entfernen und Löschen mit Key abgelehnt;
// Abschluss mit „Unterschriften liegen auf Papier vor“ (Hinweis Pflicht, Scan am selben Mietverhältnis, gezeichnete
// Unterschriften entfallen) mit PDF; Mieter-Sicht ohne nicht freigegebenen Scan.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, sha256 } from "@/server/speicher";
import { ladeDokumentDatei, legeDokumentAn } from "./dokumente";
import { holeMeineUebergabe } from "./mieterportal-uebergaben";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { testPdf } from "./test-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { ladeUebergabeAnsicht } from "./uebergabe-ansicht";
import { entferneUebergabeFoto, fuegeUebergabeFotoHinzu, setzeUnterschrift } from "./uebergabe-dateien";
import {
  aendereUebergabeprotokoll,
  holeUebergabeprotokoll,
  legeUebergabeprotokollAn,
  listeUebergabeprotokolle,
  loescheUebergabeprotokoll,
  schliesseUebergabeAb,
  verwerfeUebergabeEntwurf,
} from "./uebergabeprotokolle";
import { legeZaehlerAn } from "./zaehler";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const normal = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ");
const png = (n: number) => new Uint8Array(testPng(3, 2, [n, n, n]));
const pngUrl = (n: number) => `data:image/png;base64,${Buffer.from(png(n)).toString("base64")}`;

function keyVon(nutzer: Akteur["nutzer"]): Akteur {
  return { art: "key", nutzer, scope: "WRITE", keyPraefix: "immo_assist" };
}

describe.skipIf(!hatTestDatenbank)("Übergabeprotokoll: Entwurf per Key und Unterschriften auf Papier (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-uebergabe-papier-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Key-Akteur: Entwurf mit Inhalten anlegen, ändern, Foto hinzufügen; gekennzeichnet; alles Weitere nur in der App", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const strom = await legeZaehlerAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, art: "STROM", nummer: "S-1" });
    const key = keyVon(n.editor.sitzung.nutzer);
    const p = await legeUebergabeprotokollAn(key, b.mvA.id, {
      art: "EINZUG",
      datum: "2018-05-01",
      anwesende: "Vera, Anna",
      raeume: [{ name: "Bad", zustand: "MANGEL", beschreibung: "Fliese gesprungen" }],
      schluessel: [{ art: "Wohnungstür", anzahl: 2 }],
      zaehlerangaben: [{ zaehlerId: strom.id, stand: "100,5" }],
    });
    const roh = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    expect(roh).toMatchObject({
      anwesende: "Vera, Anna",
      raeume: [{ name: "Bad", zustand: "MANGEL", beschreibung: "Fliese gesprungen" }],
      schluessel: [{ art: "Wohnungstür", anzahl: 2, notiz: null }],
      zaehlerangaben: [{ zaehlerId: strom.id, stand: "100.5", notiz: null }],
      perKey: { anzahl: 1, keyPraefix: "immo_assist" },
    });
    const anlage = await db.auditLog.findFirstOrThrow({ where: { objektId: p.id, aktion: "anlegen" } });
    expect(anlage).toMatchObject({ kanal: "KEY", keyPraefix: "immo_assist" });
    expect(anlage.details).toMatchObject({ felder: expect.arrayContaining(["raeume", "schluessel", "zaehlerangaben", "anwesende"]) });

    const v = (await aendereUebergabeprotokoll(key, p.id, 1, { bemerkungen: "aus Papier" })).version;
    const f = await fuegeUebergabeFotoHinzu(key, p.id, { name: "bad.png", inhalt: png(1) }, { raumIndex: 0 }, { via: "mcp" });
    expect(f.version).toBe(v + 1);
    expect((await listeUebergabeprotokolle(n.viewer.sitzung, b.mvA.id))[0].perKey).toMatchObject({ anzahl: 3 });

    // Abschließen (auch mit Papier), Unterschreiben, Fotos entfernen, Verwerfen, Löschen: nie per Key.
    for (const versuch of [
      () => schliesseUebergabeAb(key, p.id, f.version),
      () => schliesseUebergabeAb(key, p.id, f.version, { hinweis: "auf Papier" }),
      () => setzeUnterschrift(key, p.id, f.version, { rolle: "mieter", name: "Anna", bild: pngUrl(2) }),
      () => entferneUebergabeFoto(key, f.foto.id),
      () => verwerfeUebergabeEntwurf(key, p.id),
      () => loescheUebergabeprotokoll(keyVon(n.admin.sitzung.nutzer), p.id),
    ]) {
      expect(await fehlerVon(versuch())).toBeInstanceOf(VerbotenFehler);
    }
    expect((await holeUebergabeprotokoll(n.viewer.sitzung, p.id)).status).toBe("ENTWURF");

    // In der App angelegt: nicht gekennzeichnet.
    const web = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "AUSZUG" });
    expect((await holeUebergabeprotokoll(n.viewer.sitzung, web.id)).perKey).toBeNull();
  });

  it("Abschluss mit Unterschriften auf Papier: Hinweis Pflicht, Scan am selben Mietverhältnis, PDF mit Satz statt Bildern", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const e = n.editor.sitzung;
    const p = await legeUebergabeprotokollAn(e, b.mvA.id, { art: "EINZUG", datum: "2018-05-01", keineZaehler: true });
    // Ohne Papier und ohne Unterschriften geht es weiterhin nicht.
    expect(await fehlerVon(schliesseUebergabeAb(e, p.id, 1))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(schliesseUebergabeAb(e, p.id, 1, { hinweis: "  " }))).toBeInstanceOf(EingabeFehler);

    const scan = await legeDokumentAn(e, { titel: "Scan Einzug 2018", kategorie: "PROTOKOLL", mietverhaeltnisId: b.mvA.id }, { name: "scan.pdf", inhalt: testPdf("Scan") });
    const fremd = await legeDokumentAn(e, { titel: "Fremd", kategorie: "PROTOKOLL", mietverhaeltnisId: b.mvB.id }, { name: "f.pdf", inhalt: testPdf("F") });
    const falsch = await fehlerVon(schliesseUebergabeAb(e, p.id, 1, { hinweis: "Papier", dokumentId: fremd.id }));
    expect((falsch as EingabeFehler).feldFehler).toHaveProperty("dokumentId");

    // Eine vorher gezeichnete Unterschrift entfällt (Datei wird aufgeräumt).
    const v = (await setzeUnterschrift(e, p.id, 1, { rolle: "vermieter", name: "Vera", bild: pngUrl(7) })).version;
    const fertig = await schliesseUebergabeAb(e, p.id, v, { hinweis: "Unterschrieben von Vera und Anna, Original im Ordner.", dokumentId: scan.id });
    expect(fertig).toMatchObject({
      status: "ABGESCHLOSSEN",
      papierUnterschriftHinweis: "Unterschrieben von Vera und Anna, Original im Ordner.",
      papierUnterschriftDokumentId: scan.id,
      unterschriftVermieterSha: null,
    });
    expect(fertig.papierUnterschriftAm?.toISOString().slice(0, 10)).toBe("2018-05-01");
    expect(await dateiVorhanden(sha256(png(7)))).toBe(false);

    const ansicht = await ladeUebergabeAnsicht(n.viewer.sitzung, p.id);
    expect(ansicht.papier).toEqual({ am: "01.05.2018", hinweis: "Unterschrieben von Vera und Anna, Original im Ordner.", dokument: { id: scan.id, titel: "Scan Einzug 2018" } });
    const pdf = await ladeDokumentDatei(n.viewer.sitzung, fertig.dokumentId!);
    const t = normal((await lesePdf(pdf.inhalt)).text);
    expect(t).toContain("Auf Papier unterschrieben am 01.05.2018 (siehe Dokument „Scan Einzug 2018“).");
    expect(t).toContain("Original im Ordner.");
    const audit = await db.auditLog.findFirstOrThrow({ where: { objektId: p.id, aktion: "abschliessen" } });
    expect(audit.details).toMatchObject({ papierUnterschrieben: true, papierDokumentId: scan.id });

    // Mieter: Satz ohne den nicht freigegebenen Scan.
    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const meine = await holeMeineUebergabe(m, b.mvA.id, p.id);
    expect(meine.papier).toEqual({ am: "01.05.2018", hinweis: "Unterschrieben von Vera und Anna, Original im Ordner.", dokument: null });
  });

  it("Abschluss mit Papier und eigenem Datum, ohne Scan", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "AUSZUG", datum: "2020-01-31", keineZaehler: true });
    const fertig = await schliesseUebergabeAb(n.editor.sitzung, p.id, 1, { hinweis: "Papier", am: "2020-02-03" });
    expect(fertig.papierUnterschriftAm?.toISOString().slice(0, 10)).toBe("2020-02-03");
    expect((await ladeUebergabeAnsicht(n.viewer.sitzung, p.id)).papier).toMatchObject({ am: "03.02.2020", dokument: null });
  });
});
