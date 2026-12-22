// Kauf-Reiter am Bestand (Paket „schnell“) gegen DATABASE_URL_TEST: nur mit Inhalt.

import { describe, expect, it } from "vitest";
import { kaufInhaltAmObjekt } from "./kauf-reiter";
import { legeSzenarioAn } from "./szenarien";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";

describe.skipIf(!hatTestDatenbank)("Kauf-Reiter am Wohnobjekt (Datenbank)", () => {
  mitLeererDatenbank();

  it("ohne Szenario kein Kaufrechner; mit Szenario schon (auch für Betrachter)", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    expect(await kaufInhaltAmObjekt(viewer, o.id)).toEqual({ rechner: false, vorschlaege: false, besichtigung: false, unterlagen: false });
    await legeSzenarioAn(editor, { wohnobjektId: o.id, name: "Kauf" });
    expect(await kaufInhaltAmObjekt(viewer, o.id)).toMatchObject({ rechner: true, vorschlaege: false });
  });
});
