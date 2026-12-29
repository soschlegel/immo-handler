// Datenbank-Tests: Das Mieter-Image (src/lib/mieter-image.ts) nimmt nur Mieter-Konten, auch bei mitgebrachter Sitzung.

import { afterEach, describe, expect, it, vi } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { EMAIL_A, mitFrischenBegrenzungen, PASSWORT_A, zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { hashPasswort } from "./passwort";
import { MELDUNG_ANMELDUNG, meldeMieterAn } from "./passwort-anmeldung";
import { erstelleSitzung } from "./sitzung";
import { sitzungsStandFuerToken } from "./sitzungs-stand";
import { erstelleTestSitzung } from "./test-anmeldung";
import { bestaetigeSitzung } from "./zweiter-faktor";

const STUNDE = 60 * 60 * 1000;

describe.skipIf(!hatTestDatenbank)("Mieter-Image: Anmeldung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  afterEach(() => vi.unstubAllEnvs());
  const imMieterImage = () => vi.stubEnv("MIETER_IMAGE", "ja");

  it("Mieter melden sich an wie in der vollen App", async () => {
    const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
    await zugangFuer(n.admin.sitzung, mieterA.id, PASSWORT_A);
    imMieterImage();
    const e = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "1.2.3.4");
    if (!e.ok) throw new Error(e.meldung);
    expect(await sitzungsStandFuerToken(e.sessionToken)).toMatchObject({ stand: "ok", akteur: { nutzer: { rolle: "MIETER" } } });
  });

  it("Verwaltungskonto: dieselbe Meldung wie bei unbekannter Adresse, selbst mit passendem Passwort", async () => {
    const u = await db.user.update({ where: { id: n.admin.sitzung.nutzer.id }, data: { passwortHash: await hashPasswort(PASSWORT_A) } });
    imMieterImage();
    const abgelehnt = { ok: false, meldung: MELDUNG_ANMELDUNG };
    expect(await meldeMieterAn({ email: u.email, passwort: PASSWORT_A }, "1.2.3.4")).toEqual(abgelehnt);
    expect(await meldeMieterAn({ email: "gibt-es-nicht@example.com", passwort: PASSWORT_A }, "1.2.3.4")).toEqual(abgelehnt);
  });

  it("eine gültige Sitzung der Verwaltung zählt in der vollen App, hier nicht – auch nicht für den zweiten Faktor", async () => {
    for (const { sitzung } of [n.admin, n.viewer]) {
      const { sessionToken } = await erstelleSitzung(db, sitzung.nutzer.id, STUNDE);
      expect(await sitzungsStandFuerToken(sessionToken)).toMatchObject({ stand: "ok" });
      await db.user.update({ where: { id: sitzung.nutzer.id }, data: { totpAktivSeit: new Date() } });
      expect(await sitzungsStandFuerToken(sessionToken)).toMatchObject({ stand: "zweiter-faktor" });
      expect(await bestaetigeSitzung(sessionToken, "123456")).toEqual({ status: "falsch" });
      imMieterImage();
      expect(await sitzungsStandFuerToken(sessionToken)).toEqual({ stand: "keine" });
      expect(await bestaetigeSitzung(sessionToken, "123456")).toEqual({ status: "keine" });
      vi.unstubAllEnvs();
    }
  });

  it("keine Test-Anmeldung, auch wenn der Schalter sie sonst erlaubte", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(erstelleTestSitzung()).resolves.toHaveProperty("sessionToken");
    imMieterImage();
    await expect(erstelleTestSitzung()).rejects.toThrow(VerbotenFehler);
  });
});
