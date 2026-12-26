// Datenbank-Tests zum Paket „wissen“: Rechte der Notizen (Rollen, eingeschränkte Sicht, Keys), Notiz ohne Artikel, entfallener Artikel,
// AuditLog ohne Inhalte, Suche über Artikel und Notizen. Mieter: mieter-rechte.db.test.ts.

import { describe, expect, it } from "vitest";
import { leseDatum } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { suche } from "./suche";
import { hatTestDatenbank } from "./test-hilfe";
import { aendereWissenNotiz, darfWissenNotizen, holeWissenArtikel, holeWissenNotiz, legeWissenNotizAn, listeWissenArtikel, listeWissenNotizen, loescheWissenNotiz } from "./wissen";

describe.skipIf(!hatTestDatenbank)("Wissen (Datenbank)", () => {
  const n = mitNutzern();
  const eingeschraenkt = (): Akteur => ({ art: "sitzung", nutzer: { ...n.editor.sitzung.nutzer, eingeschraenkt: true } });
  const key = (scope: "READ" | "WRITE"): Akteur => ({ art: "key", scope, keyPraefix: "immo_test", nutzer: n.editor.sitzung.nutzer });
  const notiz = { artikelId: "kaution", titel: "Sparbuch", text: "Zimtsternbank, Filiale Nord", pruefenAm: "2027-01-31" };

  it("Bearbeiter legt an, ändert mit Version und löscht; das AuditLog nennt weder Titel noch Text", async () => {
    const ed = n.editor.sitzung;
    const neu = await legeWissenNotizAn(ed, notiz);
    expect(neu).toMatchObject({ artikelId: "kaution", titel: "Sparbuch", pruefenAm: leseDatum("2027-01-31"), version: 1, erstelltVonId: n.editor.id });
    const e = await aendereWissenNotiz(ed, neu.id, 1, { ...notiz, text: "Zimtsternbank, Filiale Süd\nzweite Zeile" });
    expect(e).toMatchObject({ version: 2, text: "Zimtsternbank, Filiale Süd\nzweite Zeile" });
    await expect(aendereWissenNotiz(ed, neu.id, 1, notiz)).rejects.toBeInstanceOf(KonfliktFehler);
    await loescheWissenNotiz(ed, neu.id);
    await expect(holeWissenNotiz(ed, neu.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(loescheWissenNotiz(ed, neu.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    const audit = await db.auditLog.findMany({ where: { objektArt: "WissenNotiz" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => a.aktion)).toEqual(["anlegen", "aendern", "loeschen"]);
    expect(audit[1].details).toEqual({ artikelId: "kaution", felder: ["text"] });
    expect(JSON.stringify(audit)).not.toMatch(/Zimtstern|Sparbuch/);
  });

  it("lesen dürfen alle Personen der Verwaltung; schreiben weder Betrachter noch eingeschränkte Bearbeiter; Keys löschen nie", async () => {
    const { id } = await legeWissenNotizAn(n.editor.sitzung, notiz);
    for (const a of [n.admin.sitzung, n.editor.sitzung, n.viewer.sitzung, eingeschraenkt(), key("READ"), key("WRITE")]) {
      expect((await listeWissenNotizen(a)).map((x) => x.id)).toEqual([id]);
      expect((await holeWissenNotiz(a, id)).titel).toBe("Sparbuch");
      expect((await listeWissenArtikel(a)).length).toBeGreaterThan(10);
      expect((await holeWissenArtikel(a, "kaution")).id).toBe("kaution");
    }
    for (const a of [n.viewer.sitzung, eingeschraenkt(), key("READ")]) {
      expect(darfWissenNotizen(a)).toBe(false);
      await expect(legeWissenNotizAn(a, notiz)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(aendereWissenNotiz(a, id, 1, notiz)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(loescheWissenNotiz(a, id)).rejects.toBeInstanceOf(VerbotenFehler);
    }
    expect((await aendereWissenNotiz(key("WRITE"), id, 1, notiz)).version).toBe(2);
    await expect(loescheWissenNotiz(key("WRITE"), id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect([n.admin.sitzung, n.editor.sitzung].map(darfWissenNotizen)).toEqual([true, true]);
  });

  it("Notiz ohne Artikel und mit entfallenem Artikel stehen unter „Sonstiges“; unbekannte Artikel und leere Angaben werden abgelehnt", async () => {
    const ed = n.editor.sitzung;
    const frei = await legeWissenNotizAn(ed, { artikelId: "", titel: "A frei", text: "x", pruefenAm: "" });
    expect(frei).toMatchObject({ artikelId: null, pruefenAm: null });
    await legeWissenNotizAn(ed, notiz);
    const alt = await db.wissenNotiz.create({ data: { artikelId: "frueherer-artikel", titel: "B alt", text: "bleibt" } });
    expect((await listeWissenNotizen(ed, { sonstige: true })).map((x) => x.titel)).toEqual(["A frei", "B alt"]);
    // Bearbeiten lässt den entfallenen Verweis stehen, eine neue Notiz kann ihn nicht bekommen
    expect(await aendereWissenNotiz(ed, alt.id, 1, { artikelId: "frueherer-artikel", titel: "B alt", text: "neu" })).toMatchObject({ artikelId: "frueherer-artikel", text: "neu" });
    for (const falsch of [{ ...notiz, artikelId: "frueherer-artikel" }, { ...notiz, titel: " " }, { ...notiz, text: "" }, { ...notiz, pruefenAm: "31.02.2027" }, { ...notiz, text: "x".repeat(20_001) }]) {
      await expect(legeWissenNotizAn(ed, falsch)).rejects.toBeInstanceOf(EingabeFehler);
    }
    await expect(holeWissenArtikel(ed, "frueherer-artikel")).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(listeWissenArtikel(ed, { thema: "falsch" })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("die Suche findet Artikel und Notizen, auch mit eingeschränkter Sicht, aber nicht mit Ort-Filter", async () => {
    const { id } = await legeWissenNotizAn(n.editor.sitzung, notiz);
    const wissen = async (q: string, a: Akteur = n.viewer.sitzung) => (await suche(a, { q })).gruppen.find((g) => g.quelle === "wissen")?.treffer ?? [];
    const karenz = await wissen("Karenzzeiten"); // Wortform
    expect(karenz[0]).toMatchObject({ id: "jobcenter-angemessene-miete", link: "/wissen/jobcenter-angemessene-miete", untertitel: "Artikel · Vermieten an Leistungsbezieher" });
    expect(karenz[0].auszug?.some((x) => x.treffer)).toBe(true);
    expect((await wissen("Kaution"))[0].id).toBe("kaution");
    for (const a of [n.viewer.sitzung, eingeschraenkt()]) {
      expect(await wissen("Zimtsternbank", a)).toMatchObject([{ id, titel: "Sparbuch", link: `/wissen/kaution#notiz-${id}`, untertitel: expect.stringContaining("Eigene Notiz") }]);
    }
    const o = await db.wohnobjekt.create({ data: { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Musterort" } });
    expect((await suche(n.viewer.sitzung, { q: "Kaution", quelle: "wissen", ort: { art: "wohnobjekt", id: o.id } })).gruppen).toEqual([]);
  });
});
