// Datenbank-Tests: Zähler und Zählerstände (Eindeutigkeit, niedrigerer Stand verlangt Notiz, Rechte, Löschsperren).

import { describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { admin, adminKey, hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn, loescheWohnung } from "./wohnungen";
import { aendereZaehler, holeZaehler, legeZaehlerAn, listeZaehler, loescheZaehler } from "./zaehler";
import {
  aendereZaehlerstand,
  holeZaehlerstand,
  legeZaehlerstandAn,
  listeZaehlerstaende,
  loescheZaehlerstand,
  MELDUNG_UEBERGABE_FEST,
} from "./zaehlerstaende";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1", zimmer: "3" });
  return { objekt, wohnung };
}

describe.skipIf(!hatTestDatenbank)("Zähler und Zählerstände (Datenbank)", () => {
  const n = mitNutzern();

  it("legt Zähler an Wohnung und Wohnobjekt an; Einheit nach Art; Nummer je Ort und Art eindeutig", async () => {
    const { objekt, wohnung } = await bestand();
    const strom = await legeZaehlerAn(n.editor.sitzung, { ort: `wohnung:${wohnung.id}`, art: "STROM", nummer: "1ESY123", lage: "Flur" });
    expect(strom).toMatchObject({ wohnungId: wohnung.id, wohnobjektId: null, einheit: "kWh", version: 1 });
    const wasser = await legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, art: "WASSER_KALT", nummer: "1ESY123", einheit: "Liter" });
    expect(wasser.einheit).toBe("Liter");
    const allgemein = await legeZaehlerAn(n.editor.sitzung, { wohnobjektId: objekt.id, art: "STROM", nummer: "1ESY123" });
    expect(allgemein.wohnobjektId).toBe(objekt.id);

    const doppelt = await fehlerVon(legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, art: "STROM", nummer: "1ESY123" }));
    expect(doppelt).toBeInstanceOf(EingabeFehler);
    expect((doppelt as EingabeFehler).feldFehler.nummer).toMatch(/schon/);
    const zweiOrte = await fehlerVon(legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, wohnobjektId: objekt.id, art: "GAS", nummer: "G" }));
    expect(zweiOrte).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(legeZaehlerAn(n.editor.sitzung, { wohnungId: "unbekannt", art: "GAS", nummer: "G" }))).toBeInstanceOf(NichtGefundenFehler);

    // Ändern mit baseVersion; Ort bleibt; Konflikt bei alter Version.
    const geaendert = await aendereZaehler(n.editor.sitzung, strom.id, 1, { art: "STROM", nummer: "1ESY999", ausgebautAm: "2025-12-31", eingebautAm: "2020-01-01" });
    expect(geaendert).toMatchObject({ nummer: "1ESY999", version: 2, wohnungId: wohnung.id });
    expect((await fehlerVon(aendereZaehler(n.editor.sitzung, strom.id, 1, { art: "STROM", nummer: "X" })) as Error).name).toBe("KonfliktFehler");
    const verkehrt = await fehlerVon(aendereZaehler(n.editor.sitzung, strom.id, 2, { art: "STROM", nummer: "X", eingebautAm: "2025-01-01", ausgebautAm: "2024-01-01" }));
    expect((verkehrt as EingabeFehler).feldFehler.ausgebautAm).toBeTruthy();

    expect((await listeZaehler(n.viewer.sitzung, { art: "wohnung", id: wohnung.id })).map((z) => z.art)).toEqual(["WASSER_KALT", "STROM"]);
    expect(await db.auditLog.count({ where: { objektArt: "Zaehler" } })).toBe(4);
  });

  it("Stände: eindeutig je Tag und Quelle, niedrigerer Stand verlangt Notiz, Verbrauch", async () => {
    const { wohnung } = await bestand();
    const z = await legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, art: "GAS", nummer: "G1" });
    const a = await legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-01-01", stand: "1.000,5", quelle: "ABLESUNG" });
    expect(a.stand.toString()).toBe("1000.5");
    await legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-06-01", stand: "1500" });
    const doppelt = await fehlerVon(legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-06-01", stand: "1600", quelle: "MANUELL" }));
    expect((doppelt as EingabeFehler).feldFehler.datum).toMatch(/schon/);
    // Gleicher Tag, andere Quelle: erlaubt.
    await legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-06-01", stand: "1500", quelle: "ABRECHNUNG" });

    const niedriger = await fehlerVon(legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-09-01", stand: "10" }));
    expect((niedriger as EingabeFehler).feldFehler.notiz).toMatch(/niedriger/);
    const getauscht = await legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-09-01", stand: "10", notiz: "Zählertausch" });

    const liste = await listeZaehlerstaende(n.viewer.sitzung, z.id);
    expect(liste.map((s) => [s.stand.toString(), s.verbrauch, s.niedriger])).toEqual([
      ["10", null, true],
      ["1500", "499.5", false],
      ["1500", "499.5", false],
      ["1000.5", null, false],
    ]);
    const z2 = await holeZaehler(n.viewer.sitzung, z.id);
    expect(z2.letzter?.id).toBe(getauscht.id);

    // Ändern: Notiz entfernen geht nicht, solange der Stand niedriger ist.
    const ohneNotiz = await fehlerVon(aendereZaehlerstand(n.editor.sitzung, getauscht.id, 1, { datum: "2024-09-01", stand: "10" }));
    expect((ohneNotiz as EingabeFehler).feldFehler.notiz).toBeTruthy();
    const hoeher = await aendereZaehlerstand(n.editor.sitzung, getauscht.id, 1, { datum: "2024-09-01", stand: "1600" });
    expect(hoeher.version).toBe(2);
    // Quelle UEBERGABE lässt sich nicht von Hand setzen.
    const uebergabe = await fehlerVon(legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2025-01-01", stand: "2000", quelle: "UEBERGABE" }));
    expect((uebergabe as EingabeFehler).feldFehler.quelle).toBeTruthy();
    expect((await holeZaehlerstand(n.viewer.sitzung, a.id)).id).toBe(a.id);
  });

  it("Löschen: Zähler nur ohne Stände, Stände als Unterangabe, Stände aus Übergaben nie; Löschsperren", async () => {
    const { objekt, wohnung } = await bestand();
    const z = await legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, art: "STROM", nummer: "S1" });
    const s = await legeZaehlerstandAn(n.editor.sitzung, z.id, { datum: "2024-01-01", stand: "5" });
    expect(await fehlerVon(loescheZaehler(n.editor.sitzung, z.id))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(loescheWohnung(n.admin.sitzung, wohnung.id))).toBeInstanceOf(RegelFehler);
    expect(((await fehlerVon(loescheWohnung(n.admin.sitzung, wohnung.id))) as Error).message).toMatch(/1 Zähler/);
    expect(await fehlerVon(loescheZaehlerstand(adminKey, s.id))).toBeInstanceOf(VerbotenFehler);
    expect(await loescheZaehlerstand(n.editor.sitzung, s.id)).toEqual({ art: "wohnung", id: wohnung.id });
    expect(await loescheZaehler(n.editor.sitzung, z.id)).toEqual({ art: "wohnung", id: wohnung.id });

    const allgemein = await legeZaehlerAn(n.editor.sitzung, { wohnobjektId: objekt.id, art: "WAERME", nummer: "W" });
    await loescheWohnung(n.admin.sitzung, wohnung.id);
    expect(((await fehlerVon(loescheWohnobjekt(n.admin.sitzung, objekt.id))) as Error).message).toMatch(/1 Zähler/);
    await loescheZaehler(n.editor.sitzung, allgemein.id);
    await loescheWohnobjekt(n.admin.sitzung, objekt.id);

    // Stand aus einer Übergabe (direkt angelegt, wie es der Abschluss tut): weder ändern noch löschen.
    const o2 = await legeWohnobjektAn(admin, { name: "H2", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    const w2 = await legeWohnungAn(admin, o2.id, { bezeichnung: "W2" });
    const mv = await legeMietverhaeltnisAn(admin, w2.id, { beginn: "2024-01-01", kaltmiete: "1", mieter: mieterEingabe });
    const z2 = await legeZaehlerAn(n.editor.sitzung, { wohnungId: w2.id, art: "STROM", nummer: "S" });
    const p = await db.uebergabeprotokoll.create({ data: { mietverhaeltnisId: mv.id, art: "EINZUG", datum: new Date("2024-01-01") } });
    const fest = await db.zaehlerstand.create({
      data: { zaehlerId: z2.id, datum: new Date("2024-01-01"), stand: "1", quelle: "UEBERGABE", uebergabeprotokollId: p.id },
    });
    expect(((await fehlerVon(aendereZaehlerstand(n.editor.sitzung, fest.id, 1, { datum: "2024-01-01", stand: "2" }))) as Error).message).toBe(
      MELDUNG_UEBERGABE_FEST,
    );
    expect(((await fehlerVon(loescheZaehlerstand(n.admin.sitzung, fest.id))) as Error).message).toBe(MELDUNG_UEBERGABE_FEST);
  });

  it("Rechte: VIEWER liest nur, Key-Akteur löscht nicht", async () => {
    const { wohnung } = await bestand();
    const z = await legeZaehlerAn(n.editor.sitzung, { wohnungId: wohnung.id, art: "STROM", nummer: "S1" });
    const v = n.viewer.sitzung;
    for (const p of [
      () => legeZaehlerAn(v, { wohnungId: wohnung.id, art: "GAS", nummer: "X" }),
      () => aendereZaehler(v, z.id, 1, { art: "STROM", nummer: "X" }),
      () => loescheZaehler(v, z.id),
      () => legeZaehlerstandAn(v, z.id, { datum: "2024-01-01", stand: "1" }),
      () => loescheZaehler(adminKey, z.id),
    ]) {
      expect(await fehlerVon(p())).toBeInstanceOf(VerbotenFehler);
    }
    expect(await legeZaehlerstandAn(adminKey, z.id, { datum: "2024-01-01", stand: "1" })).toBeTruthy();
  });
});
