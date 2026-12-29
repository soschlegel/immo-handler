// Kopfzeile je Wohnung (Paket „kopfzeile“) gegen DATABASE_URL_TEST: dieselbe Leiste von jeder Seite aus, welcher Vertrag, was Betrachter und
// eingeschränkte Personen sehen, Kaufkandidat und Selbstnutzung. Die Regeln selbst prüft src/lib/einheit-leiste.test.ts.

import { describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { baueEinheitLeiste, type LeistenSeite } from "@/lib/einheit-leiste";
import type { Akteur } from "@/server/access/regeln";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { holeEinheitLeiste } from "./einheit-leiste";
import { interessentenBestand, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernimmAlsMieter } from "./interessenten-uebernahme";
import { legeKandidatAn } from "./kaufkandidaten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeMietvertragsentwurfAn } from "./mietvertraege";
import { legeSelbstnutzungAn } from "./selbstnutzungen";
import { bauePruefbestand, ernaAkteur } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { legeUebergabeprotokollAn } from "./uebergabeprotokolle";

describe.skipIf(!hatTestDatenbank)("Kopfzeile je Wohnung (Datenbank)", () => {
  const n = mitNutzern();
  const ziele = async (a: Akteur, seite: LeistenSeite, id: string) => Object.fromEntries(baueEinheitLeiste(await holeEinheitLeiste(a, seite, id), "BEIDES", heute()).ziele.map((z) => [z.id, z.href]));
  const tag = (tage: number) => plusTage(heute(), tage);
  const mieter = (name: string) => ({ kaltmiete: "650", mieter: [{ name }] });

  it("von der Anfrage bis zum Vertrag: von jeder Seite aus dieselben Ziele", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    expect(await ziele(ed, "wohnungen", w1.id)).toEqual({ wohnung: `/wohnungen/${w1.id}`, neuvermietung: `/wohnungen/${w1.id}?reiter=mietverhaeltnisse&formular=neuvermietung-neu` });

    const i = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const nv = (await db.interessent.findUniqueOrThrow({ where: { id: i } })).neuvermietungId!;
    const offen = { wohnung: `/wohnungen/${w1.id}`, neuvermietung: `/neuvermietungen/${nv}` };
    expect(await ziele(ed, "wohnungen", w1.id)).toEqual(offen);
    expect(await ziele(ed, "neuvermietungen", nv)).toEqual(offen);
    expect(await ziele(ed, "interessenten", i)).toEqual({ ...offen, interessent: `/interessenten/${i}` });

    const { mietverhaeltnisId: mv } = await uebernimmAlsMieter(ed, i, await version(i), { beginn: "2099-01-01", kaltmiete: "650", mieter: [{ name: "Mara Muster" }] });
    const mitMieter = { ...offen, mieter: `/mietverhaeltnisse/${mv}`, mietvertrag: `/mietverhaeltnisse/${mv}?reiter=vertrag`, mietkonto: `/mietverhaeltnisse/${mv}?reiter=geld` };
    expect(await ziele(ed, "mietverhaeltnisse", mv)).toEqual(mitMieter);
    expect((await holeEinheitLeiste(ed, "mietverhaeltnisse", mv)).mietverhaeltnisse[0].vertrag).toBeNull();

    const { id: vertrag } = await legeMietvertragsentwurfAn(ed, mv);
    const protokoll = await legeUebergabeprotokollAn(ed, mv, { art: "EINZUG" });
    const alles = { ...mitMieter, mietvertrag: `/mietvertraege/${vertrag}` };
    for (const [seite, id] of [["wohnungen", w1.id], ["mietverhaeltnisse", mv], ["mietvertraege", vertrag], ["uebergaben", protokoll.id], ["neuvermietungen", nv]] as const) expect(await ziele(ed, seite, id), seite).toEqual(alles);
    expect(await ziele(ed, "interessenten", i)).toEqual({ ...alles, interessent: `/interessenten/${i}` });

    // Betrachter: Entwürfe sind für sie nicht vorhanden, die Vertragsseite öffnen sie nicht; ein erzeugter Vertrag steht im Reiter.
    const vi = n.viewer.sitzung;
    expect(await ziele(vi, "mietverhaeltnisse", mv)).not.toHaveProperty("mietvertrag");
    await expect(holeEinheitLeiste(vi, "mietvertraege", vertrag)).rejects.toThrow(NichtGefundenFehler);
    await db.mietvertragsentwurf.update({ where: { id: vertrag }, data: { status: "ERZEUGT", erzeugtAm: new Date() } });
    expect(await ziele(vi, "mietverhaeltnisse", mv)).toMatchObject({ mietvertrag: mitMieter.mietvertrag });

    // Ein neuer Entwurf verdrängt den erzeugten Vertrag nicht; auf seiner eigenen Seite gilt er.
    const { id: neu } = await legeMietvertragsentwurfAn(ed, mv);
    expect(await ziele(ed, "mietverhaeltnisse", mv)).toMatchObject({ mietvertrag: `/mietvertraege/${vertrag}` });
    expect(await ziele(ed, "mietvertraege", neu)).toMatchObject({ mietvertrag: `/mietvertraege/${neu}` });
  });

  it("früheres, laufendes und künftiges Mietverhältnis; Neuvermietung nur, wenn niemand ohne Ende eingetragen ist", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const alt = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2020-01-01", ende: "2022-12-31", ...mieter("Alt Muster") });
    const jetzt = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2023-01-01", ende: tag(60).toISOString().slice(0, 10), ...mieter("Jetzt Muster") });
    expect((await ziele(ed, "wohnungen", w1.id)).neuvermietung).toContain("formular=neuvermietung-neu");
    const bald = await legeMietverhaeltnisAn(ed, w1.id, { beginn: tag(61).toISOString().slice(0, 10), ...mieter("Bald Muster") });
    const w = await ziele(ed, "wohnungen", w1.id);
    expect(w.mieter).toBe(`/mietverhaeltnisse/${jetzt.id}`);
    expect(w).not.toHaveProperty("neuvermietung");
    for (const mv of [alt, bald]) expect(await ziele(ed, "mietverhaeltnisse", mv.id)).toMatchObject({ mieter: `/mietverhaeltnisse/${mv.id}`, mietkonto: `/mietverhaeltnisse/${mv.id}?reiter=geld` });
  });

  it("selbst genutzt und Kaufkandidat: nur die Einheit", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    await legeSelbstnutzungAn(ed, w1.id, { beginn: "2024-01-01" });
    expect(Object.keys(await ziele(ed, "wohnungen", w1.id))).toEqual(["wohnung"]);
    const k = await legeKandidatAn(ed, { name: "Parkblick", strasse: "Parkweg 3", plz: "04109", ort: "Leipzig", wohnflaecheQm: "72", kaufpreis: "250000", kaltmiete: "900" });
    const einheit = await db.wohnung.findFirstOrThrow({ where: { wohnobjektId: k.wohnobjekt.id } });
    expect(Object.keys(await ziele(ed, "wohnungen", einheit.id))).toEqual(["wohnung"]);
  });

  it("eingeschränkte Person: eigener Bereich ja, fremder wie nicht vorhanden – auf jeder Seite", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(b.ernaId);
    expect(await ziele(erna(), "mietverhaeltnisse", b.eigen.mv1.id)).toMatchObject({ wohnung: `/wohnungen/${b.eigen.w1.id}`, mieter: `/mietverhaeltnisse/${b.eigen.mv1.id}` });
    const f = b.fremd;
    const fremde = [["wohnungen", f.w2.id], ["mietverhaeltnisse", f.mv2.id], ["mietvertraege", f.mve.id], ["aufhebungsvertraege", f.aufhebungsvertrag.id], ["uebergaben", f.up.id], ["neuvermietungen", f.neuvermietung.id], ["interessenten", f.interessent.id]] as const;
    for (const [seite, id] of fremde) {
      await expect(holeEinheitLeiste(erna(), seite, id), seite).rejects.toThrow(NichtGefundenFehler);
      expect((await holeEinheitLeiste(n.admin.sitzung, seite, id)).einheit.id, seite).toBe(f.w2.id);
    }
    await expect(holeEinheitLeiste(n.admin.sitzung, "wohnungen", "gibt-es-nicht")).rejects.toThrow(NichtGefundenFehler);
  });
});
