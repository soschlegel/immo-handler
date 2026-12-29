// Datenbank-Tests: Wohnungsgeberbestätigung, freiwillige Bestätigung des Auszugs und Aufgabe zum Einzug (Paket „interessenten“).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { WGB_AUFGABE, WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";
import { db } from "@/server/db";
import { listeAufgaben } from "./aufgaben";
import type { AufgabenAnlass } from "./aufgaben-filter";
import { ladeVorgaenge } from "@/server/dokumente/eintrag";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { interessentenBestand } from "./interessenten-test-hilfe";
import { holeMieterBank, setzeMieterBank } from "./mieter-bank";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { hatTestDatenbank } from "./test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { erzeugeAuszugsbestaetigung, erzeugeWohnungsgeberbestaetigung, holeWohnungsgeber, setzeWohnungsgeberStand } from "./wohnungsgeber";
import { legeWohnungAn } from "./wohnungen";

const MV = { kaltmiete: "650", mieter: [{ name: "Mara Muster" }, { name: "Kim Muster" }] };

describe.skipIf(!hatTestDatenbank)("Wohnungsgeberbestätigung (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-wgb-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  const beginn = plusTage(heute(), -3);
  const text = async (dokumentId: string) => {
    const d = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    return { d, text: (await lesePdf(await leseAbgelegteDatei(d.sha256))).text };
  };

  it("erzeugt die Bescheinigung mit weiteren Personen nur im PDF, hält sie fest und legt sie nicht für Mieter frei ab", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { ...MV, beginn: datumZuEingabe(beginn), wgbAufgabe: "ja" });
    expect(await holeWohnungsgeber(n.viewer.sitzung, mv.id)).toMatchObject({ stand: { art: "offen" }, dokumentId: null, vollstaendig: true, quelle: "betreiber", personen: ["Mara Muster", "Kim Muster"] });
    const { dokumentId } = await erzeugeWohnungsgeberbestaetigung(ed, mv.id, { einzug: datumZuEingabe(beginn), weiterePersonen: "Lou Muster\nAri Muster", eigentuemer: "Otto Eigentümer", festhalten: "ja" });
    const { d, text: t } = await text(dokumentId);
    expect(d).toMatchObject({ mietverhaeltnisId: mv.id, fuerMieter: false, kategorie: "KORRESPONDENZ" });
    for (const w of ["Vera Vermieter", "Musterweg 1, 04109 Leipzig", "Seeweg 1", "12345 Berlin", "Mara Muster", "Kim Muster", "Lou Muster", "Ari Muster", "Otto Eigentümer"]) expect(t).toContain(w);
    expect(await db.mieter.count()).toBe(2);
    expect(await db.auditLog.findFirst({ where: { aktion: "exportieren", objektId: mv.id } })).toMatchObject({ details: { dokumentId } });
    expect(await holeWohnungsgeber(ed, mv.id)).toMatchObject({ stand: { art: "ausgestellt" }, weg: "PAPIER", dokumentId });
    const v = (await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } })).version;
    await expect(setzeWohnungsgeberStand(ed, mv.id, v, { ausgestelltAm: datumZuEingabe(heute()) })).rejects.toBeInstanceOf(EingabeFehler);
    await setzeWohnungsgeberStand(ed, mv.id, v, { ausgestelltAm: datumZuEingabe(heute()), weg: "ELEKTRONISCH", zuordnungsmerkmal: "AB-12 34" });
    expect(await holeWohnungsgeber(ed, mv.id)).toMatchObject({ weg: "ELEKTRONISCH", zuordnungsmerkmal: "AB-12 34" });
    // Aufgabe: eine, zwei Wochen nach Beginn
    expect(await db.aufgabe.findMany()).toMatchObject([{ mietverhaeltnisId: mv.id, faelligAm: plusTage(beginn, 14), einzugSchritt: "WOHNUNGSGEBERBESTAETIGUNG" }]);
  });

  it("Übersicht: Die Aufgabe steht nicht neben der Frist, bleibt aber in der Aufgabenliste (Paket „kleinkram“)", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { ...MV, beginn: datumZuEingabe(beginn), wgbAufgabe: "ja" });
    const faellig = plusTage(heute(), 60);
    const lege = (titel: string, auszugSchritt: string | null, faelligAm: Date | null) => db.aufgabe.create({ data: { titel, wohnungId: w1.id, mietverhaeltnisId: mv.id, auszugSchritt, faelligAm } });
    await lege("Eigene Aufgabe", null, null);
    await lege("Kaution abrechnen", "KAUTION", null);
    await lege("Nebenkosten dieses Jahr", "NEBENKOSTEN", faellig);
    await lege("Nebenkosten anderes Jahr", "NEBENKOSTEN", plusTage(faellig, 365));
    const f = { mietverhaeltnisId: mv.id, status: "offen" } as const;
    const titel = async (ohneAnlaesse?: AufgabenAnlass[]) => (await listeAufgaben(ed, { ...f, ohneAnlaesse })).eintraege.map((a) => a.titel).sort();
    expect(await titel()).toEqual(["Eigene Aufgabe", "Kaution abrechnen", "Nebenkosten anderes Jahr", "Nebenkosten dieses Jahr", WGB_AUFGABE.titel]);
    expect(await titel([{ einzugSchritt: WGB_SCHRITT }])).toEqual(["Eigene Aufgabe", "Kaution abrechnen", "Nebenkosten anderes Jahr", "Nebenkosten dieses Jahr"]);
    expect(await titel([{ einzugSchritt: WGB_SCHRITT }, { auszugSchritt: "KAUTION" }, { auszugSchritt: "NEBENKOSTEN", faelligAm: faellig }])).toEqual(["Eigene Aufgabe", "Nebenkosten anderes Jahr"]);
  });

  it("ohne Vermieterangaben, bei Stellplätzen und mit API-Key keine Bescheinigung; ohne Haken keine Aufgabe", async () => {
    const ed = n.editor.sitzung;
    const { w1, objekt } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { ...MV, beginn: datumZuEingabe(beginn) });
    const platz = await legeWohnungAn(ed, objekt.id, { bezeichnung: "P 1", art: "STELLPLATZ" });
    const mvP = await legeMietverhaeltnisAn(ed, platz.id, { ...MV, beginn: datumZuEingabe(beginn), wgbAufgabe: "ja" });
    expect(await db.aufgabe.count()).toBe(0);
    const eingabe = { einzug: datumZuEingabe(beginn) };
    await expect(erzeugeWohnungsgeberbestaetigung(ed, mvP.id, eingabe)).rejects.toBeInstanceOf(RegelFehler);
    const key = { art: "key" as const, nutzer: ed.nutzer, scope: "WRITE" as const, keyPraefix: "immo_x" };
    await expect(erzeugeWohnungsgeberbestaetigung(key, mv.id, eingabe)).rejects.toBeInstanceOf(VerbotenFehler);
    await db.vermieterangaben.deleteMany();
    await expect(erzeugeWohnungsgeberbestaetigung(ed, mv.id, eingabe)).rejects.toBeInstanceOf(RegelFehler);
    await legeVermieterangabenAn(n.admin.sitzung, { name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig" });
    expect(await db.dokument.count()).toBe(0);
  });

  it("Bestätigung des Auszugs: nur nach dem Auszug, ausdrücklich freiwillig", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const ende = plusTage(heute(), -1);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { ...MV, beginn: "2020-01-01", ende: datumZuEingabe(ende), kontoAb: datumZuEingabe(heute()) });
    await expect(erzeugeAuszugsbestaetigung(ed, mv.id, { auszug: datumZuEingabe(plusTage(heute(), 1)) })).rejects.toBeInstanceOf(EingabeFehler);
    const { dokumentId } = await erzeugeAuszugsbestaetigung(ed, mv.id, { auszug: datumZuEingabe(ende) });
    const { d, text: t } = await text(dokumentId);
    expect(d.titel).toMatch(/^Bestätigung des Auszugs/);
    // Fassungen nur innerhalb derselben Bescheinigung
    const wgb = [await erzeugeWohnungsgeberbestaetigung(ed, mv.id, { einzug: "2020-01-01" }), await erzeugeWohnungsgeberbestaetigung(ed, mv.id, { einzug: "2020-01-02" })].map((x) => x.dokumentId);
    const vorgang = await ladeVorgaenge(db, [dokumentId, ...wgb]);
    expect(vorgang.get(wgb[0])).toBe(vorgang.get(wgb[1]));
    expect(vorgang.get(dokumentId)).toBeTruthy();
    expect(vorgang.get(dokumentId)).not.toBe(vorgang.get(wgb[0]));
    expect(t.replace(/\s+/g, " ")).toMatch(/ausgezogen sind.*freiwillig.*keine Wohnungsgeberbestätigung nach § 19/);
  });

  it("Bankverbindung des Mieters: geprüft, entfernbar, nie im AuditLog, nicht für Leser", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { ...MV, beginn: datumZuEingabe(beginn) });
    await expect(setzeMieterBank(ed, mv.id, { iban: "DE00 1" })).rejects.toBeInstanceOf(EingabeFehler);
    await setzeMieterBank(ed, mv.id, { iban: "DE89 3704 0044 0532 0130 00", kontoinhaber: "Mara Muster" });
    expect(await holeMieterBank(ed, mv.id)).toEqual({ iban: "DE89370400440532013000", kontoinhaber: "Mara Muster" });
    await expect(holeMieterBank(n.viewer.sitzung, mv.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain("DE89");
    await setzeMieterBank(ed, mv.id, {});
    expect(await holeMieterBank(ed, mv.id)).toBeNull();
  });
});
