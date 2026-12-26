// Datenbank-Test (Paket „mietreiter“): Die Zahlen an den Reitern des Mietverhältnisses stimmen mit den Listen dahinter überein.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { listeAbrechnungen } from "./abrechnungen";
import { legeAufgabeAn, listeAufgaben } from "./aufgaben";
import { listeDokumente } from "./dokumente";
import { listeEmails } from "./emails";
import { listeMails } from "./mail-listen";
import { zaehleMietverhaeltnisReiter } from "./mietverhaeltnis-reiter";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { nebenkostenFristen } from "./nebenkosten-fristen";
import { listeSchaeden } from "./schaeden";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

describe.skipIf(!hatTestDatenbank)("Reiter am Mietverhältnis (Datenbank)", () => {
  mitLeererDatenbank();

  it("zählt wie die Listen und nur, was zu diesem Mietverhältnis gehört", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1" });
    const mv = await legeMietverhaeltnisAn(editor, w.id, { beginn: "2025-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: [{ name: "Mara Muster" }] });
    const id = mv.id;
    expect(await zaehleMietverhaeltnisReiter(viewer, id)).toEqual({ abrechnungen: 0, dokumenteUndPost: 0, offeneVorgaenge: 0 });

    const zeit = { zeitraumVon: new Date("2024-01-01"), zeitraumBis: new Date("2024-12-31") };
    const nk = await db.abrechnung.create({ data: { art: "NEBENKOSTEN", jahr: 2024, ...zeit, wohnungId: w.id, mietverhaeltnisId: id } });
    await db.abrechnung.create({ data: { art: "HAUSGELD", jahr: 2024, ...zeit, wohnungId: w.id } });
    const datei = { kategorie: "SONSTIGES" as const, dateiname: "a.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64) };
    // Das Anschreiben einer Abrechnung steht in der Liste mit darin und zählt mit, andere Belege der Abrechnung nicht.
    await db.dokument.createMany({
      data: [
        { ...datei, titel: "am Mietverhältnis", mietverhaeltnisId: id },
        { ...datei, titel: "Anschreiben", abrechnungId: nk.id, abrechnungsRolle: "ANSCHREIBEN" },
        { ...datei, titel: "Beleg", abrechnungId: nk.id },
        { ...datei, titel: "an der Einheit", wohnungId: w.id },
      ],
    });
    await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "a@example.com", an: "b@example.com", betreff: "x", datum: new Date(), text: "x", mietverhaeltnisId: id } });
    await db.ausgehendeMail.createMany({
      data: [
        { art: "SCHREIBEN", status: "GESENDET", betreff: "x", text: "x", mietverhaeltnisId: id, versuchAm: new Date(), gesendetAm: new Date() },
        { art: "SCHREIBEN", betreff: "Entwurf", text: "x", mietverhaeltnisId: id },
      ],
    });
    await db.schaden.createMany({ data: [{ titel: "Rohr", wohnungId: w.id, mietverhaeltnisId: id, gemeldetAm: new Date("2026-12-01") }, { titel: "ohne Mietverhältnis", wohnungId: w.id, gemeldetAm: new Date("2026-12-01") }] });
    await legeAufgabeAn(editor, { titel: "offen", wohnungId: w.id, mietverhaeltnisId: id });
    await legeAufgabeAn(editor, { titel: "fertig", wohnungId: w.id, mietverhaeltnisId: id, status: "ERLEDIGT" });
    await legeAufgabeAn(editor, { titel: "an der Einheit", wohnungId: w.id });

    const zahlen = await zaehleMietverhaeltnisReiter(viewer, id);
    expect(zahlen).toEqual({ abrechnungen: 1, dokumenteUndPost: 4, offeneVorgaenge: 2 });
    const ort = { art: "mietverhaeltnis", id } as const;
    const [abrechnungen, dokumente, emails, mails, schaeden, aufgaben] = await Promise.all([
      listeAbrechnungen(viewer, { mietverhaeltnisId: id }),
      listeDokumente(viewer, ort, { mitSchreiben: true }),
      listeEmails(viewer, { ort }),
      listeMails(viewer, { mietverhaeltnisId: id }),
      listeSchaeden(viewer, { mietverhaeltnisId: id, status: "offen" }),
      listeAufgaben(viewer, { mietverhaeltnisId: id, status: "offen" }),
    ]);
    expect([abrechnungen.length, dokumente.length + emails.gesamt + mails.gesamt, schaeden.gesamt + aufgaben.gesamt]).toEqual([1, 4, 2]);
    expect(aufgaben.eintraege.map((a) => a.titel)).toEqual(["offen"]);
  });

  it("Frist der Nebenkostenabrechnung nur für das eine Mietverhältnis", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const mvs = [];
    for (const name of ["A", "B"]) {
      const w = await legeWohnungAn(editor, o.id, { bezeichnung: name });
      mvs.push(await legeMietverhaeltnisAn(editor, w.id, { beginn: "2025-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: [{ name }] }));
    }
    const stichtag = new Date("2026-06-01");
    expect(await nebenkostenFristen(viewer, stichtag)).toHaveLength(2);
    expect((await nebenkostenFristen(viewer, stichtag, mvs[1].id)).map((f) => [f.mietverhaeltnisId, f.jahr])).toEqual([[mvs[1].id, 2025]]);
  });
});
