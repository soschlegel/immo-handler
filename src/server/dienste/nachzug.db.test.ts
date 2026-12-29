// Paket „nachzug“ gegen DATABASE_URL_TEST: Merker „Hinweise neu bestimmen“. Neue Zuordnung → Hinweis beim nächsten
// Aufruf sofort da; ohne Merker kein Abgleich; Person ohne Anlässe nicht bei jedem Aufruf; entzogene Zuordnung
// (Liste sofort über die Sicht beim Lesen, Glocke nach dem Bestimmen); Merker aus der Sitzungsabfrage.

import { describe, expect, it, vi } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { aktualisiereMeineErinnerungenVorgemerkt as bestimme, listeMeineErinnerungen, zaehleMeineErinnerungen } from "./erinnerungen";
import { aendereRolle, ladeEin } from "./nutzer";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { holeZugang, setzeZugang } from "./zugang";

const EMAIL = "paula@nachzug.test";

describe.skipIf(!hatTestDatenbank)("Paket „nachzug“: Hinweise nach neuer Zuordnung (Datenbank)", () => {
  const n = mitNutzern();
  const merker = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id }, select: { hinweiseVorgemerktAm: true } })).hinweiseVorgemerktAm;

  /** Objekt mit überfälliger Aufgabe; Paula eingeladen (eingeschränkt, ohne Zuordnung) und angemeldet. */
  async function aufbau() {
    const admin = n.admin.sitzung;
    const o = await legeWohnobjektAn(admin, { name: "Nachzughaus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(admin, o.id, { bezeichnung: "WE 1" });
    await db.aufgabe.create({ data: { wohnungId: w.id, titel: "Rauchmelder prüfen", faelligAm: plusTage(heute(), -1) } });
    await ladeEin(admin, { email: EMAIL, rolle: "EDITOR", eingeschraenkt: "ja" });
    const u = await db.user.create({ data: { email: EMAIL, name: "Paula", rolle: "EDITOR" } });
    // je Aufruf ein neuer Akteur wie je Anfrage (die Sicht ist am Akteur-Objekt zwischengespeichert)
    const paula = (): Akteur => ({ art: "sitzung", nutzer: { id: u.id, email: EMAIL, name: "Paula", rolle: "EDITOR", eingeschraenkt: true } });
    return { admin, o, u, paula };
  }

  async function ordneZu(admin: Akteur, freigaben: { wohnobjektId: string; recht: "LESEN" | "BEARBEITEN" }[]) {
    const z = await holeZugang(admin, EMAIL);
    await setzeZugang(admin, EMAIL, z.version, { eingeschraenkt: "ja", eigentuemerIds: [], freigaben });
  }

  it("neues Konto: einmal bestimmt; Person ohne Anlässe danach nicht bei jedem Aufruf neu (ohne Merker kein Abgleich)", async () => {
    const { u, paula } = await aufbau();
    expect(await merker(u.id)).not.toBeNull();
    expect(await bestimme(paula())).toBe(true);
    expect(await merker(u.id)).toBeNull();
    expect(await listeMeineErinnerungen(paula())).toEqual([]);
    // weitere Aufrufe: kein Abgleich mehr, obwohl die Person weiter keinen Hinweis hat
    expect(await bestimme(paula())).toBe(false);
    expect(await bestimme(paula())).toBe(false);
    expect(await db.erinnerung.count({ where: { nutzerId: u.id } })).toBe(0);
  });

  it("Admin ordnet ein Objekt zu → Merker gesetzt, beim nächsten Aufruf ist der Hinweis da (ohne Mitteilung)", async () => {
    const { admin, o, u, paula } = await aufbau();
    await bestimme(paula());
    await ordneZu(admin, [{ wohnobjektId: o.id, recht: "LESEN" }]);
    expect(await merker(u.id)).not.toBeNull();
    // bis zum Aufruf entsteht nichts (sonst erst der Lauf im Worker)
    expect(await db.erinnerung.count({ where: { nutzerId: u.id } })).toBe(0);
    expect(await bestimme(paula())).toBe(true);
    const liste = await listeMeineErinnerungen(paula());
    expect(liste.filter((h) => h.anlass === "aufgabe").map((h) => h.titel).join(" ")).toMatch(/Rauchmelder prüfen/);
    expect(await zaehleMeineErinnerungen(paula())).toBe(liste.filter((h) => !h.gelesen).length);
    // Paket „nachzug2“: ohne Mitteilung entstanden, gilt als zugestellt (der Worker sendet nichts nach)
    expect(await db.erinnerung.count({ where: { nutzerId: u.id, gesendetAm: null } })).toBe(0);
    expect(await merker(u.id)).toBeNull();
    expect(await bestimme(paula())).toBe(false);
  });

  it("entzogene Zuordnung: die Liste blendet den Hinweis sofort aus (Sicht beim Lesen), Glocke stimmt nach dem Bestimmen", async () => {
    const { admin, o, u, paula } = await aufbau();
    await bestimme(paula());
    await ordneZu(admin, [{ wohnobjektId: o.id, recht: "LESEN" }]);
    await bestimme(paula());
    expect((await listeMeineErinnerungen(paula())).some((h) => h.anlass === "aufgabe")).toBe(true);

    await ordneZu(admin, []);
    // ohne jeden Abgleich: die Liste zeigt nichts mehr zum nicht mehr sichtbaren Objekt
    expect((await listeMeineErinnerungen(paula())).some((h) => h.anlass === "aufgabe")).toBe(false);
    expect(await merker(u.id)).not.toBeNull();
    // die Glocke zählt nur gespeicherte Hinweise: nach dem Bestimmen (Layout) ist der Hinweis zurückgezogen
    expect(await bestimme(paula())).toBe(true);
    // montags kommt die Wochenübersicht dazu: nicht gegen 0 prüfen, sondern gegen die Liste, in der die Aufgabe fehlt
    const rest = await listeMeineErinnerungen(paula());
    expect(rest.some((h) => h.anlass === "aufgabe")).toBe(false);
    expect(await zaehleMeineErinnerungen(paula())).toBe(rest.filter((h) => !h.gelesen).length);
    expect(await db.erinnerung.count({ where: { nutzerId: u.id, anlass: "aufgabe", erledigtAm: null } })).toBe(0);
  });

  it("Wochenübersicht: ohne Zuordnung keine; eine schon erzeugte zählt nichts Fremdes mehr und verschwindet (Paket „kleinkram“)", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T08:00:00Z") }); // Montag, 9 Uhr in Berlin
    try {
      const { admin, o, u, paula } = await aufbau();
      const zweites = await legeWohnobjektAn(admin, { name: "Bleibehaus", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
      await db.aufgabe.create({ data: { wohnobjektId: zweites.id, titel: "Hecke schneiden", faelligAm: heute() } });
      const woche = async () => (await listeMeineErinnerungen(paula())).find((h) => h.anlass === "woche");
      const gespeichert = () => db.erinnerung.findFirst({ where: { nutzerId: u.id, anlass: "woche" } });

      await ordneZu(admin, [{ wohnobjektId: o.id, recht: "LESEN" }, { wohnobjektId: zweites.id, recht: "LESEN" }]);
      await bestimme(paula());
      expect((await woche())?.text).toBe("2 Hinweise bis Sonntag (mit Überfälligem)");

      // ein Objekt entzogen: sofort nur noch das sichtbare, nach dem Abgleich auch gespeichert
      await ordneZu(admin, [{ wohnobjektId: zweites.id, recht: "LESEN" }]);
      expect((await woche())?.text).toBe("1 Hinweis bis Sonntag (mit Überfälligem)");
      await bestimme(paula());
      expect((await gespeichert())?.daten).toMatchObject({ anzahl: 1, faellig: 1 });

      // alles entzogen: keine Übersicht mehr, auch die Glocke zählt sie nicht
      await ordneZu(admin, []);
      expect(await woche()).toBeUndefined();
      await bestimme(paula());
      expect((await gespeichert())?.erledigtAm).not.toBeNull();
      expect(await zaehleMeineErinnerungen(paula())).toBe(0);

      // am nächsten Montag entsteht für sie keine neue
      vi.setSystemTime(new Date("2026-12-28T08:00:00Z"));
      await fuehreErinnerungslaufAus({ nurNutzerId: u.id });
      expect(await db.erinnerung.count({ where: { nutzerId: u.id, anlass: "woche" } })).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Rollenwechsel setzt den Merker; der Merker aus der Sitzung erspart das Nachlesen, ein jüngerer Merker bleibt stehen", async () => {
    const { admin, u, paula } = await aufbau();
    await bestimme(paula());
    await aendereRolle(admin, { email: EMAIL, rolle: "VIEWER" });
    const gesetzt = await merker(u.id);
    expect(gesetzt).not.toBeNull();

    // Sitzungsabfrage liefert den Merker mit (keine Mehrkosten je Seitenaufruf)
    await db.session.create({ data: { sessionToken: "nachzug-token", userId: u.id, expires: plusTage(new Date(), 1) } });
    const stand = await sitzungsStandFuerToken("nachzug-token");
    expect(stand.stand).toBe("ok");
    const ausSitzung = stand.stand === "ok" ? stand.akteur : paula();
    expect(ausSitzung.nutzer.hinweiseVorgemerktAm?.getTime()).toBe(gesetzt!.getTime());

    // Sitzung sagt „kein Merker“: keine Abfrage, kein Abgleich, der Merker in der Datenbank bleibt
    expect(await bestimme({ art: "sitzung", nutzer: { ...ausSitzung.nutzer, hinweiseVorgemerktAm: null } })).toBe(false);
    expect(await merker(u.id)).not.toBeNull();
    // Merker älter als der gespeicherte (nach dem Lesen neu gesetzt): bleibt für den nächsten Aufruf
    expect(await bestimme({ art: "sitzung", nutzer: { ...ausSitzung.nutzer, hinweiseVorgemerktAm: new Date(gesetzt!.getTime() - 1000) } })).toBe(false);
    expect(await merker(u.id)).not.toBeNull();
    expect(await bestimme(ausSitzung)).toBe(true);
    expect(await merker(u.id)).toBeNull();
  });

  it("nur die eigene Web-Sitzung", async () => {
    const { paula } = await aufbau();
    const key: Akteur = { art: "key", nutzer: paula().nutzer, scope: "WRITE", keyPraefix: "t" };
    await expect(bestimme(key)).rejects.toBeInstanceOf(VerbotenFehler);
  });
});
