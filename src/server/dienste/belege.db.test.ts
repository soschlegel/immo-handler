// Jahresmappe gegen DATABASE_URL_TEST: Jahre, Bereiche, Filter, Rechte, AuditLog beim Export.

import { describe, expect, it } from "vitest";
import type { Jahresmappe, MappenBereich, MappenWahl } from "@/lib/belege/typen";
import { belegBestand } from "@/server/belege/test-bestand";
import { db } from "@/server/db";
import { legeBuchungAn } from "./buchungen";
import { belegBereiche, belegJahre, bereiteBelegExportVor, exportUmfang, ladeJahresmappe } from "./belege";
import { akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";

const wahl = (bereich: MappenBereich, z: Partial<MappenWahl> = {}): MappenWahl => ({ jahr: 2025, sicht: "steuerlich", bereich, steuer: "alle", art: null, ...z });
const ids = (m: Jahresmappe) =>
  m.gruppen.flatMap((g) => g.eintraege.flatMap((e) => (e.typ === "abrechnung" ? [e.id, ...e.dokumente.map((d) => d.id)] : [e.id])));
const titel = (m: Jahresmappe) =>
  m.gruppen.flatMap((g) => g.eintraege.map((e) => (e.typ === "buchung" ? e.beschreibung ?? e.kategorie : e.typ === "dokument" ? e.titel : `Abrechnung ${e.jahr}`)));

describe.skipIf(!hatTestDatenbank)("Belege nach Jahr (Datenbank)", () => {
  mitLeererDatenbank();

  it("Jahre nur mit Einträgen, neueste zuerst; je Bereich", async () => {
    const b = await belegBestand(editor);
    expect(await belegJahre(viewer, { art: "gesamt" }, "steuerlich")).toEqual([2026, 2025, 2024]);
    // WE 2: nur 2025; die Notiz ohne Belegdatum (hochgeladen heute) liegt am Mietverhältnis von WE 1
    expect(await belegJahre(viewer, { art: "wohnung", id: b.wohnungB.id }, "steuerlich")).toEqual([2025]);
    const bereiche = await belegBereiche(viewer);
    expect(bereiche.map((o) => o.name).sort()).toEqual(["Haus Solo", "Haus am See"]);
    expect(bereiche.find((o) => o.name === "Haus am See")!.wohnungen.map((w) => w.bezeichnung)).toEqual(["WE 1", "WE 2"]);
  });

  it("Bereich Einheit: eigene Einträge samt Mietverhältnis und Abrechnung, Hinweis auf Buchungen am Objekt", async () => {
    const b = await belegBestand(editor);
    const m = await ladeJahresmappe(viewer, wahl({ art: "wohnung", id: b.wohnungA.id }));
    expect(titel(m)).toEqual(["Heizung", "MIETE", "ohne Beleg", "Rechnung Heizung", "Rechnung verschlüsselt", "Abrechnung 2025", "Grundsteuerbescheid"]);
    const a = m.gruppen.find((g) => g.art === "abrechnung")!.eintraege[0];
    expect(a.typ === "abrechnung" && a.dokumente.map((d) => d.id)).toEqual([b.dok.abrechnungDok.id]);
    expect(m.summen).toMatchObject({ einnahmenCent: 85_000, ausgabenCent: 33_850, p35aAbrechnungBetragCent: 30_000, p35aAbrechnungLohnanteilCent: 25_000 });
    expect(m.luecken.ausgabenOhneBeleg).toBe(1);
    expect(m.hinweise.join(" ")).toContain("1 Buchung(en) am Wohnobjekt sind hier nicht enthalten");
    expect(ids(m)).not.toContain(b.dok.fremd.id);
  });

  it("Einheit eines Objekts mit genau einer Einheit enthält die Einträge am Objekt", async () => {
    const b = await belegBestand(editor);
    const m = await ladeJahresmappe(viewer, wahl({ art: "wohnung", id: b.hausEinheit.id }));
    expect(titel(m)).toEqual(["Dachrinne", "Dachrinne"]);
    const buchung = m.gruppen[0].eintraege[0];
    expect(buchung.typ === "buchung" && buchung.amObjekt).toBe(true);
  });

  it("Bereich Objekt umfasst alle Einheiten; gesamt alles; Notiz ohne Belegdatum im Jahr des Hochladens", async () => {
    const b = await belegBestand(editor);
    const objekt = await ladeJahresmappe(viewer, wahl({ art: "wohnobjekt", id: b.objekt.id }));
    expect(ids(objekt)).toContain(b.dok.fremd.id);
    expect(ids(objekt)).not.toContain(b.dok.hausRechnung.id);
    expect(objekt.summen.anzahlBuchungen).toBe(5);
    const gesamt = await ladeJahresmappe(viewer, wahl({ art: "gesamt" }));
    expect(gesamt.summen.anzahlBuchungen).toBe(6);
    const jetzt = await ladeJahresmappe(viewer, wahl({ art: "gesamt" }, { jahr: new Date().getFullYear() }));
    expect(jetzt.gruppen.flatMap((g) => g.eintraege)).toEqual([expect.objectContaining({ id: b.dok.notiz.id, ohneBelegdatum: true })]);
  });

  it("Filter steuerrelevant, § 35a und Art", async () => {
    const b = await belegBestand(editor);
    const p35a = await ladeJahresmappe(viewer, wahl({ art: "wohnobjekt", id: b.objekt.id }, { steuer: "35a" }));
    expect(titel(p35a)).toEqual(["Bad WE 2", "Abrechnung 2025"]);
    expect(p35a.summen).toMatchObject({ p35aBetragCent: 50_000, p35aLohnanteilCent: 20_000 });
    const steuer = await ladeJahresmappe(viewer, wahl({ art: "wohnobjekt", id: b.objekt.id }, { steuer: "steuerrelevant" }));
    expect(titel(steuer)).not.toContain("Bad WE 2");
    expect(ids(steuer)).toContain(b.dok.rechnung.id);
    expect(ids(steuer)).not.toContain(b.dok.bescheid.id);
    const rechnungen = await ladeJahresmappe(viewer, wahl({ art: "wohnobjekt", id: b.objekt.id }, { art: "rechnung" }));
    expect(rechnungen.gruppen.map((g) => g.art)).toEqual(["rechnung"]);
  });

  it("Rechte: Mieter abgelehnt, Lese-Key darf lesen, Export nur über die Sitzung; Export im AuditLog", async () => {
    const b = await belegBestand(editor);
    const w = wahl({ art: "wohnung", id: b.wohnungA.id });
    await expect(ladeJahresmappe(akteur("MIETER"), w)).rejects.toMatchObject({ status: 403 });
    await expect(belegJahre(akteur("MIETER"), { art: "gesamt" }, "steuerlich")).rejects.toMatchObject({ status: 403 });
    const lesekey = { ...akteur("VIEWER", "key"), scope: "READ" as const };
    expect((await ladeJahresmappe(lesekey, w)).jahr).toBe(2025);
    await expect(bereiteBelegExportVor(lesekey, w, "zip")).rejects.toMatchObject({ status: 403 });
    await expect(ladeJahresmappe(viewer, wahl({ art: "wohnung", id: "gibtsnicht" }))).rejects.toMatchObject({ status: 404 });

    const exp = await bereiteBelegExportVor(viewer, w, "zip");
    expect(exp.dateiname).toBe("Jahresmappe_2025_steuerlich_Haus_am_See_·_WE_1.zip");
    expect(exp.dateien.every((d) => d.vorhanden)).toBe(true);
    const log = await db.auditLog.findMany({ where: { objektArt: "Belegmappe" } });
    expect(log).toEqual([expect.objectContaining({ aktion: "exportieren", objektId: b.wohnungA.id, kanal: "WEB" })]);
    expect(log[0].details).toMatchObject({ format: "zip", jahr: 2025, sicht: "steuerlich", dateien: exp.dateien.length });
    await bereiteBelegExportVor(viewer, { ...w, sicht: "angefallen" }, "pdf");
    expect((await db.auditLog.findMany({ where: { objektArt: "Belegmappe" }, orderBy: { zeitpunkt: "asc" } }))[1].details).toMatchObject({ sicht: "angefallen" });
  });

  it("Sichten: Jahresabrechnung 2025 mit Nachzahlung 2026, Rechnung Dezember/Zahlung Januar, Jahre je Sicht", async () => {
    const b = await belegBestand(editor);
    // Nachzahlung zur Hausgeldabrechnung 2025 im März 2026, Beleg ist das Abrechnungsdokument
    await legeBuchungAn(editor, {
      wohnungId: b.wohnungA.id,
      art: "AUSGABE",
      kategorie: "HAUSGELD",
      betrag: "412",
      datum: "2026-03-15",
      beschreibung: "Nachzahlung Hausgeld 2025",
      dokumentId: b.dok.abrechnungDok.id,
    });
    const we1 = { art: "wohnung", id: b.wohnungA.id } as const;
    const st25 = await ladeJahresmappe(viewer, wahl(we1));
    const st26 = await ladeJahresmappe(viewer, wahl(we1, { jahr: 2026 }));
    const an24 = await ladeJahresmappe(viewer, wahl(we1, { jahr: 2024, sicht: "angefallen" }));
    const an25 = await ladeJahresmappe(viewer, wahl(we1, { sicht: "angefallen" }));

    // steuerlich: Nachzahlung und Abrechnung (nur mit dem Beleg) in 2026; Abrechnung bleibt als Nachweis in 2025
    // (die Notiz „Zahlungsnachweis“ ohne Belegdatum steht im Jahr des Hochladens, also je nach Testtag auch hier)
    expect(titel(st26).filter((t) => t !== "Zahlungsnachweis")).toEqual(["Nachzahlung Hausgeld 2025", "Abrechnung 2025"]);
    const a26 = st26.gruppen.find((g) => g.art === "abrechnung")!.eintraege[0];
    expect(a26).toMatchObject({ typ: "abrechnung", nachweisZahlung: true, dokumente: [expect.objectContaining({ id: b.dok.abrechnungDok.id })] });
    expect(st26.summen).toMatchObject({ ausgabenCent: 41_200, p35aAbrechnungBetragCent: 0 });
    expect(st25.summen).toMatchObject({ ausgabenCent: 33_850, p35aAbrechnungBetragCent: 30_000 });
    expect(titel(st25)).toContain("Rechnung Heizung"); // Dezember 2024, bezahlt Januar 2025
    expect(st25.luecken.belegeOhneZahlung).toBe(1); // „Rechnung verschlüsselt“ ohne Buchung

    // angefallen: Rechnung Heizung (Belegdatum 2024) samt Buchung in 2024, Nachzahlung beim Abrechnungsjahr 2025
    expect(titel(an24)).toEqual(expect.arrayContaining(["Heizung", "Rechnung Heizung"]));
    expect(titel(an25)).toContain("Nachzahlung Hausgeld 2025");
    expect(titel(an25)).not.toContain("Heizung");
    expect(an25.summen.ausgabenCent).toBe(10_000 + 41_200);
    expect(an25.luecken.belegeOhneZahlung).toBeNull();

    expect(await belegJahre(viewer, we1, "steuerlich")).toEqual(expect.arrayContaining([2026, 2025]));
    expect(await belegJahre(viewer, we1, "angefallen")).toEqual(expect.arrayContaining([2025, 2024]));
    expect(await belegJahre(viewer, { art: "wohnung", id: b.wohnungB.id }, "angefallen")).toEqual([2025]);
  });

  it("Grenzen: zu viel für ein Sammel-PDF → 413 mit Meldung", async () => {
    const b = await belegBestand(editor);
    const m = await ladeJahresmappe(viewer, wahl({ art: "wohnung", id: b.wohnungA.id }));
    const viele = { ...m, dateien: Array.from({ length: 301 }, () => m.dateien[0]) };
    expect(exportUmfang(viele, "pdf").meldung).toMatch(/Zu viel für ein Sammel-PDF: 301 Dateien/);
    expect(exportUmfang(m, "pdf").meldung).toBeNull();
  });
});
