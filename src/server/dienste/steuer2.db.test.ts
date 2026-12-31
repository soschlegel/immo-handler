// Datenbank-Tests des Pakets „steuer2“: bewegliche Wirtschaftsgüter, Anfahrt erfassen, Kilometersatz je Jahr, PDF für den
// Steuerberater mit Überleitung (gleiche Summen wie Report und Jahresmappe aus denselben Daten).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SteuerReport } from "@/lib/steuer-report";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { anhangPosten, belegKennungen, steuerberaterPdf } from "@/server/steuer/steuerberater-pdf";
import { aendereAbschreibung, legeAbschreibungAn, loescheAbschreibung, MELDUNG_ART_FEST } from "./abschreibungen";
import { erfasseAnfahrt } from "./anfahrten";
import { ladeJahresmappe } from "./belege";
import { legeBuchungAn, loescheBuchung } from "./buchungen";
import { belegVerweiseAufDokument } from "./dokument-verweise";
import { setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { listeKilometersaetze, setzeKilometersatz } from "./kilometersatz";
import { ohneAbschreibungStand, setzeOhneAbschreibung } from "./ohne-abschreibung";
import { legeSelbstnutzungAn } from "./selbstnutzungen";
import { erzeugeSteuerberaterPdf, ladeSteuerberaterDaten, ladeUeberleitung, legeSteuerberaterPdfAb } from "./steuerberater";
import { ladeSteuerReport } from "./steuer-report";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { aendereWohnobjekt, holeWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const kueche = { art: "BEWEGLICH", bezeichnung: "Einbauküche", bemessung: "2.000", nutzungsdauer: "10", beginn: "2023-10-15" };
const report = async (jahr: number) => (await ladeSteuerReport(admin, jahr)) as SteuerReport;
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const text = (t: string) => t.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Paket „steuer2“ (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-steuer2-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("zwei Küchen je 2.000 € ab Oktober 2023: eigene Rubrik, 50 € / 200 € / 150 €; Jahresmappe nur als Ausweis", async () => {
    const { wohnungA, wohnungB } = await finanzBestand(editor);
    const beleg = await testDokument({ wohnungId: wohnungA.id }, "Rechnung Küche");
    const a = await legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche, dokumentId: beleg.id });
    await legeAbschreibungAn(editor, { wohnungId: wohnungB.id, ...kueche });
    expect(a).toMatchObject({ art: "BEWEGLICH", nutzungsdauerJahre: 10, bemessungCent: 200_000, dokumentId: beleg.id });
    for (const [jahr, cent] of [[2023, 5_000], [2024, 20_000], [2032, 20_000], [2033, 15_000]] as const) {
      const r = await report(jahr);
      expect(r.wohnungen.map((w) => Object.fromEntries(w.gliederung.rubriken.map((x) => [x.rubrik, x.cent])))).toEqual([
        expect.objectContaining({ AFA: 0, AFA_BEWEGLICH: cent }),
        expect.objectContaining({ AFA: 0, AFA_BEWEGLICH: cent }),
      ]);
      expect(r.gesamt.ausgabenCent).toBe(2 * cent);
    }
    expect((await report(2034)).wohnungen).toEqual([]);
    expect((await report(2024)).wohnungen[0].zusatz[0]).toMatchObject({ art: "afaBeweglich", beleg: { id: beleg.id, titel: "Rechnung Küche" } });
    const m = await ladeJahresmappe(viewer, { jahr: 2024, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null });
    expect(m.gerechnet.map((z) => [z.art, z.cent])).toEqual([["afaBeweglich", 20_000], ["afaBeweglich", 20_000]]);
    expect(m.summen.ausgabenCent).toBe(0);
    // Beleg-Verweis zählt in der Rückfrage beim Löschen; gelöscht fällt er weg
    expect((await belegVerweiseAufDokument(admin, beleg.id)).abschreibungen).toBe(1);
    await db.dokument.delete({ where: { id: beleg.id } });
    expect((await db.abschreibung.findUniqueOrThrow({ where: { id: a.id } })).dokumentId).toBeNull();
  });

  it("Pflichtfelder je Art, Art fest, Beleg nur vom selben Ort, Beleg bleibt ohne Angabe; CHECK der Datenbank", async () => {
    const { wohnungA, wohnungB, objekt } = await finanzBestand(editor);
    const ohneDauer = await fehlerVon(legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche, nutzungsdauer: "" }));
    expect((ohneDauer as EingabeFehler).feldFehler).toHaveProperty("nutzungsdauer");
    const mitSatz = await fehlerVon(legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche, satz: "10" }));
    expect((mitSatz as EingabeFehler).feldFehler).toHaveProperty("satz");
    const gebaeude = await fehlerVon(legeAbschreibungAn(editor, { wohnobjektId: objekt.id, bezeichnung: "Kauf", bemessung: "1", beginn: "2024-01-01" }));
    expect((gebaeude as EingabeFehler).feldFehler).toHaveProperty("satz");

    const fremd = await testDokument({ wohnungId: wohnungB.id });
    expect(((await fehlerVon(legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche, dokumentId: fremd.id }))) as EingabeFehler).feldFehler).toHaveProperty("dokumentId");
    const eigen = await testDokument({ wohnungId: wohnungA.id });
    const a = await legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche, dokumentId: eigen.id });
    expect((await fehlerVon(aendereAbschreibung(editor, a.id, 1, { bezeichnung: "x", bemessung: "1", satz: "2", beginn: "2024-01-01" }))) as Error).toMatchObject({ message: MELDUNG_ART_FEST });
    const b = await aendereAbschreibung(editor, a.id, 1, { ...kueche, ende: "2026-06-30" });
    expect(b).toMatchObject({ dokumentId: eigen.id, version: 2 });
    expect((await aendereAbschreibung(editor, a.id, 2, { ...kueche, dokumentId: "" })).dokumentId).toBeNull();
    await expect(db.abschreibung.update({ where: { id: a.id }, data: { nutzungsdauerJahre: null } })).rejects.toThrow();
    await expect(db.abschreibung.update({ where: { id: a.id }, data: { art: "GEBAEUDE" } })).rejects.toThrow();
    await loescheAbschreibung(editor, a.id);
  });

  it("Selbstnutzung kürzt taggenau; Abgang nennt den Restwert; „Bewusst ohne Abschreibung“ bleibt stehen", async () => {
    const { wohnungB } = await finanzBestand(editor);
    await setzeOhneAbschreibung(editor, wohnungB.id, 1, { ohneAbschreibung: "ja", ohneAbschreibungGrund: "voll abgeschrieben" });
    await legeAbschreibungAn(editor, { wohnungId: wohnungB.id, ...kueche, ende: "2026-06-30" });
    // Eine Küche ist keine Gebäude-Abschreibung: Vermerk bleibt und lässt sich weiter setzen
    expect((await ohneAbschreibungStand(editor, { art: "wohnung", id: wohnungB.id })).gesetzt).toHaveLength(1);
    await setzeOhneAbschreibung(editor, wohnungB.id, 2, { ohneAbschreibung: "ja", ohneAbschreibungGrund: "anders" });
    await legeSelbstnutzungAn(editor, wohnungB.id, { beginn: "2025-01-01", ende: "2025-03-14" });
    expect((await report(2025)).wohnungen.find((w) => w.id === wohnungB.id)!.zusatz[0]).toMatchObject({ vollCent: 20_000, cent: 16_000 });
    const r = await report(2026);
    expect(r.wohnungen.find((w) => w.id === wohnungB.id)!.zusatz[0]).toMatchObject({ cent: 10_000 });
    expect(text(r.pruefen.find((p) => p.art === "abgangRestwert")!.text)).toContain("Restwert 1.450,00 €");
  });

  it("Anfahrt: normale Buchung, Aufteilung ohne Doppelzählung, Entfernung am Objekt, selbst genutzt nicht steuerrelevant", async () => {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const eingabe = { datum: "2026-03-10", grund: "HANDWERKER", naeheres: "Heizung" };
    // ohne Entfernung ein Feldfehler, kein Betrag 0
    expect(((await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, eingabe))) as EingabeFehler).feldFehler).toHaveProperty("entfernung");
    expect(await db.buchung.count()).toBe(0);
    const eine = await erfasseAnfahrt(editor, wohnungA.id, { ...eingabe, entfernung: "23", entfernungSpeichern: "ja" });
    expect(text(eine.rechenweg)).toBe("2 × 23 km × 0,30 € = 13,80 €");
    expect(eine.buchungen[0]).toMatchObject({ art: "AUSGABE", kategorie: "FAHRTKOSTEN", betragCent: 1_380, steuerrelevant: true, wohnungId: wohnungA.id });
    expect(text(eine.buchungen[0].beschreibung!)).toBe("Anfahrt: Handwerker – Heizung (2 × 23 km × 0,30 €/km = 13,80 €)");
    expect((await holeWohnobjekt(editor, objekt.id)).entfernungZehntelKm).toBe(230);

    // Vorgabe vom Objekt; auf zwei Einheiten aufgeteilt, die zweite ist an dem Tag selbst genutzt
    await legeSelbstnutzungAn(editor, wohnungB.id, { beginn: "2026-01-01" });
    const zwei = await erfasseAnfahrt(editor, wohnungA.id, { datum: "2026-04-01", grund: "ZAEHLERABLESUNG", hinUndZurueck: "nein", weitereEinheiten: [wohnungB.id, wohnungA.id] });
    expect(zwei.buchungen.map((b) => [b.wohnungId, b.betragCent, b.steuerrelevant])).toEqual([
      [wohnungA.id, 345, true],
      [wohnungB.id, 345, false],
    ]);
    expect((await report(2026)).gesamt.gliederung.rubriken.find((x) => x.rubrik === "SONSTIGE_WERBUNGSKOSTEN")!.cent).toBe(1_380 + 345);
    expect(await db.auditLog.count({ where: { objektArt: "Buchung", aktion: "anlegen" } })).toBe(3);
    // normale Buchung: lässt sich wie jede löschen
    await loescheBuchung(editor, zwei.buchungen[1].id);
  });

  it("Anfahrt: Fehler statt Rateversuch – Jahr ohne Satz, fremdes Objekt, Sonstiges ohne Text, zu kleiner Betrag, Betrachter", async () => {
    const { wohnungA } = await finanzBestand(editor);
    const { wohnungA: anderesHaus } = await finanzBestand(editor);
    const eingabe = { datum: "2027-01-02", grund: "BESICHTIGUNG", entfernung: "10" };
    expect(((await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, { ...eingabe, datum: "2013-12-31" }))) as Error).message).toContain("Für 2013 und davor ist kein Kilometersatz hinterlegt");
    // Paket „kaution2“: Folgejahr ohne eigenen Satz → Satz aus 2026 mit Hinweis
    expect(await listeKilometersaetze(viewer, 2026)).toMatchObject({ bekanntBis: 2026, jahre: [{ jahr: 2027, wirksam: { cent: 30, ausJahr: 2026, uebernommen: true } }, { jahr: 2026, wirksam: { uebernommen: false } }, {}, {}, {}, {}, {}] });
    const folge = await erfasseAnfahrt(editor, wohnungA.id, eingabe);
    expect([folge.betragCent, folge.hinweis]).toEqual([600, "Satz aus 2026 übernommen – bitte prüfen"]);
    await setzeKilometersatz(admin, { jahr: "2027", satz: "0,32" });
    expect(await erfasseAnfahrt(editor, wohnungA.id, eingabe)).toMatchObject({ betragCent: 640, hinweis: null });
    expect((await listeKilometersaetze(viewer, 2026)).jahre[0]).toEqual({ jahr: 2027, mitgeliefertCent: null, eigenerCent: 32, wirksam: { cent: 32, ausJahr: 2027, uebernommen: false } });
    expect(await setzeKilometersatz(admin, { jahr: "2027", satz: "" })).toMatchObject({ angepasst: false });
    expect((await fehlerVon(setzeKilometersatz(editor, { jahr: "2027", satz: "1" }))) as Error).toBeInstanceOf(VerbotenFehler);
    expect((await fehlerVon(setzeKilometersatz(admin, { jahr: "2027", satz: "6" }))) as Error).toBeInstanceOf(EingabeFehler);

    const gut = { ...eingabe, datum: "2026-01-02" };
    expect(((await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, { ...gut, weitereEinheiten: [anderesHaus.id] }))) as EingabeFehler).feldFehler).toHaveProperty("weitereEinheiten");
    expect(await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, { ...gut, weitereEinheiten: ["gibtsnicht"] }))).toBeInstanceOf(NichtGefundenFehler);
    expect(((await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, { ...gut, grund: "SONSTIGES" }))) as EingabeFehler).feldFehler).toHaveProperty("naeheres");
    const w3 = await legeWohnungAn(editor, (await db.wohnung.findUniqueOrThrow({ where: { id: wohnungA.id } })).wohnobjektId, { bezeichnung: "WE 3" });
    await setzeKilometersatz(admin, { jahr: "2026", satz: "0,01" });
    expect(((await fehlerVon(erfasseAnfahrt(editor, wohnungA.id, { ...gut, entfernung: "0,5", weitereEinheiten: [w3.id] }))) as EingabeFehler).feldFehler).toHaveProperty("entfernung");
    expect(await fehlerVon(erfasseAnfahrt(viewer, wohnungA.id, gut))).toBeInstanceOf(VerbotenFehler);
    expect(await db.buchung.count()).toBe(2);
  });

  it("Entfernung am Wohnobjekt: fehlt = bleibt, leer = weg, Unsinn abgelehnt", async () => {
    const { objekt } = await finanzBestand(editor);
    const basis = { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" };
    expect(await aendereWohnobjekt(editor, objekt.id, 1, { ...basis, entfernung: "23,4" })).toMatchObject({ entfernungZehntelKm: 234 });
    expect(await aendereWohnobjekt(editor, objekt.id, 2, basis)).toMatchObject({ entfernungZehntelKm: 234 });
    expect(((await fehlerVon(aendereWohnobjekt(editor, objekt.id, 3, { ...basis, entfernung: "weit" }))) as EingabeFehler).feldFehler).toHaveProperty("entfernung");
    expect(await aendereWohnobjekt(editor, objekt.id, 3, { ...basis, entfernung: "" })).toMatchObject({ entfernungZehntelKm: null });
  });

  /** Mischung aller Schritte der Überleitung an zwei Objekten. */
  async function mischung() {
    const { objekt, wohnungA, wohnungB } = await finanzBestand(editor);
    const zweites = await finanzBestand(editor);
    await db.wohnobjekt.update({ where: { id: zweites.objekt.id }, data: { name: "Zweithaus" } });
    const bu = (x: Record<string, string>) => legeBuchungAn(editor, { wohnungId: wohnungA.id, art: "AUSGABE", datum: "2025-05-01", ...x });
    const rechnung = await testDokument({ wohnungId: wohnungA.id }, "Rechnung Glaserei");
    await bu({ art: "EINNAHME", kategorie: "MIETE", betrag: "9.600", beschreibung: "Miete" });
    await bu({ kategorie: "TILGUNG", betrag: "5.000" });
    await bu({ kategorie: "HAUSGELD", betrag: "3.720" });
    await bu({ art: "EINNAHME", kategorie: "HAUSGELD", betrag: "80,03", beschreibung: "Guthaben Hausgeld" });
    await bu({ kategorie: "INSTANDHALTUNG", betrag: "1.000,01", verteilungJahre: "3", dokumentId: rechnung.id, beschreibung: "Fenster" });
    await legeSelbstnutzungAn(editor, wohnungB.id, { beginn: "2025-01-01", ende: "2025-03-14" });
    await bu({ wohnungId: wohnungB.id, kategorie: "VERSICHERUNG", betrag: "333,33" });
    await legeAbschreibungAn(editor, { wohnungId: wohnungA.id, bezeichnung: "Kauf 2020", bemessung: "150.000", satz: "2", beginn: "2020-01-01" });
    await legeAbschreibungAn(editor, { wohnungId: wohnungA.id, ...kueche });
    await legeBuchungAn(editor, { wohnungId: zweites.wohnungA.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "210", datum: "2025-06-01", beschreibung: "Police Zweithaus" });
    return { objekt, wohnungA, wohnungB, zweites, rechnung };
  }

  it("PDF: eine Summe – Ende der Überleitung = Report, Anfang = Jahresmappe; je Objekt und je Eigentümer ohne unerklärten Rest", async () => {
    const { objekt, wohnungA, zweites } = await mischung();
    const a = await legeEigentuemerAn(admin, { name: "Anna Beispiel", anschrift: "Ahornweg 1\n12345 Berlin" });
    const b = await legeEigentuemerAn(admin, { name: "Bernd Beispiel", anschrift: "Buchenweg 2\n12345 Berlin" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: a.id, anteil: "33,33" }, { eigentuemerId: b.id, anteil: "66,67" }]);
    for (const wahl of [{}, { wohnobjektId: objekt.id }, { wohnobjektId: zweites.objekt.id }, { eigentuemerId: a.id }, { eigentuemerId: b.id, wohnobjektId: objekt.id }]) {
      const d = await ladeSteuerberaterDaten(viewer, { jahr: 2025, ...wahl });
      // Paket „kaution2“: die Seite zeigt dieselben Zeilen wie das PDF
      expect(await ladeUeberleitung(viewer, { jahr: 2025, ...wahl }, d.report)).toEqual(d.ueberleitung);
      const m = await ladeJahresmappe(viewer, {
        jahr: 2025,
        sicht: "steuerlich",
        bereich: "wohnobjektId" in wahl ? { art: "wohnobjekt", id: wahl.wohnobjektId! } : { art: "gesamt" },
        steuer: "alle",
        art: null,
        eigentuemer: "eigentuemerId" in wahl ? wahl.eigentuemerId : null,
      });
      expect(d.ueberleitung[0]).toMatchObject({ einnahmenCent: m.summen.einnahmenCent, ausgabenCent: m.summen.ausgabenCent });
      expect(d.ueberleitung.at(-1)).toMatchObject({ einnahmenCent: d.report.gesamt.gliederung.einnahmenCent, ausgabenCent: d.report.gesamt.gliederung.werbungskostenCent });
      expect(d.ueberleitung.map((z) => z.schluessel)).not.toContain("unerklaert");
    }
    const einObjekt = await ladeSteuerberaterDaten(viewer, { jahr: 2025, wohnobjektId: objekt.id });
    expect(einObjekt.vermieter.map((v) => v.name)).toEqual(["Bernd Beispiel", "Anna Beispiel"]);
    expect(einObjekt.report.wohnungen.map((w) => w.id)).toContain(wohnungA.id);
    expect(JSON.stringify(einObjekt)).not.toContain("Zweithaus");
  });

  it("PDF: Aufbau, Beträge, Beleg-Kennung; nur Zeichen der Schrift; Datei und AuditLog", async () => {
    const { objekt } = await mischung();
    const d = await ladeSteuerberaterDaten(viewer, { jahr: 2025, wohnobjektId: objekt.id });
    expect([...belegKennungen(d.report).values()]).toEqual([expect.objectContaining({ kennung: "B1", titel: "Rechnung Glaserei" })]);
    const { seiten } = await lesePdf(await steuerberaterPdf(d));
    const t = text(seiten.join(" "));
    for (const s of [
      "Unterlagen für den Steuerberater",
      "Überleitung: von den Belegen der Jahresmappe zum Steuer-Report",
      "Bitte prüfen (",
      "Absetzung für Abnutzung (bewegliche Wirtschaftsgüter)",
      "2.000,00 € / 10 Jahre = 200,00 €",
      "150.000,00 € × 2 % = 3.000,00 €",
      "Teil 1 von 3",
      "Anhang: Buchungen je Rubrik",
      "Belegverzeichnis",
      "Rechnung Glaserei",
      `Seite 1 von ${seiten.length}`,
    ]) expect(t).toContain(s);
    expect(t).not.toMatch(/Zeile \d/);
    // Zeichen ohne Glyphe erscheinen beim Auslesen als \u0000 bzw. Ersatzzeichen
    expect(t).not.toMatch(/[\u0000\ufffd\u2192]/);

    const pdf = await erzeugeSteuerberaterPdf(viewer, { jahr: 2025, wohnobjektId: objekt.id });
    expect(pdf.dateiname).toBe("Steuerberater_2025_Haus_am_See.pdf");
    expect(await db.auditLog.findFirst({ where: { objektArt: "SteuerberaterPdf" } })).toMatchObject({ aktion: "exportieren", objektId: objekt.id });
  });

  it("PDF, Anhang: jeder Posten einmal nach Datum und Betrag; Summen je Bereich und gesamt wie im Report; Rechenweg nur in der Herleitung", async () => {
    const { wohnungA, zweites } = await mischung();
    const police = await testDokument({ wohnungId: zweites.wohnungA.id }, "Rechnung Dach");
    // Gleicher Tag wie „Fenster“ (1.000,01 €, angesetzt 333,33 €), im letzten Bereich und trotzdem davor
    await legeBuchungAn(editor, { wohnungId: zweites.wohnungA.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "50", datum: "2025-05-01", beschreibung: "Dachrinne", dokumentId: police.id });
    const d = await ladeSteuerberaterDaten(viewer, { jahr: 2025 });
    const { gliederung } = d.report.gesamt;
    const bereiche = [...d.report.wohnungen, ...d.report.objekte];
    const zeilen = gliederung.rubriken.flatMap((r) => anhangPosten(d.report, r).map((z) => ({ ...z, rubrik: r })));
    const summe = (x: typeof zeilen) => x.reduce((s, z) => s + z.posten.cent, 0);

    const alle = bereiche.flatMap((b) => b.gliederung.rubriken.flatMap((r) => r.posten.map((p) => `${b.titel}|${p.schluessel}`)));
    expect(zeilen.map((z) => `${z.bereich}|${z.posten.schluessel}`).sort()).toEqual(alle.sort());
    const buchungen = zeilen.flatMap((z) => (z.posten.schluessel.startsWith("buchung:") ? [z.posten.buchungId] : []));
    expect(new Set(buchungen).size).toBe(buchungen.length);
    for (const r of gliederung.rubriken) expect(summe(zeilen.filter((z) => z.rubrik === r)), r.text).toBe(r.cent);
    for (const b of bereiche) {
      const eigene = zeilen.filter((z) => z.bereich === b.titel);
      expect(summe(eigene.filter((z) => z.rubrik.seite === "einnahmen")) - summe(eigene.filter((z) => z.rubrik.seite === "werbungskosten")), b.titel).toBe(b.gliederung.ueberschussCent);
    }
    expect(summe(zeilen.filter((z) => z.rubrik.seite === "werbungskosten"))).toBe(gliederung.werbungskostenCent);
    expect(zeilen.filter((z) => z.rubrik.rubrik === "ERHALTUNG").map((z) => [z.posten.text, z.posten.cent, z.hergeleitet])).toEqual([["Dachrinne", 5_000, false], ["Fenster", 33_333, true]]);
    const stelle = (id: string) => bereiche.findIndex((b) => b.id === id);
    expect(stelle(zweites.wohnungA.id)).toBeGreaterThan(stelle(wohnungA.id));

    // Kennungen in der Reihenfolge des Anhangs; Anhang und Verzeichnis nennen dieselben
    const kennungen = [...belegKennungen(d.report).values()].map((b) => [b.kennung, b.titel]);
    expect(kennungen).toEqual([["B1", "Rechnung Dach"], ["B2", "Rechnung Glaserei"]]);
    const t = text((await lesePdf(await steuerberaterPdf(d))).seiten.join(" ")).replace(/\s+/g, " ");
    const [vorn, hinten] = t.split("Belegverzeichnis");
    const anhang = vorn.slice(vorn.indexOf("Anhang: Buchungen je Rubrik"));
    expect(anhang).toMatch(/Dachrinne .{1,60} B1 50,00 €/);
    expect(anhang).toMatch(/Fenster Rechenweg: Herleitung beim Bereich .{1,60} B2 333,33 €/);
    for (const [k, titel] of kennungen) expect(hinten).toContain(`${k} ${titel}`);
    for (const weg of ["2.000,00 € / 10 Jahre = 200,00 €", "150.000,00 € × 2 % = 3.000,00 €", "Teil 1 von 3"]) expect(t.split(weg), weg).toHaveLength(2);
  });

  it("Ablage am Objekt: Dokument ohne Freigabe für Mieter; Key, Betrachter und Kaufkandidat abgelehnt; Platz wieder frei", async () => {
    const { objekt } = await mischung();
    const frei = plaetze.export.frei;
    const { dokumentId } = await legeSteuerberaterPdfAb(editor, { jahr: 2025, wohnobjektId: objekt.id });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } })).toMatchObject({ wohnobjektId: objekt.id, kategorie: "SONSTIGES", fuerMieter: false, mimeTyp: "application/pdf", titel: "Für den Steuerberater 2025 – Haus am See" });
    expect(await fehlerVon(legeSteuerberaterPdfAb(viewer, { jahr: 2025, wohnobjektId: objekt.id }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(legeSteuerberaterPdfAb(adminKey, { jahr: 2025, wohnobjektId: objekt.id }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(erzeugeSteuerberaterPdf(adminKey, { jahr: 2025 }))).toBeInstanceOf(VerbotenFehler);
    await db.wohnobjekt.update({ where: { id: objekt.id }, data: { status: "ZU_PRUEFEN" } });
    expect(await fehlerVon(legeSteuerberaterPdfAb(editor, { jahr: 2025, wohnobjektId: objekt.id }))).toBeInstanceOf(NichtGefundenFehler);
    expect(plaetze.export.frei).toBe(frei);
  });

  it("Jahr ohne Daten: PDF mit Hinweis statt Fehler", async () => {
    await finanzBestand(editor);
    const { seiten } = await lesePdf((await erzeugeSteuerberaterPdf(admin, { jahr: 2015 })).pdf);
    expect(text(seiten.join(" "))).toContain("Für 2015 ist nichts steuerlich anzusetzen.");
  });
});
