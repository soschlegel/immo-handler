// Herkunft eines Mietverhältnisses und fehlender Mietvertrag (Paket „wegweiser“) gegen DATABASE_URL_TEST: Verweise nur, wenn die Person das Ziel
// öffnen darf; der Hinweis endet mit dem ersten Entwurf, Exemplar oder Dokument „Mietvertrag“.

import { describe, expect, it } from "vitest";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { interessentenBestand, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernimmAlsMieter } from "./interessenten-uebernahme";
import { bedingungenAdresse, holeHerkunft, mietvertragFehlt } from "./mietverhaeltnis-herkunft";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeMietvertragsentwurfAn } from "./mietvertraege";
import { hatTestDatenbank } from "./test-hilfe";

describe.skipIf(!hatTestDatenbank)("Herkunft eines Mietverhältnisses (Datenbank)", () => {
  const n = mitNutzern();
  const key = (a: Akteur): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });

  it("nennt Neuvermietung und Interessent; Vertragsbedingungen nur für Bearbeiter und nur, wenn es welche gibt", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const interessent = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const nv = (await db.interessent.findUniqueOrThrow({ where: { id: interessent } })).neuvermietungId!;
    const href = `/neuvermietungen/${nv}/bedingungen`;
    // offen: festlegen geht, auch wenn noch nichts gespeichert ist
    expect(await bedingungenAdresse(ed, nv)).toBe(href);
    expect(await bedingungenAdresse(n.viewer.sitzung, nv)).toBeNull();
    expect(await bedingungenAdresse(key(ed), nv)).toBeNull();

    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, interessent, await version(interessent), { beginn: "2099-01-01", kaltmiete: "650", mieter: [{ name: "Mara Muster" }] });
    // abgeschlossen ohne gespeicherte Bedingungen: nichts zu sehen
    expect(await holeHerkunft(ed, mietverhaeltnisId)).toMatchObject({ neuvermietung: { id: nv }, interessentId: interessent, bedingungenHref: null });
    await db.neuvermietung.update({ where: { id: nv }, data: { vertragsbedingungen: {} } });
    expect((await holeHerkunft(ed, mietverhaeltnisId))!.bedingungenHref).toBe(href);
    expect(await holeHerkunft(n.viewer.sitzung, mietverhaeltnisId)).toMatchObject({ neuvermietung: { id: nv }, bedingungenHref: null });

    // Der Hinweis „noch kein Mietvertrag“ hängt am Bestand, nicht an der Adresse der Seite.
    expect(await mietvertragFehlt(ed, mietverhaeltnisId)).toBe(true);
    const doc = await db.dokument.create({ data: { titel: "Mietvertrag", kategorie: "MIETVERTRAG", dateiname: "v.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "0".repeat(64), mietverhaeltnisId } });
    expect(await mietvertragFehlt(ed, mietverhaeltnisId)).toBe(false);
    await db.dokument.delete({ where: { id: doc.id } });
    await legeMietvertragsentwurfAn(ed, mietverhaeltnisId);
    expect(await mietvertragFehlt(ed, mietverhaeltnisId)).toBe(false);
  });

  it("von Hand angelegt: keine Herkunft", async () => {
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, w1.id, { beginn: "2099-01-01", kaltmiete: "650", mieter: [{ name: "Mia Muster" }] });
    expect(await holeHerkunft(n.editor.sitzung, mv.id)).toBeNull();
  });
});
