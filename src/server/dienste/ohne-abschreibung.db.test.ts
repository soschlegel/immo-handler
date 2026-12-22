// Paket „hinweise“ gegen DATABASE_URL_TEST: „Bewusst ohne Abschreibung“ an der Einheit (Version, AuditLog, Rechte),
// Wirkung im Steuer-Report, Zurücksetzen beim Anlegen einer Reihe (Einheit und Objekt), Teiländerung über aendereWohnung.

import { describe, expect, it } from "vitest";
import { KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import type { SteuerReport } from "@/lib/steuer-report";
import { legeAbschreibungAn } from "./abschreibungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { ohneAbschreibungStand, setzeOhneAbschreibung } from "./ohne-abschreibung";
import { ladeSteuerReport } from "./steuer-report";
import { admin, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { aendereWohnung, legeWohnungAn } from "./wohnungen";

const anschrift = { strasse: "Lindenweg 1", plz: "12345", ort: "Musterstadt" };

async function objektMitEinheiten(name: string) {
  const objekt = await legeWohnobjektAn(editor, { name, ...anschrift });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const stellplatz = await legeWohnungAn(editor, objekt.id, { bezeichnung: "Stellplatz 1", art: "STELLPLATZ" });
  for (const w of [wohnung, stellplatz]) await legeMietverhaeltnisAn(editor, w.id, { beginn: "2024-01-01", kaltmiete: "50", mieter: mieterEingabe });
  return { objekt, wohnung, stellplatz };
}

const afaFehlt = (r: SteuerReport) => r.pruefen.filter((p) => p.art === "afaFehlt").map((p) => p.wohnungId);

describe.skipIf(!hatTestDatenbank)("Paket „hinweise“: Bewusst ohne Abschreibung (Datenbank)", () => {
  mitLeererDatenbank();

  it("Setzen mit Version und Grund, AuditLog, Wirkung im Report; Entfernen löscht den Grund", async () => {
    const { wohnung, stellplatz } = await objektMitEinheiten("Lindenhof");
    let r = (await ladeSteuerReport(admin, 2025)) as SteuerReport;
    expect(afaFehlt(r)).toEqual([stellplatz.id, wohnung.id]);
    expect(r.pruefen.find((p) => p.wohnungId === stellplatz.id)?.einheitVersion).toBe(1);

    const neu = await setzeOhneAbschreibung(editor, stellplatz.id, 1, { ohneAbschreibung: "ja", ohneAbschreibungGrund: "Stellplatz ohne Gebäudeanteil" });
    expect(neu).toMatchObject({ ohneAbschreibung: true, ohneAbschreibungGrund: "Stellplatz ohne Gebäudeanteil", version: 2 });
    await expect(setzeOhneAbschreibung(editor, stellplatz.id, 1, { ohneAbschreibung: "nein" })).rejects.toBeInstanceOf(KonfliktFehler);
    r = (await ladeSteuerReport(admin, 2025)) as SteuerReport;
    expect(afaFehlt(r)).toEqual([wohnung.id]);
    expect(await ohneAbschreibungStand(viewer, { art: "wohnung", id: stellplatz.id })).toEqual({
      version: 2,
      gesetzt: [{ id: stellplatz.id, bezeichnung: "Stellplatz 1", grund: "Stellplatz ohne Gebäudeanteil" }],
    });

    // Bearbeiten der Stammdaten (Formular schickt die Felder nicht) lässt den Haken stehen
    await aendereWohnung(editor, stellplatz.id, 2, { bezeichnung: "Stellplatz 1", notiz: "Tiefgarage" });
    expect(await db.wohnung.findUnique({ where: { id: stellplatz.id }, select: { ohneAbschreibung: true, version: true } })).toEqual({ ohneAbschreibung: true, version: 3 });

    await setzeOhneAbschreibung(editor, stellplatz.id, 3, { ohneAbschreibung: "nein", ohneAbschreibungGrund: "egal" });
    expect(await db.wohnung.findUnique({ where: { id: stellplatz.id }, select: { ohneAbschreibung: true, ohneAbschreibungGrund: true } })).toEqual({
      ohneAbschreibung: false,
      ohneAbschreibungGrund: null,
    });
    const audit = await db.auditLog.findMany({ where: { objektArt: "Wohnung", objektId: stellplatz.id, aktion: "aendern" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => String((a.details as { ohneAbschreibung?: boolean }).ohneAbschreibung)).sort()).toEqual(["false", "true", "undefined"]);
    expect(JSON.stringify(audit.map((a) => a.details))).not.toContain("Gebäudeanteil");

    await expect(setzeOhneAbschreibung(viewer, wohnung.id, 1, { ohneAbschreibung: "ja" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(setzeOhneAbschreibung(editor, wohnung.id, 1, {})).rejects.toThrow();
  });

  it("Reihe an der Einheit oder am Objekt: Setzen abgelehnt; Anlegen einer Reihe setzt den Haken zurück", async () => {
    const { objekt, wohnung, stellplatz } = await objektMitEinheiten("Birkenhof");
    await setzeOhneAbschreibung(editor, wohnung.id, 1, { ohneAbschreibung: "ja", ohneAbschreibungGrund: "voll abgeschrieben" });
    await setzeOhneAbschreibung(editor, stellplatz.id, 1, { ohneAbschreibung: "ja" });

    await legeAbschreibungAn(editor, { wohnungId: wohnung.id, bezeichnung: "Kauf", bemessung: "100.000", satz: "2", beginn: "2024-01-01" });
    expect(await db.wohnung.findUnique({ where: { id: wohnung.id }, select: { ohneAbschreibung: true, ohneAbschreibungGrund: true, version: true } })).toEqual({
      ohneAbschreibung: false,
      ohneAbschreibungGrund: null,
      version: 3,
    });
    expect(await db.wohnung.findUnique({ where: { id: stellplatz.id }, select: { ohneAbschreibung: true } })).toEqual({ ohneAbschreibung: true });
    await expect(setzeOhneAbschreibung(editor, wohnung.id, 3, { ohneAbschreibung: "ja" })).rejects.toBeInstanceOf(RegelFehler);

    expect(await ohneAbschreibungStand(viewer, { art: "wohnobjekt", id: objekt.id })).toMatchObject({ version: null, gesetzt: [{ id: stellplatz.id }] });
    // Reihe am Objekt gilt für alle Einheiten: Haken am Stellplatz verliert die Wirkung und wird zurückgesetzt
    await legeAbschreibungAn(editor, { wohnobjektId: objekt.id, bezeichnung: "Dach", bemessung: "10.000", satz: "2", beginn: "2024-01-01" });
    expect(await db.wohnung.findUnique({ where: { id: stellplatz.id }, select: { ohneAbschreibung: true } })).toEqual({ ohneAbschreibung: false });
    await expect(setzeOhneAbschreibung(editor, stellplatz.id, 3, { ohneAbschreibung: "ja" })).rejects.toBeInstanceOf(RegelFehler);
    const zurueck = await db.auditLog.findMany({ where: { objektArt: "Wohnung", objektId: { in: [wohnung.id, stellplatz.id] }, aktion: "aendern" } });
    expect(zurueck.filter((a) => (a.details as { anlass?: string }).anlass === "Abschreibung angelegt")).toHaveLength(2);
    expect(afaFehlt((await ladeSteuerReport(admin, 2025)) as SteuerReport)).toEqual([]);
  });

  it("aendereWohnung: Haken setzbar, fehlt = bleibt, false entfernt den Grund", async () => {
    const { wohnung } = await objektMitEinheiten("Eichenhof");
    let w = await aendereWohnung(editor, wohnung.id, 1, { ohneAbschreibung: true, ohneAbschreibungGrund: "Garage" });
    expect(w).toMatchObject({ ohneAbschreibung: true, ohneAbschreibungGrund: "Garage" });
    w = await aendereWohnung(editor, wohnung.id, 2, { notiz: "x" });
    expect(w).toMatchObject({ ohneAbschreibung: true, ohneAbschreibungGrund: "Garage" });
    w = await aendereWohnung(editor, wohnung.id, 3, { ohneAbschreibung: false });
    expect(w).toMatchObject({ ohneAbschreibung: false, ohneAbschreibungGrund: null });
  });
});
