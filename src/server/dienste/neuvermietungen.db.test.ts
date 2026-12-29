// Datenbank-Tests des Pakets „neuvermietung“: eine offene je Einheit, Angebot als einzige Quelle für Links, Exposé und Übernahme, Abschließen und
// Abbrechen, Rechte, Mietangebot und Vertragsentwurf, Ermittlung aus der Nebenkostenabrechnung. Alle Namen und Zahlen erfunden.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { legeAbrechnungAn } from "./abrechnungen";
import { holeExpose, speichereExpose } from "./expose";
import { holeInteressent, legeInteressentAn, sageUebrigenAb, setzeInteressentStand } from "./interessenten";
import { erzeugeInteressentLink, erzeugeOffenenLink, holeOffenenLink, linkVorgaben } from "./interessenten-links";
import { listeEinladungslinks } from "./interessenten-linkliste";
import { loescheInteressent } from "./interessenten-loeschen";
import { erzeugeMietangebot, erzeugeVertragsentwurf, interessentSchreibenAngaben, ladeInteressentSchreiben, MELDUNG_KEINE_MIETE, MELDUNG_ZU_FRUEH } from "./interessenten-schreiben";
import { interessentenBestand, LINK_EINGABE, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { oeffneLink, speichereAngaben } from "./interessentenportal";
import { mitFrischenBegrenzungen, tokenAus } from "./mieter-test-hilfe";
import { holeMailStand } from "./mail-listen";
import { beendeMietverhaeltnis, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { holeMietvertragsentwurf, legeMietvertragsentwurfAn } from "./mietvertraege";
import { holeNebenkostenErmittlung } from "./neuvermietung-ermittlung";
import { aendereAngebot, beginneNeuvermietung, beginnVorgaben, brichNeuvermietungAb, holeNeuvermietung, listeNeuvermietungen, neuvermietungAmMietverhaeltnis, sageOffenenAb, schliesseNeuvermietungAb } from "./neuvermietungen";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";

const IP = "203.0.113.9";
const ANGEBOT = { kaltmiete: "600", kalteNebenkosten: "120", heizkosten: "80", kaution: "1.800", freiAb: "2099-02-01" };
const normal = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Neuvermietung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-neuvermietung-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  const v = async (id: string) => (await db.neuvermietung.findUniqueOrThrow({ where: { id } })).version;
  async function bestand() {
    const ed = n.editor.sitzung;
    return { ed, ...(await interessentenBestand(n.admin.sitzung)) };
  }

  it("höchstens eine offene je Einheit, auch in der Datenbank; danach beginnt die nächste mit dem letzten Angebot", async () => {
    const { ed, w1 } = await bestand();
    const { id } = await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    await expect(beginneNeuvermietung(ed, w1.id, {})).rejects.toBeInstanceOf(RegelFehler);
    await expect(db.neuvermietung.create({ data: { wohnungId: w1.id, begonnenAm: new Date("2027-01-01") } })).rejects.toThrow();
    await expect(db.neuvermietung.update({ where: { id }, data: { abgeschlossenAm: new Date("2027-01-01") } })).rejects.toThrow();
    await brichNeuvermietungAb(ed, id, await v(id));
    await expect(aendereAngebot(ed, id, await v(id), { kaltmiete: "1" })).rejects.toBeInstanceOf(RegelFehler);
    expect(await beginnVorgaben(ed, w1.id)).toMatchObject({ kaltmieteCent: 60_000, kalteNebenkostenCent: 12_000, heizkostenCent: 8_000, aufteilungPruefen: false });
    // gleichzeitig zwei Interessenten ohne offene Neuvermietung: eine Neuvermietung
    const person = { personen: [{ vorname: "Mara", name: "Muster" }] };
    await Promise.all([legeInteressentAn(ed, w1.id, person), legeInteressentAn(ed, w1.id, person)]);
    const offen = await listeNeuvermietungen(ed);
    expect(offen.eintraege).toHaveLength(1);
    expect(offen.eintraege[0]).toMatchObject({ anfragen: 2, staende: [{ stand: "ANFRAGE", anzahl: 2 }] });
    expect((await listeNeuvermietungen(ed, { zustand: "alle" })).gesamt).toBe(2);
  });

  it("Rechte: Leser nur lesen, Keys nur das Angebot, veraltete Version ist ein Konflikt", async () => {
    const { ed, w1 } = await bestand();
    const { id } = await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    const key = { art: "key" as const, nutzer: ed.nutzer, scope: "WRITE" as const, keyPraefix: "immo_x" };
    expect((await holeNeuvermietung(n.viewer.sitzung, id)).kaltmieteCent).toBe(60_000);
    await expect(aendereAngebot(n.viewer.sitzung, id, 1, { kaltmiete: "1" })).rejects.toBeInstanceOf(VerbotenFehler);
    for (const f of [() => beginneNeuvermietung(key, w1.id, {}), () => brichNeuvermietungAb(key, id, 1), () => schliesseNeuvermietungAb(key, id, 1, {}), () => sageOffenenAb(key, id)]) await expect(f()).rejects.toBeInstanceOf(VerbotenFehler);
    await aendereAngebot(key, id, 1, { heizkosten: "90" });
    expect(await holeNeuvermietung(ed, id)).toMatchObject({ version: 2, heizkostenCent: 9_000, kaltmieteCent: 60_000 });
    await expect(aendereAngebot(ed, id, 1, { heizkosten: "1" })).rejects.toBeInstanceOf(KonfliktFehler);
  });

  it("Links: aus dem Angebot vorbelegt, eigene Werte gelten nur für den Link; eine fehlende Miete merkt sich das Angebot", async () => {
    const { ed, w1, w2 } = await bestand();
    const { id: nv } = await beginneNeuvermietung(ed, w1.id, { ...ANGEBOT, tiere: "JA" });
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const vorgabe = { kaltmieteCent: 60_000, nebenkostenCent: 20_000, schwelleCent: 240_000, tiereErlaubt: true, neuvermietungId: nv };
    expect(await linkVorgaben(ed, w1.id)).toMatchObject(vorgabe);
    await erzeugeInteressentLink(ed, id, "ANMIETUNG", { ...LINK_EINGABE, kaltmiete: "555", nebenkosten: "200" });
    expect(await linkVorgaben(ed, w1.id)).toMatchObject(vorgabe);
    const token = tokenAus((await erzeugeInteressentLink(ed, id, "ANMIETUNG", { ...LINK_EINGABE, kaltmiete: "600", nebenkosten: "200" })).pfad);
    expect(normal((await oeffneLink(token, IP))!.einheit.join(" "))).toContain("Kaltmiete 600,00 €, Nebenkosten 200,00 € (davon Heizkosten 80,00 €)");
    // andere Einheit, noch keine Neuvermietung: beginnt mit dem Link, die eingetippte Miete steht danach im Angebot
    await erzeugeOffenenLink(ed, w2.id, { kaltmiete: "480", nebenkosten: "150" });
    expect(await linkVorgaben(ed, w2.id)).toMatchObject({ kaltmieteCent: 48_000, nebenkostenCent: 15_000, aufteilungPruefen: true });
    expect((await listeEinladungslinks(ed, { neuvermietungId: nv })).eintraege.every((l) => l.neuvermietungId === nv)).toBe(true);
  });

  it("offener Link: Anfragen gehören zur Neuvermietung und zählen auch nach dem Löschen", async () => {
    const { ed, w1 } = await bestand();
    const token = tokenAus((await erzeugeOffenenLink(ed, w1.id, {})).pfad);
    await speichereAngaben(token, IP, { vorname: "Oskar", name: "Feld", email: "oskar@example.com" });
    const [nv] = (await listeNeuvermietungen(ed)).eintraege;
    const x = await db.interessent.findFirstOrThrow({ where: { offenerLinkId: { not: null } } });
    expect(x.neuvermietungId).toBe(nv.id);
    await loescheInteressent(ed, x.id);
    expect(await holeNeuvermietung(ed, nv.id)).toMatchObject({ anfragen: 1, staende: [] });
  });

  it("Exposé liest das Angebot: laufend, letzte, sonst Vorschlag aus alten Angaben; speichern kann es die Werte nicht", async () => {
    const { ed, w1 } = await bestand();
    await db.expose.create({ data: { wohnungId: w1.id, altKaltmieteCent: 55_000, altNebenkostenCent: 17_000, altFreiAb: new Date("2020-01-01") } });
    expect((await holeExpose(ed, w1.id)).angebot).toMatchObject({ quelle: "vorschlag", neuvermietungId: null, kaltmieteCent: 55_000, nebenkostenCent: 17_000, freiAb: null });
    expect(JSON.stringify(await holeExpose(ed, w1.id))).not.toMatch(/"alt[A-Z]/);
    const { id } = await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    await speichereExpose(ed, w1.id, 1, { ueberschrift: "Hell", kaltmiete: "1" });
    expect((await holeExpose(ed, w1.id)).angebot).toMatchObject({ quelle: "offen", neuvermietungId: id, kaltmieteCent: 60_000, nebenkostenCent: 20_000, kautionCent: 180_000, freiAb: new Date("2099-02-01") });
    expect((await db.expose.findUniqueOrThrow({ where: { wohnungId: w1.id } })).altKaltmieteCent).toBe(55_000);
    await brichNeuvermietungAb(ed, id, await v(id));
    expect((await holeExpose(ed, w1.id)).angebot).toMatchObject({ quelle: "letzte", kaltmieteCent: 60_000 });
  });

  it("Übernahme: aus dem Angebot vorbelegt, schließt ab, widerruft den offenen Link; die übrigen lassen sich nur noch absagen", async () => {
    const { ed, w1 } = await bestand();
    const { id: nv } = await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    await erzeugeOffenenLink(ed, w1.id, {});
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const anderer = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    expect((await uebernahmeVorgaben(ed, id)).angebot).toMatchObject({ kaltmieteCent: 60_000, kautionCent: 180_000, freiAb: new Date("2099-02-01") });
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: "2099-02-01", kaltmiete: "600", nebenkostenVorauszahlung: "200", kaution: "1800", mieter: mieterEingabe });
    expect(await holeNeuvermietung(ed, nv)).toMatchObject({ offen: false, abschluss: "VERMIETET", mietverhaeltnisId });
    expect(await holeOffenenLink(ed, w1.id)).toBeNull();
    // ohne Mietangebot entsteht auch kein Dokument
    expect(await db.dokument.count()).toBe(0);
    // Der eigentliche Vertragsentwurf behält die Aufteilung aus dem Angebot
    const entwurf = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(entwurf.angaben.betriebskosten).toMatchObject({ betrag: "120,00", heizung: "GETRENNT", heizBetrag: "80,00" });
    await expect(setzeInteressentStand(ed, anderer, await version(anderer), { stand: "AUSGEWAEHLT" })).rejects.toBeInstanceOf(RegelFehler);
    await expect(erzeugeInteressentLink(ed, anderer, "ANMIETUNG", LINK_EINGABE)).rejects.toBeInstanceOf(RegelFehler);
    // Neue Runde: Die gesammelte Absage der alten trifft sie nicht
    const neu = await neuerInteressent(ed, w1.id);
    expect(await sageUebrigenAb(ed, id)).toEqual({ abgesagt: 1 });
    expect((await holeInteressent(ed, neu)).stand).toBe("ANFRAGE");
    expect((await holeInteressent(ed, anderer)).stand).toBe("ABGESAGT");
    expect(JSON.stringify(await db.auditLog.findMany({ where: { objektArt: { in: ["Neuvermietung", "Interessent"] } } }))).not.toMatch(/Mara|Muster/);
  });

  it.each(["UEBERNEHMEN", "NICHT"] as const)("Übernahme mit zwei Mietangeboten und Entwurf (%s): nur das letzte Mietangebot kann Dokument werden, der Rest samt Dateien weg", async (mietangebot) => {
    const { ed, w1 } = await bestand();
    await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const alt = await erzeugeMietangebot(ed, id, { gueltigBis: "2099-01-01" });
    await db.interessentSchreiben.update({ where: { id: alt.id }, data: { erstelltAm: new Date("2026-12-01T10:00:00Z") } });
    const vorAngebot = await uebernahmeVorgaben(ed, id);
    const neu = await erzeugeMietangebot(ed, id, { gueltigBis: "2099-01-18" });
    // 23:30 UTC ist in Berlin schon der nächste Tag
    await db.interessentSchreiben.update({ where: { id: neu.id }, data: { erstelltAm: new Date("2026-12-10T23:30:00Z") } });
    await erzeugeVertragsentwurf(ed, id);
    const dateien = await db.interessentSchreiben.findMany();
    const letzte = dateien.find((s) => s.id === neu.id)!;
    const eingabe = { beginn: "2099-02-01", kaltmiete: "600", mieter: mieterEingabe, mietangebot };
    // Kam seit dem Öffnen der Maske ein Mietangebot dazu, wird nichts übernommen
    await expect(uebernimmAlsMieter(ed, id, await version(id), { ...eingabe, gezeigt: vorAngebot.gezeigt })).rejects.toBeInstanceOf(KonfliktFehler);
    const v = await uebernahmeVorgaben(ed, id);
    expect(v.mietangebot).toEqual({ erzeugtAm: new Date("2026-12-10T23:30:00Z"), gueltigBis: new Date("2099-01-18") });
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { ...eingabe, gezeigt: v.gezeigt });
    const doks = await db.dokument.findMany({ where: { mietverhaeltnisId } });
    if (mietangebot === "UEBERNEHMEN") {
      expect(doks).toHaveLength(1);
      expect(doks[0]).toMatchObject({ titel: "Mietangebot vom 11.12.2026", kategorie: "KORRESPONDENZ", datum: new Date("2026-12-11"), fuerMieter: false, geschuetzt: false, loeschenAb: null, sha256: letzte.sha256 });
      // kein Schreiben, das die App per E-Mail anbietet
      expect((await holeMailStand(ed, [doks[0].id])).mailbar.size).toBe(0);
    } else expect(doks).toEqual([]);
    expect(await db.interessentSchreiben.count()).toBe(0);
    for (const d of dateien) expect(await dateiVorhanden(d.sha256)).toBe(mietangebot === "UEBERNEHMEN" && d.id === neu.id);
  });

  it("Abbrechen sagt ab, merkt zum Löschen vor und widerruft alle Links; von Hand abschließen nur mit einem Mietverhältnis der Einheit", async () => {
    const { ed, w1, w2 } = await bestand();
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await erzeugeInteressentLink(ed, id, "ANMIETUNG", LINK_EINGABE);
    await erzeugeOffenenLink(ed, w1.id, {});
    const nv = (await holeInteressent(ed, id)).neuvermietungId!;
    await expect(sageOffenenAb(ed, nv)).rejects.toBeInstanceOf(RegelFehler);
    expect(await brichNeuvermietungAb(ed, nv, await v(nv))).toEqual({ abgesagt: 1 });
    expect(await holeInteressent(ed, id)).toMatchObject({ stand: "ABGESAGT", loeschenAb: expect.any(Date) });
    expect(await db.interessentLink.count({ where: { widerrufenAm: null } })).toBe(0);
    const fremd = await legeMietverhaeltnisAn(ed, w2.id, { beginn: "2026-01-01", kaltmiete: "500", mieter: mieterEingabe });
    const eigen = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2026-01-01", kaltmiete: "500", mieter: mieterEingabe });
    const { id: zwei } = await beginneNeuvermietung(ed, w1.id, {});
    await expect(schliesseNeuvermietungAb(ed, zwei, 1, { mietverhaeltnisId: fremd.id })).rejects.toBeInstanceOf(EingabeFehler);
    await schliesseNeuvermietungAb(ed, zwei, 1, { mietverhaeltnisId: eigen.id });
    expect(await holeNeuvermietung(ed, zwei)).toMatchObject({ abschluss: "VERMIETET", mietverhaeltnisId: eigen.id });
  });

  it("Interessent gleich mit Stand und Termin; Hinweis am endenden Mietverhältnis legt nichts an", async () => {
    const { ed, w1, w2 } = await bestand();
    const personen = [{ vorname: "Mara", name: "Muster" }];
    await expect(legeInteressentAn(ed, w1.id, { personen, stand: "BESICHTIGUNG_GEPLANT" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(legeInteressentAn(ed, w1.id, { personen, stand: "VERTRAG" })).rejects.toBeInstanceOf(EingabeFehler);
    const { id } = await legeInteressentAn(ed, w1.id, { personen, stand: "BESICHTIGUNG_GEPLANT", besichtigungAm: "2099-01-10", besichtigungUm: "17:30" });
    expect(await holeInteressent(ed, id)).toMatchObject({ stand: "BESICHTIGUNG_GEPLANT", besichtigungUm: "17:30", aufgaben: [{ status: "OFFEN" }], verlauf: [{ nachStand: "BESICHTIGUNG_GEPLANT" }] });
    expect((await listeNeuvermietungen(ed)).eintraege[0].naechsteBesichtigung).toEqual({ besichtigungAm: new Date("2099-01-10"), besichtigungUm: "17:30" });

    const mv = await legeMietverhaeltnisAn(ed, w2.id, { beginn: "2020-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "150", mieter: mieterEingabe });
    expect(await neuvermietungAmMietverhaeltnis(ed, mv.id)).toBeNull();
    await beendeMietverhaeltnis(ed, mv.id, 1, { ende: "2099-03-31" });
    expect(await neuvermietungAmMietverhaeltnis(ed, mv.id)).toMatchObject({ offenId: null, ende: new Date("2099-03-31") });
    expect(await neuvermietungAmMietverhaeltnis(n.viewer.sitzung, mv.id)).toBeNull();
    expect(await beginnVorgaben(ed, w2.id)).toMatchObject({ kaltmieteCent: 50_000, kalteNebenkostenCent: 15_000, aufteilungPruefen: true, freiAb: new Date("2099-04-01") });
    expect(await db.neuvermietung.count({ where: { wohnungId: w2.id } })).toBe(0);
  });

  it("Mietangebot und Vertragsentwurf: ab „will anmieten“, eine Seite bzw. auf jeder Seite gekennzeichnet, ohne Mietverhältnis und nicht als Dokument", async () => {
    const { ed, w1 } = await bestand();
    const id = await neuerInteressent(ed, w1.id, "BESICHTIGT");
    await expect(erzeugeMietangebot(ed, id, {})).rejects.toThrow(MELDUNG_ZU_FRUEH);
    await setzeInteressentStand(ed, id, await version(id), { stand: "WILL_ANMIETEN" });
    await expect(erzeugeVertragsentwurf(ed, id)).rejects.toThrow(MELDUNG_KEINE_MIETE);
    const nv = (await holeInteressent(ed, id)).neuvermietungId!;
    await aendereAngebot(ed, nv, await v(nv), ANGEBOT);
    await expect(erzeugeMietangebot(ed, id, { gueltigBis: "2020-01-01" })).rejects.toBeInstanceOf(EingabeFehler);
    const a = await erzeugeMietangebot(ed, id, { gueltigBis: "2099-01-18" });
    // Der Entwurf nennt die Personen laut Interessent (Erwachsene und Kinder), nicht die Zahl der Vertragspartner (Paket „belegung“).
    await db.interessent.update({ where: { id }, data: { erwachsene: 2, kinder: 1 } });
    // E-Mail und Telefon der Person stehen im Kopf wie im Mietvertrag (Paket „mieterkontakt“).
    await db.interessentPerson.updateMany({ where: { interessentId: id, reihenfolge: 0 }, data: { email: "mara@example.com", telefon: "0170 7654321" } });
    const b = await erzeugeVertragsentwurf(ed, id);
    const abrufe = () => db.auditLog.count({ where: { aktion: "schreiben-ansehen", objektId: id } });
    expect((await interessentSchreibenAngaben(ed, id, a.id)).mimeTyp).toBe("application/pdf");
    expect(await abrufe()).toBe(0);
    const angebot = await lesePdf((await ladeInteressentSchreiben(ed, id, a.id)).inhalt);
    expect(await abrufe()).toBe(1);
    expect(angebot.seiten).toHaveLength(1);
    for (const t of ["Mietangebot", "Vera Vermieter", "Mara Muster", "Seeweg 1, 12345 Berlin", "72,5 m²", "720,00 €", "800,00 €", "01.02.2099", "18.01.2099", "unverbindlich"]) expect(normal(angebot.text)).toContain(t);
    expect(angebot.text).not.toMatch(/Baujahr|Energieträger|Haushaltsstrom|undefined|null/);
    const entwurf = await lesePdf((await ladeInteressentSchreiben(ed, id, b.id)).inhalt);
    expect(entwurf.seiten.length).toBeGreaterThan(2);
    for (const s of entwurf.seiten) {
      expect(normal(s)).toContain("Entwurf – nicht unterschrieben");
      expect(s).toContain("ENTWURF");
    }
    expect(normal(entwurf.text)).toContain("bindet niemanden");
    expect(normal(entwurf.text)).toContain("von 3 Personen bewohnt");
    expect(normal(entwurf.seiten[0])).toContain("E-Mail: mara@example.com Telefon: 0170 7654321");
    expect(entwurf.text).not.toContain("Ort, Datum:");
    expect(entwurf.text).not.toContain("[fehlt");
    expect([await db.mietverhaeltnis.count(), await db.dokument.count(), await db.mietvertragsentwurf.count()]).toEqual([0, 0, 0]);
    await expect(ladeInteressentSchreiben(n.viewer.sitzung, id, a.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect((await holeInteressent(n.viewer.sitzung, id)).pruefung).toBeNull();
    // verschwindet samt Dateien mit dem Interessenten
    const hashes = (await db.interessentSchreiben.findMany()).map((s) => s.sha256);
    expect((await leseAbgelegteDatei(hashes[0])).length).toBeGreaterThan(0);
    await loescheInteressent(ed, id);
    expect(await Promise.all(hashes.map(dateiVorhanden))).toEqual([false, false]);
  });

  it("Ermittlung: nur aus versendeten Abrechnungen, die jüngste; sonst die Vorauszahlung als Anhalt", async () => {
    const { ed, w1 } = await bestand();
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2023-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "145", personen: "2", mieter: mieterEingabe });
    const { id } = await beginneNeuvermietung(ed, w1.id, {});
    const lege = (jahr: number, status: string, grundsteuer: string) =>
      legeAbrechnungAn(ed, w1.id, {
        art: "NEBENKOSTEN", jahr: String(jahr), mietverhaeltnisId: mv.id, status, vorauszahlungen: "1740", co2Kosten: "60", co2Anteil: "30",
        posten: [
          { bezeichnung: "Grundsteuer", betrag: grundsteuer, umlagefaehig: "ja", kostenart: "1" },
          { bezeichnung: "Heizung und Warmwasser", betrag: "990", umlagefaehig: "ja", kostenart: "6" },
          { bezeichnung: "Strom Wohnungszähler", betrag: "366", umlagefaehig: "ja", kostenart: "17" },
        ],
      });
    await lege(2025, "ENTWURF", "999");
    expect(await holeNebenkostenErmittlung(ed, id)).toEqual({ abrechnung: null, vorauszahlungCent: 14_500 });
    await lege(2023, "VERSENDET", "111");
    const juengste = await lege(2024, "VERSENDET", "420");
    const e = await holeNebenkostenErmittlung(n.viewer.sitzung, id);
    expect(e.abrechnung).toMatchObject({ id: juengste.id, jahr: 2024, personen: 2, bewohnerGeaendert: false });
    expect(e.eingabe).toMatchObject({ co2AnteilCent: 3_000, zeitraumVon: "2024-01-01", zeitraumBis: "2024-12-31", mietzeitTage: 366 });
    expect(e.eingabe!.posten.map((p) => p.betragCent)).toEqual([42_000, 99_000, 36_600]);
    expect(e.eingabe!.posten.map((p) => p.entfaellt)).toEqual([null, null, null]);
    // Paket „co2angaben“: Kabelgebühr im Jahr 2025 ist gekennzeichnet; als umlagefähig bestätigt (z. B. nur Betriebsstrom) nicht
    await db.abrechnung.updateMany({ where: { jahr: 2025 }, data: { status: "VERSENDET" } });
    const jahr25 = await db.abrechnung.findFirstOrThrow({ where: { jahr: 2025 } });
    const kabel = await db.abrechnungsposten.create({ data: { abrechnungId: jahr25.id, bezeichnung: "Kabelanschluss", betragCent: 12_000, umlagefaehig: true, kostenart: 15, reihenfolge: 9 } });
    const kabelIn = async () => (await holeNebenkostenErmittlung(ed, id)).eingabe!.posten.find((p) => p.id === kabel.id)!.entfaellt;
    expect(await kabelIn()).toBe("seit 01.07.2024 nicht mehr umlagefähig");
    await db.abrechnungsposten.update({ where: { id: kabel.id }, data: { stichtagBestaetigt: ["kabel-2024"] } });
    expect(await kabelIn()).toBeNull();
  });
});
