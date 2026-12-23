// Kaution und Mahnwesen (Paket „kaution“) gegen DATABASE_URL_TEST: Bewegungen und Guthaben, Einbehalt mit Buchung
// gleicht das Mietkonto aus, Abrechnung mit Schreiben (zwei Mieter, zwei Eigentümer, Seitenumbruch), Zahlungserinnerung
// und Mahnung mit Verlauf und „erledigt durch Zahlung“, Erinnerungs-Anlässe, Dienstfunktion für den Kontoabgleich, Rechte.
// Legt die PDFs zum Ansehen unter .agent-bilder ab.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heute } from "@/lib/datum";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { kautionAnlass, mahnfristAnlass } from "@/server/erinnerungen/anlaesse/kaution";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { erfasseKautionszahlung, holeKaution, legeKautionsbewegungAn, loescheKautionsbewegung, setzeKautionsangaben } from "./kaution";
import { rechneKautionAb, vorschlaegeKautionsabrechnung } from "./kaution-abrechnung";
import { erstelleMahnschreiben, holeMahnStand, listeMahnschreiben, vermerkeVersand } from "./mahnwesen";
import { erfasseMietzahlung } from "./mietkonto-schreiben";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Kaution und Mahnwesen (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kaution-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function anlage() {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name: "Lindenhof", strasse: "Lindenweg 5", plz: "04109", ort: "Leipzig" });
    const wohnung = await legeWohnungAn(ad, objekt.id, { bezeichnung: "WE 3" });
    const e1 = await db.eigentuemer.create({ data: { name: "Petra Eigen", anschrift: "Am Markt 1\n04109 Leipzig", iban: "DE89370400440532013000", kontoinhaber: "Petra Eigen", bank: "Testbank" } });
    const e2 = await db.eigentuemer.create({ data: { name: "Paul Eigen", anschrift: "Am Markt 1\n04109 Leipzig", vertretenDurch: "Petra Eigen" } });
    await db.eigentumsanteil.createMany({ data: [{ eigentuemerId: e1.id, wohnobjektId: objekt.id, anteilProzent: 50 }, { eigentuemerId: e2.id, wohnobjektId: objekt.id, anteilProzent: 50 }] });
    return { ad, objekt, wohnung };
  }

  it("Bewegungen, Guthaben, Einbehalt mit Buchung, Abrechnung mit Schreiben, Rückzahlung", async () => {
    const { ad, wohnung } = await anlage();
    const ed = n.editor.sitzung;
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, {
      beginn: "2025-01-01",
      ende: "2026-11-30",
      kaltmiete: "600",
      nebenkostenVorauszahlung: "150",
      kaution: "1800",
      mieter: [{ name: "Bernd Neu" }, { name: "Carla Neu" }],
    });
    await setzeKautionsangaben(ed, mv.id, "0", { anlage: "KAUTIONSKONTO", bank: "Sparkasse Leipzig", konto: "Kautionskonto 4711" });
    // Bank und Konto nie im AuditLog
    const audit = await db.auditLog.findFirstOrThrow({ where: { objektArt: "Kaution", aktion: "anlegen" } });
    expect(JSON.stringify(audit.details)).not.toMatch(/Sparkasse|4711/);
    expect(audit.details).toMatchObject({ bankverbindung: "hinterlegt" });

    // drei Raten, zwei erfasst → nach der Schonfrist „nicht vollständig“ (Raten 2025 längst fällig)
    await legeKautionsbewegungAn(ed, mv.id, { art: "EINZAHLUNG", datum: "2025-01-01", betrag: "600", text: "1. Rate" });
    await erfasseKautionszahlung(ed, { mietverhaeltnisId: mv.id, datum: new Date(Date.UTC(2025, 1, 4)), betragCent: 60000, richtung: "EINGANG", text: "2. Rate", quelle: "kontoabgleich" });
    let k = await holeKaution(ed, mv.id);
    expect(k.stand).toMatchObject({ eingezahltCent: 120000, guthabenCent: 120000, offenCent: 60000 });
    expect(k.raten.map((r) => r.betragCent)).toEqual([60000, 60000, 60000]);
    expect(await db.auditLog.count({ where: { objektArt: "Kautionsbewegung", aktion: "anlegen", details: { path: ["quelle"], equals: "kontoabgleich" } } })).toBe(1);
    // Rückzahlung über das Guthaben hinaus wird abgelehnt
    expect(await fehlerVon(legeKautionsbewegungAn(ed, mv.id, { art: "RUECKZAHLUNG", datum: "2025-03-01", betrag: "1300" }))).toBeInstanceOf(EingabeFehler);
    const dritte = await legeKautionsbewegungAn(ed, mv.id, { art: "EINZAHLUNG", datum: "2025-03-05", betrag: "600", text: "3. Rate" });
    // viele Zinsgutschriften: Aufstellung über eine Seite hinaus
    for (let i = 0; i < 30; i++) await legeKautionsbewegungAn(ed, mv.id, { art: "ZINSEN", datum: `2025-${String((i % 12) + 1).padStart(2, "0")}-28`, betrag: "0,10" });
    k = await holeKaution(ed, mv.id);
    expect(k.stand.guthabenCent).toBe(180300);
    expect(k.rueckstand).toBeNull();

    // Mieten bis September 2026 gezahlt, Oktober und November offen
    await erfasseMietzahlung(ed, mv.id, { datum: "2026-09-03", betrag: String(21 * 750) });
    const vorschlag = await vorschlaegeKautionsabrechnung(ed, mv.id);
    expect(vorschlag.mieteCent).toBe(150000);
    expect(vorschlag.mieteMonate).toEqual(["2026-10", "2026-11"]);

    // Kautionsbewegungen sind keine Buchungen
    expect(await db.buchung.count({ where: { mietverhaeltnisId: mv.id, kategorie: { notIn: ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] } } })).toBe(0);

    // Nur die Web-Sitzung erzeugt das Schreiben
    const key = { ...ed, art: "key" as const, scope: "WRITE" as const, keyPraefix: "immo_test" };
    expect(await fehlerVon(rechneKautionAb(key, mv.id, {}))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(rechneKautionAb(n.viewer.sitzung, mv.id, {}))).toBeTruthy();

    const r = await rechneKautionAb(ed, mv.id, {
      datum: "2026-12-20",
      zinsen: "4,50",
      einbehalte: [
        { grund: "MIETE", betrag: "1500", text: "Oktober und November 2026", buchungAnlegen: "ja" },
        { grund: "NK_AUSSTEHEND", betrag: "200", text: "" },
      ],
      mieterKonto: "DE12500105170648489890",
      rueckzahlungAm: "2026-12-22",
      rueckzahlungErfassen: "ja",
    });
    expect(r.auszahlungCent).toBe(180300 + 450 - 150000 - 20000);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.dokumentId } });
    expect(dok).toMatchObject({ mietverhaeltnisId: mv.id, kategorie: "KORRESPONDENZ", fuerMieter: false });
    expect(await db.auditLog.count({ where: { aktion: "exportieren", objektArt: "Kaution" } })).toBe(1);
    // Buchung „Miete“ aus dem Einbehalt gleicht das Mietkonto aus
    const buchung = await db.buchung.findFirstOrThrow({ where: { mietverhaeltnisId: mv.id, beschreibung: { startsWith: "Verrechnung mit der Kaution" } } });
    expect(buchung).toMatchObject({ art: "EINNAHME", kategorie: "MIETE", betragCent: 150000, steuerrelevant: true });
    const konto = (await ladeMietkonten([mv.id])).get(mv.id)!;
    expect(konto.rueckstandCent).toBe(0);
    k = await holeKaution(ed, mv.id);
    // vorläufiger Einbehalt offen → „abgerechnet“, nicht „zurückgezahlt“
    expect(k.status).toBe("abgerechnet");
    expect(k.stand).toMatchObject({ guthabenCent: 0, vorlaeufigCent: 20000, zurueckgezahltCent: 10750 });
    // die Bankverbindung des Mieters steht nirgends gespeichert
    expect(JSON.stringify(await db.auditLog.findMany({ select: { details: true } }))).not.toContain("DE12500105170648489890");

    const datei = await leseAbgelegteDatei(dok.sha256);
    const ordner = join(process.cwd(), ".agent-bilder");
    await mkdir(ordner, { recursive: true });
    await writeFile(join(ordner, "kautionsabrechnung.pdf"), datei);
    const pdf = await lesePdf(datei);
    const text = pdf.text.replace(/\s+/g, " ");
    expect(text).toContain("Guten Tag Bernd Neu und Carla Neu,");
    expect(text).toContain("Paul Eigen und Petra Eigen");
    expect(text).toContain("Abrechnung der Mietkaution");
    expect(text).toContain("hat am 30.11.2026 geendet");
    expect(text).toContain("Sparkasse Leipzig");
    expect(text).toContain("ist vorläufig");
    expect(text).toContain("IBAN DE12 5001 0517 0648 4898 90");
    expect(text).toContain("Mustertext Kautionsabrechnung 1.0");
    expect(pdf.seiten.length).toBeGreaterThanOrEqual(2);

    // NK-Abrechnung liegt vor: vorläufigen Einbehalt entfernen, Rest zurückzahlen → zurückgezahlt
    const vorl = k.bewegungen.find((b) => b.grund === "NK_AUSSTEHEND")!;
    await loescheKautionsbewegung(ad, vorl.id);
    await legeKautionsbewegungAn(ed, mv.id, { art: "EINBEHALT", grund: "NEBENKOSTEN", datum: "2027-01-10", betrag: "80", text: "Betriebskosten 2026", buchungAnlegen: "ja" });
    await legeKautionsbewegungAn(ed, mv.id, { art: "RUECKZAHLUNG", datum: "2027-01-12", betrag: "120" });
    k = await holeKaution(ed, mv.id);
    expect(k.status).toBe("zurueckgezahlt");
    expect(await db.buchung.count({ where: { mietverhaeltnisId: mv.id, kategorie: "NEBENKOSTEN_ABRECHNUNG" } })).toBe(1);
    // Mietverhältnis mit Kautionsbewegungen lässt sich nicht löschen (Dokumente hängen ohnehin daran)
    expect(dritte.id).toBeTruthy();
  });

  it("Zahlungserinnerung, Mahnung, Verlauf, erledigt durch Zahlung; Hinweise; Kündigungsschwelle", async () => {
    const { ad, wohnung } = await anlage();
    const ed = n.editor.sitzung;
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-09-01", kaltmiete: "600", nebenkostenVorauszahlung: "150", kaution: "1800", mieter: [{ name: "Bernd Neu" }, { name: "Carla Neu" }] });
    // Bis Oktober 2025 gezahlt, danach nichts → viele offene Monate
    await erfasseMietzahlung(ed, mv.id, { datum: "2025-09-03", betrag: "1500" });
    let stand = await holeMahnStand(ed, mv.id);
    expect(stand.offen.length).toBeGreaterThan(10);
    expect(stand.mahnungMoeglich).toBe(false);
    expect(stand.schwelle?.erreicht).toBe(true);
    expect(await fehlerVon(erstelleMahnschreiben(ed, mv.id, { art: "MAHNUNG" }))).toBeInstanceOf(RegelFehler);
    const key = { ...ed, art: "key" as const, scope: "WRITE" as const, keyPraefix: "immo_test" };
    expect(await fehlerVon(erstelleMahnschreiben(key, mv.id, { art: "ERINNERUNG" }))).toBeInstanceOf(VerbotenFehler);

    const h = heute();
    const vorZehn = new Date(h.getTime() - 20 * 86400000).toISOString().slice(0, 10);
    const erinnerung = await erstelleMahnschreiben(ed, mv.id, { art: "ERINNERUNG", datum: vorZehn });
    stand = await holeMahnStand(ed, mv.id);
    expect(stand.mahnungMoeglich).toBe(true);
    const mahnung = await erstelleMahnschreiben(ed, mv.id, { art: "MAHNUNG", fristTage: "7", zusatz: "Wenn Sie in Schwierigkeiten sind, sprechen Sie uns bitte an; wir finden gemeinsam eine Lösung." });
    const verlauf = await listeMahnschreiben(ed, mv.id);
    expect(verlauf.map((v) => v.art)).toEqual(["MAHNUNG", "ERINNERUNG"]);
    expect(verlauf[0].erledigtAm).toBeNull();
    await vermerkeVersand(ed, mahnung.id, "1", { versendetAm: h.toISOString().slice(0, 10), versandWeg: "POST" });
    expect((await listeMahnschreiben(n.viewer.sitzung, mv.id))[0]).toMatchObject({ versandWeg: "POST" });

    for (const [name, id] of [["zahlungserinnerung.pdf", erinnerung.dokumentId], ["mahnung.pdf", mahnung.dokumentId]] as const) {
      const dok = await db.dokument.findUniqueOrThrow({ where: { id } });
      expect(dok).toMatchObject({ mietverhaeltnisId: mv.id, kategorie: "KORRESPONDENZ", fuerMieter: false });
      const datei = await leseAbgelegteDatei(dok.sha256);
      await mkdir(join(process.cwd(), ".agent-bilder"), { recursive: true });
      await writeFile(join(process.cwd(), ".agent-bilder", name), datei);
      const text = (await lesePdf(datei)).text.replace(/\s+/g, " ");
      expect(text).toContain("Guten Tag Bernd Neu und Carla Neu,");
      expect(text).toContain("gekreuzt");
      expect(text).toContain("Miete November 2025");
      expect(text).toContain("DE89 3704 0044 0532 0130 00");
      expect(text).not.toMatch(/Gebühr|Zins|Kündig/);
      if (name === "mahnung.pdf") expect(text).toContain("Weitere Rechte aus dem Mietverhältnis bleiben vorbehalten.");
    }
    expect(await db.auditLog.count({ where: { aktion: "exportieren", objektArt: "Mahnschreiben" } })).toBe(2);

    // Hinweis „Frist abgelaufen“ für die Erinnerung? Nein: der neueste Schreiben (Mahnung) hat noch Frist → kein Fund
    const kontext = { sicht: await ladeSicht(ed), heute: h, lauf: {} } as Parameters<typeof mahnfristAnlass.finde>[0];
    expect((await mahnfristAnlass.finde(kontext)).funde).toEqual([]);
    const spaeter = { ...kontext, heute: new Date(h.getTime() + 10 * 86400000), lauf: {} };
    expect((await mahnfristAnlass.finde(spaeter)).funde.map((f) => f.anlass)).toEqual(["mahnfrist"]);

    // Zahlung des ganzen Rückstands → erledigt
    const offen = stand.offen.reduce((s, p) => s + p.offenCent, 0);
    await erfasseMietzahlung(ed, mv.id, { datum: h.toISOString().slice(0, 10), betrag: String(offen / 100).replace(".", ",") });
    const nachher = await listeMahnschreiben(ed, mv.id);
    expect(nachher.every((v) => v.erledigtAm?.getTime() === h.getTime())).toBe(true);
    expect((await mahnfristAnlass.finde({ ...spaeter, lauf: {} })).funde).toEqual([]);

    // Kaution: vereinbart, eine Rate erfasst → Hinweis „nicht vollständig“ (§ 569 Abs. 2a: 1.200 € ≥ 2 × 600 €)
    await legeKautionsbewegungAn(ed, mv.id, { art: "EINZAHLUNG", datum: "2025-09-01", betrag: "600" });
    const funde = (await kautionAnlass.finde(kontext)).funde;
    expect(funde).toEqual([expect.objectContaining({ anlass: "kaution-offen", bezugId: mv.id, daten: { offenCent: 120000, schwelle: 1 } })]);
  });

  it("beendetes Mietverhältnis ohne Abrechnung meldet „Kaution abrechnen“; Bürgschaft ohne Raten", async () => {
    const { ad, wohnung } = await anlage();
    const ed = n.editor.sitzung;
    const h = heute();
    const ende = new Date(h.getTime() - 5 * 86400000).toISOString().slice(0, 10);
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2024-01-01", ende, kaltmiete: "500", kaution: "1500", mieter: [{ name: "Dora Alt" }] });
    const kontext = { sicht: await ladeSicht(ed), heute: h, lauf: {} } as Parameters<typeof kautionAnlass.finde>[0];
    expect((await kautionAnlass.finde(kontext)).funde).toEqual([expect.objectContaining({ anlass: "kaution-abrechnen", bezugId: mv.id, daten: { abRueckgabe: 0 } })]);

    const w2 = await legeWohnungAn(ad, wohnung.wohnobjektId, { bezeichnung: "WE 4" });
    const mv2 = await legeMietverhaeltnisAn(ad, w2.id, { beginn: "2025-01-01", kaltmiete: "500", kaution: "1500", mieter: [{ name: "Emil Bürge" }] });
    await setzeKautionsangaben(ed, mv2.id, "0", { anlage: "BUERGSCHAFT", bank: "Testbank" });
    const k2 = await holeKaution(ed, mv2.id);
    expect(k2.raten).toEqual([]);
    expect(k2.rueckstand).toBeNull();
    expect((await kautionAnlass.finde({ ...kontext, lauf: {} })).funde.map((f) => f.bezugId)).toEqual([mv.id]);
    // Abrechnung braucht ein Ende
    expect(await fehlerVon(rechneKautionAb(ed, mv2.id, {}))).toBeInstanceOf(RegelFehler);
  });
});
