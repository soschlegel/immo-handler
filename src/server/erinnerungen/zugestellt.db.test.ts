// Paket „nachzug2“ gegen DATABASE_URL_TEST: Hinweise, die ohne Versand entstehen (Aufruf von „Was steht an“ bzw. der
// Glocke, „Jetzt prüfen“), gelten als zugestellt – der nächste Lauf im Worker schickt dafür keine Mitteilung. Was im
// Worker entsteht, geht wie bisher hinaus; ebenso eine spätere, dringendere Stufe (Nebenkostenfrist 30 → 7 Tage).
// Versand an einen nachgestellten Push-Dienst, nichts geht ins Netz.

import { createECDH } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import type { Transport } from "@/server/abruf/transport";
import { db } from "@/server/db";
import * as erinnerungen from "@/server/dienste/erinnerungen";
import * as geraete from "@/server/dienste/erinnerungen-geraete";
import { bauePruefbestand } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { fuehreErinnerungslaufAus } from "./lauf";
import { setzePushVersand } from "./push";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

/** Nachgestellter Push-Dienst: zählt die Anfragen. */
function nachgestellterDienst() {
  const anfragen: string[] = [];
  const transport: Transport = async (ziel) => {
    anfragen.push(ziel.pfad);
    return { status: 201, kopf: {}, inhalt: Buffer.alloc(0) };
  };
  setzePushVersand({ transport, aufloeser: async () => [{ address: "142.250.185.10", family: 4 }] });
  return anfragen;
}

function geraet(name: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: Buffer.alloc(16, 7).toString("base64url") }, geraet: name };
}

describe.skipIf(!hatTestDatenbank)("Paket „nachzug2“: ohne Versand Entstandenes gilt als zugestellt (Datenbank)", () => {
  const n = mitNutzern();
  afterEach(async () => {
    setzePushVersand(null);
    await db.systemzustand.deleteMany({ where: { schluessel: "erinnerungen" } });
  });

  /** Admin mit Gerät und ohne Ruhezeit (der Test hängt nicht von der Uhrzeit ab), eine überfällige Aufgabe. */
  async function aufbau() {
    const b = await bauePruefbestand(n.admin.sitzung);
    await db.user.update({ where: { id: n.admin.id }, data: { erinnerungsEinstellungen: { ruheVon: 0, ruheBis: 0 } } });
    const anfragen = nachgestellterDienst();
    await geraete.meldeGeraetAn(n.admin.sitzung, geraet("handy"));
    await db.aufgabe.create({ data: { wohnungId: b.eigen.w1.id, titel: "Rauchmelder prüfen", faelligAm: plusTage(heute(), -1) } });
    return { b, anfragen };
  }
  const aktive = (nutzerId: string) => db.erinnerung.findMany({ where: { nutzerId, erledigtAm: null } });

  it("Aufruf von „Was steht an“ (Merker): Hinweise zugestellt, der nächste Lauf im Worker sendet nichts dafür", async () => {
    const { anfragen } = await aufbau();
    await db.user.update({ where: { id: n.admin.id }, data: { hinweiseVorgemerktAm: new Date() } });
    expect(await erinnerungen.aktualisiereMeineErinnerungenVorgemerkt(n.admin.sitzung)).toBe(true);
    const liste = await aktive(n.admin.id);
    expect(liste.some((h) => h.anlass === "aufgabe")).toBe(true);
    expect(liste.every((h) => h.gesendetAm !== null)).toBe(true);
    // Lauf im Worker kurz danach: nichts Neues, also keine Mitteilung
    const r = await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id });
    expect(r.gesendet).toBe(0);
    expect(anfragen).toHaveLength(0);
  });

  it("„Jetzt prüfen“: ebenso zugestellt, keine Mitteilung danach", async () => {
    const { anfragen } = await aufbau();
    expect((await erinnerungen.aktualisiereMeineErinnerungen(n.admin.sitzung)).neu).toBeGreaterThan(0);
    expect((await aktive(n.admin.id)).every((h) => h.gesendetAm !== null)).toBe(true);
    expect((await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id })).gesendet).toBe(0);
    expect(anfragen).toHaveLength(0);
  });

  it("Hinweis entsteht im Lauf des Workers: Mitteilung wie bisher, einmal", async () => {
    const { anfragen } = await aufbau();
    expect((await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id })).gesendet).toBe(1);
    expect(anfragen).toHaveLength(1);
    expect((await aktive(n.admin.id)).every((h) => h.gesendetAm !== null)).toBe(true);
    await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id });
    expect(anfragen).toHaveLength(1);
  });

  it("neuer Anlass nach dem Seitenaufruf: nur er geht hinaus", async () => {
    const { b, anfragen } = await aufbau();
    await erinnerungen.aktualisiereMeineErinnerungen(n.admin.sitzung);
    const vorher = new Set((await aktive(n.admin.id)).map((h) => h.id));
    await db.aufgabe.create({ data: { wohnungId: b.eigen.w1.id, titel: "Dachrinne", faelligAm: plusTage(heute(), -2) } });
    expect((await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id })).gesendet).toBe(1);
    const neu = (await aktive(n.admin.id)).filter((h) => !vorher.has(h.id));
    expect(neu).toHaveLength(1);
    expect(neu[0].gesendetAm).not.toBeNull();
    expect(anfragen).toHaveLength(1);
  });

  it("dringender: Nebenkostenfrist beim Seitenaufruf in Stufe 30 (still), später im Worker Stufe 7 → Mitteilung", async () => {
    const { b, anfragen } = await aufbau();
    await db.aufgabe.deleteMany({});
    await db.mietstufe.updateMany({ where: { mietverhaeltnisId: b.eigen.mv1.id }, data: { nebenkostenVorauszahlungCent: 10000 } });
    // Dienstag, 22.12.2026, 11 Uhr: Frist 31.12.2026 in 9 Tagen → Stufe 30, entsteht beim Seitenaufruf
    await fuehreErinnerungslaufAus({ jetzt: new Date("2026-12-22T10:00:00Z"), nurNutzerId: n.admin.id, ohneVersand: true });
    const stufe30 = await db.erinnerung.findUniqueOrThrow({ where: { nutzerId_schluessel: { nutzerId: n.admin.id, schluessel: `nebenkosten:${b.eigen.mv1.id}:2025:30` } } });
    expect(stufe30.gesendetAm).not.toBeNull();
    expect((await fuehreErinnerungslaufAus({ jetzt: new Date("2026-12-22T10:15:00Z"), nurNutzerId: n.admin.id })).gesendet).toBe(0);
    expect(anfragen).toHaveLength(0);
    // Freitag, 25.12.2026: 6 Tage → Stufe 7, entsteht im Worker → Mitteilung wie bisher
    expect((await fuehreErinnerungslaufAus({ jetzt: new Date("2026-12-25T10:00:00Z"), nurNutzerId: n.admin.id })).gesendet).toBe(1);
    expect(anfragen).toHaveLength(1);
    const stufe7 = await db.erinnerung.findUniqueOrThrow({ where: { nutzerId_schluessel: { nutzerId: n.admin.id, schluessel: `nebenkosten:${b.eigen.mv1.id}:2025:7` } } });
    expect(stufe7.datum).toEqual(tag("2026-12-31"));
    expect(stufe7.gesendetAm).toEqual(new Date("2026-12-25T10:00:00Z"));
  });
});
