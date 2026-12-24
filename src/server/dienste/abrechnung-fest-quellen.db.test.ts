// Paket „sperre3“ (Datenbank): Quellen einer versendeten Nebenkostenabrechnung. Hauskosten: abgerechnete Posten fest, neue
// Posten erlaubt; der Anteil des schon abgerechneten Mieters bleibt beim Vermieter (mit Zahlen). Erfasste Grundsteuer:
// Jahr und Betrag fest, Löschen gesperrt; der genannte Weg (Status auf Entwurf) wird gegangen.

import { describe, expect, it } from "vitest";
import { heute } from "@/lib/datum";
import { KonfliktFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { uebernimmGrundsteuer } from "./abrechnung-grundsteuer";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { legeBuchungAn } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { aendereGrundsteuer, grundsteuerSperrenFuer, legeGrundsteuerAn, loescheGrundsteuer } from "./grundsteuer";
import { aendereHauskosten, erzeugeAbrechnungenAusHauskosten, holeHauskosten, holeHauskostenStand, legeHauskostenAn, loescheHauskosten, uebernimmHauskostenBuchungen } from "./hauskosten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const V = heute().getUTCFullYear() - 1;
const version = async (id: string) => (await db.abrechnung.findUniqueOrThrow({ where: { id } })).version;
const setze = async (id: string, status: string) => setzeAbrechnungsStatus(editor, id, await version(id), { status });

/** Haus ohne WEG: EG 80 m² (Eva), OG 80 m² (Otto), DG 40 m² leer; Versicherung 480 €; Abrechnungen erzeugt, EG versendet. */
async function haus() {
  const objekt = await legeWohnobjektAn(editor, { name: "Mehrhaus", strasse: "Weg 3", plz: "12345", ort: "Berlin", weg: "nein" });
  const eg = await legeWohnungAn(editor, objekt.id, { bezeichnung: "EG", wohnflaecheQm: "80" });
  const og = await legeWohnungAn(editor, objekt.id, { bezeichnung: "OG", wohnflaecheQm: "80" });
  const dg = await legeWohnungAn(editor, objekt.id, { bezeichnung: "DG", wohnflaecheQm: "40" });
  const eva = await legeMietverhaeltnisAn(editor, eg.id, { beginn: "2020-01-01", kaltmiete: "800", mieter: [{ name: "Eva Erd" }] });
  const otto = await legeMietverhaeltnisAn(editor, og.id, { beginn: "2020-01-01", kaltmiete: "800", mieter: [{ name: "Otto Ober" }] });
  const h = await legeHauskostenAn(editor, objekt.id, { jahr: String(V), posten: [{ kostenart: "13", bezeichnung: "Versicherung", betrag: "480", umlageschluessel: "WOHNFLAECHE" }] });
  const eingabe = async (teil: Record<string, unknown> = {}) => ({
    jahr: String(V),
    posten: (await holeHauskosten(editor, h.id)).posten.map((p) => ({ ...p, betrag: p.betragCent, einzelbetraege: p.einzelbetraege as Record<string, number> | null, lohnanteil: p.lohnanteilCent })),
    ...teil,
  });
  const aendere = async (e: unknown) => aendereHauskosten(editor, h.id, (await holeHauskosten(editor, h.id)).version, e);
  await erzeugeAbrechnungenAusHauskosten(editor, h.id);
  const abrechnung = (mietverhaeltnisId: string) => db.abrechnung.findFirstOrThrow({ where: { mietverhaeltnisId }, include: { posten: { orderBy: { reihenfolge: "asc" } } } });
  const a = { eva: await abrechnung(eva.id), otto: await abrechnung(otto.id) };
  expect([a.eva.umlagefaehigCent, a.otto.umlagefaehigCent]).toEqual([19_200, 19_200]);
  await setze(a.eva.id, "VERSENDET");
  return { objekt, eg, og, dg, eva, otto, h, a, eingabe, aendere, abrechnung };
}

const winterdienst = { kostenart: "17", bezeichnung: "Winterdienst", betrag: "100", umlageschluessel: "WOHNFLAECHE" };

describe.skipIf(!hatTestDatenbank)("Paket „sperre3“: Hauskosten nach dem Versand (Datenbank)", () => {
  mitLeererDatenbank();

  it("neue Posten (von Hand, aus Buchung): Otto trägt nur seinen Anteil, Evas Anteil und der Leerstand bleiben beim Vermieter; Evas Abrechnung unverändert", async () => {
    const x = await haus();
    const evaVorher = await x.abrechnung(x.eva.id);
    const e = await x.eingabe();
    await x.aendere({ ...e, posten: [winterdienst, ...e.posten] });
    const bu = await legeBuchungAn(editor, { wohnobjektId: x.objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "60", datum: `${V}-04-01`, beschreibung: "Müllabfuhr" });
    await uebernimmHauskostenBuchungen(editor, x.h.id, (await holeHauskosten(editor, x.h.id)).version, { buchungen: [{ id: bu.id, an: "on" }] });

    const s = await holeHauskostenStand(viewer, x.h.id);
    expect(s.nachtrag).toMatch(/^Die Abrechnung für Eva Erd ist schon versendet\. .*der Anteil von Eva Erd bleibt beim Vermieter\.$/);
    const zeilen = Object.fromEntries(
      s.h.posten.map((p) => {
        const v = s.verteilung[p.id];
        return [p.bezeichnung, v.ok ? Object.fromEntries(v.zeilen.map((z) => [s.einheiten.find((y) => y.id === z.einheitId)!.bezeichnung, z.betragCent])) : v.fehler];
      }),
    );
    expect(zeilen).toEqual({
      Winterdienst: { EG: 4_000, OG: 4_000, DG: 2_000 },
      Versicherung: { EG: 19_200, OG: 19_200, DG: 9_600 },
      Müllabfuhr: { EG: 2_400, OG: 2_400, DG: 1_200 },
    });

    expect(await erzeugeAbrechnungenAusHauskosten(editor, x.h.id)).toMatchObject({ angelegt: 0, aktualisiert: 1, weichtAb: ["EG"] });
    const otto = await x.abrechnung(x.otto.id);
    expect(otto.posten.map((p) => [p.bezeichnung, p.betragCent]).sort()).toEqual([["Müllabfuhr", 2_400], ["Versicherung", 19_200], ["Winterdienst", 4_000]]);
    expect(otto.umlagefaehigCent).toBe(25_600);
    expect(await x.abrechnung(x.eva.id)).toEqual(evaVorher);
    // Kosten 640,00 €: Eva 192,00 € (alt) + Otto 256,00 € → beim Vermieter 192,00 € (Leerstand 128,00 € + Evas Nachtrag 64,00 €)
    expect(64_000 - evaVorher.umlagefaehigCent! - otto.umlagefaehigCent!).toBe(19_200);
  });

  it("Paket „kaution2“: EG (versendet) lässt sich nicht ausnehmen – Otto trägt 40,00 € statt 66,67 €; im Entwurf geht es wieder", async () => {
    const x = await haus();
    const e = await x.eingabe();
    const ohneEg = { ...winterdienst, einheitIds: [x.og.id, x.dg.id] };
    const GRUND = `„EG“ lässt sich beim Posten „Winterdienst“ nicht ausnehmen, denn die versendete Nebenkostenabrechnung ${V} für Eva Erd besteht schon`;
    await expect(x.aendere({ ...e, posten: [...e.posten, ohneEg] })).rejects.toThrow(GRUND);
    await expect(x.aendere({ ...e, posten: [...e.posten, ohneEg] })).rejects.toBeInstanceOf(RegelFehler);
    // mit EG: neu angelegt, danach beim Ändern ebenso fest
    await x.aendere({ ...e, posten: [...e.posten, winterdienst] });
    const mit = await x.eingabe();
    await expect(x.aendere({ ...mit, posten: [mit.posten[0], { ...mit.posten[1], einheitIds: [x.og.id] }] })).rejects.toThrow(GRUND);
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 4_000);
    expect((await holeHauskostenStand(viewer, x.h.id)).festeEinheiten).toEqual([x.eg.id]);
    // DG (leer, keine Abrechnung) darf ausgenommen werden: 80/160 → 50,00 €
    await x.aendere({ ...mit, posten: [mit.posten[0], { ...mit.posten[1], einheitIds: [x.eg.id, x.og.id] }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 5_000);
    // anderes Jahr: keine feste Abrechnung → frei
    await legeHauskostenAn(editor, x.objekt.id, { jahr: String(V - 1), posten: [ohneEg] });
    // der genannte Weg: Evas Abrechnung auf Entwurf → Ausnehmen geht, Otto trägt 66,67 €
    await setze(x.a.eva.id, "ENTWURF");
    const frei = await x.eingabe();
    await x.aendere({ ...frei, posten: [frei.posten[0], { ...frei.posten[1], einheitIds: [x.og.id, x.dg.id] }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 6_667);
  });

  it("Paket „kaution2“: neue Hauskosten für ein schon abgerechnetes Jahr – auch dort bleibt die Einheit beteiligt", async () => {
    const x = await haus();
    const og2 = await legeAbrechnungAn(editor, x.og.id, { art: "NEBENKOSTEN", jahr: V - 1, mietverhaeltnisId: x.otto.id, status: "ERLEDIGT" });
    expect(og2.status).toBe("ERLEDIGT");
    await expect(legeHauskostenAn(editor, x.objekt.id, { jahr: String(V - 1), posten: [{ ...winterdienst, einheitIds: [x.eg.id] }] })).rejects.toThrow(/^„OG“ .*erledigte Nebenkostenabrechnung/);
    await legeHauskostenAn(editor, x.objekt.id, { jahr: String(V - 1), posten: [winterdienst] });
  });

  it("Paket „nacharbeit3“: Ausnehmen mit Begründung – gespeichert, im AuditLog, Otto trägt 66,67 €; ohne, zu kurz und nachträglich gelöscht abgelehnt", async () => {
    const x = await haus();
    const e = await x.eingabe();
    const GRUND = "Aufzug nur für OG und DG";
    const aufzug = { ...winterdienst, kostenart: "7", bezeichnung: "Aufzug", einheitIds: [x.og.id, x.dg.id] };
    const ohne = await x.aendere({ ...e, posten: [...e.posten, { ...aufzug, ausnahmeBegruendung: "  " }] }).catch((f) => f);
    expect(ohne).toBeInstanceOf(RegelFehler);
    expect([ohne.feld, ohne.message]).toEqual(["ausnahmeBegruendung", expect.stringMatching(/„EG“ lässt sich beim Posten „Aufzug“ nicht ausnehmen.*mit einer Begründung ausnehmen/)]);
    const kurz = await x.aendere({ ...e, posten: [...e.posten, { ...aufzug, ausnahmeBegruendung: "Aufzug" }] }).catch((f) => f);
    expect(kurz.feldFehler["posten.1.ausnahmeBegruendung"]).toMatch(/mindestens 10 Zeichen/);
    await x.aendere({ ...e, posten: [...e.posten, { ...aufzug, ausnahmeBegruendung: ` ${GRUND} ` }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 6_667);
    const stand = await x.eingabe();
    expect(stand.posten[1].ausnahmeBegruendung).toBe(GRUND);
    const eintraege = async () => (await db.auditLog.findMany({ where: { objektArt: "Hauskosten", aktion: "aendern" } })).flatMap((l) => (l.details as { ausnahmen?: unknown[] }).ausnahmen ?? []);
    expect(await eintraege()).toEqual([{ posten: "Aufzug", einheitIds: [x.eg.id], begruendung: GRUND }]);

    // fehlt die Angabe (Schnittstelle), bleibt sie; löschen geht nicht, solange die Einheit ausgenommen ist
    await x.aendere({ ...stand, posten: [stand.posten[0], { ...stand.posten[1], betrag: "200", ausnahmeBegruendung: undefined }] });
    expect((await x.eingabe()).posten[1].ausnahmeBegruendung).toBe(GRUND);
    expect(await eintraege()).toHaveLength(1);
    await expect(x.aendere({ ...stand, posten: [stand.posten[0], { ...stand.posten[1], ausnahmeBegruendung: "" }] })).rejects.toBeInstanceOf(RegelFehler);
    // wieder alle beteiligt: die Begründung entfällt
    await x.aendere({ ...stand, posten: [stand.posten[0], { ...stand.posten[1], einheitIds: [] }] });
    expect((await x.eingabe()).posten[1].ausnahmeBegruendung).toBeNull();
  });

  it("Paket „nacharbeit3“: 0 € bei „direkt“ für die schon abgerechnete Einheit nur mit Begründung (neu und geändert)", async () => {
    const x = await haus();
    const e = await x.eingabe();
    const direkt = (eg: number, begruendung?: string) => ({
      ...winterdienst,
      bezeichnung: "Aufzug",
      umlageschluessel: "DIREKT",
      einzelbetraege: { [x.eg.id]: eg, [x.og.id]: 10_000 - eg, [x.dg.id]: 0 },
      ausnahmeBegruendung: begruendung,
    });
    await expect(x.aendere({ ...e, posten: [...e.posten, direkt(0)] })).rejects.toThrow(/„EG“ lässt sich beim Posten „Aufzug“ nicht ausnehmen/);
    // Paket „kuendigung“: ein Kleinstbetrag umgeht die Begründung nicht
    await expect(x.aendere({ ...e, posten: [...e.posten, direkt(99)] })).rejects.toBeInstanceOf(RegelFehler);
    await x.aendere({ ...e, posten: [...e.posten, direkt(3_000)] });
    const { id } = (await x.eingabe()).posten[1];
    await expect(x.aendere({ ...e, posten: [...e.posten, { ...direkt(0), id }] })).rejects.toBeInstanceOf(RegelFehler);
    await x.aendere({ ...e, posten: [...e.posten, { ...direkt(0, "Aufzug nur für das OG"), id }] });
    expect((await x.eingabe()).posten[1].ausnahmeBegruendung).toBe("Aufzug nur für das OG");
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 10_000);
    // Paket „kuendigung“: am festen Posten (Ottos Abrechnung versendet) ist nur die Begründung frei, löschen geht nicht
    await setze(x.a.otto.id, "VERSENDET");
    const fest = await x.eingabe();
    const mitGrund = (g: string, rest = {}) => ({ ...fest, posten: [fest.posten[0], { ...fest.posten[1], ...rest, ausnahmeBegruendung: g }] });
    await expect(x.aendere(mitGrund("Aufzug fährt nur ins OG", { bezeichnung: "Fahrstuhl" }))).rejects.toThrow(/steht fest/);
    await expect(x.aendere(mitGrund(""))).rejects.toBeInstanceOf(RegelFehler);
    await x.aendere(mitGrund("Aufzug fährt nur ins OG"));
    expect((await x.eingabe()).posten[1].ausnahmeBegruendung).toBe("Aufzug fährt nur ins OG");
    // auch beim Anlegen neuer Hauskosten für ein abgerechnetes Jahr
    await legeAbrechnungAn(editor, x.eg.id, { art: "NEBENKOSTEN", jahr: V - 1, mietverhaeltnisId: x.eva.id, status: "ERLEDIGT" });
    await expect(legeHauskostenAn(editor, x.objekt.id, { jahr: String(V - 1), posten: [direkt(0)] })).rejects.toBeInstanceOf(RegelFehler);
    await legeHauskostenAn(editor, x.objekt.id, { jahr: String(V - 1), posten: [direkt(0, "Aufzug nur für das OG")] });
  });

  it("Schlüssel Personen: auch hier zählt der schon abgerechnete Mieter mit", async () => {
    const x = await haus();
    await db.mietverhaeltnis.update({ where: { id: x.eva.id }, data: { personen: 3 } });
    await db.mietverhaeltnis.update({ where: { id: x.otto.id }, data: { personen: 1 } });
    const e = await x.eingabe();
    await x.aendere({ ...e, posten: [...e.posten, { ...winterdienst, umlageschluessel: "PERSONEN" }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    // 3 + 1 + 1 (Leerstand) Personen → Otto 20,00 €, Eva 60,00 € und DG 20,00 € beim Vermieter
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(21_200);
  });

  it("fester Posten: jede Änderung und das Entfernen abgelehnt; Jahr, Zeitraum und Löschen des Ganzen auch; freie Posten änderbar, umsortierbar, löschbar", async () => {
    const x = await haus();
    const e = await x.eingabe();
    const POSTEN = `Der Posten „Versicherung“ steht fest: Auf ihm beruht die versendete Nebenkostenabrechnung ${V} für Eva Erd.`;
    for (const teil of [{ betrag: "481" }, { umlageschluessel: "EINHEITEN" }, { kostenart: "14" }, { bezeichnung: "X" }, { einheitIds: [x.eg.id, x.og.id] }]) {
      await expect(x.aendere({ ...e, posten: [{ ...e.posten[0], ...teil }] }), JSON.stringify(teil)).rejects.toThrow(POSTEN);
    }
    await expect(x.aendere({ ...e, posten: [winterdienst] })).rejects.toThrow(POSTEN);
    await expect(x.aendere({ ...e, jahr: String(V - 1) })).rejects.toThrow(/^Nicht mehr änderbar: Jahr/);
    await expect(x.aendere({ ...e, zeitraumBis: `${V}-11-30` })).rejects.toThrow(/^Nicht mehr änderbar: Zeitraum\./);
    await expect(loescheHauskosten(admin, x.h.id)).rejects.toThrow(`Auf den Hauskosten ${V} beruht`);

    await x.aendere({ ...e, posten: [winterdienst, ...e.posten] });
    const mit = await x.eingabe();
    expect(mit.posten.map((p) => p.bezeichnung)).toEqual(["Winterdienst", "Versicherung"]);
    const sperre = (await holeHauskostenStand(viewer, x.h.id)).sperre!;
    expect(sperre.posten).toEqual({ [mit.posten[1].id]: expect.stringContaining(POSTEN) });
    await x.aendere({ ...mit, posten: [mit.posten[1], { ...mit.posten[0], betrag: "120" }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.otto.id)).umlagefaehigCent).toBe(19_200 + 4_800);
    await x.aendere(e);
    expect(await db.hauskostenposten.count()).toBe(1);

    // Weg aus der Meldung: Status auf Entwurf → alles wieder frei
    await setze(x.a.eva.id, "ENTWURF");
    expect(await holeHauskostenStand(viewer, x.h.id)).toMatchObject({ sperre: null, nachtrag: null });
    await x.aendere({ ...e, posten: [{ ...e.posten[0], betrag: "500" }] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    expect((await x.abrechnung(x.eva.id)).umlagefaehigCent).toBe(20_000);
    await loescheHauskosten(admin, x.h.id);
  });

  it("wird ein neuer Posten seinerseits versendet, ist auch er fest; erledigt bindet ebenso", async () => {
    const x = await haus();
    const e = await x.eingabe();
    await x.aendere({ ...e, posten: [...e.posten, winterdienst] });
    await erzeugeAbrechnungenAusHauskosten(editor, x.h.id);
    await setze(x.a.otto.id, "VERSENDET");
    await setze(x.a.otto.id, "ERLEDIGT");
    await expect(x.aendere(e)).rejects.toThrow(`Der Posten „Winterdienst“ steht fest: Auf ihm beruht die erledigte Nebenkostenabrechnung ${V} für Otto Ober.`);
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre3“: Grundsteuer in versendeter Abrechnung (Datenbank)", () => {
  mitLeererDatenbank();

  async function bestand() {
    const b = await finanzBestand(editor);
    const gs = await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: String(V), betrag: "300", notiz: "Bescheid" });
    const nk = await legeAbrechnungAn(editor, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: V, mietverhaeltnisId: b.mvA.id });
    await uebernimmGrundsteuer(editor, nk.id, await version(nk.id));
    return { ...b, gs, nk };
  }
  const daten = (teil: Record<string, unknown> = {}) => ({ jahr: String(V), betrag: "300", aktenzeichen: "", notiz: "Bescheid", ...teil });

  it("Betrag, Jahr und Löschen abgelehnt, Notiz und Aktenzeichen frei; Status auf Entwurf entsperrt", async () => {
    const x = await bestand();
    expect(await grundsteuerSperrenFuer(editor, [x.gs.id])).toEqual({});
    await setze(x.nk.id, "VERSENDET");
    const GRUND = `Die Grundsteuer ${V} steht fest: Auf ihr beruht die versendete Nebenkostenabrechnung ${V} für Erika Muster. Zum Ändern oder Löschen dort zuerst „Status ändern“ auf Entwurf`;
    expect(await grundsteuerSperrenFuer(editor, [x.gs.id])).toEqual({ [x.gs.id]: { meldung: expect.stringContaining(GRUND), href: `/abrechnungen/${x.nk.id}` } });
    await expect(aendereGrundsteuer(editor, x.gs.id, 1, daten({ betrag: "301" }))).rejects.toThrow(`Nicht mehr änderbar: Jahresbetrag. ${GRUND}`);
    await expect(aendereGrundsteuer(editor, x.gs.id, 1, daten({ jahr: String(V - 1) }))).rejects.toThrow(`Nicht mehr änderbar: Jahr. ${GRUND}`);
    await expect(loescheGrundsteuer(editor, x.gs.id)).rejects.toThrow(GRUND);
    expect(await aendereGrundsteuer(editor, x.gs.id, 1, daten({ aktenzeichen: "AZ 7", notiz: "neu" }))).toMatchObject({ aktenzeichen: "AZ 7", notiz: "neu", betragCent: 30_000, version: 2 });
    await setze(x.nk.id, "ERLEDIGT");
    await expect(loescheGrundsteuer(editor, x.gs.id)).rejects.toThrow(/erledigte Nebenkostenabrechnung/);

    await setze(x.nk.id, "ENTWURF");
    await aendereGrundsteuer(editor, x.gs.id, 2, daten({ betrag: "320" }));
    await uebernimmGrundsteuer(editor, x.nk.id, await version(x.nk.id));
    expect((await db.abrechnungsposten.findFirstOrThrow({ where: { abrechnungId: x.nk.id } })).betragCent).toBe(32_000);
    const vorher = await version(x.nk.id);
    await loescheGrundsteuer(editor, x.gs.id);
    expect(await db.abrechnungsposten.findFirstOrThrow({ where: { abrechnungId: x.nk.id } })).toMatchObject({ betragCent: 32_000, grundsteuerId: null });
    // der Entwurf hat seine Herkunft verloren: Versenden mit dem Stand davor wird abgelehnt
    await expect(setzeAbrechnungsStatus(editor, x.nk.id, vorher, { status: "VERSENDET" })).rejects.toBeInstanceOf(KonfliktFehler);
  });

  it("nicht betroffen: andere Einheit, anderes Jahr und Posten von Hand ohne Herkunft", async () => {
    const x = await bestand();
    await setze(x.nk.id, "VERSENDET");
    const anderes = await legeGrundsteuerAn(editor, { wohnungId: x.wohnungA.id, jahr: String(V - 1), betrag: "290" });
    expect(Object.keys(await grundsteuerSperrenFuer(editor, [x.gs.id, anderes.id]))).toEqual([x.gs.id]);
    await loescheGrundsteuer(editor, anderes.id);
    await db.abrechnungsposten.updateMany({ where: { abrechnungId: x.nk.id }, data: { grundsteuerId: null } });
    await loescheGrundsteuer(editor, x.gs.id);
  });

  it("Gleichzeitigkeit: Läuft der Versand schon, wartet das Löschen und wird abgelehnt", async () => {
    const x = await bestand();
    let loeschen: Promise<unknown> = Promise.resolve();
    await db.$transaction(async (tx) => {
      await tx.abrechnung.update({ where: { id: x.nk.id }, data: { status: "VERSENDET", version: { increment: 1 } } });
      let fertig = false;
      loeschen = loescheGrundsteuer(editor, x.gs.id).catch((e: unknown) => e).finally(() => (fertig = true));
      await new Promise((r) => setTimeout(r, 300));
      expect(fertig).toBe(false);
    });
    expect(await loeschen).toBeInstanceOf(RegelFehler);
    expect(await db.grundsteuer.count()).toBe(1);
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre3“: Sperren der Grundsteuer nur im Bereich (Datenbank)", () => {
  const n = mitNutzern();

  it("fremder Eintrag: für ADMIN gesperrt, für die eingeschränkte Person keine Auskunft", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { gs, nebenkosten } = b.fremd;
    await db.abrechnungsposten.create({ data: { abrechnungId: nebenkosten.id, bezeichnung: "Grundsteuer", betragCent: 1, umlagefaehig: true, reihenfolge: 9, grundsteuerId: gs.id } });
    await db.abrechnung.update({ where: { id: nebenkosten.id }, data: { status: "VERSENDET" } });
    expect(Object.keys(await grundsteuerSperrenFuer(n.admin.sitzung, [gs.id]))).toEqual([gs.id]);
    expect(await grundsteuerSperrenFuer(b.erna, [gs.id])).toEqual({});
  });
});
