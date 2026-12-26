// CO2-Angaben und Hinweise der Abrechnung (Paket „co2angaben“) gegen DATABASE_URL_TEST: Hinweis, „trifft nicht zu“ mit Rücknahme, versendet
// unverändert, dieselben Hinweise über REST und das MCP-Werkzeug get_abrechnung. Uhr fest.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereAbrechnung, holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "@/server/dienste/abrechnungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { aktualisiereNebenkosten, erstelleNebenkostenabrechnung, holeNebenkostenStand } from "@/server/dienste/nebenkosten";
import { entscheideCo2Angaben } from "@/server/dienste/stichtage";
import { akteur, hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { mitNutzern, neuerKey } from "../test-hilfe";

interface HinweisAussen {
  kennung: string;
  art: string;
  text: string;
  posten: { id: string; bezeichnung: string }[];
}

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}

describe.skipIf(!hatTestDatenbank)("CO2-Angaben und Hinweise der Abrechnung (Datenbank)", () => {
  const n = mitNutzern();
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function bestand(jahr = 2025, zeitraum: Record<string, string> = {}, beginn = "2020-01-01") {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Musterhof", strasse: "Weg 1", plz: "12345", ort: "Musterstadt", weg: "ja" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "60" });
    const mv = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn, kaltmiete: "600", nebenkostenVorauszahlung: "100", mieter: [{ name: "Mia Muster" }] });
    const hausgeld = await legeAbrechnungAn(ed, wohnung.id, {
      art: "HAUSGELD",
      jahr,
      ...zeitraum,
      posten: [
        { bezeichnung: "Kabelanschluss", betrag: "120", umlagefaehig: "ja", kostenart: 15 },
        { bezeichnung: "Heizung", betrag: "500", umlagefaehig: "ja", kostenart: 4 },
        { bezeichnung: "Warmwasser", betrag: "200", umlagefaehig: "ja", kostenart: 5 },
      ],
    });
    return { ed, wohnung, mv, hausgeld };
  }
  const stand = (id: string) => holeNebenkostenStand(n.viewer.sitzung, id);
  const co2Hinweise = async (id: string) => (await stand(id)).hinweise.filter((h) => h.kennung === "CO2_ANGABEN");
  const version = async (id: string) => (await db.abrechnung.findUniqueOrThrow({ where: { id } })).version;
  const entscheide = async (id: string, e: object) => entscheideCo2Angaben(n.editor.sitzung, id, await version(id), e);

  it("Hinweis an beiden Heizposten; „trifft nicht zu“ überlebt Neurechnen und Bearbeiten, ändert keinen Betrag und ist rücknehmbar", async () => {
    const { ed, mv } = await bestand();
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    let s = await stand(id);
    const heiz = s.posten.filter((p) => p.kostenart !== 15).map((p) => p.id);
    expect(s.co2).toMatchObject({ stand: "offen", postenIds: heiz });
    expect(await co2Hinweise(id)).toMatchObject([{ ton: "warnung", postenIds: heiz }]);
    expect((await holeAbrechnung(n.viewer.sitzung, id)).co2).toEqual(s.co2);

    await expect(entscheide(id, { entscheidung: "TRIFFT_NICHT_ZU" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(entscheide(id, { entscheidung: "TRIFFT_NICHT_ZU", grund: "ANDERER", text: " " })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(entscheideCo2Angaben(ed, id, 99, { entscheidung: "TRIFFT_NICHT_ZU", grund: "SELBSTVERSORGER" })).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(entscheideCo2Angaben(n.viewer.sitzung, id, 1, { entscheidung: "ZURUECKNEHMEN" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(entscheideCo2Angaben(akteur("EDITOR", "key"), id, 1, { entscheidung: "ZURUECKNEHMEN" })).rejects.toBeInstanceOf(VerbotenFehler);

    const vorher = await db.abrechnung.findUniqueOrThrow({ where: { id } });
    const nachher = await entscheide(id, { entscheidung: "TRIFFT_NICHT_ZU", grund: "KEIN_CO2_BRENNSTOFF", text: "Wärmepumpe" });
    expect(nachher).toEqual({ ...vorher, co2AusnahmeGrund: "KEIN_CO2_BRENNSTOFF", co2AusnahmeText: "Wärmepumpe", version: vorher.version + 1, geaendertAm: nachher.geaendertAm });
    expect(await co2Hinweise(id)).toEqual([]);

    await db.abrechnungsposten.updateMany({ where: { abrechnung: { art: "HAUSGELD" }, bezeichnung: "Heizung" }, data: { betragCent: 60_000 } });
    await aktualisiereNebenkosten(ed, id, await version(id));
    s = await stand(id);
    expect(s.posten.find((p) => p.bezeichnung === "Heizung")!.betragCent).toBe(60_000);
    expect(s.co2).toMatchObject({ stand: "trifft_nicht_zu", begruendung: expect.stringContaining("Wärmepumpe") });
    await aendereAbrechnung(ed, id, await version(id), { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: mv.id, notiz: "x", posten: s.posten.map((p) => ({ id: p.id, bezeichnung: p.bezeichnung, betrag: String(p.betragCent / 100), umlagefaehig: "ja", kostenart: p.kostenart })) });
    expect((await stand(id)).co2!.stand).toBe("trifft_nicht_zu");

    await entscheide(id, { entscheidung: "ZURUECKNEHMEN" });
    expect(await co2Hinweise(id)).toHaveLength(1);
    // eingetragene Angaben schließen den Hinweis
    await db.abrechnung.update({ where: { id }, data: { co2KostenCent: 6_000, co2AnteilVermieterProzent: 40 } });
    expect((await stand(id)).co2).toBeNull();
    await expect(entscheide(id, { entscheidung: "TRIFFT_NICHT_ZU", grund: "SELBSTVERSORGER" })).rejects.toBeInstanceOf(RegelFehler);
  });

  it("maßgeblich ist der Zeitraum der Kosten: Einzug 2023 in einen Zeitraum, der 2022 begann, ist nicht betroffen", async () => {
    const { ed, mv } = await bestand(2022, { zeitraumVon: "2022-07-01", zeitraumBis: "2023-06-30" }, "2023-03-01");
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2022" });
    const a = await db.abrechnung.findUniqueOrThrow({ where: { id } });
    expect(a.zeitraumVon).toEqual(new Date("2023-03-01"));
    expect((await stand(id)).co2).toBeNull();
    expect((await holeAbrechnung(ed, id)).co2).toBeNull();
    const spaeter = await bestand(2023, {}, "2023-03-01");
    const b = await erstelleNebenkostenabrechnung(spaeter.ed, spaeter.mv.id, { jahr: "2023" });
    expect((await stand(b.id)).co2).toMatchObject({ stand: "offen" });
  });

  it("versendet: nur dezenter Hinweis, nichts lässt sich entscheiden", async () => {
    const { ed, mv } = await bestand();
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    await setzeAbrechnungsStatus(ed, id, await version(id), { status: "VERSENDET" });
    const vorher = await db.abrechnung.findUniqueOrThrow({ where: { id }, include: { posten: true } });
    expect(await co2Hinweise(id)).toMatchObject([{ ton: "info", text: expect.stringContaining("schon versendet und bleibt unverändert") }]);
    await expect(entscheide(id, { entscheidung: "TRIFFT_NICHT_ZU", grund: "SELBSTVERSORGER" })).rejects.toBeInstanceOf(RegelFehler);
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id }, include: { posten: true } })).toEqual(vorher);
  });

  it("get_abrechnung (MCP) und REST nennen dieselben Hinweise wie die Oberfläche, mit Kennung und Posten; Lese-Key genügt", async () => {
    const { ed, mv, hausgeld } = await bestand();
    const { id } = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    const s = await stand(id);
    const { key } = await neuerKey(n.viewer, "READ");
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    expect((await client.listTools()).tools.find((t) => t.name === "get_abrechnung")!.description).toContain("CO2-Angaben");
    const lies = async (abrechnung: string) => ((await client.callTool({ name: "get_abrechnung", arguments: { id: abrechnung } })) as { structuredContent?: { daten?: { hinweise: HinweisAussen[] } } }).structuredContent!.daten!.hinweise;
    const hinweise = await lies(id);
    expect(hinweise.map((h) => [h.kennung, h.art, h.text])).toEqual(s.hinweise.map((h) => [h.kennung, h.ton, h.text]));
    const posten = (kennung: string) => hinweise.find((h) => h.kennung === kennung)?.posten.map((p) => p.bezeichnung);
    expect(posten("STICHTAG")).toEqual(["Kabelanschluss"]);
    expect(posten("CO2_ANGABEN")).toEqual(["Heizung", "Warmwasser"]);
    expect(posten("FERNABLESUNG")).toEqual(["Heizung", "Warmwasser"]);
    // Hausgeldabrechnung: nur der Stichtag
    expect((await lies(hausgeld.id)).map((h) => [h.kennung, h.posten[0].bezeichnung])).toEqual([["STICHTAG", "Kabelanschluss"]]);
    await client.close();

    const rest = await einzel.GET(new Request(`http://localhost/api/v1/abrechnungen/${id}`, { headers: { authorization: `Bearer ${key}` } }), { params: Promise.resolve({ art: "abrechnungen", id }) });
    expect((await rest.json()).daten.hinweise).toEqual(hinweise);
  });
});
