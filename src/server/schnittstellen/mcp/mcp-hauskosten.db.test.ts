// MCP-Werkzeuge der Art „hauskosten“ und die neuen Angaben an Abrechnungsposten mit echtem Key über die Route
// (Paket „nebenkosten“): anlegen, lesen (mit Verteilung und Leerstand), ändern, Liste; Lese-Key ohne Schreibwerkzeuge.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import { db } from "@/server/db";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { mitNutzern, neuerKey } from "../test-hilfe";

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}

async function verbinde(key: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}

type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> }; isError?: boolean };
const daten = (r: unknown) => (r as Inhalt).structuredContent?.daten as Record<string, unknown>;

describe.skipIf(!hatTestDatenbank)("MCP hauskosten und Posten-Angaben (Datenbank)", () => {
  const n = mitNutzern();

  it("Schreib-Key legt Hauskosten an, liest die Verteilung, ändert; Abrechnungsposten mit Kostenart und Schlüssel", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "MFH", strasse: "Weg 1", plz: "12345", ort: "Berlin", weg: "nein" });
    const eg = await legeWohnungAn(ed, objekt.id, { bezeichnung: "EG", wohnflaecheQm: "80" });
    const og = await legeWohnungAn(ed, objekt.id, { bezeichnung: "OG", wohnflaecheQm: "20" });
    const mv = await legeMietverhaeltnisAn(ed, eg.id, { beginn: "2020-01-01", kaltmiete: "800", nebenkostenVorauszahlung: "100", mieter: [{ name: "A" }] });

    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const neu = await client.callTool({
      name: "create_hauskosten",
      arguments: { wohnobjektId: objekt.id, jahr: 2025, posten: [{ kostenart: 8, bezeichnung: "Müllabfuhr", betragCent: 100_000, umlageschluessel: "WOHNFLAECHE" }] },
    });
    expect((neu as Inhalt).isError).toBeFalsy();
    const h = daten(neu);
    const posten = (h.posten as { verteilung: { wohnungId: string; art: string; betragCent: number }[] }[])[0];
    // EG 80 % voll vermietet, OG 20 % ganzjährig leer (Leerstand trägt der Vermieter)
    expect(posten.verteilung.map((z) => [z.wohnungId, z.art, z.betragCent])).toEqual([
      [eg.id, "MIETE", 80_000],
      [og.id, "LEER", 20_000],
    ]);

    const geaendert = await client.callTool({
      name: "update_hauskosten",
      arguments: { id: h.id, base_version: h.version, posten: [{ kostenart: 8, bezeichnung: "Müllabfuhr", betragCent: 50_000, umlageschluessel: "EINHEITEN" }] },
    });
    expect((geaendert as Inhalt).isError).toBeFalsy();
    expect(daten(geaendert)).toMatchObject({ version: 2 });
    const gelesen = daten(await client.callTool({ name: "get_hauskosten", arguments: { id: h.id } }));
    expect((gelesen.posten as { betragCent: number; umlageschluessel: string }[])[0]).toMatchObject({ betragCent: 50_000, umlageschluessel: "EINHEITEN" });
    const liste = daten(await client.callTool({ name: "liste_hauskosten", arguments: { wohnobjekt: objekt.id } }));
    expect(liste).toMatchObject({ gesamt: 1 });
    // Heizkosten nicht nach Fläche
    const heiz = (await client.callTool({
      name: "update_hauskosten",
      arguments: { id: h.id, base_version: 2, posten: [{ kostenart: 4, bezeichnung: "Heizung", betragCent: 1, umlageschluessel: "WOHNFLAECHE" }] },
    })) as Inhalt;
    expect(heiz.isError).toBe(true);
    expect(await db.auditLog.count({ where: { objektArt: "Hauskosten", kanal: "KEY" } })).toBe(2);

    // Abrechnungsposten mit Angaben anlegen und lesen; ein Ändern ohne die Angaben behält sie
    const a = daten(
      await client.callTool({
        name: "create_abrechnung",
        arguments: {
          wohnungId: eg.id,
          art: "NEBENKOSTEN",
          jahr: 2025,
          mietverhaeltnisId: mv.id,
          personen: 2,
          posten: [{ bezeichnung: "Wasser", betragCent: 30_000, umlagefaehig: true, kostenart: 2, umlageschluessel: "VERBRAUCH", gesamtbetragCent: 90_000, anteilZaehler: 45.5, anteilNenner: 136.5, aufteilung: "ZAEHLER" }],
        },
      }),
    );
    expect(a).toMatchObject({ personen: 2, posten: [{ kostenart: 2, umlageschluessel: "VERBRAUCH", gesamtbetragCent: 90_000, anteilZaehler: 45.5, anteilNenner: 136.5, aufteilung: "ZAEHLER" }] });
    const b = daten(await client.callTool({ name: "update_abrechnung", arguments: { id: a.id, base_version: a.version, notiz: "geprüft" } }));
    expect(b).toMatchObject({ notiz: "geprüft", posten: [{ kostenart: 2, gesamtbetragCent: 90_000 }] });

    // Paket „kaution2“: Abrechnung EG versendet → EG lässt sich bei einem neuen Posten nicht ausnehmen
    await db.abrechnung.update({ where: { id: a.id as string }, data: { status: "VERSENDET" } });
    const vorher = gelesen.posten as Record<string, unknown>[];
    const bisher = vorher.map(({ id, kostenart, bezeichnung, betragCent, umlageschluessel, einheitIds }) => ({ id, kostenart, bezeichnung, betragCent, umlageschluessel, einheitIds }));
    const nachtrag = async (einheitIds: string[], x: Record<string, unknown> = {}) =>
      (await client.callTool({
        name: "update_hauskosten",
        arguments: { id: h.id, base_version: 2, posten: [...bisher, { kostenart: 17, bezeichnung: "Winterdienst", betragCent: 10_000, umlageschluessel: "EINHEITEN", einheitIds, ...x }] },
      })) as Inhalt;
    const abgelehnt = await nachtrag([og.id]);
    expect(abgelehnt.isError).toBe(true);
    expect(abgelehnt.content.map((c) => c.text).join()).toMatch(/„EG“ lässt sich beim Posten „Winterdienst“ nicht ausnehmen.*„Status ändern“/);
    // Paket „nacharbeit3“: mit Begründung geht es, auch bei 0 über DIREKT; die Antwort nennt sie
    const nullEuro = { umlageschluessel: "DIREKT", einzelbetraegeCent: { [eg.id]: 0, [og.id]: 10_000 } };
    expect((await nachtrag([], nullEuro)).isError).toBe(true);
    const mitGrund = await nachtrag([], { ...nullEuro, ausnahmeBegruendung: "Winterdienst nur für das OG" });
    expect(mitGrund.isError).toBeFalsy();
    expect(daten(mitGrund).posten).toMatchObject([{ ausnahmeBegruendung: null }, { ausnahmeBegruendung: "Winterdienst nur für das OG" }]);
    // PATCH ohne Posten lässt die Begründung stehen
    const notiz = (await client.callTool({ name: "update_hauskosten", arguments: { id: h.id, base_version: 3, notiz: "geprüft" } })) as Inhalt;
    expect(daten(notiz).posten).toMatchObject([{ ausnahmeBegruendung: null }, { ausnahmeBegruendung: "Winterdienst nur für das OG" }]);
    await client.close();

    const { key: leseKey } = await neuerKey(n.viewer, "READ");
    const lesen = await verbinde(leseKey);
    const namen = (await lesen.listTools()).tools.map((t) => t.name);
    expect(namen).toContain("get_hauskosten");
    expect(namen).not.toContain("create_hauskosten");
    await lesen.close();
  });
});
