// Datenbank-Test: Die Finanzierungsübersicht gibt ihren Platz für Exporte auch dann frei, wenn zwischen den Bildern und
// dem PDF etwas scheitert (hier nachgestellt über eine werfende Formatierung).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { plaetze } from "@/server/last/plaetze";
import { erzeugeFinanzierungsuebersicht } from "./finanzierungsuebersicht";
import { legeKandidatAn } from "./kaufkandidaten";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";

vi.mock("@/lib/kaufrechner/format", async (original) => ({
  ...(await original<typeof import("@/lib/kaufrechner/format")>()),
  formatiereFaktor: () => {
    throw new Error("Formatierung gescheitert");
  },
}));

describe.skipIf(!hatTestDatenbank)("Finanzierungsübersicht: Platz für Exporte (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-platz-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("gibt den Platz frei, wenn zwischen Bildern und PDF etwas wirft", async () => {
    const k = await legeKandidatAn(editor, { name: "Parkblick", strasse: "Parkweg 3", plz: "04109", ort: "Leipzig", wohnflaecheQm: "72", kaufpreis: "250000", kaltmiete: "900" });
    const vorher = plaetze.export.frei;
    await expect(erzeugeFinanzierungsuebersicht(editor, k.szenario.id, {})).rejects.toThrow("Formatierung gescheitert");
    expect(plaetze.export.frei).toBe(vorher);
  });
});
