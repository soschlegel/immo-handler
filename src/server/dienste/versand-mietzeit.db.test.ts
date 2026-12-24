// Paket „kaution2“ (Datenbank): Mietzeit beim Versand einer Nebenkostenabrechnung, Rückfrage beim Ändern und Beenden (Web,
// REST, MCP) und Hinweis bei nachgetragenen Vorauszahlungen (Abrechnung, Buchung, Mietzahlung, Zuordnen, Kontoabgleich).

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as sammel from "@/app/api/v1/[art]/route";
import { RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { legeBuchungAn, loescheBuchung } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { holeKontoimport, importiereKontoauszug } from "./kontoabgleich";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege } from "./kontoabgleich-pruefliste";
import { legeKontoZuordnungAn } from "./kontoabgleich-zuordnungen";
import { ordneMietbuchungenZu } from "./mietkonto-zuordnen";
import { aendereMietverhaeltnis, beendeMietverhaeltnis } from "./mietverhaeltnisse";
import { holeNebenkostenStand } from "./nebenkosten-stand";
import { setzeNebenkostenVorauszahlungen } from "./nebenkosten-vorauszahlung";
import { hatTestDatenbank } from "./test-hilfe";
import { abrechnungenZurMietzeit, vorauszahlungsHinweise } from "./versand-mietzeit";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error);
const glatt = (s: string) => s.replace(/\u00a0/g, " ");

describe.skipIf(!hatTestDatenbank)("Paket „kaution2“: Mietzeit beim Versand (Datenbank)", () => {
  const n = mitNutzern();

  async function anlage() {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(ed);
    const vz = (datum: string, betrag = "100", x: Record<string, string> = {}) =>
      legeBuchungAn(ed, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag, datum, ...x });
    const mai = await vz("2025-05-03");
    const oktober = await vz("2025-10-03");
    const a = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: b.mvA.id, posten: [{ bezeichnung: "Wasser", betrag: "500", umlagefaehig: "ja" }] });
    const v = await setzeNebenkostenVorauszahlungen(ed, a.id, a.version, { grundlage: "GEZAHLT" });
    expect(v.vorauszahlungenCent).toBe(20_000);
    const versendet = await setzeAbrechnungsStatus(ed, a.id, v.version, { status: "VERSENDET" });
    return { ed, b, vz, mai, oktober, a: versendet };
  }
  const mvVersion = async (id: string) => (await db.mietverhaeltnis.findUniqueOrThrow({ where: { id } })).version;

  it("Mietende nachträglich 31.08.: Rückfrage, dann bleibt die Zahlung vom Oktober gebunden; Entwurf vergisst die Mietzeit", async () => {
    const { ed, b, oktober, a } = await anlage();
    expect([iso(a.versandMietzeitVon), iso(a.versandMietzeitBis)]).toEqual(["2025-01-01", "2025-12-31"]);
    expect(await abrechnungenZurMietzeit(ed, b.mvA.id)).toHaveLength(1);

    const f = await fehlerVon(beendeMietverhaeltnis(ed, b.mvA.id, await mvVersion(b.mvA.id), { ende: "2025-08-31" }));
    expect(f).toBeInstanceOf(RegelFehler);
    expect((f as RegelFehler).feld).toBe("mietzeitBestaetigt");
    expect(f?.message).toContain("Die Abrechnung 2025 ist schon versendet; sie rechnet bis 31.12.2025.");
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: b.mvA.id } })).ende).toBeNull();

    await beendeMietverhaeltnis(ed, b.mvA.id, await mvVersion(b.mvA.id), { ende: "2025-08-31", mietzeitBestaetigt: "ja" });
    expect(await db.auditLog.count({ where: { aktion: "beenden", objektId: b.mvA.id, details: { path: ["mietzeitBestaetigt"], equals: true } } })).toBe(1);
    expect((await fehlerVon(loescheBuchung(ed, oktober.id)))?.message).toMatch(/versendeten Nebenkostenabrechnung 2025/);
    // Zahlen und Vergleich bleiben: 200 € gezahlt = 200 € abgerechnet, kein Fehlalarm
    expect((await holeAbrechnung(ed, a.id)).vorauszahlungAbweichung).toBeNull();
    expect((await holeNebenkostenStand(ed, a.id)).vorauszahlung?.gezahltCent).toBe(20_000);

    const entwurf = await setzeAbrechnungsStatus(ed, a.id, a.version, { status: "ENTWURF" });
    expect([entwurf.versandMietzeitVon, entwurf.versandMietzeitBis]).toEqual([null, null]);
    await loescheBuchung(ed, oktober.id);
    // erneut versendet: jetzt gilt die heutige Mietzeit; „erledigt“ ändert daran nichts
    const jetzt = await db.abrechnung.findUniqueOrThrow({ where: { id: a.id } });
    const neu = await setzeAbrechnungsStatus(ed, a.id, jetzt.version, { status: "VERSENDET" });
    expect(iso(neu.versandMietzeitBis)).toBe("2025-08-31");
    expect(iso((await setzeAbrechnungsStatus(ed, a.id, neu.version, { status: "ERLEDIGT" })).versandMietzeitBis)).toBe("2025-08-31");
  });

  it("Ändern: Ende nach dem Zeitraum und andere Felder ohne Rückfrage; Beginn im Zeitraum mit; Zurückstellen ohne", async () => {
    const { ed, b } = await anlage();
    const mieter = (await db.mieter.findMany({ where: { mietverhaeltnisId: b.mvA.id } })).map((m) => ({ id: m.id, name: m.name }));
    const aendern = async (x: Record<string, unknown>) => aendereMietverhaeltnis(ed, b.mvA.id, await mvVersion(b.mvA.id), { beginn: "2020-01-01", kaltmiete: "850", mieter, ...x });
    await aendern({ notiz: "neu" });
    await aendern({ ende: "2026-03-31" });
    expect((await fehlerVon(aendern({ beginn: "2025-02-01" })))?.message).toMatch(/sie rechnet ab 01\.01\.2025/);
    await aendern({ beginn: "2025-02-01", mietzeitBestaetigt: "ja" });
    await aendern({ beginn: "2020-01-01" });
  });

  it("Teil-Mietzeit: Zahlung im Juli nach Auszug am 30.06. wird auch dann nicht gebunden, wenn das Ende später entfällt", async () => {
    const ed = n.editor.sitzung;
    const b = await finanzBestand(ed);
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: new Date("2025-06-30") } });
    const juli = await legeBuchungAn(ed, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "100", datum: "2025-07-03" });
    const a = await legeAbrechnungAn(ed, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: "2025", status: "VERSENDET", vorauszahlungGrundlage: "GEZAHLT", mietverhaeltnisId: b.mvA.id, posten: [{ bezeichnung: "Wasser", betrag: "500", umlagefaehig: "ja" }] });
    expect(iso(a.versandMietzeitBis)).toBe("2025-06-30");
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { ende: null } });
    await loescheBuchung(ed, juli.id);
  });

  it("ältere Abrechnung ohne gespeicherte Mietzeit: Verhalten wie zuvor (heutige Mietzeit), Rückfrage sagt es", async () => {
    const { ed, b, mai, oktober, a } = await anlage();
    await db.abrechnung.update({ where: { id: a.id }, data: { versandMietzeitVon: null, versandMietzeitBis: null } });
    expect((await holeAbrechnung(ed, a.id)).versandMietzeit).toMatchObject({ bekannt: false });
    expect((await fehlerVon(beendeMietverhaeltnis(ed, b.mvA.id, await mvVersion(b.mvA.id), { ende: "2025-08-31" })))?.message).toMatch(/nicht gespeichert/);
    await beendeMietverhaeltnis(ed, b.mvA.id, await mvVersion(b.mvA.id), { ende: "2025-08-31", mietzeitBestaetigt: "ja" });
    // „erledigt“ rät die Mietzeit nicht nach
    expect((await setzeAbrechnungsStatus(ed, a.id, a.version, { status: "ERLEDIGT" })).versandMietzeitBis).toBeNull();
    await loescheBuchung(ed, oktober.id);
    expect(await fehlerVon(loescheBuchung(ed, mai.id))).toBeInstanceOf(RegelFehler);
    // jetzt fehlen 100 € gegenüber der Abrechnung
    expect((await holeAbrechnung(ed, a.id)).vorauszahlungAbweichung).toEqual({ gezahltCent: 10_000, abgerechnetCent: 20_000 });
  });

  it("nachgetragene Vorauszahlung: Hinweis bei Buchung und Abrechnung (300 zu 200 €); Weg: zurücksetzen, neu übernehmen, versenden", async () => {
    const { ed, vz, a } = await anlage();
    const spaeter = await vz("2026-01-03");
    expect(await vorauszahlungsHinweise(ed, [spaeter.id])).toEqual([]);
    const nachtrag = await vz("2025-11-03");
    expect((await vorauszahlungsHinweise(ed, [nachtrag.id])).map(glatt)).toEqual([
      "Die Nebenkostenabrechnung 2025 ist schon versendet: abgerechnet gegen 200,00 €, gezahlt sind jetzt 300,00 €. Bitte zurücksetzen und neu versenden oder als Guthaben im Mietkonto stehen lassen.",
    ]);
    expect((await holeAbrechnung(ed, a.id)).vorauszahlungAbweichung).toEqual({ gezahltCent: 30_000, abgerechnetCent: 20_000 });
    expect((await holeNebenkostenStand(ed, a.id)).hinweise.map((h) => glatt(h.text)).join()).toContain("Gezahlt sind 300,00 €, abgerechnet wurde gegen 200,00 €");
    const e = await setzeAbrechnungsStatus(ed, a.id, a.version, { status: "ENTWURF" });
    expect((await holeAbrechnung(ed, a.id)).vorauszahlungAbweichung).toBeNull();
    const v = await setzeNebenkostenVorauszahlungen(ed, a.id, e.version, { grundlage: "GEZAHLT" });
    await setzeAbrechnungsStatus(ed, a.id, v.version, { status: "VERSENDET" });
    expect((await holeAbrechnung(ed, a.id)).vorauszahlungAbweichung).toBeNull();
    expect(await vorauszahlungsHinweise(ed, [nachtrag.id])).toEqual([]);
  });

  it("„Zuordnen“ und Kontoabgleich: derselbe Hinweis in der Rückmeldung", async () => {
    const { ed, b, vz } = await anlage();
    await vz("2025-11-03", "50", { mietverhaeltnisId: "" });
    const z = await ordneMietbuchungenZu(ed, b.mvA.id);
    expect((await vorauszahlungsHinweise(ed, z.buchungIds)).map(glatt)[0]).toContain("gezahlt sind jetzt 250,00 €");
    // Miete 850 € und 100 € Vorauszahlung; das Konto beginnt im Dezember 2025, die Zahlung deckt genau diesen Monat
    await db.mietstufe.updateMany({ where: { mietverhaeltnisId: b.mvA.id }, data: { nebenkostenVorauszahlungCent: 10_000 } });
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { kontoAb: new Date("2025-12-01") } });
    const datei = new TextEncoder().encode("Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN\n05.12.2025;Erika Muster;Miete;950,00;DE02200505501015871393\n");
    await importiereKontoauszug(ed, { dateiname: "k.csv", inhalt: datei });
    const [u] = await listeKontoVorschlaege(ed);
    const r = await bestaetigeKontoVorschlag(ed, u.id, { trotzdem: true, zuordnung: { art: "MIETE", mietverhaeltnisId: b.mvA.id } });
    expect(r.hinweise.map(glatt).join()).toContain("gezahlt sind jetzt 350,00 €");
  });

  it("Paket „nacharbeit3“: automatisch gebuchter Umsatz beim Einlesen – Hinweis je Abrechnung im Ergebnis, am Import und über REST; bei „Soll“ keiner", async () => {
    const { ed, b, a } = await anlage();
    await db.mietstufe.updateMany({ where: { mietverhaeltnisId: b.mvA.id }, data: { nebenkostenVorauszahlungCent: 10_000 } });
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { kontoAb: new Date("2025-11-01") } });
    await legeKontoZuordnungAn(ed, { art: "MIETVERHAELTNIS", mietverhaeltnisId: b.mvA.id, iban: "DE02120300000000202051" });
    const csv = (tag: string) => `Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN\n${tag};Erika Muster;Miete;950,00;DE02120300000000202051\n`;
    const r = await importiereKontoauszug(ed, { dateiname: "k.csv", inhalt: new TextEncoder().encode(csv("05.11.2025")) });
    if (r.art !== "ok") throw new Error(r.art);
    expect(r.zahlen).toMatchObject({ gebucht: 1, pruefung: 0 });
    expect(r.hinweise).toMatchObject([{ abrechnungId: a.id, jahr: 2025, gezahltCent: 30_000, abgerechnetCent: 20_000 }]);
    expect(r.hinweise[0].fuer).toBeTruthy();
    expect(glatt(r.hinweise[0].text)).toContain(`Die Nebenkostenabrechnung 2025 für ${r.hinweise[0].fuer} ist schon versendet: abgerechnet gegen 200,00 €, gezahlt sind jetzt 300,00 €.`);
    expect((await holeKontoimport(ed, r.importId)).hinweise).toEqual(r.hinweise);

    const { key } = await neuerKey(n.editor, "WRITE");
    const rest = async (tag: string) => {
      const antwort = await sammel.POST(
        new Request("http://localhost/api/v1/kontoimporte", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ csv: csv(tag) }) }),
        { params: Promise.resolve({ art: "kontoimporte" }) },
      );
      return ((await antwort.json()) as { daten: { zahlen: { gebucht: number }; hinweise: { abrechnungId: string; gezahltCent: number }[] } }).daten;
    };
    expect(await rest("04.12.2025")).toMatchObject({ zahlen: { gebucht: 1 }, hinweise: [{ abrechnungId: a.id, gezahltCent: 40_000 }] });
    // außerhalb des Abrechnungsjahrs kein Hinweis; mit Grundlage „Soll“ verschwindet er auch am Import
    expect(await rest("05.01.2026")).toMatchObject({ zahlen: { gebucht: 1 }, hinweise: [] });
    await db.abrechnung.update({ where: { id: a.id }, data: { vorauszahlungGrundlage: "SOLL" } });
    expect((await holeKontoimport(ed, r.importId)).hinweise).toEqual([]);
  });

  it("REST: PATCH ohne Bestätigung 422 mit Grund, mit Bestätigung 200; create_buchung liefert hinweise", async () => {
    const { b } = await anlage();
    const { key } = await neuerKey(n.editor, "WRITE");
    const anfrage = (pfad: string, method: string, body: unknown) =>
      new Request(`http://localhost/api/v1/${pfad}`, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    const patch = async (x: Record<string, unknown>) =>
      einzel.PATCH(anfrage(`mietverhaeltnisse/${b.mvA.id}`, "PATCH", { base_version: await mvVersion(b.mvA.id), ...x }), { params: Promise.resolve({ art: "mietverhaeltnisse", id: b.mvA.id }) });
    const nein = await patch({ ende: "2025-08-31" });
    expect(nein.status).toBe(422);
    expect(JSON.stringify(await nein.json())).toContain("Die Abrechnung 2025 ist schon versendet");
    expect((await patch({ ende: "2025-08-31", mietzeitBestaetigt: true })).status).toBe(200);
    const post = await sammel.POST(
      anfrage("buchungen", "POST", { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 5_000, datum: "2025-12-03" }),
      { params: Promise.resolve({ art: "buchungen" }) },
    );
    expect(post.status).toBe(201);
    expect(glatt(((await post.json()) as { daten: { hinweise: string[] } }).daten.hinweise[0])).toContain("gezahlt sind jetzt 250,00 €");
  });
});
