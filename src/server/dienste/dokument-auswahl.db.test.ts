// Paket „dokumente2“: Dokumentauswahl (Quellen, Suche, Nachladen), Fassungen aus dem AuditLog, Titel ohne Angabe.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { gruppiereFassungen } from "@/lib/dokumente/fassungen";
import { istWaehlbar } from "@/lib/dokumente/passend";
import { DOKUMENTE_JE_SEITE } from "@/lib/dokumente/auswahl";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeAuswahlDokumente, sucheAuswahlDokumente } from "./dokument-auswahl";
import { aendereDokument, fassungenFuer, legeDokumentAn, listeDokumente, listeDokumenteGefiltert } from "./dokumente";
import { finanzAuswahl } from "./finanz-auswahl";
import { mitFrischenBegrenzungen, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const pdf = (name: string) => ({ name, inhalt: testPdf(name) });

describe.skipIf(!hatTestDatenbank)("Dokumentauswahl (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-dokumentauswahl-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  const roh = (i: number, mietverhaeltnisId: string) => ({
    titel: `Schreiben ${i}`,
    kategorie: "KORRESPONDENZ" as const,
    datum: new Date(Date.UTC(2026, 0, 1 + (i % 300))),
    dateiname: `s${i}.pdf`,
    mimeTyp: "application/pdf",
    groesse: 1,
    sha256: "0".repeat(64),
    mietverhaeltnisId,
  });

  it("über 200 Dokumente: erste Seite samt altem Mietvertrag, blättern, Suche auf dem Server, gewähltes Dokument einzeln", async () => {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    await db.dokument.createMany({ data: Array.from({ length: DOKUMENTE_JE_SEITE + 5 }, (_, i) => roh(i, b.mvA.id)) });
    const vertrag = await db.dokument.create({ data: { ...roh(0, b.mvA.id), titel: "Mietvertrag_100%_alt", kategorie: "MIETVERTRAG", datum: new Date(Date.UTC(2012, 4, 1)) } });
    const fremd = await db.dokument.create({ data: { ...roh(1, b.mvB.id), titel: "Schreiben fremd" } });
    const quelle = `vertrag:${b.mvA.id}`;

    const erste = await sucheAuswahlDokumente(ed, quelle);
    expect(erste.eintraege).toHaveLength(DOKUMENTE_JE_SEITE + 1);
    expect(erste.eintraege.at(-1)?.id).toBe(vertrag.id);
    expect(erste.naechste).toBe(DOKUMENTE_JE_SEITE);
    const zweite = await sucheAuswahlDokumente(ed, quelle, { ab: erste.naechste! });
    expect(zweite.naechste).toBeNull();
    const alle = new Set([...erste.eintraege, ...zweite.eintraege].map((d) => d.id));
    expect(alle.size).toBe(DOKUMENTE_JE_SEITE + 6);
    expect(alle.has(fremd.id)).toBe(false);

    const suche = async (text: string) => (await sucheAuswahlDokumente(ed, quelle, { suche: text })).eintraege.map((d) => d.titel);
    expect(await suche("mietvertrag 2012")).toEqual(["Mietvertrag_100%_alt"]);
    expect(await suche("100%")).toEqual(["Mietvertrag_100%_alt"]);
    expect(await suche("fremd")).toEqual([]);
    expect((await sucheAuswahlDokumente(ed, quelle, { id: vertrag.id })).eintraege).toHaveLength(1);
    expect((await sucheAuswahlDokumente(ed, quelle, { id: fremd.id })).eintraege).toEqual([]);

    const finanz = await finanzAuswahl(ed, { art: "wohnung", id: b.wohnungA.id });
    expect([finanz.belege.length, finanz.weitereBelege]).toEqual([DOKUMENTE_JE_SEITE, true]);
    expect((await sucheAuswahlDokumente(ed, `beleg:wohnung:${b.wohnungA.id}`, { id: vertrag.id })).eintraege.map((d) => d.id)).toEqual([vertrag.id]);
  });

  it("unbekannte Quellen und Betrachter werden abgelehnt", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    await expect(sucheAuswahlDokumente(n.editor.sitzung, "alles:x")).rejects.toMatchObject({ status: 400 });
    await expect(sucheAuswahlDokumente(n.editor.sitzung, "vertrag:")).rejects.toMatchObject({ status: 400 });
    await expect(sucheAuswahlDokumente(n.editor.sitzung, "vertrag:gibtesnicht")).rejects.toThrow("Dieses Mietverhältnis gibt es nicht.");
    await expect(ladeAuswahlDokumente(n.viewer.sitzung, `vertrag:${b.mvA.id}`)).rejects.toMatchObject({ status: 403 });
  });

  it("derselbe Vorgang laut AuditLog: Fassungen, nie als Kündigung wählbar; Schreiben am Schaden bleiben getrennt", async () => {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const lege = async (titel: string, objektArt: string, objektId: string) => {
      const d = await legeDokumentAn(ed, { titel, kategorie: "KORRESPONDENZ", datum: "2026-12-01", mietverhaeltnisId: b.mvA.id }, pdf(`${titel}-${Math.random()}.pdf`));
      await auditEintrag(db, ed, "exportieren", objektArt, objektId, { dokumentId: d.id });
      return d.id;
    };
    const alt = await lege("Bestätigung vom 01.12.2026", "Kuendigung", "k1");
    const neu = await lege("Bestätigung vom 02.12.2026", "Kuendigung", "k1");
    const s1 = await lege("Terminankündigung", "Schaden", "s1");
    const s2 = await lege("Terminankündigung", "Schaden", "s1");
    const liste = (await listeDokumente(ed, { art: "mietverhaeltnis", id: b.mvA.id })).map((d) => d.eintrag);
    const gruppen = gruppiereFassungen(liste).map((g) => [g.neueste.id, ...g.aeltere.map((d) => d.id)]);
    expect(gruppen).toHaveLength(3);
    expect(gruppen).toEqual(expect.arrayContaining([[neu, alt], [s1], [s2]]));

    const wahl = await ladeAuswahlDokumente(ed, `kuendigung:${b.mvA.id}`);
    expect(wahl.filter((d) => istWaehlbar("kuendigung", d))).toEqual([]);

    // REST/MCP: Fassungen auch über die Seite hinweg
    const seite = await listeDokumenteGefiltert(ed, { ort: { art: "mietverhaeltnis", id: b.mvA.id }, suche: "02.12.2026" });
    expect(seite.eintraege).toHaveLength(1);
    expect(Object.fromEntries(await fassungenFuer(ed, seite.eintraege.map((d) => d.eintrag)))).toEqual({
      [neu]: { fassungVon: null, aeltereFassungen: [alt] },
      [alt]: { fassungVon: neu, aeltereFassungen: [] },
    });
  });

  it("ohne Titel gilt der Vorschlag; gespeicherte technische Titel bekommen einen Vorschlag, geändert wird nichts", async () => {
    const ed = n.editor.sitzung;
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const name = (await db.wohnung.findUniqueOrThrow({ where: { id: b.wohnungA.id } })).bezeichnung;
    const ort = { mietverhaeltnisId: b.mvA.id };
    const ohne = await legeDokumentAn(ed, { kategorie: "ABRECHNUNG", datum: "2025-10-28", ...ort }, pdf("Nebenkostenabrechnung_2024.pdf"));
    expect(ohne.titel).toBe(`Nebenkostenabrechnung 2024 – ${name}`);
    const mit = await legeDokumentAn(ed, { titel: "scan_0815", kategorie: "ABRECHNUNG", ...ort }, pdf("scan_0815.pdf"));
    expect(mit.titel).toBe("scan_0815");
    const zeile = async () => (await listeDokumente(ed, { art: "mietverhaeltnis", id: b.mvA.id })).find((d) => d.id === mit.id)!;
    expect((await zeile()).titelVorschlag).toEqual({ titel: `Nebenkostenabrechnung – ${name}`, zweiter: null });
    await db.dokument.update({
      where: { id: mit.id },
      data: {
        kiStatus: "FERTIG",
        kiErgebnis: { art: "NEBENKOSTEN", dokumentArt: "HEIZKOSTENABRECHNUNG", titel: null, jahr: 2023, zeitraumVon: null, zeitraumBis: null, absender: null, gesamtbetrag: null, umlagefaehig: null, nichtUmlagefaehig: null, vorauszahlungen: null, ergebnis: null, posten: [], hinweise: null, zusammenfassung: "" },
      },
    });
    const z = await zeile();
    expect(z.titelVorschlag?.titel).toBe(`Heizkostenabrechnung 2023 – ${name}`);
    expect(z.titel).toBe("scan_0815");
    // „Titel vorschlagen“ speichert wie „Bearbeiten“; Notiz, Freigabe und Datum bleiben
    await aendereDokument(ed, mit.id, z.version, { titel: z.titelVorschlag!.titel, kategorie: z.kategorie, datum: "", notiz: "" });
    expect((await zeile()).titelVorschlag).toBeNull();
  });
});
