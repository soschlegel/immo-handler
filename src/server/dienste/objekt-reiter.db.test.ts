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

  it("zählt Einheiten, Dokumente und E-Mails am Objekt, Allgemeinzähler und offene Vorgänge (Schäden samt Einheiten)", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    expect(await zaehleObjektReiter(viewer, o.id)).toEqual({ einheiten: 0, dokumenteUndPost: 0, offeneVorgaenge: 0, zaehler: 0 });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1" });
    await legeAufgabeAn(editor, { titel: "offen", wohnobjektId: o.id });
    await legeAufgabeAn(editor, { titel: "fertig", wohnobjektId: o.id, status: "ERLEDIGT" });
    await db.schaden.create({ data: { titel: "Rohr", wohnungId: w.id, gemeldetAm: new Date("2026-12-01") } });
    const datei = { kategorie: "SONSTIGES" as const, dateiname: "a.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64) };
    await db.dokument.createMany({ data: [{ ...datei, titel: "am Objekt", wohnobjektId: o.id }, { ...datei, titel: "an der Einheit", wohnungId: w.id }] });
    await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "a@example.com", an: "b@example.com", betreff: "x", datum: new Date(), text: "x", wohnobjektId: o.id } });
    await db.zaehler.createMany({ data: [{ art: "STROM", nummer: "1", einheit: "kWh", wohnobjektId: o.id }, { art: "STROM", nummer: "2", einheit: "kWh", wohnungId: w.id }] });
    expect(await zaehleObjektReiter(viewer, o.id)).toEqual({ einheiten: 1, dokumenteUndPost: 2, offeneVorgaenge: 2, zaehler: 1 });
  });
});
