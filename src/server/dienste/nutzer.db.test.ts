// Datenbank-Tests der Dienste nutzer und audit-ansicht gegen DATABASE_URL_TEST.

import { PrismaAdapter } from "@auth/prisma-adapter";
import { describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { freischaltungFuer } from "@/server/anmeldung/abgleich";
import { db } from "@/server/db";
import { ADMIN_EMAIL, mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { pruefeApiKey } from "./api-keys";
import { listeAuditLog, vergissFilterAuswahl } from "./audit-ansicht";
import { legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { aendereRolle, ladeEin, listePersonen, sperreAus } from "./nutzer";
import { MELDUNG_ADMIN_EMAILS, MELDUNG_SELBST_AUSSPERREN, MELDUNG_SELBST_HERABSTUFEN } from "./nutzer-regeln";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

async function sitzungFuer(nutzerId: string) {
  const token = `t-${nutzerId}-${Math.random().toString(36).slice(2)}`;
  await db.session.create({ data: { sessionToken: token, userId: nutzerId, expires: new Date(Date.now() + 86_400_000) } });
  return token;
}

/** Wie Auth.js die Sitzung je Anfrage liest (Datenbank-Strategie). */
async function rolleDerSitzung(token: string) {
  const ergebnis = await PrismaAdapter(db).getSessionAndUser!(token);
  return ergebnis ? (ergebnis.user as unknown as { rolle: string }).rolle : null;
}

describe.skipIf(!hatTestDatenbank)("Personen und Einladungen (Datenbank)", () => {
  const n = mitNutzern();

  it("lädt ein: Adresse normalisiert, AuditLog, doppelt und ADMIN_EMAILS abgelehnt", async () => {
    const e = await ladeEin(n.admin.sitzung, { email: "  Neu@Example.COM ", rolle: "EDITOR" });
    expect(e).toMatchObject({ email: "neu@example.com", rolle: "EDITOR" });
    expect(await freischaltungFuer("neu@example.com", true)).toEqual({ erlaubt: true, email: "neu@example.com", rolle: "EDITOR", eingeschraenkt: false });
    const audit = await db.auditLog.findMany({ where: { objektArt: "Einladung" } });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ aktion: "einladen", kanal: "WEB", nutzerId: n.admin.id, objektId: e.id });
    expect(audit[0].details).toEqual({ email: "neu@example.com", rolle: "EDITOR" });

    const doppelt = await fehlerVon(ladeEin(n.admin.sitzung, { email: "neu@example.com", rolle: "VIEWER" }));
    expect(doppelt).toBeInstanceOf(EingabeFehler);
    expect((doppelt as EingabeFehler).feldFehler.email).toMatch(/bereits freigeschaltet/);

    const admin = await fehlerVon(ladeEin(n.admin.sitzung, { email: ADMIN_EMAIL.toUpperCase(), rolle: "VIEWER" }));
    expect((admin as EingabeFehler).feldFehler.email).toMatch(/ADMIN_EMAILS/);

    const falsch = await fehlerVon(ladeEin(n.admin.sitzung, { email: "keine-adresse", rolle: "CHEF" }));
    expect(Object.keys((falsch as EingabeFehler).feldFehler).sort()).toEqual(["email", "rolle"]);
  });

  it("Liste: Nutzer, Einladungen ohne Anmeldung, ADMIN_EMAILS und Ausgesperrte zusammengeführt", async () => {
    await ladeEin(n.admin.sitzung, { email: "nie@example.com", rolle: "VIEWER" });
    await neuerKey(n.editor, "READ");
    await sitzungFuer(n.editor.id);
    await db.account.create({
      data: { userId: n.editor.id, type: "oauth", provider: "github", providerAccountId: "123" },
    });
    await db.user.create({ data: { email: "weg@example.com", rolle: "VIEWER" } });

    const liste = await listePersonen(n.admin.sitzung);
    const nach = Object.fromEntries(liste.map((p) => [p.email, p]));
    expect(Object.keys(nach).sort()).toEqual(
      [ADMIN_EMAIL, "editor@schnittstellen.test", "nie@example.com", "viewer@schnittstellen.test", "weg@example.com"].sort(),
    );
    expect(nach[ADMIN_EMAIL]).toMatchObject({ quelle: "admin-emails", rolle: "ADMIN", istSelbst: true });
    expect(nach["editor@schnittstellen.test"]).toMatchObject({ quelle: "einladung", rolle: "EDITOR", aktiveKeys: 1, anbieter: ["github"] });
    // „Letzte Anmeldung“ kommt aus User.letzteAnmeldungAm, nicht aus offenen Sitzungen.
    expect(nach["editor@schnittstellen.test"].letzteAnmeldung).toBeNull();
    const zuletzt = new Date("2026-12-01T08:00:00Z");
    await db.user.update({ where: { id: n.editor.id }, data: { letzteAnmeldungAm: zuletzt } });
    expect((await listePersonen(n.admin.sitzung)).find((p) => p.email === "editor@schnittstellen.test")!.letzteAnmeldung).toEqual(zuletzt);
    expect(nach["nie@example.com"]).toMatchObject({ quelle: "einladung", rolle: "VIEWER", nutzerId: null, letzteAnmeldung: null });
    expect(nach["weg@example.com"]).toMatchObject({ quelle: "keine", rolle: null });
    expect(liste[0].rolle).toBe("ADMIN");
    expect(liste.at(-1)!.email).toBe("weg@example.com");
  });

  it("Rolle ändern wirkt sofort: Einladung, Nutzer, laufende Sitzung und Key", async () => {
    const token = await sitzungFuer(n.editor.id);
    const k = await neuerKey(n.editor, "WRITE");
    expect(await rolleDerSitzung(token)).toBe("EDITOR");
    expect((await pruefeApiKey(k.key))?.nutzer.rolle).toBe("EDITOR");

    await aendereRolle(n.admin.sitzung, { email: "EDITOR@schnittstellen.test", rolle: "VIEWER" });
    expect((await db.einladung.findUniqueOrThrow({ where: { email: n.editor.email } })).rolle).toBe("VIEWER");
    expect((await db.user.findUniqueOrThrow({ where: { id: n.editor.id } })).rolle).toBe("VIEWER");
    expect(await rolleDerSitzung(token)).toBe("VIEWER");
    expect((await pruefeApiKey(k.key))?.nutzer.rolle).toBe("VIEWER");

    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "rolle-aendern" } });
    expect(audit.details).toEqual({ email: n.editor.email, vorher: "EDITOR", nachher: "VIEWER" });

    // Gleiche Rolle noch einmal: kein weiterer Eintrag.
    await aendereRolle(n.admin.sitzung, { email: n.editor.email, rolle: "VIEWER" });
    expect(await db.auditLog.count({ where: { aktion: "rolle-aendern" } })).toBe(1);
    // Unbekannte Adresse
    expect(await fehlerVon(aendereRolle(n.admin.sitzung, { email: "x@example.com", rolle: "VIEWER" }))).toBeInstanceOf(
      NichtGefundenFehler,
    );
  });

  it("Aussperren: Einladung weg, Sitzungen gelöscht, Keys widerrufen, Nutzer bleibt, Anmeldung verweigert", async () => {
    const token = await sitzungFuer(n.editor.id);
    await sitzungFuer(n.editor.id);
    const k1 = await neuerKey(n.editor, "WRITE");
    const k2 = await neuerKey(n.editor, "READ");
    const fremd = await neuerKey(n.viewer, "READ");

    expect(await sperreAus(n.admin.sitzung, { email: n.editor.email })).toEqual({ sitzungen: 2, keys: 2 });

    expect(await db.einladung.findUnique({ where: { email: n.editor.email } })).toBeNull();
    expect(await db.session.count({ where: { userId: n.editor.id } })).toBe(0);
    expect(await rolleDerSitzung(token)).toBeNull();
    expect(await pruefeApiKey(k1.key)).toBeNull();
    expect(await pruefeApiKey(k2.key)).toBeNull();
    expect(await db.apiKey.count({ where: { nutzerId: n.editor.id, widerrufenAm: null } })).toBe(0);
    expect(await pruefeApiKey(fremd.key)).not.toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { id: n.editor.id } })).toMatchObject({ rolle: "VIEWER" });

    // Erneute Anmeldung (Freischaltungsprüfung des signIn-Callbacks) wird abgelehnt.
    expect(await freischaltungFuer(n.editor.email, true)).toEqual({ erlaubt: false, grund: "nicht-freigeschaltet" });

    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "aussperren" } });
    expect(audit.details).toEqual({
      email: n.editor.email,
      rolleVorher: "EDITOR",
      beendeteSitzungen: 2,
      widerrufeneKeys: expect.arrayContaining([k1.praefix, k2.praefix]),
    });
    expect(await db.auditLog.count({ where: { objektArt: "ApiKey", aktion: "widerrufen" } })).toBe(2);
    const alles = JSON.stringify(await db.auditLog.findMany());
    expect(alles).not.toContain(k1.key);
    expect(alles).not.toContain(token);

    // Wieder einladen: Rolle gilt sofort für den vorhandenen Nutzer.
    await ladeEin(n.admin.sitzung, { email: n.editor.email, rolle: "EDITOR" });
    expect((await db.user.findUniqueOrThrow({ where: { id: n.editor.id } })).rolle).toBe("EDITOR");
    expect(await freischaltungFuer(n.editor.email, true)).toMatchObject({ erlaubt: true, rolle: "EDITOR" });
  });

  it("Schutzregeln: ADMIN_EMAILS, Selbstschutz", async () => {
    expect(await fehlerVon(aendereRolle(n.admin.sitzung, { email: ADMIN_EMAIL, rolle: "VIEWER" }))).toEqual(
      new RegelFehler(MELDUNG_ADMIN_EMAILS),
    );
    expect(await fehlerVon(sperreAus(n.admin.sitzung, { email: ADMIN_EMAIL }))).toEqual(new RegelFehler(MELDUNG_ADMIN_EMAILS));

    // Zweiter Admin über Einladung: darf sich weder aussperren noch herabstufen.
    await ladeEin(n.admin.sitzung, { email: "zweit@example.com", rolle: "ADMIN" });
    const u = await db.user.create({ data: { email: "zweit@example.com", rolle: "ADMIN" } });
    const zweit: Akteur = { art: "sitzung", nutzer: { id: u.id, email: "Zweit@Example.com", name: null, rolle: "ADMIN", eingeschraenkt: false } };
    expect(await fehlerVon(sperreAus(zweit, { email: "zweit@example.com" }))).toEqual(new RegelFehler(MELDUNG_SELBST_AUSSPERREN));
    expect(await fehlerVon(aendereRolle(zweit, { email: "zweit@example.com", rolle: "EDITOR" }))).toEqual(
      new RegelFehler(MELDUNG_SELBST_HERABSTUFEN),
    );
    // Andere Admins darf er herabstufen; der ADMIN_EMAILS-Admin bleibt.
    await ladeEin(zweit, { email: "dritt@example.com", rolle: "ADMIN" });
    await aendereRolle(zweit, { email: "dritt@example.com", rolle: "EDITOR" });
    await sperreAus(n.admin.sitzung, { email: "zweit@example.com" });
    expect(await db.einladung.count({ where: { rolle: "ADMIN" } })).toBe(0);
    expect(await db.auditLog.count({ where: { objektArt: "Einladung" } })).toBe(4);
  });

  it("Rechte: EDITOR, VIEWER und Key-Akteure (auch eines Admins) dürfen nichts davon", async () => {
    const adminKey = await pruefeApiKey((await neuerKey(n.admin, "WRITE")).key);
    expect(adminKey?.art).toBe("key");
    const akteure: Akteur[] = [n.editor.sitzung, n.viewer.sitzung, adminKey!];
    for (const a of akteure) {
      expect(await fehlerVon(listePersonen(a))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(ladeEin(a, { email: "x@example.com", rolle: "ADMIN" }))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(aendereRolle(a, { email: n.viewer.email, rolle: "ADMIN" }))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(sperreAus(a, { email: n.viewer.email }))).toBeInstanceOf(VerbotenFehler);
      expect(await fehlerVon(listeAuditLog(a, {}))).toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.einladung.count()).toBe(2);
    expect(await db.auditLog.count({ where: { objektArt: "Einladung" } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: n.viewer.id } })).rolle).toBe("VIEWER");
  });
});

describe.skipIf(!hatTestDatenbank)("AuditLog-Ansicht (Datenbank)", () => {
  const n = mitNutzern();

  async function eintraege(anzahl: number, daten: Partial<{ nutzerId: string; kanal: "WEB" | "KEY"; aktion: string; objektArt: string; zeitpunkt: Date }>) {
    const basis = Date.UTC(2026, 11, 10, 12);
    await db.auditLog.createMany({
      data: Array.from({ length: anzahl }, (_, i) => ({
        nutzerId: n.editor.id,
        kanal: "WEB" as const,
        aktion: "aendern",
        objektArt: "Hausverwaltung",
        objektId: `hv-${i}`,
        zeitpunkt: new Date(basis + i * 1000),
        ...daten,
      })),
    });
  }

  it("neueste zuerst, 50 je Seite, Seite über dem Ende wird begrenzt", async () => {
    await eintraege(120, {});
    const s1 = await listeAuditLog(n.admin.sitzung, {});
    expect(s1).toMatchObject({ gesamt: 120, seiten: 3, filter: { seite: 1 } });
    expect(s1.eintraege).toHaveLength(50);
    expect(s1.eintraege[0].objektId).toBe("hv-119");
    const zeiten = s1.eintraege.map((e) => e.zeitpunkt.getTime());
    expect([...zeiten].sort((a, b) => b - a)).toEqual(zeiten);
    const s3 = await listeAuditLog(n.admin.sitzung, { seite: "3" });
    expect(s3.eintraege).toHaveLength(20);
    expect(s3.eintraege.at(-1)!.objektId).toBe("hv-0");
    expect((await listeAuditLog(n.admin.sitzung, { seite: "99" })).filter.seite).toBe(3);
    expect(s1.eintraege[0].person).toEqual({ id: n.editor.id, anzeige: `EDITOR (${n.editor.email})` });
  });

  it("filtert nach Zeitraum, Person, Kanal, Objektart und Aktion", async () => {
    await eintraege(3, {});
    await eintraege(2, { kanal: "KEY", nutzerId: n.viewer.id, aktion: "anlegen", objektArt: "Wohnobjekt" });
    await eintraege(4, { zeitpunkt: new Date("2026-12-01T10:00:00Z") });

    const zaehle = async (p: Record<string, string>) => (await listeAuditLog(n.admin.sitzung, p)).gesamt;
    expect(await zaehle({})).toBe(9);
    expect(await zaehle({ kanal: "KEY" })).toBe(2);
    expect(await zaehle({ person: n.viewer.id })).toBe(2);
    expect(await zaehle({ person: n.editor.id, aktion: "aendern" })).toBe(7);
    expect(await zaehle({ objektArt: "Wohnobjekt" })).toBe(2);
    expect(await zaehle({ von: "2026-12-10", bis: "2026-12-10" })).toBe(5);
    expect(await zaehle({ bis: "2026-12-01" })).toBe(4);
    expect(await zaehle({ von: "2026-12-11" })).toBe(0);

    vergissFilterAuswahl(); // die Auswahl ist je Prozess 5 Minuten gemerkt
    const s = await listeAuditLog(n.admin.sitzung, {});
    expect(s.optionen.objektArten).toEqual(["Hausverwaltung", "Wohnobjekt"]);
    expect(s.optionen.aktionen).toEqual(["aendern", "anlegen"]);
    expect(s.optionen.personen.map((p) => p.id).sort()).toEqual([n.admin.id, n.editor.id, n.viewer.id].sort());
  });

  it("Objekt als Link nur, wenn es das Objekt noch gibt und eine Seite dafür existiert; Key-Präfix sichtbar", async () => {
    const bleibt = await legeWohnobjektAn(n.admin.sitzung, { name: "Bleibt", strasse: "A 1", plz: "12345", ort: "Ort" });
    const weg = await legeWohnobjektAn(n.admin.sitzung, { name: "Weg", strasse: "B 2", plz: "12345", ort: "Ort" });
    await loescheWohnobjekt(n.admin.sitzung, weg.id);
    const k = await neuerKey(n.admin, "READ");

    const s = await listeAuditLog(n.admin.sitzung, {});
    const link = (art: string, id: string) => s.eintraege.find((e) => e.objektArt === art && e.objektId === id)?.link;
    expect(link("Wohnobjekt", bleibt.id)).toBe(`/wohnobjekte/${bleibt.id}`);
    expect(link("Wohnobjekt", weg.id)).toBeNull();
    expect(link("ApiKey", k.id)).toBeNull();

    await db.auditLog.create({
      data: { nutzerId: n.editor.id, kanal: "KEY", keyPraefix: "immo_AbCdEfGh", aktion: "anlegen", objektArt: "Wohnobjekt", objektId: bleibt.id },
    });
    const mitKey = await listeAuditLog(n.admin.sitzung, { kanal: "KEY" });
    expect(mitKey.eintraege[0]).toMatchObject({ kanal: "KEY", keyPraefix: "immo_AbCdEfGh" });
    // Details enthalten nie den vollständigen Key.
    expect(JSON.stringify(s)).not.toContain(k.key);
  });

  it("Links für alle Objektarten mit Seite; Kanal SYSTEM als Filter; Detailschlüssel lesbar", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const dok = await testDokument({ wohnungId: b.wohnungA.id });
    const objekte = {
      Dokument: dok.id,
      Abrechnung: (await db.abrechnung.create({
        data: { art: "NEBENKOSTEN", jahr: 2025, zeitraumVon: new Date("2025-01-01"), zeitraumBis: new Date("2025-12-31"), wohnungId: b.wohnungA.id },
      })).id,
      Email: (await db.email.create({
        data: { gmailId: "g1", threadId: "t1", von: "a@b.de", an: "c@d.de", betreff: "Hallo", datum: new Date(), text: "x" },
      })).id,
      Aufgabe: (await db.aufgabe.create({ data: { titel: "Zähler ablesen", wohnungId: b.wohnungA.id } })).id,
      Vertrag: (await db.vertrag.create({ data: { kategorie: "VERSICHERUNG", name: "Gebäude", wohnobjektId: b.objekt.id } })).id,
      Darlehen: (await db.darlehen.create({ data: { bank: "Bank", betragCent: 100, wohnungId: b.wohnungA.id } })).id,
      Grundsteuer: (await db.grundsteuer.create({ data: { wohnungId: b.wohnungA.id, jahr: 2025, betragCent: 100 } })).id,
      Buchung: (await db.buchung.create({
        data: { art: "AUSGABE", kategorie: "MIETE", betragCent: 100, datum: new Date("2025-03-01"), steuerrelevant: false, wohnungId: b.wohnungA.id },
      })).id,
      Kontakt: (await db.kontakt.create({ data: { rolle: "WEG_VERWALTUNG", name: "Frau Kontakt", objekte: { create: { wohnobjektId: b.objekt.id } } } })).id,
      Mieter: (await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: b.mvA.id } })).id,
    };
    await db.auditLog.createMany({
      data: Object.entries(objekte).map(([objektArt, objektId]) => ({ nutzerId: n.admin.id, kanal: "WEB" as const, aktion: "aendern", objektArt, objektId })),
    });
    await db.auditLog.create({
      data: { nutzerId: null, kanal: "SYSTEM", aktion: "eingang-aufraeumen", objektArt: "EingangsDatei", objektId: "eingang", details: { rolleVorher: "VIEWER" } },
    });

    const s = await listeAuditLog(n.admin.sitzung, {});
    const link = (art: string, id: string) => s.eintraege.find((e) => e.objektArt === art && e.objektId === id)?.link;
    expect(link("Dokument", objekte.Dokument)).toBe(`/dokumente/${objekte.Dokument}`);
    expect(link("Abrechnung", objekte.Abrechnung)).toBe(`/abrechnungen/${objekte.Abrechnung}`);
    expect(link("Email", objekte.Email)).toBe(`/postfach/${objekte.Email}`);
    expect(link("Aufgabe", objekte.Aufgabe)).toBe(`/aufgaben/${objekte.Aufgabe}`);
    expect(link("Vertrag", objekte.Vertrag)).toBe("/vertraege");
    expect(link("Darlehen", objekte.Darlehen)).toBe("/finanzen?reiter=darlehen");
    expect(link("Grundsteuer", objekte.Grundsteuer)).toBe("/finanzen?reiter=grundsteuer");
    expect(link("Buchung", objekte.Buchung)).toBe("/finanzen?reiter=buchungen");
    expect(link("Kontakt", objekte.Kontakt)).toBe(`/kontakte/${objekte.Kontakt}`);
    expect(link("Mieter", objekte.Mieter)).toBe(`/mietverhaeltnisse/${b.mvA.id}`);
    expect(link("Wohnung", b.wohnungA.id)).toBe(`/wohnungen/${b.wohnungA.id}`);
    expect(link("Mietverhaeltnis", b.mvA.id)).toBe(`/mietverhaeltnisse/${b.mvA.id}`);
    // Gelöschte Objekte bleiben ohne Link.
    await db.aufgabe.delete({ where: { id: objekte.Aufgabe } });
    const danach = await listeAuditLog(n.admin.sitzung, { objektArt: "Aufgabe" });
    expect(danach.eintraege[0].link).toBeNull();

    const system = await listeAuditLog(n.admin.sitzung, { kanal: "SYSTEM" });
    expect(system.gesamt).toBe(1);
    expect(system.eintraege[0]).toMatchObject({ kanal: "SYSTEM", person: null, link: null, details: [{ schluessel: "Rolle vorher", wert: "VIEWER" }] });
  });
});
