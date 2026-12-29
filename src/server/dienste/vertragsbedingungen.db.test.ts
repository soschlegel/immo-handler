// Datenbank-Tests des Pakets „bedingungen“: Vertragsbedingungen als eine Quelle für Vertragsentwurf und Mietvertrag, Vorgabe der Umlageschlüssel am
// Wohnobjekt, Haushaltsstrom, Vorschlag sonstiger Betriebskosten, Hinweis bei abweichendem Schlüssel. Alle Namen und Zahlen erfunden.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { abweichungen } from "@/lib/mietvertrag/bedingungen";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { legeAbrechnungAn } from "./abrechnungen";
import { setzeBankverbindungAmOrt } from "./bankverbindung";
import { legeHauskostenAn } from "./hauskosten";
import { erzeugeVertragsentwurf, ladeInteressentSchreiben } from "./interessenten-schreiben";
import { setzeInteressentStand } from "./interessenten";
import { interessentenBestand, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { mitFrischenBegrenzungen } from "./mieter-test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { aendereMietvertragsentwurf, erzeugeMietvertrag, holeMietvertragsentwurf, legeMietvertragsentwurfAn, MELDUNG_HAUSHALTSSTROM } from "./mietvertraege";
import { holeNebenkostenStand } from "./nebenkosten-stand";
import { aendereAngebot, beginneNeuvermietung, brichNeuvermietungAb } from "./neuvermietungen";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { holeUmlagevorgabe, setzeUmlagevorgabe } from "./umlagevorgabe";
import { holeVertragsbedingungen, speichereVertragsbedingungen, vertragsbedingungenStand } from "./vertragsbedingungen";
import { haengeVertragsdokumentAn } from "./vertragsdokumente";

const ANGEBOT = { kaltmiete: "600", kalteNebenkosten: "120", heizkosten: "80", kaution: "1.800", freiAb: "2099-02-01" };
const normal = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Vertragsbedingungen (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-bedingungen-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  const nvVersion = async (id: string) => (await db.neuvermietung.findUniqueOrThrow({ where: { id } })).version;
  async function bestand(angebot: Record<string, string> = ANGEBOT) {
    const ed = n.editor.sitzung;
    const b = await interessentenBestand(n.admin.sitzung);
    await setzeBankverbindungAmOrt(n.admin.sitzung, { wohnobjektId: b.objekt.id }, "0", { iban: "DE89370400440532013000", kontoinhaber: "Vera Vermieter" });
    const { id: nv } = await beginneNeuvermietung(ed, b.w1.id, angebot);
    return { ed, nv, ...b };
  }
  async function setze(ed: Akteur, nv: string, aendern: (a: Angaben) => void) {
    const { angaben, version: v } = await holeVertragsbedingungen(ed, nv);
    aendern(angaben);
    return speichereVertragsbedingungen(ed, nv, v, angaben);
  }
  const entwurfText = async (ed: Akteur, interessent: string, eingabe: unknown = {}) =>
    normal((await lesePdf((await ladeInteressentSchreiben(ed, interessent, (await erzeugeVertragsentwurf(ed, interessent, eingabe)).id)).inhalt)).text);
  async function uebernehmen(ed: Akteur, interessent: string, vorauszahlung: string) {
    await setzeInteressentStand(ed, interessent, await version(interessent), { stand: "AUSGEWAEHLT" });
    return uebernimmAlsMieter(ed, interessent, await version(interessent), { beginn: "2099-03-01", kaltmiete: "600", nebenkostenVorauszahlung: vorauszahlung, kaution: "1800", mieter: [{ name: "Mara Muster" }] });
  }
  const gewaehlt = (a: Angaben) => {
    a.zustand.art = "RENOVIERT";
    a.schoenheitsreparaturen = "MIETER";
    a.kleinreparaturen = { aktiv: true, einzel: "90", jahr: "400" };
    a.mietsache.schluessel = [{ art: "Haustür", anzahl: "3" }];
    a.betriebskosten.sonstige = "Dachrinnenreinigung";
    a.betriebskosten.jeKostenart = [{ nr: 8, schluessel: "EINHEITEN" }];
    a.mietzeit.beginn = "2099-02-15";
  };

  it("ohne Bedingungen wie bisher; festgelegt gelten sie für Vertragsentwurf und Mietvertrag; Abweichungen werden erkannt", async () => {
    const { ed, nv, w1 } = await bestand();
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const vorher = await entwurfText(ed, id);
    for (const t of ["[noch offen: Zustand bei Übergabe]", "[noch offen: IBAN]", "Schönheitsreparaturen sind Sache des Vermieters", "beginnt am 01.02.2099"]) expect(vorher).toContain(t);
    const fehlt = async () => (await vertragsbedingungenStand(ed, nv)).luecken.map((l) => l.text).filter((t) => !t.startsWith("Vermieter"));
    // Das hinterlegte Konto fehlt dem Mietvertrag nicht, auch wenn der Entwurf es offen lässt.
    expect(await fehlt()).toEqual(expect.arrayContaining(["Zustand bei Übergabe", "Zahl der Schlüssel"]));
    expect(await fehlt()).not.toContain("IBAN für die Miete");

    await setze(ed, nv, gewaehlt);
    expect(await vertragsbedingungenStand(ed, nv)).toMatchObject({ gespeichert: true });
    expect(await fehlt()).toEqual([]);
    // Gespeichert sind weder Konto noch Beträge des Angebots.
    expect(JSON.stringify((await db.neuvermietung.findUniqueOrThrow({ where: { id: nv } })).vertragsbedingungen)).not.toMatch(/DE89|600,00|120,00|Vera/);
    const entwurf = await entwurfText(ed, id);
    for (const t of ["übernimmt der Mieter die laufenden Schönheitsreparaturen", "90,00 €", "Dachrinnenreinigung", "zu gleichen Teilen je Wohneinheit", "beginnt am 15.02.2099", "DE89 3704", "Vorauszahlung von 80,00 €", "Mara Muster"]) expect(entwurf).toContain(t);
    expect(entwurf).not.toContain("noch offen");

    // Ändert sich das Angebot, folgt der Entwurf.
    await aendereAngebot(ed, nv, await nvVersion(nv), { kaltmiete: "650" });
    expect(await entwurfText(ed, id)).toContain("650,00 €");
    expect((await uebernahmeVorgaben(ed, id)).beginn).toEqual(new Date("2099-02-15"));

    const { mietverhaeltnisId } = await uebernehmen(ed, id, "200");
    const mv = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(mv.angaben).toMatchObject({ zustand: { art: "RENOVIERT" }, schoenheitsreparaturen: "MIETER", kleinreparaturen: { aktiv: true, einzel: "90" }, betriebskosten: { betrag: "120,00", heizBetrag: "80,00", sonstige: "Dachrinnenreinigung" }, mietzeit: { beginn: "2099-03-01" } });
    expect(mv.haushaltsstrom).toBeNull();
    expect(mv.bedingungen?.neuvermietungId).toBe(nv);
    expect(abweichungen(mv.angaben, mv.bedingungen!.angaben)).toEqual([]);
    mv.angaben.zustand.art = "UNRENOVIERT";
    mv.angaben.schoenheitsreparaturen = "GESETZLICH";
    await aendereMietvertragsentwurf(ed, mv.id, mv.version, { angaben: mv.angaben });
    const neu = await holeMietvertragsentwurf(ed, mv.id);
    expect(abweichungen(neu.angaben, neu.bedingungen!.angaben).map((x) => x.pfad)).toEqual(["zustand.art", "schoenheitsreparaturen"]);
  });

  it("Personen bei Einzug: im Dialog des Vertragsentwurfs änderbar, am Interessenten gespeichert, bis in den Mietvertrag (Paket „vertragrest“)", async () => {
    const { ed, w1 } = await bestand();
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const haushalt = () => db.interessent.findUniqueOrThrow({ where: { id }, select: { erwachsene: true, kinder: true, version: true } });
    const start = await haushalt();
    // Ohne die Felder bleibt alles, auch die Version.
    await entwurfText(ed, id);
    expect(await haushalt()).toEqual(start);

    const mit = (erwachsene: string, kinder: string, baseVersion = start.version) => ({ erwachsene, kinder, baseVersion: String(baseVersion) });
    expect(await entwurfText(ed, id, mit("2", "1"))).toContain("von 3 Personen bewohnt");
    expect(await haushalt()).toEqual({ erwachsene: 2, kinder: 1, version: start.version + 1 });
    // Unverändert abgeschickt: nichts gespeichert; veralteter Stand mit anderer Zahl: Konflikt und kein Schreiben.
    expect(await entwurfText(ed, id, mit("2", "1", 0))).toContain("von 3 Personen bewohnt");
    const zahl = await db.interessentSchreiben.count();
    await expect(erzeugeVertragsentwurf(ed, id, mit("4", "1"))).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(erzeugeVertragsentwurf(ed, id, mit("", "1", start.version + 1))).rejects.toMatchObject({ feldFehler: { erwachsene: expect.any(String) } });
    await expect(erzeugeVertragsentwurf(ed, id, mit("15", "6", start.version + 1))).rejects.toMatchObject({ feldFehler: { kinder: expect.any(String) } });
    expect(await db.interessentSchreiben.count()).toBe(zahl);
    expect(await haushalt()).toMatchObject({ erwachsene: 2, kinder: 1 });

    const { personen } = await uebernahmeVorgaben(ed, id);
    expect(personen).toBe(3);
    await setzeInteressentStand(ed, id, await version(id), { stand: "AUSGEWAEHLT" });
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: "2099-03-01", kaltmiete: "600", nebenkostenVorauszahlung: "200", personen: String(personen), mieter: [{ name: "Mara Muster" }] });
    expect((await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id)).angaben.mietsache.personen).toBe("3");
  });

  it("Rechte, Konflikt, falsche Eingabe und abgeschlossene Neuvermietung", async () => {
    const { ed, nv } = await bestand();
    const key: Akteur = { art: "key", nutzer: ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    for (const a of [n.viewer.sitzung, key]) {
      await expect(holeVertragsbedingungen(a, nv)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(speichereVertragsbedingungen(a, nv, 1, {})).rejects.toBeInstanceOf(VerbotenFehler);
    }
    await expect(speichereVertragsbedingungen(ed, nv, 1, { sondervereinbarungen: "x".repeat(5001) })).rejects.toBeInstanceOf(EingabeFehler);
    expect(await setze(ed, nv, gewaehlt)).toEqual({ version: 2 });
    await expect(speichereVertragsbedingungen(ed, nv, 1, {})).rejects.toBeInstanceOf(KonfliktFehler);
    await brichNeuvermietungAb(ed, nv, 2);
    await expect(speichereVertragsbedingungen(ed, nv, 3, {})).rejects.toBeInstanceOf(RegelFehler);
    expect(await holeVertragsbedingungen(ed, nv)).toMatchObject({ offen: false, gespeichert: true, angaben: { mietsache: { personen: "" } } });
  });

  it("Haushaltsstrom steht nie still im Vertrag: abgezogen, und ohne gesehenen Hinweis entsteht keiner", async () => {
    const { ed, nv, w1 } = await bestand({ ...ANGEBOT, haushaltsstrom: "40" });
    await setze(ed, nv, gewaehlt);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await expect(erzeugeVertragsentwurf(ed, id)).rejects.toThrow(MELDUNG_HAUSHALTSSTROM);
    await expect(erzeugeVertragsentwurf(ed, id, { haushaltsstromCent: "3000" })).rejects.toThrow(MELDUNG_HAUSHALTSSTROM);
    const text = await entwurfText(ed, id, { haushaltsstromCent: "4000" });
    expect(text).toContain("eine monatliche Vorauszahlung von 120,00 €");
    expect(text).not.toMatch(/160,00|240,00|[Ss]trom der Wohnung|Haushaltsstrom/);

    const { mietverhaeltnisId } = await uebernehmen(ed, id, "240");
    const mv = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(mv).toMatchObject({ haushaltsstrom: { cent: 4_000, abgezogen: true }, angaben: { betriebskosten: { betrag: "120,00" } } });
    await expect(erzeugeMietvertrag(ed, mv.id, mv.version)).rejects.toThrow(MELDUNG_HAUSHALTSSTROM);
    await erzeugeMietvertrag(ed, mv.id, mv.version, { haushaltsstromCent: 4_000 });
  });

  it("geänderte Vorauszahlung: Es bleibt beim Hinweis, abgezogen wird nichts", async () => {
    const { ed, w1 } = await bestand({ ...ANGEBOT, haushaltsstrom: "40" });
    const { mietverhaeltnisId } = await uebernehmen(ed, await neuerInteressent(ed, w1.id, "WILL_ANMIETEN"), "190");
    const mv = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(mv).toMatchObject({ haushaltsstrom: { cent: 4_000, abgezogen: false }, bedingungen: null, angaben: { betriebskosten: { betrag: "190,00" } } });
  });

  it("Umlagevorgabe am Haus: Vorschlag aus den Hauskosten, gilt für neue Verträge und Bedingungen", async () => {
    const { ed, nv, objekt, w2 } = await bestand();
    await db.wohnobjekt.update({ where: { id: objekt.id }, data: { weg: false } });
    await legeHauskostenAn(ed, objekt.id, {
      jahr: "2025",
      posten: [
        { kostenart: "8", bezeichnung: "Müll", betrag: "300", umlageschluessel: "EINHEITEN" },
        { kostenart: "13", bezeichnung: "Versicherung", betrag: "500", umlageschluessel: "WOHNFLAECHE" },
      ],
    });
    const u = await holeUmlagevorgabe(n.viewer.sitzung, objekt.id);
    expect(u).toMatchObject({ vorgabe: null, vorschlag: { quelle: "Hauskosten 2025", unklar: [], umlage: { schluessel: "WOHNFLAECHE", jeKostenart: [{ nr: 8, schluessel: "EINHEITEN" }] } } });
    // Der Vorschlag allein wirkt nicht.
    expect((await holeVertragsbedingungen(ed, nv)).angaben.betriebskosten.jeKostenart).toEqual([]);
    await expect(setzeUmlagevorgabe(n.viewer.sitzung, objekt.id, u.version, u.vorschlag.umlage)).rejects.toBeInstanceOf(VerbotenFehler);
    await setzeUmlagevorgabe(ed, objekt.id, u.version, u.vorschlag.umlage);
    await expect(setzeUmlagevorgabe(ed, objekt.id, u.version, null)).rejects.toBeInstanceOf(KonfliktFehler);
    expect((await holeVertragsbedingungen(ed, nv)).angaben.betriebskosten.jeKostenart).toEqual([{ nr: 8, schluessel: "EINHEITEN" }]);
    const mv = await legeMietverhaeltnisAn(ed, w2.id, { beginn: "2099-01-01", kaltmiete: "500", mieter: mieterEingabe });
    expect((await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mv.id)).id)).angaben.betriebskosten.jeKostenart).toEqual([{ nr: 8, schluessel: "EINHEITEN" }]);
    await setzeUmlagevorgabe(ed, objekt.id, u.version + 1, null);
    expect((await holeUmlagevorgabe(ed, objekt.id)).vorgabe).toBeNull();
  });

  it("WEG: Vorgaben aus dem letzten Vertrag, Vorschlag sonstiger Kosten ohne Strom, Hinweis bei anderem Schlüssel in der Abrechnung", async () => {
    const { ed, objekt, w2 } = await bestand();
    const mv = await legeMietverhaeltnisAn(ed, w2.id, { beginn: "2023-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "150", mieter: mieterEingabe });
    const e = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mv.id)).id);
    gewaehlt(e.angaben);
    e.angaben.sondervereinbarungen = "Nur für den alten Mieter.";
    await aendereMietvertragsentwurf(ed, e.id, e.version, { angaben: e.angaben });
    const teile = { gesamtbetrag: "1000", anteilZaehler: "1", anteilNenner: "10", aufteilung: "TAGE", zeitZaehler: "366", zeitNenner: "366" };
    const abr = await legeAbrechnungAn(ed, w2.id, {
      art: "NEBENKOSTEN", jahr: "2024", mietverhaeltnisId: mv.id, status: "VERSENDET", vorauszahlungen: "1800",
      posten: [
        { bezeichnung: "Grundsteuer", betrag: "100", umlagefaehig: "ja", kostenart: "1", umlageschluessel: "DIREKT", ...teile },
        { bezeichnung: "Gebäudeversicherung", betrag: "100", umlagefaehig: "ja", kostenart: "13", umlageschluessel: "MITEIGENTUM", ...teile },
        { bezeichnung: "Müllabfuhr", betrag: "100", umlagefaehig: "ja", kostenart: "8", umlageschluessel: "EINHEITEN", ...teile },
        { bezeichnung: "Wartung Rauchwarnmelder 2024", betrag: "20", umlagefaehig: "ja", kostenart: "17" },
        { bezeichnung: "Strom Wohnungszähler", betrag: "366", umlagefaehig: "ja", kostenart: "17" },
      ],
    });
    const hinweise = async () => (await holeNebenkostenStand(ed, abr.id)).hinweise.map((h) => h.text).filter((t) => t.includes("Mietvertrag"));
    expect(await hinweise()).toEqual([]);
    await erzeugeMietvertrag(ed, e.id, e.version + 1);
    expect(await hinweise()).toEqual([
      expect.stringMatching(/^Gebäudeversicherung: verteilt nach „Miteigentumsanteil“, im zuletzt erzeugten Mietvertrag .* steht „Wohnfläche“/),
      expect.stringMatching(/^Strom Wohnungszähler: sieht nach Strom der Wohnung aus, im zuletzt erzeugten Mietvertrag .* ist er nicht geregelt/),
    ]);

    expect((await holeUmlagevorgabe(ed, objekt.id)).vorschlag).toEqual({ umlage: { schluessel: "WEG", jeKostenart: [{ nr: 1, schluessel: "DIREKT" }] }, unklar: [], quelle: "Nebenkostenabrechnung 2024" });

    const { id: nv } = await beginneNeuvermietung(ed, w2.id, ANGEBOT);
    const b = await holeVertragsbedingungen(ed, nv);
    expect(b).toMatchObject({ gespeichert: false, letzterVertragVom: expect.any(Date), sonstige: { jahr: 2024, text: "Wartung Rauchwarnmelder" } });
    expect(b.angaben).toMatchObject({ zustand: { art: "" }, sondervereinbarungen: "", mietsache: { schluessel: [{ art: "Haustür", anzahl: "3" }] }, betriebskosten: { sonstige: "Dachrinnenreinigung" } });

    // Gilt ein extern erstellter Vertrag, kennt die App dessen Schlüssel nicht.
    const pdf = await leseAbgelegteDatei((await db.dokument.findFirstOrThrow({ where: { mietverhaeltnisId: mv.id } })).sha256);
    await haengeVertragsdokumentAn(ed, { art: "VERTRAG", mietverhaeltnisId: mv.id, unterschriebenAm: "2023-01-01", vermieterUnterschrieben: true, mieterUnterschrieben: true }, { inhalt: pdf, name: "alt.pdf" });
    expect(await hinweise()).toEqual([]);
  });
});
