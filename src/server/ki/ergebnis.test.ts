// Das JSON-Schema muss für beide Aufrufwege gültig bleiben: Anthropic (output_config.format json_schema) und
// OpenAI-kompatibel (response_format json_schema, strict). Strikt heißt: jedes Objekt nennt alle Eigenschaften
// in `required` und verbietet weitere; nur Schlüsselwörter, die beide unterstützen.

import { describe, expect, it } from "vitest";
import { KI_ANWEISUNG, KI_JSON_SCHEMA, kiErgebnisSchema } from "./ergebnis";

const ERLAUBT = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "description"]);

function pruefeStrikt(knoten: unknown, pfad: string, fehler: string[]) {
  if (typeof knoten !== "object" || knoten === null) return;
  const s = knoten as Record<string, unknown>;
  for (const k of Object.keys(s)) if (!ERLAUBT.has(k)) fehler.push(`${pfad}: Schlüsselwort ${k}`);
  const typ = Array.isArray(s.type) ? s.type : [s.type];
  if (typ.includes("object")) {
    const props = Object.keys((s.properties ?? {}) as object);
    const pflicht = (s.required ?? []) as string[];
    if (s.additionalProperties !== false) fehler.push(`${pfad}: additionalProperties nicht false`);
    for (const p of props) if (!pflicht.includes(p)) fehler.push(`${pfad}.${p}: nicht in required`);
    for (const p of pflicht) if (!props.includes(p)) fehler.push(`${pfad}.${p}: required ohne Eigenschaft`);
    for (const [name, kind] of Object.entries((s.properties ?? {}) as object)) pruefeStrikt(kind, `${pfad}.${name}`, fehler);
  }
  if (s.items) pruefeStrikt(s.items, `${pfad}[]`, fehler);
  if (s.enum && !typ.includes("string")) fehler.push(`${pfad}: enum ohne type string`);
}

describe("KI_JSON_SCHEMA", () => {
  it("ist strikt (alle Eigenschaften Pflicht, keine weiteren, nur gemeinsame Schlüsselwörter)", () => {
    const fehler: string[] = [];
    pruefeStrikt(KI_JSON_SCHEMA, "$", fehler);
    expect(fehler).toEqual([]);
  });

  it("enthält die Felder für Abrechnungsteile, und eine vollständige Antwort besteht das Zod-Schema", () => {
    for (const feld of ["dokumentArt", "messdienst", "co2KostenGesamt", "co2AnteilVermieterProzent", "co2AnteilVermieterBetrag"]) {
      expect(KI_JSON_SCHEMA.required).toContain(feld);
    }
    const antwort = {
      art: "NEBENKOSTEN",
      dokumentArt: "HEIZKOSTENABRECHNUNG",
      titel: "Heizkosten 2025",
      jahr: 2025,
      zeitraumVon: "2025-01-01",
      zeitraumBis: "2025-12-31",
      absender: "Metrona",
      gesamtbetrag: 900,
      umlagefaehig: 900,
      nichtUmlagefaehig: 0,
      vorauszahlungen: null,
      ergebnis: null,
      messdienst: "Metrona",
      co2KostenGesamt: 120,
      co2AnteilVermieterProzent: 40,
      co2AnteilVermieterBetrag: 48,
      ruecklageZufuehrung: null,
      ruecklageEntnahme: null,
      posten: [{ bezeichnung: "Heizung", betrag: 900, umlagefaehig: true, schluessel: "Verbrauch" }],
      hinweise: null,
      zusammenfassung: "Heizkosten.",
    };
    expect(Object.keys(antwort).sort()).toEqual([...KI_JSON_SCHEMA.required].sort());
    expect(kiErgebnisSchema.safeParse(antwort).success).toBe(true);
  });

  it("die Anweisung erklärt, wo die CO2-Werte stehen", () => {
    expect(KI_ANWEISUNG).toMatch(/Kohlendioxidkostenaufteilungsgesetz/);
    expect(KI_ANWEISUNG).toMatch(/kg CO2 je m²/);
    expect(KI_ANWEISUNG).toMatch(/Anteil Vermieter/);
  });
});
