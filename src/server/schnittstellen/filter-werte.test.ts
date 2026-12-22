import { describe, expect, it } from "vitest";
import { EingabeFehler } from "@/server/access/fehler";
import type { FilterDef } from "./arten";
import { leseFilterWerte } from "./filter-werte";
import { leseJsonRumpf } from "./json-rumpf";

const DEFS: FilterDef[] = [
  { name: "wohnung", typ: "id", beschreibung: "" },
  { name: "suche", typ: "text", beschreibung: "" },
  { name: "aktuell", typ: "boolean", beschreibung: "" },
  { name: "offset", typ: "zahl", beschreibung: "" },
];

function fehler(f: () => unknown): Record<string, string> {
  try {
    f();
  } catch (e) {
    if (e instanceof EingabeFehler) return e.feldFehler;
  }
  return {};
}

describe("Filterwerte für REST und MCP", () => {
  it("REST (Texte aus der Adresse) und MCP (getypte Werte) ergeben dasselbe; Texte getrimmt", () => {
    const rest = leseFilterWerte(DEFS, new URLSearchParams("wohnung=%20w1%20&aktuell=1&offset=5&suche=Bad"));
    const mcp = leseFilterWerte(DEFS, Object.entries({ wohnung: " w1 ", aktuell: true, offset: 5, suche: "Bad", fehlt: undefined }));
    expect(rest).toEqual({ wohnung: "w1", aktuell: true, offset: 5, suche: "Bad" });
    expect(mcp).toEqual(rest);
  });

  it("deutsche Meldungen für leere, falsche und unbekannte Werte", () => {
    expect(fehler(() => leseFilterWerte(DEFS, Object.entries({ wohnung: "  ", suche: "", aktuell: "ja", offset: -1, x: "1" })))).toEqual({
      wohnung: "Bitte eine Id angeben.",
      suche: "Bitte einen Wert angeben.",
      aktuell: "Bitte true oder false angeben.",
      offset: "Bitte eine ganze Zahl ≥ 0 angeben.",
      x: "Unbekannter Filter.",
    });
    expect(fehler(() => leseFilterWerte(DEFS, Object.entries({ offset: 1.5 })))).toEqual({ offset: "Bitte eine ganze Zahl ≥ 0 angeben." });
  });
});

describe("JSON-Rumpf begrenzt", () => {
  const anfrage = (body: string, kopf: Record<string, string> = {}) => new Request("http://x/", { method: "POST", body, headers: kopf });

  it("liest gültiges JSON; zu groß (angegeben oder gelesen) und kein JSON → EingabeFehler", async () => {
    expect(await leseJsonRumpf(anfrage('{"a":1}'), 100)).toEqual({ a: 1 });
    await expect(leseJsonRumpf(anfrage("x".repeat(101)), 100)).rejects.toThrow("Die Anfrage ist zu groß.");
    await expect(leseJsonRumpf(anfrage("{}", { "content-length": "5000" }), 100)).rejects.toThrow("Die Anfrage ist zu groß.");
    await expect(leseJsonRumpf(anfrage("{"), 100)).rejects.toThrow("Ungültiges JSON.");
    // Grenze in Bytes: Umlaute zählen doppelt.
    await expect(leseJsonRumpf(anfrage(`"${"ä".repeat(60)}"`), 100)).rejects.toThrow("Die Anfrage ist zu groß.");
  });
});
