// Überführung der Altdaten (Paket „neuvermietung“): führt den Datenteil der Migration auf nachgestellten Altdaten aus.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { InteressentStand, Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { hatTestDatenbank, editor, mieterEingabe, mitLeererDatenbank } from "@/server/dienste/test-hilfe";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";

const ordner = readdirSync("prisma/migrations").find((x) => x.endsWith("_neuvermietung"))!;
const SQL = readFileSync(`prisma/migrations/${ordner}/migration.sql`, "utf8").split("-- ÜBERFÜHRUNG DER ALTDATEN")[1].replace(/^[^\n]*\n/, "");
const befehle = SQL.replace(/^--.*$/gm, "").split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean);

const SPAETER = new Date("2099-01-01");
const FRUEHER = new Date("2026-01-01");

describe.skipIf(!hatTestDatenbank)("Überführung der Altdaten (Datenbank)", () => {
  mitLeererDatenbank();
  let nr = 0;
  const interessent = (wohnungId: string, stand: InteressentStand, standSeit = "2026-11-01", mietverhaeltnisId: string | null = null) =>
    db.interessent.create({ data: { wohnungId, stand, standSeit: new Date(standSeit), mietverhaeltnisId, erstelltAm: new Date("2026-10-05T10:00:00Z") } });
  const link = (wohnungId: string, interessentId: string | null, o: { einstellungen?: Prisma.InputJsonValue; laeuftAbAm?: Date; widerrufenAm?: Date; am?: string } = {}) =>
    db.interessentLink.create({
      data: { wohnungId, interessentId, phase: interessentId ? "ANMIETUNG" : "BESICHTIGUNG", tokenHash: (++nr).toString(16).padStart(64, "0"), einstellungen: o.einstellungen ?? {}, laeuftAbAm: o.laeuftAbAm ?? SPAETER, widerrufenAm: o.widerrufenAm, erstelltAm: new Date(o.am ?? "2026-10-10T10:00:00Z") },
    });

  it("je Einheit eine: offen, vermietet, abgebrochen; Angebot aus Exposé, sonst jüngstem Link; ohne Interessenten und gültigen Link keine", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "Althaus", strasse: "Weg 1", plz: "12345", ort: "Musterstadt" });
    const [offen, vermietet, abgesagt, nurLink, leer, beides, nurExpose] = await Promise.all(["A", "B", "C", "D", "E", "F", "G"].map((bezeichnung) => legeWohnungAn(editor, objekt.id, { bezeichnung })));
    // offen: Exposé ohne Nebenkosten, zwei Links; der jüngere nennt andere Werte, der jüngste keine Miete
    await db.expose.create({ data: { wohnungId: offen.id, altKaltmieteCent: 80_000, altKautionCent: 240_000, altFreiAb: new Date("2027-02-01") } });
    const i = await interessent(offen.id, "WILL_ANMIETEN");
    await interessent(offen.id, "ABGESAGT");
    await link(offen.id, i.id, { widerrufenAm: FRUEHER, am: "2026-10-10T10:00:00Z", einstellungen: { kaltmieteCent: 70_000, nebenkostenCent: 18_000, einkommenArt: "BETRAG", haustiereFragen: true, zimmer: true, flaeche: false, anschrift: true } });
    await link(offen.id, i.id, { am: "2026-10-12T10:00:00Z", einstellungen: { kaltmieteCent: 79_000, nebenkostenCent: 21_000, einkommenArt: "SCHWELLE", schwelleCent: 250_000, haustiereFragen: false, zimmer: true, flaeche: false, anschrift: false } });
    await link(offen.id, null, { widerrufenAm: FRUEHER, am: "2026-10-14T10:00:00Z", einstellungen: { kaltmieteCent: null, nebenkostenCent: "kaputt" } });
    // vermietet
    const mv = await legeMietverhaeltnisAn(editor, vermietet.id, { beginn: "2026-12-01", kaltmiete: "700", mieter: mieterEingabe });
    await interessent(vermietet.id, "VERTRAG", "2026-11-20", mv.id);
    await interessent(vermietet.id, "ABGESAGT", "2026-11-22");
    await interessent(abgesagt.id, "ZURUECKGEZOGEN", "2026-11-03");
    await link(nurLink.id, null);
    await link(leer.id, null, { laeuftAbAm: FRUEHER });
    await link(leer.id, null, { widerrufenAm: FRUEHER });
    // Vertrag und trotzdem noch jemand offen: bleibt offen
    const mv2 = await legeMietverhaeltnisAn(editor, beides.id, { beginn: "2026-12-01", kaltmiete: "700", mieter: mieterEingabe });
    await interessent(beides.id, "VERTRAG", "2026-11-20", mv2.id);
    await interessent(beides.id, "ANFRAGE", "2026-12-10");
    await db.expose.create({ data: { wohnungId: nurExpose.id, altKaltmieteCent: 1 } });

    for (const b of befehle) await db.$executeRawUnsafe(b);

    const nv = new Map((await db.neuvermietung.findMany()).map((n) => [n.wohnungId, n]));
    expect(nv.size).toBe(5);
    expect(nv.get(offen.id)).toMatchObject({
      abgeschlossenAm: null, begonnenAm: new Date("2026-10-05"), kaltmieteCent: 80_000, kalteNebenkostenCent: 21_000, heizkostenCent: null, haushaltsstromCent: null, aufteilungPruefen: true, kautionCent: 240_000, freiAb: new Date("2027-02-01"),
      tiere: "JA", linkAnschrift: false, linkZimmer: true, linkFlaeche: false, einkommensFrage: "SCHWELLE", schwelleCent: 250_000, anfragen: 2,
    });
    expect(nv.get(vermietet.id)).toMatchObject({ abschluss: "VERMIETET", abgeschlossenAm: new Date("2026-11-22"), mietverhaeltnisId: mv.id, kaltmieteCent: null, aufteilungPruefen: false });
    expect(nv.get(abgesagt.id)).toMatchObject({ abschluss: "ABGEBROCHEN", mietverhaeltnisId: null });
    expect(nv.get(nurLink.id)).toMatchObject({ abgeschlossenAm: null, anfragen: 0 });
    expect(nv.get(beides.id)).toMatchObject({ abgeschlossenAm: null, mietverhaeltnisId: null });
    expect(await db.interessent.count({ where: { neuvermietungId: null } })).toBe(0);
    expect(await db.interessentLink.count({ where: { neuvermietungId: null, wohnungId: { not: leer.id } } })).toBe(0);
  });
});
