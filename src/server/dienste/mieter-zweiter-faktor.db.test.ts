// Datenbank-Tests (Paket „App-Installation“, Nacharbeit Mieterzugang): Ein Administrator entfernt beim Zurücksetzen
// des Passworts den zweiten Faktor eines Mieters – nur ADMIN, nur Mieter-Konten, Sitzungen und Codes weg, AuditLog
// ohne Geheimnisse. Die Server Action wird mit nachgebildeter Sitzung direkt aufgerufen.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { erzeugeEinladungAktion, setzeZweitenFaktorZurueckAktion } from "@/app/(app)/mietverhaeltnisse/zugang-aktionen";
import { START } from "@/components/formular/typen";
import { NichtAngemeldetFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { loeseMieterEinladungEin } from "@/server/anmeldung/mieter-einladung";
import { meldeMieterAn } from "@/server/anmeldung/passwort-anmeldung";
import { erstelleSitzung } from "@/server/anmeldung/sitzung";
import { MIETER_SITZUNG_MS, sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import {
  EMAIL_A,
  mitFrischenBegrenzungen,
  PASSWORT_A,
  richteZweitenFaktorEin,
  tokenAus,
  zugangFuer,
  zweiMietverhaeltnisse,
} from "./mieter-test-hilfe";
import { erzeugeMieterEinladung, listeZugaenge, setzeZweitenFaktorZurueck } from "./mieter-zugang";
import { hatTestDatenbank } from "./test-hilfe";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/access/akteur", () => ({
  verlangeAkteur: async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    return sitzung.akteur;
  },
}));

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

function formular(werte: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(werte)) f.set(k, v);
  return f;
}

const NEUES_PASSWORT = "ein ganz neues Passwort";

describe.skipIf(!hatTestDatenbank)("Zweiten Faktor eines Mieters entfernen (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  beforeEach(() => {
    sitzung.akteur = null;
  });

  async function mieterMitFaktor() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { nutzer, akteur } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { codes, sessionToken } = await richteZweitenFaktorEin(akteur);
    await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
    return { ...b, nutzer, akteur, codes, sessionToken };
  }

  it("Admin entfernt den Faktor: Geheimnis, Codes und Sitzungen weg; neuer Link; Anmeldung ohne Code", async () => {
    const m = await mieterMitFaktor();
    expect((await listeZugaenge(n.admin.sitzung, m.mvA.id))[0]).toMatchObject({ art: "aktiv", zweiterFaktor: true });
    expect(await db.session.count({ where: { userId: m.nutzer.id } })).toBe(2);

    const { pfad } = await erzeugeMieterEinladung(n.admin.sitzung, m.mieterA.id, { zweitenFaktorEntfernen: true });
    const u = await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } });
    expect(u).toMatchObject({ totpAktivSeit: null, totpGeheimnisVerschluesselt: null, totpLetzterSchritt: null });
    expect(await db.wiederherstellungsCode.count({ where: { userId: m.nutzer.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: m.nutzer.id } })).toBe(0);
    expect((await sitzungsStandFuerToken(m.sessionToken)).stand).toBe("keine");
    expect((await listeZugaenge(n.admin.sitzung, m.mvA.id))[0]).toMatchObject({ zweiterFaktor: false });

    const eintrag = await db.auditLog.findFirstOrThrow({ where: { aktion: "zweiter-faktor-entfernen" } });
    expect(eintrag).toMatchObject({ objektArt: "Mieter", objektId: m.mieterA.id, nutzerId: n.admin.id });
    expect(eintrag.details).toMatchObject({ userId: m.nutzer.id, geloeschteCodes: 10, beendeteSitzungen: 2 });
    const protokoll = JSON.stringify(await db.auditLog.findMany());
    for (const code of m.codes) expect(protokoll).not.toContain(code);
    expect(protokoll).not.toContain(tokenAus(pfad));

    expect(await loeseMieterEinladungEin(tokenAus(pfad), NEUES_PASSWORT, NEUES_PASSWORT)).toEqual({ status: "ok" });
    const anmeldung = await meldeMieterAn({ email: EMAIL_A, passwort: NEUES_PASSWORT }, "t");
    expect(anmeldung).toMatchObject({ ok: true, zweiterFaktor: false });
    if (!anmeldung.ok) throw new Error("Anmeldung fehlgeschlagen");
    expect((await sitzungsStandFuerToken(anmeldung.sessionToken)).stand).toBe("ok");
  });

  it("ohne Haken bleibt der Faktor; ohne eingerichteten Faktor oder ohne Zugang wird die Option abgelehnt", async () => {
    const m = await mieterMitFaktor();
    await erzeugeMieterEinladung(n.admin.sitzung, m.mieterA.id);
    expect((await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } })).totpAktivSeit).not.toBeNull();
    expect(await db.wiederherstellungsCode.count({ where: { userId: m.nutzer.id } })).toBe(10);

    await erzeugeMieterEinladung(n.admin.sitzung, m.mieterA.id, { zweitenFaktorEntfernen: true });
    expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, m.mieterA.id, { zweitenFaktorEntfernen: true }))).toBeInstanceOf(
      RegelFehler,
    );
    // Mieter B hat noch keinen Zugang: die Option ergibt keinen Sinn, auch kein Link entsteht.
    expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, m.mieterB.id, { zweitenFaktorEntfernen: true }))).toBeInstanceOf(
      RegelFehler,
    );
    expect(await db.mieterEinladung.count({ where: { mieterId: m.mieterB.id } })).toBe(0);
  });

  it("nur ADMIN über die Web-Sitzung: Bearbeiter, Betrachter, Key und der Mieter selbst scheitern", async () => {
    const m = await mieterMitFaktor();
    const adminKey: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    for (const a of [n.editor.sitzung, n.viewer.sitzung, adminKey, m.akteur]) {
      expect(await fehlerVon(erzeugeMieterEinladung(a, m.mieterA.id, { zweitenFaktorEntfernen: true }))).toBeInstanceOf(VerbotenFehler);
    }
    expect((await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } })).totpAktivSeit).not.toBeNull();
    expect(await db.session.count({ where: { userId: m.nutzer.id } })).toBe(2);
    expect(await db.auditLog.count({ where: { aktion: "zweiter-faktor-entfernen" } })).toBe(0);
  });

  it("nie für Verwalter-Konten: auch nicht, wenn ein Zugang (manipuliert) auf ein Verwalter-Konto zeigt", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { codes } = await richteZweitenFaktorEin(n.editor.sitzung);
    expect(codes).toHaveLength(10);
    // Manipulierter Datenbestand: Zugang von Mieter A gehört dem Bearbeiter-Konto.
    await db.mieterZugang.create({ data: { mieterId: b.mieterA.id, userId: n.editor.id } });
    expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, b.mieterA.id, { zweitenFaktorEntfernen: true }))).toBeInstanceOf(
      VerbotenFehler,
    );
    // Eine Nutzer-Id statt einer Mieter-Id: unbekannt.
    expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, n.editor.id, { zweitenFaktorEntfernen: true }))).toBeInstanceOf(
      NichtGefundenFehler,
    );
    const editor = await db.user.findUniqueOrThrow({ where: { id: n.editor.id } });
    expect(editor.totpAktivSeit).not.toBeNull();
    expect(await db.wiederherstellungsCode.count({ where: { userId: n.editor.id } })).toBe(10);
    expect(await db.session.count({ where: { userId: n.editor.id } })).toBe(1);
    expect(await db.mieterEinladung.count({ where: { mieterId: b.mieterA.id } })).toBe(0);
  });

  it("Server Action: Haken „zweitenFaktorEntfernen“ wirkt nur für Administratoren", async () => {
    const m = await mieterMitFaktor();
    const daten = () => formular({ mieterId: m.mieterA.id, zweitenFaktorEntfernen: "ja" });

    expect(await erzeugeEinladungAktion(START, daten())).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/Nicht angemeldet/) });
    sitzung.akteur = n.editor.sitzung;
    expect(await erzeugeEinladungAktion(START, daten())).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/Nur Administratoren/) });
    expect((await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } })).totpAktivSeit).not.toBeNull();

    sitzung.akteur = n.admin.sitzung;
    expect(await erzeugeEinladungAktion(START, daten())).toMatchObject({ status: "link", email: EMAIL_A });
    expect((await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } })).totpAktivSeit).toBeNull();
  });

  // Paket „luecken2“: eigener Knopf, ohne neuen Link
  it("nur zurücksetzen: Passwort und Zugang bleiben; Codes, Sitzungen und Mitteilungen sind weg; danach neu einrichtbar", async () => {
    const m = await mieterMitFaktor();
    const vorher = await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } });
    await db.pushAbo.create({ data: { nutzerId: m.nutzer.id, endpunktHash: "h", abo: "x", host: "fcm.googleapis.com", geraet: "Handy", fuerMieter: true } });
    await setzeZweitenFaktorZurueck(n.admin.sitzung, m.mieterA.id);
    const u = await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } });
    expect(u).toMatchObject({ totpAktivSeit: null, totpGeheimnisVerschluesselt: null, totpLetzterSchritt: null, passwortHash: vorher.passwortHash });
    expect([await db.wiederherstellungsCode.count(), await db.session.count({ where: { userId: u.id } }), await db.pushAbo.count(), await db.mieterEinladung.count({ where: { eingeloestAm: null } })]).toEqual([0, 0, 0, 0]);
    expect((await listeZugaenge(n.admin.sitzung, m.mvA.id))[0]).toMatchObject({ art: "aktiv", zweiterFaktor: false });
    expect(await db.auditLog.findFirstOrThrow({ where: { aktion: "zweiter-faktor-entfernen" } })).toMatchObject({ objektArt: "Mieter", objektId: m.mieterA.id, nutzerId: n.admin.id, details: { geloeschteCodes: 10, beendeteSitzungen: 2 } });
    expect(await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).toMatchObject({ ok: true, zweiterFaktor: false });
    // ohne eingerichteten Faktor und ohne Zugang gibt es nichts zurückzusetzen
    for (const id of [m.mieterA.id, m.mieterB.id]) expect(await fehlerVon(setzeZweitenFaktorZurueck(n.admin.sitzung, id))).toBeInstanceOf(RegelFehler);
    expect((await richteZweitenFaktorEin(m.akteur)).codes).toHaveLength(10);
  });

  it("nur zurücksetzen: nur ADMIN in der Web-Oberfläche, nie bei Konten der Verwaltung; die Server Action prüft dasselbe", async () => {
    const m = await mieterMitFaktor();
    const adminKey: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_test" };
    for (const a of [n.editor.sitzung, n.viewer.sitzung, adminKey, m.akteur]) expect(await fehlerVon(setzeZweitenFaktorZurueck(a, m.mieterA.id))).toBeInstanceOf(VerbotenFehler);
    const daten = formular({ mieterId: m.mieterA.id });
    expect(await setzeZweitenFaktorZurueckAktion(START, daten)).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/Nicht angemeldet/) });
    sitzung.akteur = n.editor.sitzung;
    expect(await setzeZweitenFaktorZurueckAktion(START, daten)).toMatchObject({ status: "fehler", meldung: expect.stringMatching(/Nur Administratoren/) });
    expect((await db.user.findUniqueOrThrow({ where: { id: m.nutzer.id } })).totpAktivSeit).not.toBeNull();
    expect(await db.session.count({ where: { userId: m.nutzer.id } })).toBe(2);

    await richteZweitenFaktorEin(n.editor.sitzung);
    await db.mieterZugang.create({ data: { mieterId: m.mieterB.id, userId: n.editor.id } });
    expect(await fehlerVon(setzeZweitenFaktorZurueck(n.admin.sitzung, m.mieterB.id))).toBeInstanceOf(VerbotenFehler);
    expect((await db.user.findUniqueOrThrow({ where: { id: n.editor.id } })).totpAktivSeit).not.toBeNull();

    sitzung.akteur = n.admin.sitzung;
    expect(await setzeZweitenFaktorZurueckAktion(START, daten)).toMatchObject({ status: "ok" });
  });
});
