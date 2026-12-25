// Datenbank-Tests: Dokumente, Dateiablage, Text- und KI-Jobs (gegen DATABASE_URL_TEST).

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { EndgueltigerFehler } from "@/server/jobs/registry";
import { setzeKiAufruf } from "@/server/ki/aufruf";
import { dateiPfad, dateiVorhanden, sha256 } from "@/server/speicher";
import {
  aendereDokument,
  holeDokument,
  ladeDokumentDatei,
  legeDokumentAn,
  listeDokumente,
  loescheDokument,
  sendeDokumentAnKi,
} from "./dokumente";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const pdf = testPdf("Hallo Abrechnung 2025");
const kiAntwort = {
  art: "HAUSGELD",
  titel: "Hausgeld 2025",
  jahr: 2025,
  zeitraumVon: "2025-01-01",
  zeitraumBis: "2025-12-31",
  absender: "HV",
  gesamtbetrag: 1000,
  umlagefaehig: 600,
  nichtUmlagefaehig: 400,
  vorauszahlungen: 900,
  ergebnis: 100,
  posten: [{ bezeichnung: "Wasser", betrag: 600, umlagefaehig: true, schluessel: null }],
  hinweise: null,
  zusammenfassung: "Nachzahlung von 100 €.",
};

async function bestand() {
  const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  return { objekt, wohnung, mv };
}

async function alleJobs(): Promise<string[]> {
  const ergebnisse: string[] = [];
  for (let i = 0; i < 20; i++) {
    const r = await bearbeiteNaechstenJob();
    if (r === "leer") break;
    ergebnisse.push(r);
  }
  return ergebnisse;
}

describe.skipIf(!hatTestDatenbank)("Dokumente (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => setzeKiAufruf(null));
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("legt an: Datei abgelegt, Titel vorgeschlagen, Job „Text auslesen“, AuditLog", async () => {
    const { wohnung } = await bestand();
    const dok = await legeDokumentAn(editor, { kategorie: "KAUFVERTRAG", wohnungId: wohnung.id }, { name: "Kaufvertrag.pdf", inhalt: pdf });
    expect(dok).toMatchObject({ titel: `Kaufvertrag – ${wohnung.bezeichnung}`, mimeTyp: "application/pdf", groesse: pdf.length, wohnungId: wohnung.id, version: 1 });
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    expect(dateiPfad(dok.sha256)).toBe(join(ablage, "files", dok.sha256.slice(0, 2), dok.sha256));
    expect(await db.job.count({ where: { typ: "text-auslesen", status: "OFFEN" } })).toBe(1);
    expect(await db.auditLog.count({ where: { objektArt: "Dokument", objektId: dok.id, aktion: "anlegen" } })).toBe(1);
    expect((await listeDokumente(viewer, { art: "wohnung", id: wohnung.id })).map((d) => d.id)).toEqual([dok.id]);
  });

  it("genau ein Ort: keiner, zwei oder unbekannt → Fehler", async () => {
    const { wohnung, objekt } = await bestand();
    const datei = { name: "a.pdf", inhalt: pdf };
    const e1 = await legeDokumentAn(editor, { kategorie: "SONSTIGES" }, datei).catch((e) => e);
    expect(e1).toBeInstanceOf(EingabeFehler);
    expect(e1.feldFehler.ort).toMatch(/genau einen Ort/);
    const e2 = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: wohnung.id, wohnobjektId: objekt.id }, datei).catch((e) => e);
    expect(e2).toBeInstanceOf(EingabeFehler);
    await expect(legeDokumentAn(editor, { kategorie: "SONSTIGES", ort: "abrechnung:gibtsnicht" }, datei)).rejects.toBeInstanceOf(
      NichtGefundenFehler,
    );
    expect(await db.dokument.count()).toBe(0);
    expect(await dateiVorhanden(sha256(pdf))).toBe(false);
  });

  it("als PDF getarnte Datei wird abgelehnt, nichts abgelegt", async () => {
    const { wohnung } = await bestand();
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0]);
    const e = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: wohnung.id }, { name: "rechnung.pdf", inhalt: exe }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler.datei).toMatch(/nicht erlaubt/);
    expect(await db.dokument.count()).toBe(0);
  });

  it("gleicher Inhalt wird einmal abgelegt und erst mit dem letzten Dokument entfernt", async () => {
    const { wohnung, mv } = await bestand();
    const a = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
    const b = await legeDokumentAn(editor, { kategorie: "SONSTIGES", mietverhaeltnisId: mv.id }, { name: "b.pdf", inhalt: pdf });
    expect(a.sha256).toBe(b.sha256);
    expect(await readdir(join(ablage, "files", a.sha256.slice(0, 2)))).toEqual([a.sha256]);
    await loescheDokument(admin, a.id);
    expect(await dateiVorhanden(a.sha256)).toBe(true);
    await loescheDokument(admin, b.id);
    expect(await dateiVorhanden(a.sha256)).toBe(false);
    expect(await db.auditLog.count({ where: { aktion: "loeschen", objektArt: "Dokument" } })).toBe(2);
  });

  it("Ändern und Umhängen mit baseVersion", async () => {
    const { wohnung, mv } = await bestand();
    const dok = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
    const neu = await aendereDokument(editor, dok.id, 1, { titel: "Mietvertrag", kategorie: "MIETVERTRAG", ort: `mietverhaeltnis:${mv.id}` });
    expect(neu).toMatchObject({ titel: "Mietvertrag", wohnungId: null, mietverhaeltnisId: mv.id, version: 2 });
    await expect(aendereDokument(editor, dok.id, 1, { titel: "X", kategorie: "SONSTIGES" })).rejects.toBeInstanceOf(KonfliktFehler);
    const ohneOrt = await aendereDokument(editor, dok.id, 2, { titel: "Y", kategorie: "SONSTIGES" });
    expect(ohneOrt.mietverhaeltnisId).toBe(mv.id);
    const e = await aendereDokument(editor, dok.id, 3, { titel: "Z", kategorie: "SONSTIGES", wohnungId: wohnung.id, mietverhaeltnisId: mv.id }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(await db.auditLog.count({ where: { aktion: "umhaengen", objektId: dok.id } })).toBe(1);
  });

  it("Rechte: VIEWER schreibt nicht, EDITOR und Key löschen nicht, VIEWER sendet nicht an die KI", async () => {
    const { wohnung } = await bestand();
    const datei = { name: "a.pdf", inhalt: pdf };
    await expect(legeDokumentAn(viewer, { kategorie: "SONSTIGES", wohnungId: wohnung.id }, datei)).rejects.toBeInstanceOf(VerbotenFehler);
    const dok = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: wohnung.id }, datei);
    await expect(aendereDokument(viewer, dok.id, 1, { titel: "X", kategorie: "SONSTIGES" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDokument(editor, dok.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDokument(adminKey, dok.id)).rejects.toBeInstanceOf(VerbotenFehler);
    setzeKiAufruf(async () => kiAntwort);
    await expect(sendeDokumentAnKi(viewer, dok.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect((await ladeDokumentDatei(viewer, dok.id)).inhalt.equals(pdf)).toBe(true);
    await expect(ladeDokumentDatei(viewer, "gibt-es-nicht")).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect(await db.dokument.count()).toBe(1);
  });

  it("Job „Text auslesen“ liest den PDF-Text; Klartext direkt", async () => {
    const { wohnung } = await bestand();
    const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
    const txt = await legeDokumentAn(editor, { kategorie: "KORRESPONDENZ", wohnungId: wohnung.id }, { name: "brief.txt", inhalt: Buffer.from("Sehr geehrte Damen und Herren,  \n\n\n\nGruß") });
    expect(await alleJobs()).toEqual(["fertig", "fertig"]);
    expect((await holeDokument(viewer, dok.id)).text).toContain("Hallo Abrechnung 2025");
    expect((await holeDokument(viewer, txt.id)).text).toBe("Sehr geehrte Damen und Herren,\n\nGruß");
    expect(await db.job.count({ where: { status: "FERTIG" } })).toBe(2);
  });

  describe("KI-Auswertung mit ersetztem Aufruf", () => {
    it("ohne ANTHROPIC_API_KEY: verständlicher Fehler", async () => {
      const { wohnung } = await bestand();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
      const alt = process.env.ANTHROPIC_API_KEY;
      delete process.env.ANTHROPIC_API_KEY;
      const e = await sendeDokumentAnKi(editor, dok.id).catch((x) => x);
      if (alt !== undefined) process.env.ANTHROPIC_API_KEY = alt;
      expect(e).toBeInstanceOf(RegelFehler);
      expect(e.message).toMatch(/nicht eingerichtet/);
    });

    it("Erfolg: Ergebnis und Zusammenfassung am Dokument, kein doppelter Job", async () => {
      const { wohnung } = await bestand();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
      let gesendet: string | null = null;
      setzeKiAufruf(async (datei) => {
        gesendet = datei.mimeTyp;
        expect(datei.inhalt.equals(pdf)).toBe(true);
        return kiAntwort;
      });
      const erster = await sendeDokumentAnKi(editor, dok.id);
      const zweiter = await sendeDokumentAnKi(editor, dok.id);
      expect(erster.neu).toBe(true);
      expect(zweiter).toEqual({ jobId: erster.jobId, neu: false });
      expect((await holeDokument(viewer, dok.id)).kiStatus).toBe("LAEUFT");
      await alleJobs();
      const fertig = await holeDokument(viewer, dok.id);
      expect(gesendet).toBe("application/pdf");
      expect(fertig).toMatchObject({ kiStatus: "FERTIG", kiZusammenfassung: "Nachzahlung von 100 €." });
      expect(fertig.kiErgebnis).toMatchObject({ gesamtbetrag: 1000 });
    });

    it("endgültiger Fehler → FEHLER mit Meldung; vorübergehender → Wiederholung später", async () => {
      const { wohnung } = await bestand();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
      await alleJobs();

      setzeKiAufruf(async () => {
        throw new Error("Claude API nicht erreichbar (529).");
      });
      await sendeDokumentAnKi(editor, dok.id);
      expect(await alleJobs()).toEqual(["wiederholen"]);
      const job = await db.job.findFirstOrThrow({ where: { typ: "ki-auswertung" } });
      expect(job).toMatchObject({ status: "OFFEN", versuche: 1, fehler: "Claude API nicht erreichbar (529)." });
      expect(job.naechsterVersuchAm.getTime()).toBeGreaterThan(Date.now() + 20_000);
      expect((await holeDokument(viewer, dok.id)).kiStatus).toBe("LAEUFT");

      setzeKiAufruf(async () => {
        throw new EndgueltigerFehler("Claude API lehnt die Anfrage ab (401).");
      });
      await db.job.update({ where: { id: job.id }, data: { naechsterVersuchAm: new Date(0) } });
      expect(await alleJobs()).toEqual(["fehler"]);
      const d = await holeDokument(viewer, dok.id);
      expect(d.kiStatus).toBe("FEHLER");
      expect(d.kiFehler).toMatch(/401/);
    });

    it("Antwort im falschen Format (Pflichtangabe art fehlt bzw. unbekannt) → FEHLER", async () => {
      const { wohnung } = await bestand();
      const dok = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", wohnungId: wohnung.id }, { name: "a.pdf", inhalt: pdf });
      await alleJobs();
      setzeKiAufruf(async () => ({ art: "KAUFVERTRAG", titel: "x" }));
      await sendeDokumentAnKi(editor, dok.id);
      expect(await alleJobs()).toEqual(["fehler"]);
      expect((await holeDokument(viewer, dok.id)).kiStatus).toBe("FEHLER");
    });
  });
});
