// Server Actions der Aufgaben, Verträge und „Grundsteuer übernehmen“ gegen DATABASE_URL_TEST: Rechte-Nebenwege über
// direkt aufgerufene Actions (ohne Sitzung, als Betrachter, als Mieter) und der Formular-Weg als Bearbeiter. Die
// Sitzung wird nachgebildet; als Mieter lässt die Nachbildung den Akteur bewusst durch, damit die Ablehnung der
// Dienste selbst geprüft wird.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { START } from "@/components/formular/typen";
import { NichtAngemeldetFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAbrechnungAn } from "@/server/dienste/abrechnungen";
import { legeAufgabeAn } from "@/server/dienste/aufgaben";
import { finanzBestand, testDokument } from "@/server/dienste/finanz-test-hilfe";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import { akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "@/server/dienste/test-hilfe";
import { legeVertragAn } from "@/server/dienste/vertraege";
import { uebernimmGrundsteuerAktion } from "../abrechnungen/aktionen";
import { aendereVertragAktion, legeVertragAnAktion, loescheVertragAktion } from "../vertraege/aktionen";
import * as aktionen from "./aktionen";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined, notFound: () => undefined }));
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
  const aufgabe = await legeAufgabeAn(editor, { wohnungId: b.wohnungA.id, titel: "Aufgabe" });
  const vertrag = await legeVertragAn(editor, { wohnungId: b.wohnungA.id, kategorie: "WARTUNG", name: "Vertrag" });
  await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2025", betrag: "300" });
  const nk = await legeAbrechnungAn(editor, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: b.mvA.id });
  return { ...b, aufgabe, vertrag, nk };
}

describe.skipIf(!hatTestDatenbank)("Server Actions der Aufgaben und Verträge (Datenbank)", () => {
  mitLeererDatenbank();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("ohne Sitzung, als Betrachter und als Mieter: nichts angelegt, geändert, übernommen oder gelöscht", async () => {
    const x = await bestand();
    for (const [a, meldung] of [
      [null, /Nicht angemeldet/],
      [viewer, /erst ab der Rolle Bearbeiter/],
      [akteur("MIETER"), /Berechtigung|erst ab der Rolle Bearbeiter/],
    ] as const) {
      sitzung.akteur = a;
      const ergebnisse = [
        await aktionen.legeAufgabeAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, titel: "X" })),
        await aktionen.aendereAufgabeAktion(START, formular({ id: x.aufgabe.id, baseVersion: "1", titel: "X" })),
        await aktionen.setzeAufgabenStatusAktion(START, formular({ id: x.aufgabe.id, baseVersion: "1", status: "ERLEDIGT" })),
        await legeVertragAnAktion(START, formular({ kategorie: "WARTUNG", name: "X" })),
        await aendereVertragAktion(START, formular({ id: x.vertrag.id, baseVersion: "1", kategorie: "WARTUNG", name: "X" })),
        await uebernimmGrundsteuerAktion(START, formular({ id: x.nk.id, baseVersion: "1" })),
      ];
      for (const e of ergebnisse) expect(e).toMatchObject({ status: "fehler", meldung: expect.stringMatching(meldung) });
      expect(await aktionen.loescheAufgabeAktion(START, formular({ id: x.aufgabe.id }))).toMatchObject({ status: "fehler" });
      expect(await loescheVertragAktion(START, formular({ id: x.vertrag.id }))).toMatchObject({ status: "fehler" });
    }
    expect([await db.aufgabe.count(), await db.vertrag.count(), await db.abrechnungsposten.count()]).toEqual([1, 1, 0]);
    expect(await db.aufgabe.findUniqueOrThrow({ where: { id: x.aufgabe.id } })).toMatchObject({ version: 1, status: "OFFEN" });
    expect(await db.auditLog.count({ where: { aktion: { not: "anlegen" } } })).toBe(0);
  });

  it("Bearbeiter: Formular-Weg mit Ort, fremden Bezügen, Statuswechsel in der Zeile, Grundsteuer übernehmen", async () => {
    const x = await bestand();
    const beleg = await testDokument({ wohnungId: x.wohnungB.id });
    sitzung.akteur = editor;
    expect(await aktionen.legeAufgabeAnAktion(START, formular({ ort: "", titel: "X" }))).toMatchObject({
      feldFehler: { ort: expect.stringMatching(/genau einen Ort/) },
    });
    expect(await aktionen.legeAufgabeAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, titel: "X", emailId: "gibtsnicht" }))).toMatchObject({
      feldFehler: { emailId: expect.any(String) },
    });
    expect(
      (await aktionen.legeAufgabeAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, titel: "Neu", mietverhaeltnisId: x.mvA.id, kontaktId: "", status: "", prioritaet: "DRINGEND" })))
        .status,
    ).toBe("ok");
    expect(await db.aufgabe.findFirstOrThrow({ where: { titel: "Neu" } })).toMatchObject({ prioritaet: "DRINGEND", status: "OFFEN", mietverhaeltnisId: x.mvA.id });

    expect((await aktionen.setzeAufgabenStatusAktion(START, formular({ id: x.aufgabe.id, baseVersion: "1", status: "ERLEDIGT" }))).status).toBe("ok");
    expect(await aktionen.setzeAufgabenStatusAktion(START, formular({ id: x.aufgabe.id, baseVersion: "1", status: "OFFEN" }))).toMatchObject({
      status: "fehler",
      meldung: expect.stringMatching(/inzwischen geändert/),
    });

    expect(await legeVertragAnAktion(START, formular({ ort: `wohnung:${x.wohnungA.id}`, kategorie: "WARTUNG", name: "X", dokumentId: beleg.id }))).toMatchObject({
      feldFehler: { dokumentId: expect.stringMatching(/gehört nicht zu diesem Ort/) },
    });
    expect((await legeVertragAnAktion(START, formular({ ort: "", kategorie: "SONSTIGE", name: "Rechtsschutz", umlagefaehig: "nein" }))).status).toBe("ok");

    expect((await uebernimmGrundsteuerAktion(START, formular({ id: x.nk.id, baseVersion: "1" }))).status).toBe("ok");
    expect(await uebernimmGrundsteuerAktion(START, formular({ id: x.nk.id, baseVersion: "2" }))).toMatchObject({
      status: "fehler",
      meldung: expect.stringMatching(/schon aktuell/),
    });
    expect(await db.abrechnungsposten.count({ where: { abrechnungId: x.nk.id } })).toBe(1);

    expect((await aktionen.loescheAufgabeAktion(START, formular({ id: x.aufgabe.id }))).status).toBe("ok");
    expect((await loescheVertragAktion(START, formular({ id: x.vertrag.id }))).status).toBe("ok");
  });
});
