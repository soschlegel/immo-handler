// Datenbank-Tests des Pakets „steuer“ (Gliederung, Rücklage, Abschreibung, Verteilung): Report aus echten Daten,
// Wirtschaftsplan mit Version, „Rest in diesem Jahr ansetzen“, Übernahme der Abschreibung aus dem Kaufrechner,
// CHECK-Bedingungen der Migration.

import { describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { abschreibungVorgabe, legeAbschreibungAn } from "./abschreibungen";
import { aendereAbrechnung, legeAbrechnungAn } from "./abrechnungen";
import { legeBuchungAn, setzeVerteilungsRest } from "./buchungen";
import { listeDokumente } from "./dokument-listen";
import { legeKandidatAn } from "./kaufkandidaten";
import { abschreibungsVorschlaege, uebernimmInBestand } from "./kaufkandidaten-uebernahme";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { setzeRuecklagenplan } from "./ruecklagenplan";
import { ladeSteuerReport } from "./steuer-report";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import type { SteuerReport } from "@/lib/steuer-report";

const anschrift = { strasse: "Lindenweg 1", plz: "12345", ort: "Musterstadt" };

async function etw(name: string, baujahr = "1990") {
  const objekt = await legeWohnobjektAn(editor, { name, ...anschrift, baujahr });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "60" });
  await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2024-01-01", kaltmiete: "700", mieter: mieterEingabe });
  return { objekt, wohnung };
}

const zeile = (r: SteuerReport, wohnungId: string) => r.wohnungen.find((w) => w.id === wohnungId)!;

describe.skipIf(!hatTestDatenbank)("Paket „steuer“: Anlage-V-Gliederung (Datenbank)", () => {
  mitLeererDatenbank();

  it("Report: Hausgeld ohne Rücklage, Entnahme, AfA; ohne Abrechnung Hinweis, mit Wirtschaftsplan vorläufig", async () => {
    const a = await etw("Lindenhof");
    const b = await etw("Birkenhof");
    for (const w of [a.wohnung, b.wohnung]) {
      await legeBuchungAn(editor, { wohnungId: w.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "3.720", datum: "2025-06-01" });
      await legeBuchungAn(editor, { wohnungId: w.id, art: "EINNAHME", kategorie: "MIETE", betrag: "8.400", datum: "2025-06-01" });
    }
    await legeAbschreibungAn(editor, { wohnungId: a.wohnung.id, bezeichnung: "Kauf", bemessung: "150.000", satz: "2", beginn: "2024-04-01" });
    await legeAbrechnungAn(editor, a.wohnung.id, { art: "HAUSGELD", jahr: 2025, ruecklageZufuehrung: "780", ruecklageEntnahme: "1.150" });

    let r = (await ladeSteuerReport(admin, 2025)) as SteuerReport;
    const wa = zeile(r, a.wohnung.id);
    expect(wa.zusatz.map((z) => [z.art, z.cent])).toEqual([
      ["afa", 300_000],
      ["ruecklageZufuehrung", -78_000],
      ["ruecklageEntnahme", 115_000],
    ]);
    const g = Object.fromEntries(wa.gliederung.rubriken.map((x) => [x.rubrik, x.cent]));
    expect(g).toMatchObject({ MIETEINNAHMEN: 840_000, LAUFENDE_KOSTEN: 294_000, AFA: 300_000, ERHALTUNG: 115_000 });
    expect(zeile(r, b.wohnung.id).gliederung.rubriken.find((x) => x.rubrik === "LAUFENDE_KOSTEN")?.cent).toBe(372_000);
    expect(r.pruefen.map((p) => [p.art, p.wohnungId])).toEqual([
      ["ruecklageUnbekannt", b.wohnung.id],
      ["afaFehlt", b.wohnung.id],
    ]);

    // Wirtschaftsplan als vorläufiger Wert; leerer Betrag löscht; Version schützt
    const plan = await setzeRuecklagenplan(editor, b.wohnung.id, "", { jahr: "2025", betrag: "700" });
    expect(plan).toMatchObject({ zufuehrungCent: 70_000, version: 1 });
    expect(await setzeRuecklagenplan(editor, b.wohnung.id, "", { jahr: "2025", betrag: "1" }).catch((e) => e)).toBeInstanceOf(KonfliktFehler);
    expect(await setzeRuecklagenplan(adminKey, b.wohnung.id, "", { jahr: "2025", betrag: "1" }).catch((e) => e)).toBeInstanceOf(VerbotenFehler);
    r = (await ladeSteuerReport(admin, 2025)) as SteuerReport;
    expect(zeile(r, b.wohnung.id).zusatz).toEqual([expect.objectContaining({ art: "ruecklageZufuehrung", cent: -70_000, vorlaeufig: true })]);
    expect(r.pruefen.map((p) => p.art)).toEqual(["ruecklageVorlaeufig", "afaFehlt"]);
    expect(await setzeRuecklagenplan(editor, b.wohnung.id, 1, { jahr: "2025", betrag: "" })).toBeNull();
    expect(await db.ruecklagenplan.count()).toBe(0);
    expect(await db.auditLog.count({ where: { objektArt: "Ruecklagenplan" } })).toBe(2);
  });

  it("Verteilung: Teil 1 im Jahr der Zahlung, Teil 2 im Folgejahr mit Beleg-Verweis; Rest ansetzen mit Version", async () => {
    const { wohnung } = await etw("Ahornhof");
    const b = await legeBuchungAn(editor, { wohnungId: wohnung.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "9.000", datum: "2025-05-01", verteilungJahre: "3", beschreibung: "Fenster" });
    expect(((await ladeSteuerReport(admin, 2025)) as SteuerReport).buchungen.find((x) => x.id === b.id)).toMatchObject({ betragCent: 300_000, betragVollCent: 900_000 });
    let r26 = (await ladeSteuerReport(admin, 2026)) as SteuerReport;
    expect(zeile(r26, wohnung.id).zusatz.find((z) => z.art === "verteilt")).toMatchObject({ cent: 300_000, verweis: { art: "buchung", id: b.id } });
    expect(await setzeVerteilungsRest(editor, b.id, 1, 2025).catch((e) => e)).toBeInstanceOf(EingabeFehler);
    await setzeVerteilungsRest(editor, b.id, 1, 2026, true);
    r26 = (await ladeSteuerReport(admin, 2026)) as SteuerReport;
    expect(zeile(r26, wohnung.id).zusatz.find((z) => z.art === "verteilt")).toMatchObject({ cent: 600_000 });
    expect(((await ladeSteuerReport(admin, 2027)) as SteuerReport).wohnungen.find((w) => w.id === wohnung.id)?.zusatz.some((z) => z.art === "verteilt")).toBeFalsy();
    expect(await setzeVerteilungsRest(editor, b.id, 1, null, true).catch((e) => e)).toBeInstanceOf(KonfliktFehler);
    // CHECK: Verteilung nur bei Instandhaltung, Rest nur im Zeitraum (an Dienst und Schema vorbei)
    await expect(db.buchung.update({ where: { id: b.id }, data: { kategorie: "VERWALTUNG" } })).rejects.toThrow();
    await expect(db.buchung.update({ where: { id: b.id }, data: { restAnsetzenJahr: 2028 } })).rejects.toThrow();
  });

  it("Abrechnung: Rücklage nur bei Hausgeld, fehlt = bleibt; CHECK an der Datenbank", async () => {
    const { wohnung } = await etw("Eschenhof");
    const hg = await legeAbrechnungAn(editor, wohnung.id, { art: "HAUSGELD", jahr: 2025, ruecklageZufuehrung: "500" });
    const geaendert = await aendereAbrechnung(editor, hg.id, 1, { art: "HAUSGELD", jahr: 2025, notiz: "x" });
    expect(geaendert).toMatchObject({ ruecklageZufuehrungCent: 50_000 });
    const leer = await aendereAbrechnung(editor, hg.id, 2, { art: "HAUSGELD", jahr: 2025, ruecklageZufuehrung: "" });
    expect(leer).toMatchObject({ ruecklageZufuehrungCent: null });
    await expect(db.abrechnung.update({ where: { id: hg.id }, data: { ruecklageEntnahmeCent: -1 } })).rejects.toThrow();
  });

  it("Nachzug: Schreiben der Nebenkostenabrechnung erscheint auch in der Liste des Mietverhältnisses (dasselbe Dokument)", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "Ulmenhof", ...anschrift });
    const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2024-01-01", kaltmiete: "700", mieter: mieterEingabe });
    const nk = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: mv.id });
    const datei = { dateiname: "s.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "5".repeat(64) };
    const schreiben = await db.dokument.create({ data: { titel: "Betriebskostenabrechnung 2025", kategorie: "ABRECHNUNG", abrechnungId: nk.id, abrechnungsRolle: "ANSCHREIBEN", ...datei } });
    await db.dokument.create({ data: { titel: "Beleg Müll", kategorie: "RECHNUNG", abrechnungId: nk.id, abrechnungsRolle: "BELEG", ...datei } });
    const mitSchreiben = await listeDokumente(editor, { art: "mietverhaeltnis", id: mv.id }, { mitSchreiben: true });
    expect(mitSchreiben.map((d) => [d.id, d.anAbrechnung])).toEqual([[schreiben.id, { id: nk.id, jahr: 2025 }]]);
    expect(await listeDokumente(editor, { art: "mietverhaeltnis", id: mv.id })).toEqual([]);
    expect(await db.dokument.count({ where: { titel: "Betriebskostenabrechnung 2025" } })).toBe(1);
  });

  it("Übernahme aus dem Kaufrechner: Abschreibung wie vorgeschlagen, abwählbar; Vorgabe aus dem Baujahr", async () => {
    const kandidat = { name: "ETW Gartenstraße", strasse: "Gartenstraße 5", plz: "80331", ort: "München", baujahr: "2024", bundesland: "BY", art: "WOHNUNG", wohnflaecheQm: "60", kaufpreis: "300.000", kaltmiete: "1.000" };
    const k = await legeKandidatAn(editor, kandidat);
    const vorschlag = (await abschreibungsVorschlaege(editor, k.wohnobjekt.id))[k.szenario.id];
    expect(vorschlag).toMatchObject({ satzBp: 300 });
    expect(vorschlag!.bemessungCent).toBeGreaterThan(0);
    await uebernimmInBestand(admin, k.wohnobjekt.id, 1, { szenarioId: k.szenario.id, kaufdatum: "2027-03-01", abschreibung: "ja" });
    const reihen = await db.abschreibung.findMany({ where: { wohnungId: k.wohnung.id } });
    expect(reihen).toEqual([expect.objectContaining({ bemessungCent: vorschlag!.bemessungCent, satzBp: 300, szenarioId: k.szenario.id, bezeichnung: "Kauf 01.03.2027" })]);
    expect(reihen[0].beginn.toISOString().slice(0, 10)).toBe("2027-03-01");
    expect(await abschreibungsVorschlaege(editor, k.wohnobjekt.id)).toEqual({});

    const ohne = await legeKandidatAn(editor, { ...kandidat, name: "ETW ohne" });
    await uebernimmInBestand(admin, ohne.wohnobjekt.id, 1, { szenarioId: ohne.szenario.id, kaufdatum: "2027-03-01" });
    expect(await db.abschreibung.count({ where: { wohnungId: ohne.wohnung.id } })).toBe(0);
    expect(await abschreibungVorgabe(editor, { art: "wohnung", id: ohne.wohnung.id })).toMatchObject({ satzBp: 300 });
  });
});
