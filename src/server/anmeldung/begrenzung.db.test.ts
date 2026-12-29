// Datenbank-Tests (Paket „luecken2“): Versuchsgrenzen zählen in der Datenbank – auch gleichzeitig genau, über Neustarts und Container hinweg,
// ohne Klartext, und ohne Datenbank kommt niemand durch. Die Rolle des Mieter-Images prüft mieter-rolle.db.test.ts.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { EMAIL_A, mitFrischenBegrenzungen, PASSWORT_A, richteZweitenFaktorEin, zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { schalteTotpAb } from "@/server/dienste/konto";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { raeumeAnmeldeversucheAuf } from "@/server/wartung/anmeldeversuche";
import { neueBegrenzungen, Versuchsgrenze } from "./begrenzung";
import { MELDUNG_ZU_VIELE, meldeMieterAn } from "./passwort-anmeldung";

const altere = (minuten: number) => db.$executeRaw`UPDATE "Anmeldeversuch" SET beginn = beginn - make_interval(mins => ${minuten}::int)`;

describe.skipIf(!hatTestDatenbank)("Versuchsgrenzen in der Datenbank", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();

  it("lässt bei gleichzeitigen Versuchen genau die Grenze durch; ein anderer Prozess zählt weiter, andere Werte zählen getrennt", async () => {
    const r = await Promise.all(Array.from({ length: 45 }, () => neueBegrenzungen().anmeldungJeAbsender.pruefe("192.0.2.1")));
    expect(r.filter((x) => x.erlaubt)).toHaveLength(30);
    const abgelehnt = await neueBegrenzungen().anmeldungJeAbsender.pruefe("192.0.2.1");
    if (abgelehnt.erlaubt) throw new Error("nicht begrenzt");
    expect(abgelehnt.wartenSekunden).toBeGreaterThan(14 * 60);
    expect(abgelehnt.wartenSekunden).toBeLessThanOrEqual(15 * 60);
    expect((await neueBegrenzungen().anmeldungJeAbsender.pruefe("192.0.2.2")).erlaubt).toBe(true);
    expect((await neueBegrenzungen().einladungJeAbsender.pruefe("192.0.2.1")).erlaubt).toBe(true);
  });

  it("das Fenster läuft ab dem ersten Versuch; danach beginnt die Zählung neu, und Aufräumen löscht nur Abgelaufenes", async () => {
    const g = new Versuchsgrenze("mieter-test", 2);
    for (const erlaubt of [true, true, false, false]) expect((await g.pruefe("a")).erlaubt).toBe(erlaubt);
    await altere(14);
    expect((await g.pruefe("a")).erlaubt).toBe(false);
    expect(await raeumeAnmeldeversucheAuf()).toBe(0);
    await altere(2);
    for (const erlaubt of [true, true, false]) expect((await g.pruefe("a")).erlaubt).toBe(erlaubt);
    await altere(16);
    await g.pruefe("b");
    expect(await raeumeAnmeldeversucheAuf()).toBe(1);
    expect(await db.anmeldeversuch.count()).toBe(1);
  });

  it("speichert weder E-Mail-Adresse noch IP-Adresse; Groß- und Kleinschreibung der Adresse zählt nicht", async () => {
    await meldeMieterAn({ email: "Niemand@Example.com", passwort: "falsch" }, "192.0.2.77");
    await meldeMieterAn({ email: "niemand@example.com", passwort: "falsch" }, "192.0.2.77");
    const zeilen = await db.anmeldeversuch.findMany({ orderBy: { bereich: "asc" } });
    expect(zeilen.map((z) => [z.bereich, z.anzahl])).toEqual([["mieter-anmeldung-absender", 2], ["mieter-anmeldung-adresse", 2]]);
    expect(JSON.stringify(zeilen)).not.toMatch(/niemand|192\.0/i);
    for (const z of zeilen) expect(z.schluessel).toMatch(/^[0-9a-f]{64}$/);
    // Klartext nähme auch die Datenbank nicht an
    await expect(db.$queryRaw`SELECT * FROM zaehle_anmeldeversuch('mieter-test', 'niemand@example.com')`).rejects.toThrow();
  });

  it("zweiter Faktor: Konten der Verwaltung und der Mieter zählen in getrennten Bereichen", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    await richteZweitenFaktorEin(akteur);
    await richteZweitenFaktorEin(n.editor.sitzung);
    await expect(schalteTotpAb(n.editor.sitzung, "000000")).rejects.toThrow();
    const zeilen = await db.anmeldeversuch.findMany({ orderBy: { bereich: "asc" } });
    expect(zeilen.map((z) => [z.bereich, z.anzahl])).toEqual([["mieter-faktor-nutzer", 1], ["verwaltung-faktor-nutzer", 2]]);
  });

  it("scheitert das Zählen, kommt auch das richtige Passwort nicht durch", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { nutzer } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    await db.$executeRawUnsafe("ALTER FUNCTION zaehle_anmeldeversuch(text, text) RENAME TO weg");
    try {
      await expect(meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).rejects.toThrow();
      expect(await db.session.count({ where: { userId: nutzer.id } })).toBe(0);
    } finally {
      await db.$executeRawUnsafe("ALTER FUNCTION weg(text, text) RENAME TO zaehle_anmeldeversuch");
    }
    expect((await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).ok).toBe(true);
    for (let i = 0; i < 9; i++) await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, `ip${i}`);
    expect(await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "neu")).toEqual({ ok: false, meldung: MELDUNG_ZU_VIELE });
  });
});
