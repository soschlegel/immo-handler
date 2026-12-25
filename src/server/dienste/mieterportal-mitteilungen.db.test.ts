// Mitteilungen aufs Gerät von Mietern (Paket „nacharbeit7“): wer einschalten darf, was als Endpunkt gilt, wer eine Mitteilung
// bekommt und wer nie, Text, Bündelung, Grenze, Ruhezeit, gesperrter Zugang. Der Push-Dienst ist nachgestellt, nichts geht ins Netz.

import { createDecipheriv, createECDH, hkdfSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_JE_TAG } from "@/lib/erinnerungen/mieter-anlaesse";
import { TAG_MS } from "@/lib/datum";
import type { Transport } from "@/server/abruf/transport";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { raeumeErinnerungenAuf } from "@/server/erinnerungen/aufraeumen";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { sendeMieterMitteilungen } from "@/server/erinnerungen/mieter-lauf";
import { sendeAnGeraete, setzePushVersand } from "@/server/erinnerungen/push";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import * as geraete from "./erinnerungen-geraete";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { entferneMieterZugang, entsperreMieterZugang, sperreMieterZugang } from "./mieter-zugang";
import { meldeSchaden, merkeSchadenGesehen } from "./mieterportal-schaeden";
import * as portal from "./mieterportal-mitteilungen";
import { aendereSchaden } from "./schaeden";
import { hatTestDatenbank } from "./test-hilfe";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const MINUTE = 60 * 1000;
/** Mittags in Berlin, außerhalb der Ruhezeit; alle Zeiten der Tests hängen daran. */
const MITTAG = new Date("2026-12-22T11:00:00Z");
const nach = (minuten: number) => new Date(MITTAG.getTime() + minuten * MINUTE);

interface Anfrage {
  pfad: string;
  host: string;
  rumpf: Buffer;
}

function dienst(status: number | ((pfad: string) => number) = 201) {
  const anfragen: Anfrage[] = [];
  const transport: Transport = async (ziel, o) => {
    anfragen.push({ pfad: ziel.pfad, host: ziel.host, rumpf: o.rumpf! });
    return { status: typeof status === "number" ? status : status(ziel.pfad), kopf: {}, inhalt: Buffer.alloc(0) };
  };
  setzePushVersand({ transport, aufloeser: async () => [{ address: "142.250.185.10", family: 4 }] });
  return { anfragen, an: () => anfragen.map((a) => a.pfad.split("/").pop()).sort() };
}

function browser(name: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = Buffer.alloc(16, 9);
  return {
    eingabe: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url") }, geraet: name },
    lies(rumpf: Buffer) {
      const as = rumpf.subarray(21, 86);
      const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32));
      const salz = rumpf.subarray(0, 16);
      const d = createDecipheriv("aes-128-gcm", Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: aes128gcm\0"), 16)), Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: nonce\0"), 12)));
      const daten = rumpf.subarray(86);
      d.setAuthTag(daten.subarray(daten.length - 16));
      const klar = Buffer.concat([d.update(daten.subarray(0, daten.length - 16)), d.final()]);
      return JSON.parse(klar.subarray(0, klar.length - 1).toString()) as Record<string, string>;
    },
  };
}

describe.skipIf(!hatTestDatenbank)("Mitteilungen aufs Gerät von Mietern (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  beforeEach(async () => {
    await db.pushAbo.deleteMany();
  });
  afterEach(async () => {
    setzePushVersand(null);
    await db.systemzustand.deleteMany({ where: { schluessel: "erinnerungen" } });
  });

  async function bestand() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { akteur: bernd } = await zugangFuer(n.admin.sitzung, b.mieterB.id, "Bernd wohnt gern im Haus");
    // Mitmieterin mit eigenem Zugang
    const mia = await db.mieter.create({ data: { name: "Mia Mitmieterin", email: "mia@mieter.test", mietverhaeltnisId: b.mvA.id } });
    const { akteur: miaAkteur } = await zugangFuer(n.admin.sitzung, mia.id, "Mia wohnt gern im Haus");
    return { ...b, anna, bernd, mia: miaAkteur };
  }
  type Bestand = Awaited<ReturnType<typeof bestand>>;

  const melde = async (b: Bestand, wer: Akteur = b.anna, mv = b.mvA.id) => (await meldeSchaden(wer, mv, { titel: "GEHEIM Hahn", beschreibung: "GEHEIM tropft", raum: "GEHEIM Bad", dringlichkeit: "BALD" })).id;
  /** Alle Geräte gelten als vor jeder Neuigkeit angemeldet. */
  const schalteEin = async (a: Akteur, name: string) => {
    const g = browser(name);
    const { id } = await portal.meldeMeinGeraetAn(a, g.eingabe);
    await db.pushAbo.update({ where: { id }, data: { erstelltAm: new Date(MITTAG.getTime() - 10 * TAG_MS) } });
    return { ...g, id };
  };
  /** Setzt die Neuigkeit wie `aendereSchaden`, mit fester Zeit. */
  const neuigkeit = (id: string, am: Date) => db.schaden.update({ where: { id }, data: { neuesFuerMieterAm: am } });

  it("ein- und ausschalten: nur Mieter, nur Web-Sitzung, nur mit aktivem Zugang, nur eigene Geräte", async () => {
    const b = await bestand();
    const g = browser("a1").eingabe;
    const key = (a: Akteur): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_x" });
    for (const a of [n.admin.sitzung, n.editor.sitzung, n.viewer.sitzung, key(n.admin.sitzung), key(b.anna)]) {
      for (const tu of [() => portal.holeMeineMitteilungen(a), () => portal.meldeMeinGeraetAn(a, g), () => portal.entferneMeinGeraet(a, "x")]) expect(await fehlerVon(tu())).toBeInstanceOf(VerbotenFehler);
    }
    // Der Weg der Verwaltung bleibt Mietern verschlossen
    for (const tu of [() => geraete.holeMitteilungsZustand(b.anna), () => geraete.meldeGeraetAn(b.anna, g), () => geraete.sendeProbemitteilung(b.anna), () => geraete.setzeMieterMitteilungenErlaubt(b.anna, true)]) expect(await fehlerVon(tu())).toBeInstanceOf(VerbotenFehler);
    expect(await db.pushAbo.count()).toBe(0);

    const { id } = await portal.meldeMeinGeraetAn(b.anna, g);
    expect(await db.pushAbo.findUniqueOrThrow({ where: { id } })).toMatchObject({ nutzerId: b.anna.nutzer.id, fuerMieter: true, host: "fcm.googleapis.com" });
    const zustand = await portal.holeMeineMitteilungen(b.anna);
    expect(zustand).toMatchObject({ erlaubt: true, schluessel: expect.any(String), geraete: [{ id, name: "a1" }] });
    expect(JSON.stringify(zustand)).not.toContain("fcm/send");
    expect((await portal.holeMeineMitteilungen(b.bernd)).geraete).toEqual([]);
    expect(await fehlerVon(portal.entferneMeinGeraet(b.bernd, id))).toBeInstanceOf(NichtGefundenFehler);
    // Ein Gerät der Verwaltung lässt sich hier weder sehen noch entfernen und umgekehrt
    const { id: adminGeraet } = await geraete.meldeGeraetAn(n.admin.sitzung, browser("admin").eingabe);
    expect(await fehlerVon(portal.entferneMeinGeraet(b.anna, adminGeraet))).toBeInstanceOf(NichtGefundenFehler);
    expect(await fehlerVon(geraete.entferneGeraet(n.admin.sitzung, id))).toBeInstanceOf(NichtGefundenFehler);
    await portal.entferneMeinGeraet(b.anna, id);
    expect(await db.pushAbo.findMany({ select: { id: true } })).toEqual([{ id: adminGeraet }]);
    expect(JSON.stringify(await db.auditLog.findMany({ where: { objektArt: "PushAbo" } }))).not.toMatch(/fcm\/send|p256dh/);
  });

  it("Endpunkt: nur https an zugelassenen Push-Diensten – keine internen, eigenen oder verkleideten Adressen; auch der Versand prüft", async () => {
    const b = await bestand();
    const g = browser("a1").eingabe;
    const boese = [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://localhost/push",
      "https://127.0.0.1/push",
      "https://[::1]/push",
      "https://10.0.0.5/push",
      "https://192.168.178.1/push",
      "https://169.254.169.254/latest/meta-data",
      "https://db:5432/",
      "https://example.org/push",
      "https://fcm.googleapis.com:8443/fcm/send/x",
      "https://nutzer:wort@fcm.googleapis.com/fcm/send/x",
      "https://fcm.googleapis.com.example.org/fcm/send/x",
      "https://xpush.apple.com/x",
      "https://example.org/https://fcm.googleapis.com/fcm/send/x",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "",
    ];
    for (const endpoint of boese) expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, { ...g, endpoint })), endpoint).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, { ...g, endpoint: 5 }))).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, { ...g, keys: { p256dh: "AAAA", auth: "AAAA" } }))).toBeInstanceOf(EingabeFehler);
    expect(await db.pushAbo.count()).toBe(0);
    // Zeigt ein zugelassener Name auf eine interne Adresse, verbindet der Versand nicht
    await schalteEin(b.anna, "a1");
    const transport = vi.fn();
    for (const address of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "169.254.169.254"]) {
      setzePushVersand({ transport, aufloeser: async () => [{ address, family: 4 }] });
      expect((await sendeAnGeraete(b.anna.nutzer.id, { titel: "x", text: "x", ziel: "/mein" }, { fuerMieter: true })).ok).toBe(0);
    }
    expect(transport).not.toHaveBeenCalled();
  });

  it(`Grenzen: höchstens ${portal.MAX_MIETER_GERAETE} Geräte und ${portal.MAX_ANMELDUNGEN_JE_TAG} Anmeldungen am Tag, auch gleichzeitig`, async () => {
    const b = await bestand();
    const versuche = await Promise.allSettled(Array.from({ length: portal.MAX_MIETER_GERAETE + 2 }, (_, i) => portal.meldeMeinGeraetAn(b.anna, browser(`g${i}`).eingabe)));
    expect(versuche.filter((v) => v.status === "fulfilled")).toHaveLength(portal.MAX_MIETER_GERAETE);
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, browser("zu-viel").eingabe))).toBeInstanceOf(RegelFehler);
    // Dasselbe Gerät noch einmal geht, zählt aber zur Tagesgrenze
    const [vorhanden] = (await portal.holeMeineMitteilungen(b.anna)).geraete;
    const nochmal = browser(vorhanden!.name).eingabe;
    for (let i = portal.MAX_MIETER_GERAETE; i < portal.MAX_ANMELDUNGEN_JE_TAG; i++) await portal.meldeMeinGeraetAn(b.anna, nochmal);
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, nochmal))).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect(await db.pushAbo.count()).toBe(portal.MAX_MIETER_GERAETE);
    await portal.meldeMeinGeraetAn(b.bernd, browser("b1").eingabe);
  });

  it("Neues zur Meldung (auch per Key): neutraler Text an alle Konten dieses Mietverhältnisses, sonst an niemanden", async () => {
    const b = await bestand();
    const anna = await schalteEin(b.anna, "anna");
    await schalteEin(b.mia, "mia");
    await schalteEin(b.bernd, "bernd");
    await geraete.meldeGeraetAn(n.admin.sitzung, browser("admin").eingabe);
    const id = await melde(b);
    const { anfragen, an } = dienst();
    // Die Meldung selbst und interne Änderungen sind nichts Neues
    await aendereSchaden(n.editor.sitzung, id, 1, { verlauf: { notiz: "GEHEIM intern" } });
    expect(await sendeMieterMitteilungen(new Date(Date.now() + TAG_MS / 2))).toBe(0);
    const key: Akteur = { art: "key", nutzer: n.editor.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    const schritte = [
      () => aendereSchaden(key, id, 2, { verlauf: { status: "IN_PRUEFUNG" } }),
      () => aendereSchaden(n.editor.sitzung, id, 3, { verlauf: { mitteilung: "GEHEIM Wir kommen" } }),
      () => aendereSchaden(key, id, 4, { vorgang: { terminAm: "2030-01-10", terminVon: "08:00" } }),
    ];
    for (const [i, schritt] of schritte.entries()) {
      await schritt();
      expect((await db.schaden.findUniqueOrThrow({ where: { id } })).neuesFuerMieterAm, String(i)).not.toBeNull();
      await db.mieterMitteilung.deleteMany();
      await neuigkeit(id, nach(i * 60));
      anfragen.length = 0;
      expect(await sendeMieterMitteilungen(nach(i * 60 + 5))).toBe(1);
      expect(an()).toEqual(["anna", "mia"]);
    }
    const inhalt = anna.lies(anfragen.find((a) => a.pfad.endsWith("/anna"))!.rumpf);
    expect(inhalt).toEqual({ titel: "Neues zu Ihrer Meldung", text: "Zu Ihrer Schadensmeldung gibt es eine Neuigkeit.", ziel: `/mein/${b.mvA.id}/schaeden/${id}` });
    // Kein Freitext im Vermerk und im Protokoll
    expect(JSON.stringify([await db.mieterMitteilung.findMany(), await db.auditLog.findMany({ where: { objektArt: "PushAbo" } })])).not.toMatch(/GEHEIM|Anna|Seeweg/);
  });

  it("Bereiche getrennt: kein Verwaltungs-Anlass an Mieter, kein Mieter-Anlass an die Verwaltung, auch nicht nach einem Rollenwechsel", async () => {
    const b = await bestand();
    await schalteEin(b.anna, "anna");
    await geraete.meldeGeraetAn(n.admin.sitzung, browser("admin").eingabe);
    const id = await melde(b);
    await db.schaden.update({ where: { id }, data: { dringlichkeit: "NOTFALL", notfallGemeldet: true } });
    const { an, anfragen } = dienst();
    await fuehreErinnerungslaufAus();
    expect(an()).toEqual(["admin"]);
    // Selbst mit der Rolle eines Verwalters bekommt ein Abo aus dem Mieterbereich nie einen Hinweis der Verwaltung
    anfragen.length = 0;
    await db.user.update({ where: { id: b.anna.nutzer.id }, data: { rolle: "ADMIN" } });
    expect(await sendeAnGeraete(b.anna.nutzer.id, { titel: "Verwaltung", text: "x", ziel: "/" })).toMatchObject({ ok: 0 });
    await neuigkeit(id, MITTAG);
    expect(await sendeMieterMitteilungen(nach(5))).toBe(0);
    // … und ein Abo der Verwaltung keine Mitteilung des Mieterbereichs
    await db.user.update({ where: { id: b.anna.nutzer.id }, data: { rolle: "MIETER" } });
    await db.pushAbo.updateMany({ where: { nutzerId: b.anna.nutzer.id }, data: { fuerMieter: false } });
    await db.pushAbo.updateMany({ where: { nutzerId: n.admin.id }, data: { fuerMieter: true, erstelltAm: new Date(0) } });
    expect(await sendeMieterMitteilungen(nach(5))).toBe(0);
    expect(anfragen).toEqual([]);
  });

  it("gesperrter oder entfernter Zugang: Abo gelöscht, nichts geht mehr hinaus, kein neues Einschalten; Mitmieter bleiben", async () => {
    const b = await bestand();
    await schalteEin(b.anna, "anna");
    await schalteEin(b.mia, "mia");
    const id = await melde(b);
    const { an, anfragen } = dienst();
    // Schon die Sperre allein genügt, auch wenn ein Abo stehen bliebe
    await db.mieterZugang.updateMany({ where: { userId: b.anna.nutzer.id }, data: { gesperrtAm: new Date() } });
    await neuigkeit(id, MITTAG);
    await sendeMieterMitteilungen(nach(5));
    expect(an()).toEqual(["mia"]);
    await db.mieterZugang.updateMany({ where: { userId: b.anna.nutzer.id }, data: { gesperrtAm: null } });

    await sperreMieterZugang(n.admin.sitzung, b.mieterA.id);
    expect(await db.pushAbo.count({ where: { nutzerId: b.anna.nutzer.id } })).toBe(0);
    expect(await db.auditLog.findFirstOrThrow({ where: { aktion: "zugang-sperren" } })).toMatchObject({ details: { abgemeldeteGeraete: 1 } });
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, browser("neu").eingabe))).toBeInstanceOf(NichtGefundenFehler);
    expect((await portal.holeMeineMitteilungen(b.anna)).erlaubt).toBe(false);
    // Entsperrt: nichts lebt von selbst wieder auf
    await entsperreMieterZugang(n.admin.sitzung, b.mieterA.id);
    anfragen.length = 0;
    await neuigkeit(id, nach(60));
    await sendeMieterMitteilungen(nach(65));
    expect(an()).toEqual(["mia"]);
    // Zugang ganz entfernt, ein verwaistes Abo wird nicht bedient und von der Wartung gelöscht
    await schalteEin(b.anna, "anna2");
    await db.mieterZugang.updateMany({ where: { userId: b.anna.nutzer.id }, data: { gesperrtAm: new Date() } });
    await entferneMieterZugang(n.admin.sitzung, b.mieterA.id);
    anfragen.length = 0;
    await neuigkeit(id, nach(120));
    await sendeMieterMitteilungen(nach(125));
    expect(an()).toEqual(["mia"]);
    await raeumeErinnerungenAuf();
    expect((await db.pushAbo.findMany({ select: { geraet: true } })).map((g) => g.geraet)).toEqual(["mia"]);
  });

  it("neues Passwort über einen Link: Mitteilungen auf früheren Geräten enden wie die Sitzungen", async () => {
    const b = await bestand();
    await schalteEin(b.anna, "anna");
    await schalteEin(b.bernd, "bernd");
    await zugangFuer(n.admin.sitzung, b.mieterA.id, "Anna hat ein neues Passwort");
    expect((await db.pushAbo.findMany({ select: { geraet: true } })).map((g) => g.geraet)).toEqual(["bernd"]);
  });

  it("Bündelung, Mindestabstand, Tagesgrenze und Ruhezeit; Gesehenes und vor dem Einschalten Geschehenes kommt nicht", async () => {
    const b = await bestand();
    const { id: annaGeraet } = await schalteEin(b.anna, "anna");
    const id = await melde(b);
    const { anfragen, an } = dienst();
    // Zwei Änderungen kurz hintereinander: eine Mitteilung; ein weiterer Lauf und gleichzeitige Läufe senden nicht doppelt
    await neuigkeit(id, nach(0));
    expect(await sendeMieterMitteilungen(nach(2))).toBe(0);
    await neuigkeit(id, nach(3));
    expect(await sendeMieterMitteilungen(nach(5))).toBe(0);
    const laeufe = await Promise.all([sendeMieterMitteilungen(nach(8)), sendeMieterMitteilungen(nach(8)), sendeMieterMitteilungen(nach(8))]);
    expect(laeufe.reduce((x, y) => x + y, 0)).toBe(1);
    expect(await sendeMieterMitteilungen(nach(9))).toBe(0);
    // Neues nach 10 Minuten wartet den Mindestabstand ab
    await neuigkeit(id, nach(10));
    expect(await sendeMieterMitteilungen(nach(16))).toBe(0);
    expect(await sendeMieterMitteilungen(nach(23))).toBe(1);
    expect(anfragen).toHaveLength(2);
    // Inzwischen geöffnet: keine Mitteilung
    await neuigkeit(id, nach(60));
    await merkeSchadenGesehen(b.anna, b.mvA.id, id, nach(60).toISOString());
    expect(await sendeMieterMitteilungen(nach(70))).toBe(0);
    // Ruhezeit (21–7): zwei Änderungen am Abend, morgens eine Mitteilung
    const abend = new Date("2026-12-22T20:30:00Z");
    await neuigkeit(id, abend);
    expect(await sendeMieterMitteilungen(new Date("2026-12-22T21:00:00Z"))).toBe(0);
    await neuigkeit(id, new Date("2026-12-22T22:00:00Z"));
    expect(await sendeMieterMitteilungen(new Date("2026-12-23T05:59:00Z"))).toBe(0);
    expect(await sendeMieterMitteilungen(new Date("2026-12-23T06:00:00Z"))).toBe(1);
    expect(await sendeMieterMitteilungen(new Date("2026-12-23T06:30:00Z"))).toBe(0);
    expect(anfragen).toHaveLength(3);

    // Tagesgrenze je Mietverhältnis über alle Meldungen; das andere Mietverhältnis bleibt frei
    await schalteEin(b.bernd, "bernd");
    const fremd = await melde(b, b.bernd, b.mvB.id);
    const spaeter = new Date("2027-01-05T09:00:00Z");
    await db.mieterMitteilung.createMany({ data: Array.from({ length: MAX_JE_TAG }, (_, i) => ({ mietverhaeltnisId: b.mvA.id, anlass: "schaden-neues", bezugId: `anderer-${i}`, standAm: spaeter, zugestellt: true, gesendetAm: spaeter })) });
    await neuigkeit(id, spaeter);
    await neuigkeit(fremd, spaeter);
    anfragen.length = 0;
    await sendeMieterMitteilungen(new Date(spaeter.getTime() + 10 * MINUTE));
    expect(an()).toEqual(["bernd"]);
    await sendeMieterMitteilungen(new Date(spaeter.getTime() + TAG_MS + MINUTE));
    expect(an()).toEqual(["anna", "bernd"]);
    // Was vor dem Einschalten geschah, kommt nicht nach
    await db.pushAbo.update({ where: { id: annaGeraet }, data: { erstelltAm: new Date("2027-01-07T10:00:00Z") } });
    await neuigkeit(id, new Date("2027-01-07T09:00:00Z"));
    expect(await sendeMieterMitteilungen(new Date("2027-01-07T11:00:00Z"))).toBe(0);
  });

  it("Schalter der Verwaltung: aus = nichts geht hinaus und niemand schaltet ein, ausschalten geht weiter; beide Schalter unabhängig", async () => {
    const b = await bestand();
    const { id: geraetId } = await schalteEin(b.anna, "anna");
    const id = await melde(b);
    const { anfragen } = dienst();
    for (const a of [n.editor.sitzung, n.viewer.sitzung]) expect(await fehlerVon(geraete.setzeMieterMitteilungenErlaubt(a, false))).toBeInstanceOf(VerbotenFehler);
    expect((await geraete.holeMitteilungsZustand(n.admin.sitzung)).mieterErlaubt).toBe(true); // Vorgabe
    await geraete.setzeMieterMitteilungenErlaubt(n.admin.sitzung, false);
    await neuigkeit(id, MITTAG);
    expect(await sendeMieterMitteilungen(nach(5))).toBe(0);
    expect(await portal.holeMeineMitteilungen(b.anna)).toMatchObject({ erlaubt: false, schluessel: null, geraete: [{ id: geraetId }] });
    expect(await fehlerVon(portal.meldeMeinGeraetAn(b.anna, browser("neu").eingabe))).toBeInstanceOf(RegelFehler);
    // Der Schalter der Installation lässt den für Mieter stehen
    await geraete.setzeMitteilungenErlaubt(n.admin.sitzung, false);
    await geraete.setzeMitteilungenErlaubt(n.admin.sitzung, true);
    expect(await geraete.holeMitteilungsZustand(n.admin.sitzung)).toMatchObject({ erlaubt: true, mieterErlaubt: false });
    await geraete.setzeMieterMitteilungenErlaubt(n.admin.sitzung, true);
    await geraete.setzeMitteilungenErlaubt(n.admin.sitzung, false);
    expect(await sendeMieterMitteilungen(nach(5))).toBe(0);
    await portal.entferneMeinGeraet(b.anna, geraetId);
    expect(anfragen).toEqual([]);
  });

  it("Fehler: abgelaufenes Gerät wird entfernt, Nichterreichbares später erneut versucht; die Änderung am Schaden bleibt davon unberührt", async () => {
    const b = await bestand();
    await schalteEin(b.anna, "weg");
    await schalteEin(b.anna, "gut");
    const id = await melde(b);
    let { an } = dienst((pfad) => (pfad.endsWith("/weg") ? 410 : 201));
    await neuigkeit(id, nach(0));
    expect(await sendeMieterMitteilungen(nach(5))).toBe(1);
    expect((await portal.holeMeineMitteilungen(b.anna)).geraete.map((g) => g.name)).toEqual(["gut"]);
    // Dienst vorübergehend gestört: erst nach dem Mindestabstand wieder
    await neuigkeit(id, nach(60));
    ({ an } = dienst(503));
    expect(await sendeMieterMitteilungen(nach(65))).toBe(0);
    expect(an()).toEqual(["gut"]);
    ({ an } = dienst());
    expect(await sendeMieterMitteilungen(nach(66))).toBe(0);
    expect(await sendeMieterMitteilungen(nach(80))).toBe(1);
    expect(an()).toEqual(["gut"]);
    // Bricht der Versand ganz ab, wird nur protokolliert; `aendereSchaden` hängt nicht am Versand
    const konsole = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.$executeRawUnsafe(`ALTER TABLE "MieterMitteilung" RENAME TO "MieterMitteilungWeg"`);
    try {
      await aendereSchaden(n.editor.sitzung, id, 1, { verlauf: { status: "IN_PRUEFUNG" } });
      await neuigkeit(id, nach(200));
      expect(await sendeMieterMitteilungen(nach(210))).toBe(0);
      expect(konsole).toHaveBeenCalledWith("Mitteilung an Mieter nicht gesendet:", expect.anything());
      expect(JSON.stringify(konsole.mock.calls)).not.toContain("GEHEIM");
    } finally {
      await db.$executeRawUnsafe(`ALTER TABLE "MieterMitteilungWeg" RENAME TO "MieterMitteilung"`);
      konsole.mockRestore();
    }
  });
});
