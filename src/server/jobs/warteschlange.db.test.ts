// Datenbank-Tests der Warteschlange: anlegen ohne Doppel, abholen/sperren, wiederholen, aufgeben.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hatTestDatenbank, mitLeererDatenbank } from "@/server/dienste/test-hilfe";
import { bearbeiteNaechstenJob } from "./arbeiter";
import { EndgueltigerFehler, registriereJobArt } from "./registry";
import { holeNaechstenJob, legeJobAn, vermerkeFehlschlag } from "./warteschlange";

describe.skipIf(!hatTestDatenbank)("Warteschlange (Datenbank)", () => {
  mitLeererDatenbank();

  it("kein zweiter offener Job gleichen Typs für dasselbe Objekt", async () => {
    const a = await db.$transaction((tx) => legeJobAn(tx, "test", { objekt: "o1" }));
    const b = await db.$transaction((tx) => legeJobAn(tx, "test", { objekt: "o1" }));
    const c = await db.$transaction((tx) => legeJobAn(tx, "test", { objekt: "o2" }));
    const d = await db.$transaction((tx) => legeJobAn(tx, "anders", { objekt: "o1" }));
    expect(b).toEqual({ id: a.id, neu: false });
    expect([c.neu, d.neu]).toEqual([true, true]);
    await db.job.update({ where: { id: a.id }, data: { status: "FERTIG" } });
    expect((await db.$transaction((tx) => legeJobAn(tx, "test", { objekt: "o1" }))).neu).toBe(true);
  });

  it("gleichzeitig angelegt → trotzdem nur ein Job", async () => {
    await Promise.all(Array.from({ length: 5 }, () => db.$transaction((tx) => legeJobAn(tx, "test", { objekt: "x" }))));
    expect(await db.job.count()).toBe(1);
  });

  it("abholen sperrt: gleichzeitige Worker bekommen verschiedene Jobs", async () => {
    await db.job.createMany({ data: [{ typ: "t", nutzlast: { objekt: "1" } }, { typ: "t", nutzlast: { objekt: "2" } }] });
    const geholt = await Promise.all([holeNaechstenJob(), holeNaechstenJob(), holeNaechstenJob()]);
    const ids = geholt.filter((j) => j !== null).map((j) => j!.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    const jobs = await db.job.findMany();
    expect(jobs.every((j) => j.status === "LAEUFT" && j.versuche === 1 && j.gesperrtBis! > new Date())).toBe(true);
  });

  it("nicht fällige Jobs bleiben liegen; abgelaufene Sperre wird übernommen", async () => {
    await db.job.create({ data: { typ: "t", nutzlast: { objekt: "1" }, naechsterVersuchAm: new Date(Date.now() + 60_000) } });
    expect(await holeNaechstenJob()).toBeNull();
    await db.job.create({
      data: { typ: "t", nutzlast: { objekt: "2" }, status: "LAEUFT", versuche: 1, gesperrtBis: new Date(Date.now() - 1000) },
    });
    const job = await holeNaechstenJob();
    expect(job).toMatchObject({ versuche: 2 });
  });

  it("Wiederholung mit wachsendem Abstand, nach 5 Versuchen FEHLER", async () => {
    const job = await db.job.create({ data: { typ: "t", nutzlast: { objekt: "1" } } });
    let letzterAbstand = 0;
    for (let versuch = 1; versuch <= 5; versuch++) {
      await db.job.update({ where: { id: job.id }, data: { naechsterVersuchAm: new Date(0) } });
      const geholt = await holeNaechstenJob();
      expect(geholt?.versuche).toBe(versuch);
      const vorher = Date.now();
      const ende = await vermerkeFehlschlag(geholt!, `Fehler ${versuch}`, false);
      const j = await db.job.findUniqueOrThrow({ where: { id: job.id } });
      if (versuch < 5) {
        expect(ende).toBe(false);
        expect(j.status).toBe("OFFEN");
        const abstand = j.naechsterVersuchAm.getTime() - vorher;
        expect(abstand).toBeGreaterThan(letzterAbstand);
        letzterAbstand = abstand;
      } else {
        expect(ende).toBe(true);
        expect(j).toMatchObject({ status: "FEHLER", fehler: "Fehler 5", gesperrtBis: null });
      }
    }
  });

  it("Arbeiter: Erfolg, endgültiger Fehler, unbekannte Art", async () => {
    const gesehen: string[] = [];
    registriereJobArt("ok", { ausfuehren: async (j) => void gesehen.push((j.nutzlast as { objekt: string }).objekt) });
    registriereJobArt("kaputt", {
      ausfuehren: async () => {
        throw new EndgueltigerFehler("geht nicht");
      },
      endgueltigGescheitert: async (j) => void gesehen.push(`gescheitert:${j.id}`),
    });
    const ok = await db.job.create({ data: { typ: "ok", nutzlast: { objekt: "a" }, naechsterVersuchAm: new Date(0) } });
    const kaputt = await db.job.create({ data: { typ: "kaputt", nutzlast: { objekt: "b" }, naechsterVersuchAm: new Date(1) } });
    await db.job.create({ data: { typ: "gibtsnicht", nutzlast: { objekt: "c" }, naechsterVersuchAm: new Date(2) } });
    expect([await bearbeiteNaechstenJob(), await bearbeiteNaechstenJob(), await bearbeiteNaechstenJob(), await bearbeiteNaechstenJob()]).toEqual([
      "fertig",
      "fehler",
      "fehler",
      "leer",
    ]);
    expect(gesehen).toEqual(["a", `gescheitert:${kaputt.id}`]);
    expect((await db.job.findUniqueOrThrow({ where: { id: ok.id } })).status).toBe("FERTIG");
    expect((await db.job.findFirstOrThrow({ where: { typ: "gibtsnicht" } })).fehler).toMatch(/Unbekannte Job-Art/);
  });
});
