// Datenbank-Test (Paket „co2angaben“): Die Zahlen an den Reitern der Einheit stimmen mit den Listen dahinter überein.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { legeAufgabeAn, listeAufgaben } from "./aufgaben";
import { listeDokumente } from "./dokumente";
import { zaehleEinheitReiter } from "./einheit-reiter";
import { listeEmails } from "./emails";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { listeSchaeden } from "./schaeden";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { holeWohnung, legeWohnungAn } from "./wohnungen";
import { listeZaehler } from "./zaehler";

describe.skipIf(!hatTestDatenbank)("Reiter der Einheit (Datenbank)", () => {
  mitLeererDatenbank();

  it("zählt wie die Listen und nur, was genau an der Einheit liegt", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1" });
    const andere = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 2" });
    expect(await zaehleEinheitReiter(viewer, w.id)).toEqual({ nutzungen: 0, dokumenteUndPost: 0, offeneVorgaenge: 0, zaehler: 0 });

    const mv = await legeMietverhaeltnisAn(editor, w.id, { beginn: "2025-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: [{ name: "Mara Muster" }] });
    await db.selbstnutzung.create({ data: { wohnungId: w.id, beginn: new Date("2020-01-01"), ende: new Date("2024-12-31") } });
    await db.zaehler.createMany({
      data: [
        { art: "STROM", nummer: "1", einheit: "kWh", wohnungId: w.id },
        { art: "STROM", nummer: "0", einheit: "kWh", wohnungId: w.id, ausgebautAm: new Date("2024-01-01") },
        { art: "STROM", nummer: "2", einheit: "kWh", wohnungId: andere.id },
        { art: "STROM", nummer: "3", einheit: "kWh", wohnobjektId: o.id },
      ],
    });
    const datei = { dateiname: "a.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64) };
    await db.dokument.createMany({
      data: [
        { ...datei, kategorie: "SONSTIGES", titel: "an der Einheit", wohnungId: w.id },
        { ...datei, kategorie: "FOTO", titel: "Foto", wohnungId: w.id },
        { ...datei, kategorie: "SONSTIGES", titel: "am Mietverhältnis", mietverhaeltnisId: mv.id },
      ],
    });

    await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "a@example.com", an: "b@example.com", betreff: "x", datum: new Date(), text: "x", mietverhaeltnisId: mv.id } });
    await db.schaden.create({ data: { titel: "Rohr", wohnungId: w.id, gemeldetAm: new Date("2026-12-01") } });
    await legeAufgabeAn(editor, { titel: "offen", wohnungId: w.id });
    await legeAufgabeAn(editor, { titel: "fertig", wohnungId: w.id, status: "ERLEDIGT" });

    const zahlen = await zaehleEinheitReiter(viewer, w.id);
    expect(zahlen).toEqual({ nutzungen: 2, dokumenteUndPost: 2, offeneVorgaenge: 2, zaehler: 2 });
    const ort = { art: "wohnung", id: w.id } as const;
    const [einheit, zaehler, dokumente, emails, schaeden, aufgaben] = await Promise.all([holeWohnung(viewer, w.id), listeZaehler(viewer, ort), listeDokumente(viewer, ort), listeEmails(viewer, { ort }), listeSchaeden(viewer, { ort, status: "offen" }), listeAufgaben(viewer, { ort, status: "offen" })]);
    expect(einheit.mietverhaeltnisse.length + einheit.selbstnutzungen.length).toBe(zahlen.nutzungen);
    expect(zaehler.length).toBe(zahlen.zaehler);
    expect(dokumente.filter((d) => d.kategorie !== "FOTO").length + emails.gesamt).toBe(zahlen.dokumenteUndPost);
    expect(schaeden.gesamt + aufgaben.gesamt).toBe(zahlen.offeneVorgaenge);
  });
});
