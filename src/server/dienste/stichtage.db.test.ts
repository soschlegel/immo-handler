// Stichtage (Paket „stichtage“) gegen DATABASE_URL_TEST: Kabelgebühren in Hausgeld, Nebenkosten und Hauskosten (Hinweis, Aufteilung,
// Bestätigung, aus der Umlage), versendete Abrechnung unverändert, Prüfpunkt „fernablesbar“ samt Hinweis und REST. Uhr fest.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import { RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { holeFernablesung, setzeFernablesung } from "./fernablesung";
import { erzeugeAbrechnungenAusHauskosten, holeHauskostenStand, legeHauskostenAn } from "./hauskosten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { aktualisiereNebenkosten, erstelleNebenkostenabrechnung, holeNebenkostenStand, setzeNebenkostenPosten } from "./nebenkosten";
import { entscheideHauspostenStichtag, entscheideStichtag } from "./stichtage";
import { hatTestDatenbank } from "./test-hilfe";
import { aendereWohnobjekt, legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const REGEL = "kabel-2024";

describe.skipIf(!hatTestDatenbank)("Stichtage (Datenbank)", () => {
  const n = mitNutzern();
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function wegMitKabel(jahr: number, beginn = "2020-01-01") {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Musterhof", strasse: "Weg 1", plz: "12345", ort: "Musterstadt", weg: "ja" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "60" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn, kaltmiete: "600", nebenkostenVorauszahlung: "100", mieter: [{ name: "Mia Muster" }] });
    const hausgeld = await legeAbrechnungAn(ed, wohnung.id, {
      art: "HAUSGELD",
      jahr,
      posten: [
        { bezeichnung: "Kabelanschluss", betrag: "183", umlagefaehig: "ja" },
        { bezeichnung: "Hausmeister", betrag: "366", umlagefaehig: "ja" },
        { bezeichnung: "Heizkosten", betrag: "500", umlagefaehig: "ja", kostenart: 4 },
      ],
    });
    return { ed, objekt, wohnung, mv, hausgeld };
  }
  const stand = (id: string) => holeNebenkostenStand(n.viewer.sitzung, id);
  const kabel = (s: Awaited<ReturnType<typeof stand>>) => s.posten.find((p) => p.bezeichnung === "Kabelanschluss")!;
  const entscheide = async (id: string, postenId: string, entscheidung: string) =>
    entscheideStichtag(n.editor.sitzung, id, (await db.abrechnung.findUniqueOrThrow({ where: { id } })).version, { postenId, regel: REGEL, entscheidung });

  it("Stichtag im Zeitraum (2024): Hinweis und Vorschlag, erst der Klick teilt auf; Aktualisieren behält die Grenze, Zurücknehmen stellt her", async () => {
    const { ed, mv } = await wegMitKabel(2024);
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2024" });
    let s = await stand(id);
    expect(kabel(s)).toMatchObject({ betragCent: 18300, stichtage: [{ lage: "darin", stand: "offen", vorschlag: { tageBis: 182, tageGesamt: 366, betragCent: 9100 } }] });
    expect(s.hinweise.some((h) => h.ton === "warnung" && h.text.includes("Kabel-/Breitbandgebühren sind seit dem 1. Juli 2024"))).toBe(true);
    expect(s.abrechnung.umlagefaehigCent).toBe(104900);
    const vorschlagVorher = s.neueVorauszahlung!.jahrCent;

    await entscheide(id, kabel(s).id, "AUFTEILEN");
    s = await stand(id);
    expect(kabel(s)).toMatchObject({ betragCent: 9100, stichtage: [{ stand: "aufgeteilt", vorschlag: null }] });
    expect(kabel(s).zeile!.soGerechnet).toContain("182/366 Tage");
    expect(kabel(s).aufteilungVermerk).toContain("nur bis zum 30.06.2024");
    expect(s.hinweise.some((h) => h.text.includes("BetrKV"))).toBe(false);
    expect(s.abrechnung.umlagefaehigCent).toBe(95700);
    expect(s.abweichungen).toEqual([]);
    // Künftig fällt die Gebühr nicht mehr an: nicht in der neuen Vorauszahlung
    expect(s.neueVorauszahlung!.jahrCent).toBe(vorschlagVorher - 18300);
    await expect(entscheide(id, kabel(s).id, "BESTAETIGT")).rejects.toBeInstanceOf(RegelFehler);

    // geänderte Quelle: „Verteilung aktualisieren“ rechnet neu und behält die Grenze
    await db.abrechnungsposten.updateMany({ where: { abrechnung: { art: "HAUSGELD" }, bezeichnung: "Kabelanschluss" }, data: { betragCent: 36600 } });
    await aktualisiereNebenkosten(ed, id, (await stand(id)).abrechnung.version);
    expect(kabel(await stand(id)).betragCent).toBe(18200);
    // von Hand geändert: Grenze bleibt, solange die Kostenart passt; mit anderer Kostenart entfällt sie
    const v = async () => (await stand(id)).abrechnung.version;
    const eingabe = { postenId: kabel(s).id, bezeichnung: "Kabelanschluss", umlageschluessel: "DIREKT", gesamtbetrag: "183" };
    expect((await setzeNebenkostenPosten(ed, id, await v(), { ...eingabe, kostenart: "15" })).betragCent).toBe(9100);
    await entscheide(id, kabel(s).id, "ZURUECKNEHMEN");
    expect(kabel(await stand(id)).stichtage[0].stand).toBe("offen");
    expect(kabel(await stand(id)).betragCent).toBe(36600);
  });

  it("Teil-Mietzeit: Einzug nach dem Stichtag ist ganz betroffen, Auszug davor gar nicht", async () => {
    const spaet = await wegMitKabel(2024, "2024-09-01");
    const a = await erstelleNebenkostenabrechnung(spaet.ed, spaet.mv.id, { jahr: "2024" });
    const p = kabel(await stand(a.id));
    expect(p.stichtage).toMatchObject([{ lage: "danach", stand: "offen", vorschlag: null }]);
    await expect(entscheide(a.id, p.id, "AUFTEILEN")).rejects.toBeInstanceOf(RegelFehler);
    // Einzug am 01.04.: 91 seiner 275 Tage, das sind 91 von 366 des Jahres
    const frueh = await wegMitKabel(2024, "2024-04-01");
    const b = await erstelleNebenkostenabrechnung(frueh.ed, frueh.mv.id, { jahr: "2024" });
    expect(kabel(await stand(b.id)).stichtage[0].vorschlag).toMatchObject({ tageBis: 91, tageGesamt: 275, betragCent: 4550 });
    const alt = await wegMitKabel(2023);
    const c = await erstelleNebenkostenabrechnung(alt.ed, alt.mv.id, { jahr: "2023" });
    expect(kabel(await stand(c.id)).stichtage).toEqual([]);
  });

  it("ganz nach dem Stichtag (2025): aus der Umlage nehmen rechnet neu und bleibt beim Aktualisieren", async () => {
    const { ed, mv } = await wegMitKabel(2025);
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    const p = kabel(await stand(id));
    expect((await holeAbrechnung(n.viewer.sitzung, id)).stichtage).toMatchObject([{ postenId: p.id, lage: "danach", stand: "offen" }]);
    await entscheide(id, p.id, "NICHT_UMLAGEFAEHIG");
    const s = await stand(id);
    expect(kabel(s)).toMatchObject({ umlagefaehig: false, stichtage: [] });
    expect(s.abrechnung).toMatchObject({ umlagefaehigCent: 86600, nichtUmlagefaehigCent: 18300 });
    await db.abrechnungsposten.updateMany({ where: { abrechnung: { art: "HAUSGELD" }, bezeichnung: "Kabelanschluss" }, data: { betragCent: 20000 } });
    await aktualisiereNebenkosten(ed, id, s.abrechnung.version);
    expect(kabel(await stand(id))).toMatchObject({ umlagefaehig: false, betragCent: 18300 });
  });

  it("Bestätigung an der Hausgeldabrechnung gilt für die Nebenkostenabrechnung; dort aus der Umlage ändert nur die Summen", async () => {
    const { ed, mv, hausgeld } = await wegMitKabel(2025);
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    const quelle = (await holeAbrechnung(ed, hausgeld.id)).stichtage[0];
    expect(quelle).toMatchObject({ lage: "danach", stand: "offen" });
    await expect(entscheide(hausgeld.id, quelle.postenId, "AUFTEILEN")).rejects.toBeInstanceOf(RegelFehler);
    await entscheide(hausgeld.id, quelle.postenId, "BESTAETIGT");
    expect((await holeAbrechnung(ed, hausgeld.id)).stichtage[0].stand).toBe("bestaetigt");
    let s = await stand(id);
    expect(kabel(s).stichtage[0].stand).toBe("quelle");
    expect(s.hinweise.some((h) => h.text.includes("BetrKV"))).toBe(false);
    expect(kabel(s).betragCent).toBe(18300);
    await entscheide(hausgeld.id, quelle.postenId, "ZURUECKNEHMEN");
    s = await stand(id);
    expect(kabel(s).stichtage[0].stand).toBe("offen");
    // Bestätigung am Posten des Mieters selbst: kein Hinweis, Betrag unverändert
    await entscheide(id, kabel(s).id, "BESTAETIGT");
    expect(kabel(await stand(id))).toMatchObject({ betragCent: 18300, stichtage: [{ stand: "bestaetigt" }] });
    await entscheide(hausgeld.id, quelle.postenId, "NICHT_UMLAGEFAEHIG");
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id: hausgeld.id } })).toMatchObject({ gesamtCent: 104900, umlagefaehigCent: 86600, nichtUmlagefaehigCent: 18300 });
  });

  it("versendet: nichts ändert sich, nur ein dezenter Hinweis; Entscheiden abgelehnt", async () => {
    const { ed, mv } = await wegMitKabel(2025);
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    await setzeAbrechnungsStatus(ed, id, (await stand(id)).abrechnung.version, { status: "VERSENDET" });
    const vorher = await db.abrechnung.findUniqueOrThrow({ where: { id }, include: { posten: { orderBy: { id: "asc" } } } });
    const s = await stand(id);
    const hinweis = s.hinweise.filter((h) => h.text.includes("BetrKV"));
    expect(hinweis).toHaveLength(1);
    expect(hinweis[0]).toMatchObject({ ton: "info" });
    expect(hinweis[0].text).toContain("bleibt unverändert");
    // zur Fernablesung nichts mehr
    expect(s.hinweise.some((h) => h.text.startsWith("Heizkosten:"))).toBe(false);
    for (const e of ["BESTAETIGT", "NICHT_UMLAGEFAEHIG"]) await expect(entscheide(id, kabel(s).id, e)).rejects.toBeInstanceOf(RegelFehler);
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id }, include: { posten: { orderBy: { id: "asc" } } } })).toEqual(vorher);
    expect(await db.aufgabe.count({ where: { wohnungId: vorher.wohnungId } })).toBe(0);
  });

  it("freier Posten ohne Quelle: Aufteilung merkt den vollen Betrag", async () => {
    const { ed, wohnung, mv } = await wegMitKabel(2024);
    const a = await legeAbrechnungAn(ed, wohnung.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: mv.id, posten: [{ bezeichnung: "Kabelanschluss", betrag: "36,60", umlagefaehig: "ja", schluessel: "nach Einheiten" }] });
    const p = kabel(await stand(a.id));
    await entscheide(a.id, p.id, "AUFTEILEN");
    expect(await db.abrechnungsposten.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ betragCent: 1820, einheitBetragCent: 3660, schluessel: "nach Einheiten" });
    await entscheide(a.id, p.id, "ZURUECKNEHMEN");
    expect(await db.abrechnungsposten.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ betragCent: 3660, einheitBetragCent: null, umlagefaehigBis: null });
  });

  it("Hauskosten: Hinweis und Bestätigung am Posten, gilt für die Abrechnungen; Aufteilung je Mieter", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Mietshaus", strasse: "Weg 2", plz: "12345", ort: "Musterstadt", weg: "nein" });
    for (const b of ["EG", "OG"]) {
      const w = await legeWohnungAn(ed, objekt.id, { bezeichnung: b, wohnflaecheQm: "50" });
      await legeMietverhaeltnisAn(ed, w.id, { beginn: "2020-01-01", kaltmiete: "500", mieter: [{ name: `Mieter ${b}` }] });
    }
    const h = await legeHauskostenAn(ed, objekt.id, { jahr: 2024, posten: [{ kostenart: 15, bezeichnung: "Kabelanschluss", betrag: "366", umlageschluessel: "WOHNFLAECHE" }] });
    let hs = await holeHauskostenStand(ed, h.id);
    expect(hs.hinweise.join(" ")).toContain("Die Aufteilung schlägt die App in den Nebenkostenabrechnungen der Mieter vor.");
    await erzeugeAbrechnungenAusHauskosten(ed, h.id);
    const [a, b] = await db.abrechnung.findMany({ where: { wohnung: { wohnobjektId: objekt.id } }, orderBy: { id: "asc" } });
    await entscheide(a.id, kabel(await stand(a.id)).id, "AUFTEILEN");
    expect(kabel(await stand(a.id))).toMatchObject({ betragCent: 9100 });
    expect(kabel(await stand(b.id))).toMatchObject({ betragCent: 18300, stichtage: [{ stand: "offen" }] });
    await erzeugeAbrechnungenAusHauskosten(ed, h.id);
    expect(kabel(await stand(a.id)).betragCent).toBe(9100);
    const hp = hs.h.posten[0];
    await entscheideHauspostenStichtag(ed, h.id, hs.h.version, { postenId: hp.id, regel: REGEL, entscheidung: "BESTAETIGT" });
    hs = await holeHauskostenStand(ed, h.id);
    expect(hs.hinweise).toEqual([]);
    expect(hs.stichtage[0].stand).toBe("bestaetigt");
    expect(kabel(await stand(b.id)).stichtage[0].stand).toBe("quelle");
    // In einer versendeten Abrechnung: fest und an den Hauskosten kein Hinweis mehr
    await setzeAbrechnungsStatus(ed, b.id, (await stand(b.id)).abrechnung.version, { status: "VERSENDET" });
    await expect(entscheideHauspostenStichtag(ed, h.id, hs.h.version, { postenId: hp.id, regel: REGEL, entscheidung: "ZURUECKNEHMEN" })).rejects.toBeInstanceOf(RegelFehler);
    expect((await holeHauskostenStand(ed, h.id)).stichtage).toEqual([]);
  });

  it("Prüfpunkt: setzen, Hinweis an den Heizkosten vor und nach dem Stichtag, Rechte, Bearbeiten lässt ihn stehen", async () => {
    const { ed, objekt, mv } = await wegMitKabel(2025);
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    const heizung = async () => (await stand(id)).hinweise.filter((h) => h.text.includes("HeizkostenV"));
    expect(await heizung()).toMatchObject([{ ton: "info", text: expect.stringContaining("nicht beantwortet") }]);
    expect((await stand(id)).posten.filter((p) => p.heizungHinweis).map((p) => p.bezeichnung)).toEqual(["Heizkosten"]);
    await expect(setzeFernablesung(n.viewer.sitzung, objekt.id, objekt.version, { fernablesbar: "JA" })).rejects.toBeInstanceOf(VerbotenFehler);
    const o = await setzeFernablesung(ed, objekt.id, objekt.version, { fernablesbar: "NEIN", fernablesbarAm: "2026-12-20", fernablesbarQuelle: "laut Messdienst" });
    vi.setSystemTime(new Date("2027-01-02T10:00:00Z"));
    expect(await heizung()).toMatchObject([{ ton: "warnung", text: expect.stringContaining("Der Mieter darf seinen Anteil um 3 % kürzen") }]);
    // Die App kürzt nicht
    expect((await stand(id)).posten.find((p) => p.bezeichnung === "Heizkosten")!.betragCent).toBe(50000);
    const p = await aendereWohnobjekt(ed, objekt.id, o.version, { name: "Musterhof", strasse: "Weg 1", plz: "12345", ort: "Musterstadt" });
    expect(await holeFernablesung(n.viewer.sitzung, objekt.id)).toMatchObject({ fernablesbar: "NEIN", fernablesbarQuelle: "laut Messdienst", verbrauchsinfo: null });
    await setzeFernablesung(ed, objekt.id, p.version, { fernablesbar: "JA", verbrauchsinfo: "ja", verbrauchsinfoVon: "Messdienst" });
    expect(await heizung()).toEqual([]);
  });

  it("REST: Prüfpunkt lesen und setzen, andere Felder bleiben; ungültige Antwort 400", async () => {
    const { objekt } = await wegMitKabel(2025);
    const { key } = await neuerKey(n.editor, "WRITE");
    const kopf = { authorization: `Bearer ${key}`, "content-type": "application/json" };
    const ctx = { params: Promise.resolve({ art: "wohnobjekte", id: objekt.id }) };
    const url = `http://localhost/api/v1/wohnobjekte/${objekt.id}`;
    const aendere = (body: unknown) => einzel.PATCH(new Request(url, { method: "PATCH", headers: kopf, body: JSON.stringify(body) }), ctx);
    expect((await aendere({ base_version: objekt.version, fernablesbar: "VIELLEICHT" })).status).toBe(400);
    const r = await aendere({ base_version: objekt.version, fernablesbar: "JA", fernablesbarAm: "2026-12-20", verbrauchsinfo: false });
    expect(r.status).toBe(200);
    const gelesen = (await (await einzel.GET(new Request(url, { headers: kopf }), ctx)).json()).daten;
    expect(gelesen).toMatchObject({ name: "Musterhof", fernablesbar: "JA", fernablesbarAm: "2026-12-20", verbrauchsinfo: false, verbrauchsinfoVon: null });
    const r2 = await aendere({ base_version: gelesen.version, notiz: "x" });
    expect((await r2.json()).daten).toMatchObject({ fernablesbar: "JA", verbrauchsinfo: false, notiz: "x" });
  });
});
