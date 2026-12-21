// Datenbank-Tests: PDF des Übergabeprotokolls – entsteht beim Abschließen als Dokument am Mietverhältnis, scheiternde
// Erzeugung lässt den Entwurf unverändert, „PDF erzeugen“ für Protokolle ohne PDF, Löschen nimmt das Dokument mit,
// Rechte, Mieter-Sicht.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { lesePdf, riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, entferneAbgelegteDatei, legeDateiAb, sha256 } from "@/server/speicher";
import { aendereDokument, ladeDokumentDatei, loescheDokument } from "./dokumente";
import { ladeMeineDokumentDatei } from "./mieterportal";
import { holeMeineUebergabe } from "./mieterportal-uebergaben";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { sperreMieterZugang } from "./mieter-zugang";
import { hatTestDatenbank } from "./test-hilfe";
import { fuegeUebergabeFotoHinzu, setzeUnterschrift } from "./uebergabe-dateien";
import { erzeugeUebergabePdf } from "./uebergabe-pdf";
import { aendereUebergabeprotokoll, legeUebergabeprotokollAn, loescheUebergabeprotokoll, schliesseUebergabeAb } from "./uebergabeprotokolle";
import { legeZaehlerAn } from "./zaehler";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const normal = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ");
const pngUrl = (n: number) => `data:image/png;base64,${testPng(3, 2, [n, n, n]).toString("base64")}`;
const foto = (n: number) => ({ name: `foto${n}.png`, inhalt: new Uint8Array(testPng(20 + n, 30, [n, 100, 50])) });

function keyAkteur(id: string): Akteur {
  return { art: "key", nutzer: { id, email: "admin@schnittstellen.test", name: "ADMIN", rolle: "ADMIN", eingeschraenkt: false }, scope: "WRITE", keyPraefix: "immo_test" };
}

describe.skipIf(!hatTestDatenbank)("Übergabeprotokoll als PDF (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-uebergabe-pdf-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Entwurf mit Zählerstand, Mangel, Foto und beiden Unterschriften. */
  async function bereit(mvId: string, wohnungId: string, nummer = "S-1") {
    const e = n.editor.sitzung;
    const strom = await legeZaehlerAn(e, { wohnungId, art: "STROM", nummer });
    const p = await legeUebergabeprotokollAn(e, mvId, { art: "EINZUG", datum: "2026-12-19" });
    let v = (
      await aendereUebergabeprotokoll(e, p.id, p.version, {
        anwesende: "Vera Vermieter, Anna Mieterin",
        zaehlerangaben: [{ zaehlerId: strom.id, stand: "1000,5", notiz: "" }],
        raeume: [
          { name: "Küche", zustand: "IN_ORDNUNG", beschreibung: "", herkunft: 0 },
          { name: "Bad", zustand: "MANGEL", beschreibung: "Fliese gesprungen", herkunft: 1 },
        ],
      })
    ).version;
    const f = await fuegeUebergabeFotoHinzu(e, p.id, foto(1), { raumIndex: "1", beschriftung: "Fliese" });
    v = f.version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "vermieter", name: "Vera Vermieter", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "mieter", name: "Anna Mieterin", bild: pngUrl(2) })).version;
    return { id: p.id, version: v, fotoHash: sha256(foto(1).inhalt) };
  }

  it("Abschließen legt das PDF als Dokument am Mietverhältnis an und verknüpft es", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const p = await bereit(b.mvA.id, b.wohnungA.id);
    await schliesseUebergabeAb(n.editor.sitzung, p.id, p.version);

    const protokoll = await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id } });
    expect(protokoll.status).toBe("ABGESCHLOSSEN");
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: protokoll.dokumentId! } });
    expect(dok).toMatchObject({
      kategorie: "PROTOKOLL",
      titel: "Übergabeprotokoll Einzug 19.12.2026",
      mietverhaeltnisId: b.mvA.id,
      fuerMieter: true,
      mimeTyp: "application/pdf",
    });
    expect(dok.dateiname).toMatch(/\.pdf$/);
    const datei = await ladeDokumentDatei(n.viewer.sitzung, dok.id);
    const { text } = await lesePdf(datei.inhalt);
    for (const erwartet of ["WE A", "Anna Mieterin", "1.000,5 kWh", "Bad – Mangel", "Fliese gesprungen", "Vera Vermieter"]) {
      expect(normal(text)).toContain(erwartet);
    }
    const log = await db.auditLog.findFirstOrThrow({ where: { objektId: p.id, aktion: "abschliessen" } });
    expect(log.details).toMatchObject({ dokumentId: dok.id });
    expect(await db.auditLog.count({ where: { objektId: dok.id, aktion: "anlegen" } })).toBe(1);
  });

  it("ältere Unterschrift mit riesigen Maßen: PDF mit sichtbarem Vermerk statt Bild (Paket „sicher“)", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const p = await bereit(b.mvA.id, b.wohnungA.id);
    const alt = await db.uebergabeprotokoll.update({
      where: { id: p.id },
      data: { unterschriftMieterSha: await legeDateiAb(riesenPng()), version: { increment: 1 } },
    });
    await schliesseUebergabeAb(n.editor.sitzung, p.id, alt.version);
    const protokoll = await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id } });
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: protokoll.dokumentId! } });
    const { text } = await lesePdf((await ladeDokumentDatei(n.editor.sitzung, dok.id)).inhalt);
    expect(normal(text)).toContain("(Unterschrift: Bild zu groß, nicht im PDF)");
  });

  it("Scheitert die PDF-Erzeugung, bleibt der Entwurf unverändert (fehlendes Foto, unlesbare Unterschrift)", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const e = n.editor.sitzung;
    const p = await bereit(b.mvA.id, b.wohnungA.id);
    await entferneAbgelegteDatei(p.fotoHash);
    const fehler = await fehlerVon(schliesseUebergabeAb(e, p.id, p.version));
    expect(fehler).toBeInstanceOf(RegelFehler);
    expect((fehler as Error).message).toMatch(/PDF.*Foto „foto1\.png“ fehlt.*bleibt unverändert/);

    // Unterschrift mit PNG-Kennung, aber ohne lesbares Bild: beim Setzen abgelehnt (Paket „sicher“); ältere Daten
    // (direkt gesetzt) lassen den PDF-Bau mit Meldung scheitern.
    const p2 = await bereit(b.mvB.id, b.wohnungB.id, "S-B");
    const kaputtBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 7]);
    const kaputt = `data:image/png;base64,${Buffer.from(kaputtBytes).toString("base64")}`;
    expect(await fehlerVon(setzeUnterschrift(e, p2.id, p2.version, { rolle: "mieter", name: "Bernd", bild: kaputt }))).toBeInstanceOf(EingabeFehler);
    const alt = await db.uebergabeprotokoll.update({
      where: { id: p2.id },
      data: { unterschriftMieterSha: await legeDateiAb(kaputtBytes), unterschriftMieterName: "Bernd", version: { increment: 1 } },
    });
    const v = alt.version;
    const fehler2 = await fehlerVon(schliesseUebergabeAb(e, p2.id, v));
    expect(fehler2).toBeInstanceOf(RegelFehler);
    expect((fehler2 as Error).message).toMatch(/PDF.*Unterschrift „Mieter“/);

    for (const [id, version] of [
      [p.id, p.version],
      [p2.id, v],
    ] as const) {
      const jetzt = await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id } });
      expect(jetzt).toMatchObject({ status: "ENTWURF", version, dokumentId: null, abgeschlossenAm: null });
    }
    expect(await db.dokument.count()).toBe(0);
    expect(await db.zaehlerstand.count({ where: { quelle: "UEBERGABE" } })).toBe(0);
    expect(await db.auditLog.count({ where: { aktion: "abschliessen" } })).toBe(0);
  });

  it("PDF erzeugen für ein Protokoll ohne PDF; nach Löschen des Dokuments erneut; Löschen des Protokolls nimmt es mit", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const e = n.editor.sitzung;
    const p = await bereit(b.mvA.id, b.wohnungA.id);
    expect(((await fehlerVon(erzeugeUebergabePdf(e, p.id))) as Error).message).toMatch(/erst für ein abgeschlossenes/);
    await schliesseUebergabeAb(e, p.id, p.version);
    expect(((await fehlerVon(erzeugeUebergabePdf(e, p.id))) as Error).message).toMatch(/schon ein PDF/);

    // Vor diesem Paket abgeschlossen: kein Verweis (das Dokument gibt es dann auch nicht).
    const alt = await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id } });
    await db.uebergabeprotokoll.update({ where: { id: p.id }, data: { dokumentId: null } });
    await db.dokument.delete({ where: { id: alt.dokumentId! } });
    const r1 = await erzeugeUebergabePdf(e, p.id);
    expect(r1.mietverhaeltnisId).toBe(b.mvA.id);
    expect((await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id } })).dokumentId).toBe(r1.dokumentId);
    expect(await db.auditLog.count({ where: { objektId: p.id, aktion: "pdf-erzeugen" } })).toBe(1);

    // Dokument gelöscht (nur ADMIN) → Verweis leer → neu erzeugbar.
    await loescheDokument(n.admin.sitzung, r1.dokumentId);
    expect((await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id } })).dokumentId).toBeNull();
    const r2 = await erzeugeUebergabePdf(e, p.id);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r2.dokumentId } });
    expect(await dateiVorhanden(dok.sha256)).toBe(true);

    // Protokoll löschen entfernt Dokument und Datei.
    await loescheUebergabeprotokoll(n.admin.sitzung, p.id);
    expect(await db.dokument.count({ where: { id: dok.id } })).toBe(0);
    expect(await dateiVorhanden(dok.sha256)).toBe(false);
    expect(await db.auditLog.count({ where: { objektId: dok.id, aktion: "loeschen" } })).toBe(1);
  });

  it("Rechte: VIEWER, Key-Akteur und MIETER dürfen kein PDF erzeugen", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const p = await bereit(b.mvA.id, b.wohnungA.id);
    await schliesseUebergabeAb(n.editor.sitzung, p.id, p.version);
    await db.uebergabeprotokoll.update({ where: { id: p.id }, data: { dokumentId: null } });
    const { akteur: mieter } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    for (const a of [n.viewer.sitzung, keyAkteur(n.admin.id), mieter]) {
      expect(await fehlerVon(erzeugeUebergabePdf(a, p.id))).toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.auditLog.count({ where: { objektId: p.id, aktion: "pdf-erzeugen" } })).toBe(0);
  });

  it("Mieter-Sicht: PDF des eigenen Protokolls über freigegebene Dokumente, nicht das fremde, nicht nach Sperre", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const e = n.editor.sitzung;
    const pA = await bereit(b.mvA.id, b.wohnungA.id);
    await schliesseUebergabeAb(e, pA.id, pA.version);
    const pB = await bereit(b.mvB.id, b.wohnungB.id, "S-B");
    await schliesseUebergabeAb(e, pB.id, pB.version);
    const dokB = (await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: pB.id } })).dokumentId!;

    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const ansicht = await holeMeineUebergabe(m, b.mvA.id, pA.id);
    expect(ansicht.dokumentId).toBeTruthy();
    const datei = await ladeMeineDokumentDatei(m, ansicht.dokumentId!);
    expect(datei.mimeTyp).toBe("application/pdf");
    expect(await fehlerVon(ladeMeineDokumentDatei(m, dokB))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(holeMeineUebergabe(m, b.mvB.id, pB.id))).toBeInstanceOf(NichtGefundenFehler);

    // Freigabe entzogen → kein Link mehr.
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: ansicht.dokumentId! } });
    await aendereDokument(n.admin.sitzung, dok.id, dok.version, { titel: dok.titel, kategorie: dok.kategorie, fuerMieter: false });
    expect((await holeMeineUebergabe(m, b.mvA.id, pA.id)).dokumentId).toBeNull();
    await aendereDokument(n.admin.sitzung, dok.id, dok.version + 1, { titel: dok.titel, kategorie: dok.kategorie, fuerMieter: true });

    await sperreMieterZugang(n.admin.sitzung, b.mieterA.id);
    expect(await fehlerVon(ladeMeineDokumentDatei(m, dok.id))).toBeInstanceOf(NichtGefundenFehler);
  });
});
