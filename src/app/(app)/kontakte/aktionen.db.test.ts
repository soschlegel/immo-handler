// Server Actions der Kontakte gegen DATABASE_URL_TEST: Rechte-Nebenwege über direkt aufgerufene Actions
// (ohne Sitzung, als Betrachter, manipulierte Ids). Die Sitzung wird hier nachgebildet.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { START } from "@/components/formular/typen";
import { NichtAngemeldetFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "@/server/dienste/test-hilfe";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { aendereKontaktAktion, legeKontaktAnAktion, loescheKontaktAktion } from "./aktionen";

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
  const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2020-01-01", kaltmiete: "850", mieter: mieterEingabe });
  const k = await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "Klaus" });
  return { objekt, mv, k };
}

describe.skipIf(!hatTestDatenbank)("Server Actions der Kontakte (Datenbank)", () => {
  mitLeererDatenbank();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  it("ohne Sitzung und als Betrachter: nichts angelegt, geändert oder gelöscht", async () => {
    const { objekt, k } = await bestand();
    for (const [akteur, meldung] of [
      [null, /Nicht angemeldet/],
      [viewer, /erst ab der Rolle Bearbeiter/],
    ] as const) {
      sitzung.akteur = akteur;
      const an = await legeKontaktAnAktion(START, formular({ wohnobjektId: objekt.id, rolle: "SONSTIGE", name: "X" }));
      expect(an).toMatchObject({ status: "fehler", meldung: expect.stringMatching(meldung) });
      const ae = await aendereKontaktAktion(START, formular({ id: k.id, baseVersion: "1", rolle: "HAUSMEISTER", name: "Y" }));
      expect(ae).toMatchObject({ status: "fehler", meldung: expect.stringMatching(meldung) });
      const lo = await loescheKontaktAktion(START, formular({ id: k.id }));
      expect(lo.status).toBe("fehler");
    }
    expect(await db.kontakt.findMany({ select: { name: true, version: true } })).toEqual([{ name: "Klaus", version: 1 }]);
    expect(await db.auditLog.count({ where: { objektArt: "Kontakt", aktion: { not: "anlegen" } } })).toBe(0);
  });

  it("Bearbeiter: anlegen, ändern, löschen; manipulierter Ort beim Ändern wird nicht übernommen", async () => {
    const { objekt, mv, k } = await bestand();
    sitzung.akteur = editor;
    const an = await legeKontaktAnAktion(START, formular({ mietverhaeltnisId: mv.id, rolle: "BUERGE", name: "Bernd" }));
    expect(an.status).toBe("ok");
    const falsch = await legeKontaktAnAktion(START, formular({ mietverhaeltnisId: mv.id, rolle: "HAUSMEISTER", name: "X" }));
    expect(falsch).toMatchObject({ status: "fehler", feldFehler: { rolle: expect.stringMatching(/nicht vorgesehen/) } });

    const ae = await aendereKontaktAktion(
      START,
      formular({ id: k.id, baseVersion: "1", rolle: "HAUSMEISTER", name: "Klaus K.", mietverhaeltnisId: mv.id, wohnobjektId: "" }),
    );
    expect(ae.status).toBe("ok");
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: k.id }, include: { objekte: true } })).toMatchObject({
      name: "Klaus K.",
      objekte: [{ wohnobjektId: objekt.id }],
      mietverhaeltnisId: null,
    });
    const konflikt = await aendereKontaktAktion(START, formular({ id: k.id, baseVersion: "1", rolle: "HAUSMEISTER", name: "Z" }));
    expect(konflikt).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/inzwischen geändert/) });

    expect((await loescheKontaktAktion(START, formular({ id: k.id }))).status).toBe("ok");
    expect(await db.kontakt.count()).toBe(1);
  });

  it("Dubletten: erst Hinweis ohne Anlegen, dann „neu“ oder dem vorhandenen zuordnen; Betrachter erfährt nichts", async () => {
    const { objekt, k } = await bestand();
    const zweites = await legeWohnobjektAn(editor, { name: "Hof", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    sitzung.akteur = editor;
    const eingabe = { wohnobjektId: zweites.id, rolle: "HAUSMEISTER", name: "KLAUS" };
    const frage = await legeKontaktAnAktion(START, formular(eingabe));
    expect(frage).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/vielleicht schon/) });
    const treffer = JSON.parse((frage as { feldFehler: Record<string, string> }).feldFehler.dubletten!) as unknown[];
    expect(treffer).toEqual([{ id: k.id, name: "Klaus", firma: null, grund: "gleicher Name", schonHier: false, zuordenbar: true }]);
    expect(await db.kontakt.count()).toBe(1);

    expect(await legeKontaktAnAktion(START, formular({ ...eingabe, dublette: k.id }))).toMatchObject({ status: "ok", hinweis: "Vorhandenen Kontakt zugeordnet" });
    expect(await db.kontakt.count()).toBe(1);
    expect((await db.kontaktObjekt.findMany({ where: { kontaktId: k.id } })).map((z) => z.wohnobjektId).sort()).toEqual([objekt.id, zweites.id].sort());

    // Steht er schon dort, bleibt nur „neu“; die manipulierte Wahl eines unbekannten Kontakts legt nichts an
    const wieder = await legeKontaktAnAktion(START, formular(eingabe));
    expect((wieder as { feldFehler: Record<string, string> }).feldFehler.dubletten).toContain('"schonHier":true,"zuordenbar":false');
    expect((await legeKontaktAnAktion(START, formular({ ...eingabe, dublette: "gibt-es-nicht" }))).status).toBe("fehler");
    expect(await db.kontakt.count()).toBe(1);
    expect((await legeKontaktAnAktion(START, formular({ ...eingabe, dublette: "neu" }))).status).toBe("ok");
    expect(await db.kontakt.count()).toBe(2);

    sitzung.akteur = viewer;
    const v = await legeKontaktAnAktion(START, formular(eingabe));
    expect(JSON.stringify(v)).not.toContain(k.id);
  });
});
