// Datenbank-Test (Paket „objektseite“): Zahlen an den Reitern des Wohnobjekts.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { legeAufgabeAn } from "./aufgaben";
import { zaehleObjektReiter } from "./objekt-reiter";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

describe.skipIf(!hatTestDatenbank)("Reiter am Wohnobjekt (Datenbank)", () => {
  mitLeererDatenbank();

  it("zählt Einheiten, Dokumente am Objekt und offene Vorgänge (Schäden samt Einheiten)", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    expect(await zaehleObjektReiter(viewer, o.id)).toEqual({ einheiten: 0, dokumente: 0, offeneVorgaenge: 0 });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1" });
    await legeAufgabeAn(editor, { titel: "offen", wohnobjektId: o.id });
    await legeAufgabeAn(editor, { titel: "fertig", wohnobjektId: o.id, status: "ERLEDIGT" });
    await db.schaden.create({ data: { titel: "Rohr", wohnungId: w.id, gemeldetAm: new Date("2026-12-01") } });
    const datei = { kategorie: "SONSTIGES" as const, dateiname: "a.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64) };
    await db.dokument.createMany({ data: [{ ...datei, titel: "am Objekt", wohnobjektId: o.id }, { ...datei, titel: "an der Einheit", wohnungId: w.id }] });
    expect(await zaehleObjektReiter(viewer, o.id)).toEqual({ einheiten: 1, dokumente: 1, offeneVorgaenge: 2 });
  });
});
