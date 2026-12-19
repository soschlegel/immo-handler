// „Letzte Anmeldung“ (User.letzteAnmeldungAm, Paket „Abschluss“) gegen DATABASE_URL_TEST: Test-Anmeldung und das
// OAuth-Ereignis setzen den Zeitpunkt; die Passwort-Anmeldung prüft mieterzugang.db.test.ts.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { listePersonen } from "@/server/dienste/nutzer";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { ADMIN_EMAIL, mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { merkeAnmeldung } from "./sitzung";
import { erstelleTestSitzung } from "./test-anmeldung";

describe.skipIf(!hatTestDatenbank)("letzte Anmeldung", () => {
  const n = mitNutzern();

  it("Test-Anmeldung setzt letzteAnmeldungAm; die Personenliste zeigt es", async () => {
    expect((await db.user.findUniqueOrThrow({ where: { id: n.admin.id } })).letzteAnmeldungAm).toBeNull();
    await erstelleTestSitzung();
    const admin = await db.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });
    expect(Math.abs(admin.letzteAnmeldungAm!.getTime() - Date.now())).toBeLessThan(60_000);
    const person = (await listePersonen(n.admin.sitzung)).find((p) => p.email === ADMIN_EMAIL)!;
    expect(person.letzteAnmeldung).toEqual(admin.letzteAnmeldungAm);
  });

  it("merkeAnmeldung (OAuth-Ereignis „signIn“) überschreibt mit dem neuen Zeitpunkt, andere Nutzer bleiben", async () => {
    await merkeAnmeldung(db, n.editor.id, new Date("2026-12-01T10:00:00Z"));
    await merkeAnmeldung(db, n.editor.id, new Date("2026-12-02T10:00:00Z"));
    expect((await db.user.findUniqueOrThrow({ where: { id: n.editor.id } })).letzteAnmeldungAm).toEqual(
      new Date("2026-12-02T10:00:00Z"),
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: n.viewer.id } })).letzteAnmeldungAm).toBeNull();
  });
});
