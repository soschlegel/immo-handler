// Datenbank-Tests der Auswertungen: dieselben Summen wie Buchungsliste und Steuer-Report (gesamt, je Objekt, je Eigentümer, mit
// Selbstnutzung), Hausgeld-Posten, größte Posten, Darlehen, Filter, Rechte und PDF.

import { describe, expect, it } from "vitest";
import type { AusgabenDaten, DarlehenDaten, SteuerDaten, UeberschussDaten } from "@/lib/auswertungen/typen";
import { wahlZuPfad, type AuswertungsWahl, type Thema } from "@/lib/auswertungen/wahl";
import { steuerReportFuerObjekt } from "@/lib/steuer/report-objekt";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { legeAbschreibungAn } from "./abschreibungen";
import { auswertungsJahre, auswertungsOrte, ladeAuswertung, ladeUeberschussDiesesJahr } from "./auswertungen";
import { auswertungPdfAngaben, erzeugeAuswertungPdf } from "./auswertungen-pdf";
import { legeBuchungAn, listeBuchungen } from "./buchungen";
import { legeDarlehenAn } from "./darlehen";
import { setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { legeSelbstnutzungAn } from "./selbstnutzungen";
import { ladeSteuerReport } from "./steuer-report";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const HEUTE = new Date("2026-06-30T00:00:00Z");
const wahl = (thema: Thema, a: Partial<AuswertungsWahl> = {}): AuswertungsWahl => ({ thema, von: 2024, bis: 2025, ort: null, eigentuemerId: null, ...a });
const lade = async <T>(a: Parameters<typeof ladeAuswertung>[0], w: AuswertungsWahl) => (await ladeAuswertung(a, w, HEUTE)).daten as unknown as T;

/** Zwei Objekte: eines mit zwei Einheiten (eine zeitweise selbst genutzt), ein Haus mit einer Einheit; Buchungen in zwei Jahren */
async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Lindenhof", strasse: "Weg 1", plz: "12345", ort: "Ort" });
  const haus = await legeWohnobjektAn(admin, { name: "Einzelhaus", strasse: "Weg 2", plz: "12345", ort: "Ort" });
  const w1 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "50", kaufdatum: "2020-01-01", kaufpreis: "200.000" });
  const w2 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 2" });
  const h = await legeWohnungAn(admin, haus.id, { bezeichnung: "Haus", art: "HAUS" });
  await legeSelbstnutzungAn(admin, w2.id, { beginn: "2025-07-01" });
  const buche = (ort: Record<string, string>, art: string, kategorie: string, betrag: string, datum: string, mehr: Record<string, string> = {}) => legeBuchungAn(admin, { ...ort, art, kategorie, betrag, datum, ...mehr });
  for (const jahr of [2024, 2025]) {
    for (const m of ["01", "02", "12"]) await buche({ wohnungId: w1.id }, "EINNAHME", "MIETE", "700,01", `${jahr}-${m}-31`.replace("02-31", "02-28"));
    await buche({ wohnungId: w1.id }, "AUSGABE", "TILGUNG", "250,55", `${jahr}-12-31`);
    await buche({ wohnungId: w1.id }, "AUSGABE", "DARLEHENSZINSEN", "99,99", `${jahr}-01-01`);
    await buche({ wohnungId: w2.id }, "AUSGABE", "HAUSGELD", "333,33", `${jahr}-05-02`);
    await buche({ wohnobjektId: objekt.id }, "AUSGABE", "VERWALTUNG", "100,01", `${jahr}-06-02`);
    await buche({ wohnobjektId: haus.id }, "AUSGABE", "VERSICHERUNG", "77,77", `${jahr}-07-02`);
    await buche({ wohnungId: h.id }, "EINNAHME", "SONSTIGE", "10,00", `${jahr}-07-03`, { steuerrelevant: "nein" });
  }
  await buche({ wohnungId: w1.id }, "AUSGABE", "INSTANDHALTUNG", "3.000,00", "2024-03-03", { verteilungJahre: "3" });
  await legeAbschreibungAn(admin, { wohnungId: w1.id, bezeichnung: "Kauf", bemessung: "150.000", satz: "2", beginn: "2020-01-01" });
  return { objekt, haus, w1, w2, h, buche };
}

describe.skipIf(!hatTestDatenbank)("Auswertungen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Überschuss und Ausgaben stimmen je Jahr mit der Buchungsliste überein (gezählt + Selbstnutzung)", async () => {
    await bestand();
    const u = await lade<UeberschussDaten>(viewer, wahl("ueberschuss"));
    const a = await lade<AusgabenDaten>(viewer, wahl("ausgaben"));
    for (const [i, jahr] of [2024, 2025].entries()) {
      const { summen } = await listeBuchungen(viewer, { jahr });
      expect(u.jahre[i].einnahmenCent, String(jahr)).toBe(summen.einnahmenCent);
      expect(u.jahre[i].ausgabenCent + u.jahre[i].selbstnutzungCent, String(jahr)).toBe(summen.ausgabenCent);
      expect(a.jahre[i].cent).toBe(u.jahre[i].ausgabenCent);
      for (const k of a.kategorien) {
        const liste = await listeBuchungen(viewer, { jahr, art: "AUSGABE", kategorie: k.kategorie });
        if (k.kategorie !== "HAUSGELD") expect(k.jahre[i].cent, k.kategorie).toBe(liste.summen.ausgabenCent);
      }
    }
    // 2024 ohne Selbstnutzung, 2025 181 von 365 Tagen vermietbar
    expect(u.jahre.map((j) => j.selbstnutzungCent)).toEqual([0, 33_333 - Math.round((33_333 * 181) / 365)]);
    expect(a.groesste[0]).toMatchObject({ cent: 300_000, ort: "Lindenhof · WE 1", kategorie: "INSTANDHALTUNG" });
    expect(a.groesste).toHaveLength(10);
    expect(u.orte.reduce((s, o) => s + o.gesamt.ueberschussCent, 0)).toBe(u.gesamt.ueberschussCent);
    // Haus mit einer Einheit: Buchungen am Objekt zählen bei ihr
    expect(u.orte.map((o) => o.titel)).toEqual(["Einzelhaus · Haus", "Lindenhof · WE 1", "Lindenhof · WE 2", "Lindenhof (am Objekt)"]);
  });

  it("Kachel der Startseite = Überschuss der Auswertung für das laufende Jahr", async () => {
    await bestand();
    for (const jahr of ["2024", "2025"]) {
      const heute = new Date(`${jahr}-12-31T00:00:00Z`);
      const u = (await ladeAuswertung(viewer, wahl("ueberschuss", { von: Number(jahr), bis: Number(jahr) }), heute)).daten as UeberschussDaten;
      const { einnahmenCent, ausgabenCent, ueberschussCent } = u.gesamt;
      expect(await ladeUeberschussDiesesJahr(viewer, heute)).toEqual({ jahr: Number(jahr), einnahmenCent, ausgabenCent, ueberschussCent });
      expect(ueberschussCent).not.toBe(0);
    }
  });

  it("ein einzelnes Jahr je Monat, Jahreswechsel eingeschlossen", async () => {
    await bestand();
    const u = await lade<UeberschussDaten>(viewer, wahl("ueberschuss", { von: 2025 }));
    expect(u.monate).toHaveLength(12);
    expect(u.monate![0]).toMatchObject({ einnahmenCent: 70_001, ausgabenCent: 9_999 });
    expect(u.monate![11]).toMatchObject({ einnahmenCent: 70_001, ausgabenCent: 25_055 });
    expect(u.monate!.reduce((s, m) => s + m.ueberschussCent, 0)).toBe(u.gesamt.ueberschussCent);
  });

  it("Steuer im Überblick = Steuer-Report, gesamt, je Objekt, je Einheit und je Eigentümer", async () => {
    const b = await bestand();
    const eig = await legeEigentuemerAn(admin, { name: "Anna", anschrift: "A" });
    const zwei = await legeEigentuemerAn(admin, { name: "Bernd", anschrift: "A" });
    await setzeEigentumsanteile(admin, { wohnobjektId: b.objekt.id }, "", [{ eigentuemerId: eig.id, anteil: "33,33" }, { eigentuemerId: zwei.id, anteil: "66,67" }]);
    for (const eigentuemerId of [null, eig.id]) {
      const s = await lade<SteuerDaten>(viewer, wahl("steuer", { eigentuemerId }));
      const o = await lade<SteuerDaten>(viewer, wahl("steuer", { eigentuemerId, ort: { art: "wohnobjekt", id: b.objekt.id } }));
      const w = await lade<SteuerDaten>(viewer, wahl("steuer", { eigentuemerId, ort: { art: "wohnung", id: b.w1.id } }));
      for (const [i, jahr] of [2024, 2025].entries()) {
        const report = await ladeSteuerReport(viewer, jahr, eigentuemerId ?? undefined);
        const g = report.gesamt.gliederung;
        expect(s.jahre[i]).toMatchObject({ einnahmenCent: g.einnahmenCent, werbungskostenCent: g.werbungskostenCent, ergebnisCent: report.gesamt.ueberschussCent });
        expect(s.jahre[i].rubriken).toEqual(g.rubriken.map((r) => ({ rubrik: r.rubrik, cent: r.cent })));
        expect(o.jahre[i].ergebnisCent).toBe(steuerReportFuerObjekt(report, b.objekt.id, new Set([b.w1.id, b.w2.id])).gesamt.ueberschussCent);
        expect(w.jahre[i].ergebnisCent).toBe(report.wohnungen.find((x) => x.id === b.w1.id)!.ueberschussCent);
      }
      expect(s.jahre[0].abschreibungCent).toBeGreaterThan(0);
    }
  });

  it("Anteile aller Eigentümer ergeben die Summe ohne Filter, centgenau", async () => {
    const b = await bestand();
    const ids: string[] = [];
    for (const name of ["A", "B", "C"]) ids.push((await legeEigentuemerAn(admin, { name, anschrift: "A" })).id);
    for (const o of [b.objekt.id, b.haus.id]) await setzeEigentumsanteile(admin, { wohnobjektId: o }, "", ids.map((id, i) => ({ eigentuemerId: id, anteil: ["33,33", "33,33", "33,34"][i] })));
    const alle = await lade<UeberschussDaten>(viewer, wahl("ueberschuss"));
    const teile = await Promise.all(ids.map((eigentuemerId) => lade<UeberschussDaten>(viewer, wahl("ueberschuss", { eigentuemerId }))));
    for (const k of ["einnahmenCent", "ausgabenCent", "selbstnutzungCent"] as const) expect(teile.reduce((s, t) => s + t.gesamt[k], 0), k).toBe(alle.gesamt[k]);
  });

  it("Darlehen: Zinsen und Tilgung wie gebucht, Restschuld vom Stichtag aus, Kaufpreis und Eigenkapital über vorhandene Angaben", async () => {
    const b = await bestand();
    await legeDarlehenAn(admin, { wohnungId: b.w1.id, bank: "Bank", betrag: "150.000", zinssatz: "2", rate: "600", beginn: "2020-01-01", zinsbindungBis: "2030-01-31", restschuld: "120.000", restschuldStand: "2025-12-31" });
    const d = await lade<DarlehenDaten>(viewer, wahl("darlehen", { ort: { art: "wohnung", id: b.w1.id } }));
    expect(d.jahre[1]).toMatchObject({ zinsenCent: 9_999, tilgungCent: 25_055, restschuldCent: { wert: 12_000_000 }, kaufpreisCent: { wert: 20_000_000 }, eigenkapitalCent: { wert: 8_000_000 } });
    expect(d.jahre[0].restschuldCent.wert).toBeGreaterThan(12_000_000);
    expect(d.darlehen[0].restBeiZinsbindungsende).toMatchObject({ art: "gerechnet" });
    const alle = await lade<DarlehenDaten>(viewer, wahl("darlehen"));
    const ohne = [{ grund: "Kaufpreis", ort: "Einzelhaus · Haus", wohnungId: b.h.id }, { grund: "Kaufpreis", ort: "Lindenhof · WE 2", wohnungId: b.w2.id }];
    expect(alle.jahre[1].kaufpreisCent).toEqual({ wert: 20_000_000, fehlt: [], umfang: { ueber: 1, von: 3, ohne } });
    expect(alle.jahre[1].eigenkapitalCent).toEqual({ wert: 8_000_000, fehlt: [], umfang: { ueber: 1, von: 3, ohne } });
  });

  it("Rendite über die Einheiten mit Kaufpreis: Seite, PDF und Auswertung der einen Einheit stimmen überein", async () => {
    const b = await bestand();
    const alle = await lade<UeberschussDaten>(viewer, wahl("ueberschuss"));
    const eine = await lade<UeberschussDaten>(viewer, wahl("ueberschuss", { ort: { art: "wohnung", id: b.w1.id } }));
    for (const feld of ["bruttorenditeBp", "nettorenditeBp"] as const) {
      expect(eine.jahre[1][feld]).toEqual({ wert: expect.any(Number), fehlt: [] });
      expect(alle.jahre[1][feld].wert, feld).toBe(eine.jahre[1][feld].wert);
      expect(alle.jahre[1][feld].umfang, feld).toMatchObject({ ueber: 1, von: 3 });
    }
    // Verwaltung am Objekt gehört auch zur Einheit ohne Kaufpreis
    expect(alle.jahre[1].nettorenditeBp.umfang?.ohne.at(-1)).toEqual({ grund: "Buchungen am Objekt", ort: "Lindenhof", wohnungId: null });
    // Leerstand: WE 1 steht 2025 leer, WE 2 ist ab dem ersten Eintrag selbst genutzt, am Haus fehlen Kaufdatum und Mietverhältnis
    expect(alle.jahre[1].leerstandBp).toEqual({ wert: 10_000, fehlt: [], umfang: { ueber: 1, von: 2, ohne: [{ grund: "Kaufdatum oder Mietverhältnis", ort: "Einzelhaus · Haus", wohnungId: b.h.id }] } });
    expect(alle.jahre[1].leerstandTage).toBe(365);
    const pdf = JSON.stringify(await lesePdf((await erzeugeAuswertungPdf(viewer, wahlZuPfad(wahl("ueberschuss")))).inhalt)).replace(/\s+/g, " ");
    expect(pdf).toContain("Leerstand 2025: über 1 von 2 Einheiten; ohne Kaufdatum oder Mietverhältnis: Einzelhaus · Haus");
    expect(pdf).toContain("Nicht alles enthalten");
    expect(pdf).toContain("über 1 von 3 Einheiten");
  });

  it("Hausgeldabrechnung: umlagefähige und nicht umlagefähige Posten nach Abrechnungsjahr", async () => {
    const b = await bestand();
    await db.abrechnung.create({
      data: {
        art: "HAUSGELD", jahr: 2024, zeitraumVon: new Date("2024-01-01"), zeitraumBis: new Date("2024-12-31"), wohnungId: b.w1.id, status: "ERHALTEN",
        posten: { create: [{ bezeichnung: "Wasser", betragCent: 5_000, umlagefaehig: true, reihenfolge: 1 }, { bezeichnung: "Verwaltung", betragCent: 3_000, umlagefaehig: false, reihenfolge: 2 }] },
      },
    });
    expect((await lade<AusgabenDaten>(viewer, wahl("ausgaben"))).hausgeld).toEqual([{ jahr: 2024, abrechnungen: 1, umlagefaehigCent: 5_000, nichtUmlagefaehigCent: 3_000 }]);
  });

  it("Kaufkandidaten nur, wenn ausdrücklich gewählt; Unbekanntes → 404; Jahre und Orte", async () => {
    const b = await bestand();
    const kand = await legeWohnobjektAn(admin, { name: "Kandidat", strasse: "Weg 9", plz: "12345", ort: "Ort", status: "ZU_PRUEFEN" });
    const kw = await legeWohnungAn(admin, kand.id, { bezeichnung: "K 1" });
    await b.buche({ wohnungId: kw.id }, "EINNAHME", "MIETE", "9.999,00", "2025-02-02");
    const alle = await ladeAuswertung(viewer, wahl("ueberschuss"), HEUTE);
    expect(JSON.stringify(alle)).not.toContain("Kandidat");
    const einzeln = await ladeAuswertung(viewer, wahl("ueberschuss", { ort: { art: "wohnobjekt", id: kand.id } }), HEUTE);
    expect(einzeln.daten).toMatchObject({ gesamt: { einnahmenCent: 999_900 } });
    expect(einzeln.hinweise.join()).toContain("nicht zum Bestand");
    expect((await auswertungsOrte(viewer)).map((o) => o.name)).toEqual(["Einzelhaus", "Lindenhof"]);
    expect((await auswertungsOrte(viewer, true)).map((o) => o.name)).toContain("Kandidat");
    const jahre = await auswertungsJahre(viewer, HEUTE);
    expect(jahre).toMatchObject({ datenAb: 2024 });
    expect([jahre.jahre[0], jahre.jahre.at(-1)]).toEqual([2026, 2020]);
    await expect(ladeAuswertung(viewer, wahl("ueberschuss", { ort: { art: "wohnung", id: "x" } }))).rejects.toThrow(NichtGefundenFehler);
    await expect(ladeAuswertung(viewer, wahl("steuer", { eigentuemerId: "x" }))).rejects.toThrow(NichtGefundenFehler);
  });

  it("PDF je Thema mit Kopf, Hinweis und denselben Summen; AuditLog; nur Web-Sitzung", async () => {
    const b = await bestand();
    await legeDarlehenAn(editor, { wohnungId: b.w1.id, bank: "Bank", betrag: "150.000" });
    const text = (t: string) => t.replace(/\u00a0/g, " ").replace(/\s+/g, " ");
    for (const thema of ["ueberschuss", "ausgaben", "steuer", "darlehen"] as const) {
      const pfad = wahlZuPfad(wahl(thema));
      const pdf = await erzeugeAuswertungPdf(viewer, pfad);
      const inhalt = text(JSON.stringify(await lesePdf(pdf.inhalt)));
      expect(inhalt, thema).toContain("Alle Objekte");
      expect(inhalt, thema).toContain("Auswertung der erfassten Buchungen, keine Steuerberatung.");
      expect(inhalt, thema).toContain("2024–2025");
      expect(await auswertungPdfAngaben(viewer, pfad)).toEqual({ dateiname: pdf.dateiname, mimeTyp: "application/pdf" });
    }
    const u = await lade<UeberschussDaten>(viewer, wahl("ueberschuss"));
    const pdf = await erzeugeAuswertungPdf(viewer, wahlZuPfad(wahl("ueberschuss")));
    expect(text(JSON.stringify(await lesePdf(pdf.inhalt)))).toContain((u.gesamt.einnahmenCent / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 }));
    expect(await db.auditLog.count({ where: { objektArt: "Auswertung", aktion: "exportieren" } })).toBe(5);
    await expect(erzeugeAuswertungPdf(adminKey, wahlZuPfad(wahl("steuer")))).rejects.toThrow(VerbotenFehler);
    await expect(auswertungPdfAngaben(viewer, ["steuer", "2024-2025", "wohnung-x", "alle"])).rejects.toThrow(NichtGefundenFehler);
    await expect(auswertungPdfAngaben(viewer, ["quatsch", "2024-2025", "alle", "alle"])).rejects.toThrow(NichtGefundenFehler);
  });
});
