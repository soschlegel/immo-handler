// Server Actions der Finanzen gegen DATABASE_URL_TEST: Rechte-Nebenwege über direkt aufgerufene Actions
// (ohne Sitzung, als Betrachter, als Mieter, manipulierte Ids). Die Sitzung wird hier nachgebildet; als Mieter
// lässt die Nachbildung den Akteur bewusst durch, damit die Ablehnung der Dienste selbst geprüft wird.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { START } from "@/components/formular/typen";
import { NichtAngemeldetFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeDarlehenAn } from "@/server/dienste/darlehen";
import { finanzBestand, testDokument } from "@/server/dienste/finanz-test-hilfe";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { akteur, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "@/server/dienste/test-hilfe";
import * as aktionen from "./aktionen";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    return sitzung.akteur;
  },
}));

function formular(werte: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(werte)) f.set(k, v);
  return f;
}

async function bestand() {
  const b = await finanzBestand(editor);
  const darlehen = await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Bank", betrag: "1000" });
  const grundsteuer = await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2025", betrag: "300" });
  const buchung = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2025-01-03" });
  return { ...b, darlehen, grundsteuer, buchung };
}

describe.skipIf(!hatTestDatenbank)("Server Actions der Finanzen (Datenbank)", () => {
  mitLeererDatenbank();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("ohne Sitzung, als Betrachter und als Mieter: nichts angelegt, geändert oder gelöscht", async () => {
    const x = await bestand();
    const buchung = { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2025-02-01" };
    for (const [a, meldung] of [
      [null, /Nicht angemeldet/],
      [viewer, /erst ab der Rolle Bearbeiter/],
      [akteur("MIETER"), /Berechtigung|erst ab der Rolle Bearbeiter/],
    ] as const) {
      sitzung.akteur = a;
      const ergebnisse = [
        await aktionen.legeDarlehenAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, bank: "X", betrag: "1" })),
        await aktionen.aendereDarlehenAktion(START, formular({ id: x.darlehen.id, baseVersion: "1", bank: "X", betrag: "1" })),
        await aktionen.loescheDarlehenAktion(START, formular({ id: x.darlehen.id })),
        await aktionen.legeGrundsteuerAnAktion(START, formular({ wohnungId: x.wohnungB.id, jahr: "2025", betrag: "1" })),
        await aktionen.aendereGrundsteuerAktion(START, formular({ id: x.grundsteuer.id, baseVersion: "1", jahr: "2025", betrag: "1" })),
        await aktionen.loescheGrundsteuerAktion(START, formular({ id: x.grundsteuer.id })),
        await aktionen.legeBuchungAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, ...buchung })),
        await aktionen.aendereBuchungAktion(START, formular({ id: x.buchung.id, baseVersion: "1", ...buchung })),
        await aktionen.loescheBuchungAktion(START, formular({ id: x.buchung.id })),
      ];
      for (const e of ergebnisse) expect(e).toMatchObject({ status: "fehler" });
      for (const e of ergebnisse.filter((_, i) => i % 3 !== 2)) {
        expect(e).toMatchObject({ meldung: expect.stringMatching(meldung) });
      }
    }
    expect([await db.darlehen.count(), await db.grundsteuer.count(), await db.buchung.count()]).toEqual([1, 1, 1]);
    expect(await db.buchung.findUniqueOrThrow({ where: { id: x.buchung.id } })).toMatchObject({ version: 1, betragCent: 85000 });
    expect(await db.auditLog.count({ where: { aktion: { not: "anlegen" } } })).toBe(0);
  });

  it("Bearbeiter: Formular-Weg mit Ort, fremdem Mietverhältnis, fremdem Beleg, Vorgabe steuerrelevant; Ort beim Ändern fest", async () => {
    const x = await bestand();
    const mvB = await legeMietverhaeltnisAn(editor, x.wohnungB.id, { beginn: "2021-01-01", kaltmiete: "700", mieter: mieterEingabe });
    const belegB = await testDokument({ wohnungId: x.wohnungB.id });
    sitzung.akteur = editor;
    const basis = { ort: `wohnung:${x.wohnungA.id}`, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2025-02-03" };

    expect(await aktionen.legeBuchungAnAktion(START, formular({ ...basis, mietverhaeltnisId: mvB.id }))).toMatchObject({
      status: "fehler",
      feldFehler: { mietverhaeltnisId: expect.stringMatching(/gehört nicht zu dieser Wohnung/) },
    });
    expect(await aktionen.legeBuchungAnAktion(START, formular({ ...basis, dokumentId: belegB.id }))).toMatchObject({
      status: "fehler",
      feldFehler: { dokumentId: expect.stringMatching(/gehört nicht zu diesem Ort/) },
    });
    expect(await aktionen.legeBuchungAnAktion(START, formular({ ...basis, ort: "" }))).toMatchObject({
      status: "fehler",
      feldFehler: { ort: expect.stringMatching(/genau einen Ort/) },
    });
    // Schalter wie im Formular: verstecktes „nein“ bzw. „ja“; ohne Angabe die Vorgabe
    expect((await aktionen.legeBuchungAnAktion(START, formular({ ...basis, mietverhaeltnisId: x.mvA.id, steuerrelevant: "nein" }))).status).toBe("ok");
    expect(
      (await aktionen.legeBuchungAnAktion(START, formular({ ...basis, art: "AUSGABE", kategorie: "TILGUNG", mietverhaeltnisId: "" }))).status,
    ).toBe("ok");
    const neu = await db.buchung.findMany({ where: { datum: new Date("2025-02-03T00:00:00Z") }, orderBy: { erstelltAm: "asc" } });
    expect(neu.map((b) => [b.kategorie, b.steuerrelevant, b.mietverhaeltnisId])).toEqual([
      ["MIETE", false, x.mvA.id],
      ["TILGUNG", false, null],
    ]);

    const ae = await aktionen.aendereBuchungAktion(
      START,
      formular({ id: x.buchung.id, baseVersion: "1", ...basis, ort: `wohnung:${x.wohnungB.id}`, wohnungId: x.wohnungB.id, betrag: "900" }),
    );
    expect(ae.status).toBe("ok");
    expect(await db.buchung.findUniqueOrThrow({ where: { id: x.buchung.id } })).toMatchObject({ wohnungId: x.wohnungA.id, betragCent: 90000 });
    expect(await aktionen.aendereBuchungAktion(START, formular({ id: x.buchung.id, baseVersion: "1", ...basis }))).toMatchObject({
      status: "fehler",
      meldung: expect.stringMatching(/inzwischen geändert/),
    });

    expect((await aktionen.loescheBuchungAktion(START, formular({ id: x.buchung.id }))).status).toBe("ok");
    expect((await aktionen.loescheDarlehenAktion(START, formular({ id: x.darlehen.id }))).status).toBe("ok");
    expect((await aktionen.loescheGrundsteuerAktion(START, formular({ id: x.grundsteuer.id }))).status).toBe("ok");
    expect([await db.darlehen.count(), await db.grundsteuer.count(), await db.buchung.count()]).toEqual([0, 0, 2]);
  });
});
