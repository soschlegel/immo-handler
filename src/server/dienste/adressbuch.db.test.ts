// Adressbuch (Paket „kontakte“): alle Quellen, Filter, Seiten ohne Lücke, fremde Eigentümer nur mit Namen (auch in der Suche).
// Dass nichts Fremdes erscheint, prüfen zusätzlich sicht-rechte.db.test.ts und sicht-schnittstellen.db.test.ts.

import { describe, expect, it } from "vitest";
import { leseArten } from "@/lib/kontakte/adressbuch";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { adressbuchOrte, listeAdressbuch, type AdressbuchFilter } from "./adressbuch";
import { legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { bauePruefbestand, ernaAkteur, ERNA } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import * as zugang from "./zugang";

describe.skipIf(!hatTestDatenbank)("Adressbuch (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();

  async function aufbau() {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { o1, w1, w3a } = b.eigen;
    await legeMietverhaeltnisAn(n.admin.sitzung, w1.id, { beginn: "2019-01-01", ende: "2020-12-31", kaltmiete: "500", mieter: [{ name: "Frida Früher", telefon: "0221 555 01-99" }] });
    await legeMietverhaeltnisAn(n.admin.sitzung, w3a.id, { beginn: "2099-01-01", kaltmiete: "500", mieter: [{ name: "Karl Künftig" }] });
    await legeKontaktAn(n.admin.sitzung, { rolle: "HANDWERKER", firma: "Blitz Elektro", gewerke: ["ELEKTRO"], wohnobjektId: o1.id, email: "info@blitz.example" });
    await legeKontaktAn(n.admin.sitzung, { rolle: "VERSORGER", firma: "Stadtwerke Muster", ort: "allgemein" });
    return b;
  }
  const namen = async (a: Parameters<typeof listeAdressbuch>[0], f: AdressbuchFilter = {}) => (await listeAdressbuch(a, f)).eintraege.map((e) => e.anzeige);

  it("alle Quellen in einer Liste nach Nachname bzw. Firma; frühere Mieter ausgeblendet, aber gezählt; Sprung zum Ursprung", async () => {
    const b = await aufbau();
    const a = ernaAkteur(b.ernaId);
    const l = await listeAdressbuch(a);
    expect(l.eintraege.map((e) => [e.anzeige, e.art, e.stand])).toEqual([
      ["Blitz Elektro", "HANDWERKER", null],
      ["Erna Eigen", "EIGENTUEMER", null],
      ["Erik Eigenmieter", "MIETER", "aktuell"],
      ["HV Eigen", "HAUSVERWALTUNG", null],
      ["HV Misch", "HAUSVERWALTUNG", null],
      ["Karl Künftig", "MIETER", "kuenftig"],
      ["Stadtwerke Muster", "VERSORGER", null],
    ]);
    expect(l).toMatchObject({ gesamt: 7, fruehereAusgeblendet: 1 });
    const zu = (name: string) => l.eintraege.find((e) => e.anzeige === name)!;
    expect(zu("Erik Eigenmieter")).toMatchObject({ href: `/mietverhaeltnisse/${b.eigen.mv1.id}`, orte: [{ text: "Eigenhof · E-1" }] });
    expect(zu("Erna Eigen")).toMatchObject({ href: `/eigentuemer/${b.eigen.E.id}`, orte: [{ text: "Eigenhof" }, { text: "Mischhaus · Eigene Einheit" }] });
    expect(zu("HV Eigen").href).toBe(`/hausverwaltungen/${b.eigen.hvEigen.id}`);
    expect(zu("Stadtwerke Muster")).toMatchObject({ allgemein: true, orte: [] });
    expect(await namen(a, { fruehere: true })).toContain("Frida Früher");
  });

  it("Filter: Gruppen, Ort (Objekt mit Einheiten, Einheit mit geerbten Eigentümern, allgemein), Suche in jeder Schreibweise", async () => {
    const b = await aufbau();
    const a = n.viewer.sitzung;
    expect(await namen(a, { arten: leseArten(["handwerker"]).arten, ort: { art: "wohnobjekt", id: b.eigen.o1.id } })).toEqual(["Blitz Elektro"]);
    expect(await namen(a, { ort: { art: "wohnobjekt", id: b.eigen.o1.id } })).toEqual(["Blitz Elektro", "Erna Eigen", "Erik Eigenmieter", "HV Eigen"]);
    // Die Einheit E-1 hat keine eigenen Anteile und erbt Erna vom Objekt; Kontakte des Hauses gehören nicht dazu
    expect(await namen(a, { ort: { art: "wohnung", id: b.eigen.w1.id }, fruehere: true })).toEqual(["Erna Eigen", "Erik Eigenmieter", "Frida Früher"]);
    expect(await namen(a, { allgemein: true })).toEqual(["Stadtwerke Muster"]);
    expect(await namen(a, { suche: "+49 221 55501", fruehere: true })).toEqual(["Frida Früher"]);
    expect(await namen(a, { suche: "KUNFTIG karl" })).toEqual(["Karl Künftig"]);
    expect(await namen(a, { suche: "blitz.example" })).toEqual(["Blitz Elektro"]);
    expect(await listeAdressbuch(a, { suche: "Frida" })).toMatchObject({ gesamt: 0, fruehereAusgeblendet: 1 });
    expect((await adressbuchOrte(ernaAkteur(b.ernaId))).objekte.map((o) => o.name).sort()).toEqual(["Eigenhof", "Mischhaus"]);
  });

  it("Seiten: zusammen genau alle Einträge, ohne Doppelte; hinter dem Ende die letzte Seite", async () => {
    await aufbau();
    const a = n.admin.sitzung;
    const alle = (await listeAdressbuch(a, { fruehere: true, kandidaten: true, proSeite: 200 })).eintraege.map((e) => e.schluessel);
    const seiten: string[] = [];
    for (let seite = 1; seite <= Math.ceil(alle.length / 3); seite++) seiten.push(...(await listeAdressbuch(a, { fruehere: true, kandidaten: true, proSeite: 3, seite })).eintraege.map((e) => e.schluessel));
    expect(seiten).toEqual(alle);
    expect(new Set(alle).size).toBe(alle.length);
    expect(alle.length).toBe((await db.kontakt.count()) + (await db.interessentPerson.count()) + (await db.mieter.count()) + (await db.eigentuemer.count()) + (await db.hausverwaltung.count()));
    expect((await listeAdressbuch(a, { proSeite: 3, seite: 99 })).seite).toBeGreaterThan(1);
  });

  it("fremder Eigentümer an einem lesbaren Ort: nur der Name, und die Suche verrät seine Adresse nicht", async () => {
    const b = await aufbau();
    const z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: true, eigentuemerIds: [b.eigen.E.id], freigaben: [{ wohnobjektId: b.fremd.o2.id, recht: "LESEN" }] });
    const a = ernaAkteur(b.ernaId);
    const fritz = (await listeAdressbuch(a, { arten: ["EIGENTUEMER"] })).eintraege.find((e) => e.id === b.fremd.F.id);
    expect(fritz).toMatchObject({ telefon: null, email: null });
    expect(await namen(a, { arten: ["EIGENTUEMER"], suche: "fritz@fremd.test" })).toEqual([]);
    expect(await namen(n.admin.sitzung, { arten: ["EIGENTUEMER"], suche: "fritz@fremd.test" })).toEqual([b.fremd.F.name]);
  });
});
