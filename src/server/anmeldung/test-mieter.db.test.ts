// Test-Mieter für die Entwicklung (test-mieter.ts) gegen DATABASE_URL_TEST: Anlage, Zurücksetzen und die Schranke
// (dieselbe wie bei der Test-Anmeldung: nicht production, Datenbankname auf _dev, _test oder _e2e).

import { afterEach, describe, expect, it, vi } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { listeMeineMietverhaeltnisse } from "@/server/dienste/mieterportal";
import { mitFrischenBegrenzungen } from "@/server/dienste/mieter-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { MELDUNG_ANMELDUNG, meldeMieterAn } from "./passwort-anmeldung";
import { sitzungsStandFuerToken } from "./sitzungs-stand";
import { richteTestMieterEin, TEST_MIETER_NAME } from "./test-mieter";

const EMAIL = "test-mieter@example.com";
const PASSWORT = "Test-Mieter wohnt hier";

describe.skipIf(!hatTestDatenbank)("richteTestMieterEin", () => {
  mitNutzern();
  mitFrischenBegrenzungen();
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("legt Objekt, Wohnung, Mietverhältnis und Zugang an; der Mieter meldet sich an und sieht nur sein Mietverhältnis", async () => {
    const r = await richteTestMieterEin({ email: EMAIL, passwort: PASSWORT });
    expect(r.neu).toBe(true);
    const mieter = await db.mieter.findUniqueOrThrow({ where: { id: r.mieterId }, include: { zugang: { include: { user: true } } } });
    expect(mieter.name).toBe(TEST_MIETER_NAME);
    expect(mieter.zugang?.user.rolle).toBe("MIETER");

    const a = await meldeMieterAn({ email: EMAIL, passwort: PASSWORT }, "test");
    expect(a.ok && !a.zweiterFaktor).toBe(true);
    const stand = await sitzungsStandFuerToken(a.ok ? a.sessionToken : null);
    expect(stand.stand).toBe("ok");
    if (stand.stand !== "ok") return;
    const mvs = await listeMeineMietverhaeltnisse(stand.akteur);
    expect(mvs.map((m) => m.id)).toEqual([mieter.mietverhaeltnisId]);
    // Über die Dienste angelegt: mit AuditLog.
    expect(await db.auditLog.count({ where: { aktion: "zugang-eingeloest", objektId: r.mieterId } })).toBe(1);
  });

  it("legt beim zweiten Aufruf nichts doppelt an, setzt das Passwort neu und hebt eine Kontosperre auf", async () => {
    const erst = await richteTestMieterEin({ email: EMAIL, passwort: PASSWORT });
    const user = await db.user.findFirstOrThrow({ where: { email: EMAIL } });
    await db.user.update({ where: { id: user.id }, data: { fehlversuche: 5, gesperrtBis: new Date(Date.now() + 15 * 60_000) } });

    const zweit = await richteTestMieterEin({ email: EMAIL.toUpperCase(), passwort: "Ein ganz neues Passwort" });
    expect(zweit).toEqual({ mieterId: erst.mieterId, neu: false });
    expect(await db.wohnobjekt.count()).toBe(1);
    expect(await db.mieter.count()).toBe(1);
    expect(await meldeMieterAn({ email: EMAIL, passwort: PASSWORT }, "test")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
    expect((await meldeMieterAn({ email: EMAIL, passwort: "Ein ganz neues Passwort" }, "test")).ok).toBe(true);
  });

  it("lehnt ein zu kurzes Passwort ab", async () => {
    await expect(richteTestMieterEin({ email: EMAIL, passwort: "kurz" })).rejects.toThrow("Passwort abgelehnt");
  });

  it("ist in production gesperrt und legt dann nichts an", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(richteTestMieterEin({ email: EMAIL, passwort: PASSWORT })).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await db.mieter.count()).toBe(0);
  });

  it("ist gegen eine Datenbank ohne Endung _dev, _test oder _e2e gesperrt", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://immo:immo@localhost:5432/immo");
    await expect(richteTestMieterEin({ email: EMAIL, passwort: PASSWORT })).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await db.mieter.count()).toBe(0);
  });
});
