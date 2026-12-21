// Datenbank-Tests: Einladung, Passwort-Anmeldung, Sperren, zweiter Faktor, Mieter-Ids, Keys (gegen DATABASE_URL_TEST).

import { describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { freischaltungFuer } from "@/server/anmeldung/abgleich";
import { hashToken } from "@/server/anmeldung/einladungs-token";
import { loeseMieterEinladungEin, pruefeMieterEinladung } from "@/server/anmeldung/mieter-einladung";
import { hashPasswort } from "@/server/anmeldung/passwort";
import { MELDUNG_ANMELDUNG, meldeMieterAn } from "@/server/anmeldung/passwort-anmeldung";
import { erstelleSitzung } from "@/server/anmeldung/sitzung";
import { MIETER_SITZUNG_MS, sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { base32Dekodieren, hotp, zeitschritt } from "@/server/anmeldung/totp";
import { bestaetigeSitzung, TOTP_ZWECK } from "@/server/anmeldung/zweiter-faktor";
import { db } from "@/server/db";
import { ADMIN_EMAIL, mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { hashKey } from "@/server/schnittstellen/key-format";
import { entschluesseln } from "@/server/secret-box";
import { legeApiKeyAn, pruefeApiKey } from "./api-keys";
import { aenderePasswort, bestaetigeTotpEinrichtung, schalteTotpAb, starteTotpEinrichtung } from "./konto";
import {
  EMAIL_A,
  mitFrischenBegrenzungen,
  PASSWORT_A,
  tokenAus,
  zugangFuer,
  zweiMietverhaeltnisse,
} from "./mieter-test-hilfe";
import {
  entferneMieterZugang,
  entsperreMieterZugang,
  erzeugeMieterEinladung,
  listeZugaenge,
  sperreMieterZugang,
} from "./mieter-zugang";
import { aendereMietverhaeltnis, holeMietverhaeltnis, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { ladeEin, listePersonen } from "./nutzer";
import { hatTestDatenbank } from "./test-hilfe";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const TAG = 24 * 60 * 60 * 1000;

/** Aktueller TOTP-Code (Zeitschritt + versatz) für einen Nutzer mit gespeichertem Geheimnis. */
async function codeFuer(userId: string, versatz = 0, jetzt = Date.now()) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const geheimnis = entschluesseln(u.totpGeheimnisVerschluesselt as string, TOTP_ZWECK);
  return hotp(base32Dekodieren(geheimnis), zeitschritt(jetzt) + versatz);
}

describe.skipIf(!hatTestDatenbank)("Mieterzugang (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();

  describe("Einladung", () => {
    it("Link einlösen: Nutzer MIETER mit Name, Zugang; Token und Passwort nie im AuditLog", async () => {
      const { mieterA, mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { pfad, laeuftAbAm } = await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id);
      const token = tokenAus(pfad);
      expect(pfad).toBe(`/einladung/${token}`);
      expect(laeuftAbAm.getTime() - Date.now()).toBeGreaterThan(7 * TAG - 60_000);
      const gespeichert = await db.mieterEinladung.findFirstOrThrow({ where: { mieterId: mieterA.id } });
      expect(gespeichert.tokenHash).toBe(hashToken(token));
      expect(await pruefeMieterEinladung(token)).toEqual({ email: EMAIL_A, zuruecksetzen: false });
      expect((await listeZugaenge(n.admin.sitzung, mvA.id))[0]).toMatchObject({ art: "einladung" });

      expect(await loeseMieterEinladungEin(token, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ok" });
      const u = await db.user.findUniqueOrThrow({ where: { email: EMAIL_A } });
      expect(u).toMatchObject({ rolle: "MIETER", name: "Anna Mieterin", fehlversuche: 0 });
      expect(u.passwortHash).toMatch(/^\$argon2id\$/);
      expect(await db.mieterZugang.count({ where: { userId: u.id, mieterId: mieterA.id, gesperrtAm: null } })).toBe(1);
      expect((await listeZugaenge(n.admin.sitzung, mvA.id))[0]).toMatchObject({ art: "aktiv", linkBis: null });

      const protokoll = JSON.stringify(await db.auditLog.findMany());
      expect(protokoll).not.toContain(token);
      expect(protokoll).not.toContain(PASSWORT_A);
      expect(protokoll).toContain("zugang-einladen");
      expect(protokoll).toContain("zugang-eingeloest");
    });

    it("einmalig, abgelaufen, ältere ungültig – immer dieselbe neutrale Antwort", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const alt = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      const neu = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      expect(await pruefeMieterEinladung(alt)).toBeNull();
      expect(await loeseMieterEinladungEin(alt, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ungueltig" });

      const spaeter = new Date(Date.now() + 7 * TAG + 1000);
      expect(await pruefeMieterEinladung(neu, spaeter)).toBeNull();
      expect(await loeseMieterEinladungEin(neu, PASSWORT_A, PASSWORT_A, spaeter)).toEqual({ status: "ungueltig" });

      expect(await loeseMieterEinladungEin(neu, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ok" });
      expect(await loeseMieterEinladungEin(neu, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ungueltig" });
      expect(await pruefeMieterEinladung(neu)).toBeNull();
      expect(await loeseMieterEinladungEin("x".repeat(43), PASSWORT_A, PASSWORT_A)).toEqual({ status: "ungueltig" });
      expect(await loeseMieterEinladungEin("../kaputt", PASSWORT_A, PASSWORT_A)).toEqual({ status: "ungueltig" });
    });

    it("Passwort-Regeln beim Einlösen; der Link bleibt dabei gültig", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      expect(await loeseMieterEinladungEin(token, "kurz", "kurz")).toMatchObject({ status: "passwort", feldFehler: { passwort: expect.any(String) } });
      expect(await loeseMieterEinladungEin(token, EMAIL_A, EMAIL_A)).toMatchObject({ status: "passwort" });
      expect(await loeseMieterEinladungEin(token, PASSWORT_A, "anders als oben")).toMatchObject({
        status: "passwort",
        feldFehler: { wiederholung: expect.any(String) },
      });
      expect(await loeseMieterEinladungEin(token, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ok" });
    });

    it("zurücksetzen: nur Passwort neu, alle Sitzungen weg, Fehlversuche zurückgesetzt", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer } = await zugangFuer(n.admin.sitzung, mieterA.id);
      await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      await db.user.update({ where: { id: nutzer.id }, data: { fehlversuche: 3 } });

      const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      expect(await pruefeMieterEinladung(token)).toEqual({ email: EMAIL_A, zuruecksetzen: true });
      expect(await loeseMieterEinladungEin(token, "ganz neues passwort", "ganz neues passwort")).toEqual({ status: "ok" });
      expect(await db.session.count({ where: { userId: nutzer.id } })).toBe(0);
      const u = await db.user.findUniqueOrThrow({ where: { id: nutzer.id } });
      expect(u).toMatchObject({ fehlversuche: 0, rolle: "MIETER", name: nutzer.name });
      expect(await db.mieterZugang.count({ where: { userId: nutzer.id } })).toBe(1);
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).ok).toBe(false);
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: "ganz neues passwort" }, "t")).ok).toBe(true);
      expect(await db.auditLog.count({ where: { aktion: "passwort-zuruecksetzen" } })).toBe(1);
    });

    it("lehnt ab: ohne E-Mail, Adresse eines Verwalters, ADMIN_EMAILS, Einladung; nur ADMIN über Web", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const setze = (email: string | null) => db.mieter.update({ where: { id: mieterA.id }, data: { email } });
      await setze(null);
      expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, mieterA.id))).toBeInstanceOf(RegelFehler);
      for (const adresse of ["viewer@schnittstellen.test", ADMIN_EMAIL, "eingeladen@example.com"]) {
        if (adresse === "eingeladen@example.com") await ladeEin(n.admin.sitzung, { email: adresse, rolle: "VIEWER" });
        await setze(adresse.toUpperCase());
        const f = await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, mieterA.id));
        expect(f).toBeInstanceOf(RegelFehler);
        expect((f as RegelFehler).message).toMatch(/Verwalter-Konto/);
      }
      expect(await fehlerVon(erzeugeMieterEinladung(n.editor.sitzung, mieterA.id))).toBeInstanceOf(VerbotenFehler);
      const key: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
      expect(await fehlerVon(erzeugeMieterEinladung(key, mieterA.id))).toBeInstanceOf(VerbotenFehler);
    });

    it("Einladung an eine Adresse, die danach Verwalter wird, lässt sich nicht mehr einlösen", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      await ladeEin(n.admin.sitzung, { email: EMAIL_A, rolle: "EDITOR" });
      expect(await pruefeMieterEinladung(token)).toBeNull();
      expect(await loeseMieterEinladungEin(token, PASSWORT_A, PASSWORT_A)).toEqual({ status: "ungueltig" });
      expect(await db.user.count({ where: { email: EMAIL_A } })).toBe(0);
    });
  });

  describe("Anmeldung mit Passwort", () => {
    it("Erfolg: Sitzung 7 Tage, AuditLog ohne Passwort, Zähler zurückgesetzt", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer } = await zugangFuer(n.admin.sitzung, mieterA.id);
      await db.user.update({ where: { id: nutzer.id }, data: { fehlversuche: 2 } });
      const r = await meldeMieterAn({ email: " Anna@Mieter.TEST ", passwort: PASSWORT_A }, "1.2.3.4");
      if (!r.ok) throw new Error(r.meldung);
      expect(r.zweiterFaktor).toBe(false);
      expect(Math.abs(r.expires.getTime() - Date.now() - MIETER_SITZUNG_MS)).toBeLessThan(60_000);
      const stand = await sitzungsStandFuerToken(r.sessionToken);
      expect(stand).toMatchObject({ stand: "ok", akteur: { nutzer: { id: nutzer.id, rolle: "MIETER" } } });
      const danach = await db.user.findUniqueOrThrow({ where: { id: nutzer.id } });
      expect(danach.fehlversuche).toBe(0);
      expect(Math.abs(danach.letzteAnmeldungAm!.getTime() - Date.now())).toBeLessThan(60_000);
      const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "anmelden", nutzerId: nutzer.id } });
      expect(JSON.stringify(audit)).not.toContain(PASSWORT_A);
    });

    it("falsches Passwort, unbekannte Adresse, gesperrter Zugang, Verwalter-Konto: dieselbe Meldung", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer } = await zugangFuer(n.admin.sitzung, mieterA.id);
      const versuche = [
        { email: EMAIL_A, passwort: "falsches passwort!" },
        { email: "niemand@example.com", passwort: PASSWORT_A },
        { email: "", passwort: "" },
      ];
      for (const v of versuche) expect(await meldeMieterAn(v, "t")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });

      // Verwalter-Konto, selbst mit (unzulässig) gesetztem Passwort-Hash: nie über das Passwort-Formular.
      await db.user.update({ where: { id: n.viewer.id }, data: { passwortHash: await hashPasswort(PASSWORT_A) } });
      expect(await meldeMieterAn({ email: n.viewer.email, passwort: PASSWORT_A }, "t")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
      expect(await meldeMieterAn({ email: ADMIN_EMAIL, passwort: PASSWORT_A }, "t")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
      expect(await db.auditLog.count({ where: { aktion: "anmelden-fehlgeschlagen", nutzerId: n.viewer.id } })).toBe(1);

      await sperreMieterZugang(n.admin.sitzung, mieterA.id);
      expect(await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
      expect(await db.auditLog.findMany({ where: { aktion: "anmelden-fehlgeschlagen", nutzerId: nutzer.id }, select: { details: true } }))
        .toEqual(expect.arrayContaining([{ details: { grund: "passwort" } }, { details: { grund: "zugang-gesperrt" } }]));
      expect(await db.session.count({ where: { userId: n.viewer.id } })).toBe(0);
      expect((await db.user.findUniqueOrThrow({ where: { id: nutzer.id } })).letzteAnmeldungAm).toBeNull();
    });

    it("5 Fehlversuche → 15 Minuten gesperrt, auch mit richtigem Passwort; danach wieder möglich", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer } = await zugangFuer(n.admin.sitzung, mieterA.id);
      for (let i = 0; i < 5; i++) await meldeMieterAn({ email: EMAIL_A, passwort: `falsch-${i}-xxxxxxxx` }, "t");
      const u = await db.user.findUniqueOrThrow({ where: { id: nutzer.id } });
      expect(u.gesperrtBis!.getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
      expect(await db.auditLog.count({ where: { aktion: "konto-gesperrt", nutzerId: nutzer.id } })).toBe(1);
      expect(await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
      const nachher = new Date(Date.now() + 16 * 60_000);
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t", nachher)).ok).toBe(true);
    });

    it("Begrenzung je Adresse im Speicher (auch für unbekannte Adressen)", async () => {
      for (let i = 0; i < 10; i++) await meldeMieterAn({ email: "x@example.com", passwort: "egal-egal-egal" }, `ip${i}`);
      const r = await meldeMieterAn({ email: "x@example.com", passwort: "egal-egal-egal" }, "neu");
      expect(r).toMatchObject({ ok: false, meldung: expect.stringMatching(/Zu viele/) });
    });

    it("Sperren beendet sofort alle Sitzungen; Entsperren erlaubt die Anmeldung wieder; Entfernen erst nach Sperren", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      await zugangFuer(n.admin.sitzung, mieterA.id);
      const r = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t");
      if (!r.ok) throw new Error();
      expect((await sitzungsStandFuerToken(r.sessionToken)).stand).toBe("ok");
      expect(await fehlerVon(entferneMieterZugang(n.admin.sitzung, mieterA.id))).toBeInstanceOf(RegelFehler);
      expect(await sperreMieterZugang(n.admin.sitzung, mieterA.id)).toEqual({ sitzungen: 1 });
      expect((await sitzungsStandFuerToken(r.sessionToken)).stand).toBe("keine");
      expect(await fehlerVon(erzeugeMieterEinladung(n.admin.sitzung, mieterA.id))).toBeInstanceOf(RegelFehler);
      await entsperreMieterZugang(n.admin.sitzung, mieterA.id);
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t")).ok).toBe(true);
      await sperreMieterZugang(n.admin.sitzung, mieterA.id);
      await entferneMieterZugang(n.admin.sitzung, mieterA.id);
      expect(await db.mieterZugang.count()).toBe(0);
      expect(await db.auditLog.count({ where: { objektArt: "Mieter", aktion: { startsWith: "zugang-" } } })).toBe(6);
    });

    it("Passwort ändern verlangt das alte und beendet alle anderen Sitzungen", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer, akteur } = await zugangFuer(n.admin.sitzung, mieterA.id);
      const eigene = await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      const falsch = await fehlerVon(aenderePasswort(akteur, { alt: "nicht richtig", neu: "neues passwort 123", wiederholung: "neues passwort 123" }, eigene.sessionToken));
      expect((falsch as EingabeFehler).feldFehler.alt).toBeDefined();
      expect(await aenderePasswort(akteur, { alt: PASSWORT_A, neu: "neues passwort 123", wiederholung: "neues passwort 123" }, eigene.sessionToken)).toEqual({
        beendeteSitzungen: 1,
      });
      expect(await db.session.findMany({ where: { userId: nutzer.id }, select: { sessionToken: true } })).toEqual([{ sessionToken: eigene.sessionToken }]);
      expect(await fehlerVon(aenderePasswort(n.admin.sitzung, { alt: "x", neu: "y", wiederholung: "y" }, null))).toBeInstanceOf(VerbotenFehler);
    });

    it("Passwort ändern: nach 5 Versuchen in 15 Minuten gesperrt, auch mit richtigem Passwort (Paket „sicher“)", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { akteur } = await zugangFuer(n.admin.sitzung, mieterA.id);
      const falsch = { alt: "nicht richtig", neu: "neues passwort 123", wiederholung: "neues passwort 123" };
      for (let i = 0; i < 5; i++) expect(await fehlerVon(aenderePasswort(akteur, falsch, null))).toBeInstanceOf(EingabeFehler);
      const gesperrt = await fehlerVon(aenderePasswort(akteur, { ...falsch, alt: PASSWORT_A }, null));
      expect(gesperrt).toBeInstanceOf(ZuVieleAnfragenFehler);
      expect((gesperrt as Error).message).toMatch(/Zu viele Versuche\. Bitte in \d+ Minuten? erneut versuchen\./);
    });
  });

  describe("Verwalter-Konten und Mieter-Konten bleiben getrennt", () => {
    it("OAuth und Einladung: Mieter-Adresse nie freigeschaltet, nicht zu Verwaltern zu machen; Personen kennzeichnet sie", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      await zugangFuer(n.admin.sitzung, mieterA.id);
      expect(await freischaltungFuer(EMAIL_A.toUpperCase(), true)).toEqual({ erlaubt: false, grund: "mieter-konto" });
      const f = await fehlerVon(ladeEin(n.admin.sitzung, { email: EMAIL_A, rolle: "ADMIN" }));
      expect((f as EingabeFehler).feldFehler.email).toMatch(/Mieter-Konto/);
      expect(await fehlerVon(ladeEin(n.admin.sitzung, { email: "neu@example.com", rolle: "MIETER" }))).toBeInstanceOf(EingabeFehler);
      const p = (await listePersonen(n.admin.sitzung)).find((x) => x.email === EMAIL_A);
      expect(p).toMatchObject({ quelle: "mieter", rolle: "MIETER" });
      // Selbst eine (unzulässige) Einladung in der Tabelle macht das Konto nicht zum Verwalter.
      await db.einladung.create({ data: { email: EMAIL_A, rolle: "ADMIN" } });
      expect(await freischaltungFuer(EMAIL_A, true)).toMatchObject({ erlaubt: false });
    });

    it("API-Keys: Mieter legen keine an; ein vorhandener Key eines Mieter-Kontos gilt nie", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer, akteur } = await zugangFuer(n.admin.sitzung, mieterA.id);
      expect(await fehlerVon(legeApiKeyAn(akteur, { name: "x", scope: "READ" }))).toBeInstanceOf(VerbotenFehler);
      const key = "immo_" + "A".repeat(43);
      await db.apiKey.create({ data: { nutzerId: nutzer.id, name: "alt", praefix: key.slice(0, 13), hash: hashKey(key), scope: "WRITE" } });
      expect(await pruefeApiKey(key)).toBeNull();
    });
  });

  describe("Mieter-Ids bleiben beim Ändern stabil", () => {
    it("aktualisiert per Id, legt neue an, löscht nur entfernte; Schutz für Mieter mit Zugang", async () => {
      const { mieterA, mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      await zugangFuer(n.admin.sitzung, mieterA.id);
      const basis = { beginn: "2024-01-01", kaltmiete: "800" };

      const mv1 = await aendereMietverhaeltnis(n.editor.sitzung, mvA.id, 1, {
        ...basis,
        mieter: [
          { id: mieterA.id, name: "Anna Mieterin-Neu", email: EMAIL_A, telefon: "0170" },
          { name: "Carla Mitmieterin", email: "carla@mieter.test" },
        ],
      });
      const liste = (await holeMietverhaeltnis(n.admin.sitzung, mvA.id)).mieter;
      expect(liste.map((m) => m.name)).toEqual(["Anna Mieterin-Neu", "Carla Mitmieterin"]);
      expect(liste[0].id).toBe(mieterA.id);
      expect(await db.mieterZugang.count({ where: { mieterId: mieterA.id } })).toBe(1);

      // E-Mail des Mieters mit Zugang ändern → abgelehnt
      const email = await fehlerVon(
        aendereMietverhaeltnis(n.editor.sitzung, mvA.id, mv1.version, { ...basis, mieter: [{ id: mieterA.id, name: "Anna", email: "neu@mieter.test" }, { id: liste[1].id, name: "Carla Mitmieterin" }] }),
      );
      expect((email as EingabeFehler).feldFehler["mieter.0.email"]).toMatch(/Zugang/);

      // Mieter mit aktivem Zugang entfernen (auch über REST ohne Ids) → abgelehnt
      const entfernen = await fehlerVon(aendereMietverhaeltnis(n.editor.sitzung, mvA.id, mv1.version, { ...basis, mieter: [{ name: "Anna Mieterin-Neu", email: EMAIL_A }] }));
      expect(entfernen).toBeInstanceOf(RegelFehler);
      expect(await fehlerVon(loescheMietverhaeltnis(n.admin.sitzung, mvA.id))).toBeInstanceOf(RegelFehler);

      // Fremde Id (anderes Mietverhältnis) → abgelehnt
      const fremd = await db.mieter.findFirstOrThrow({ where: { NOT: { mietverhaeltnisId: mvA.id } } });
      expect(await fehlerVon(aendereMietverhaeltnis(n.editor.sitzung, mvA.id, mv1.version, { ...basis, mieter: [{ id: fremd.id, name: "X" }] }))).toBeInstanceOf(EingabeFehler);
      expect((await db.mieter.findUniqueOrThrow({ where: { id: fremd.id } })).mietverhaeltnisId).not.toBe(mvA.id);

      // Nach dem Sperren lässt sich der Mieter entfernen; der Zugang verschwindet mit.
      await sperreMieterZugang(n.admin.sitzung, mieterA.id);
      await aendereMietverhaeltnis(n.editor.sitzung, mvA.id, mv1.version, { ...basis, mieter: [{ id: liste[1].id, name: "Carla Mitmieterin", email: "carla@mieter.test" }] });
      expect((await holeMietverhaeltnis(n.admin.sitzung, mvA.id)).mieter.map((m) => m.id)).toEqual([liste[1].id]);
      expect(await db.mieterZugang.count()).toBe(0);
    });

    it("E-Mail-Änderung ohne Zugang macht einen offenen Link ungültig", async () => {
      const { mieterA, mvA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, mieterA.id)).pfad);
      await aendereMietverhaeltnis(n.editor.sitzung, mvA.id, 1, {
        beginn: "2024-01-01",
        kaltmiete: "800",
        mieter: [{ id: mieterA.id, name: "Anna Mieterin", email: "andere@mieter.test" }],
      });
      expect(await pruefeMieterEinladung(token)).toBeNull();
    });
  });

  describe("Sitzungsstand und zweiter Faktor (Grundlage von ladeAkteur)", () => {
    it("Mieter-Sitzung: gilt 7 Tage ab Anlage, nur mit aktivem Zugang", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer } = await zugangFuer(n.admin.sitzung, mieterA.id);
      const s = await erstelleSitzung(db, nutzer.id, 30 * TAG);
      expect((await sitzungsStandFuerToken(s.sessionToken)).stand).toBe("ok");
      expect((await sitzungsStandFuerToken(s.sessionToken, new Date(Date.now() + 7 * TAG + 1000))).stand).toBe("keine");
      expect((await sitzungsStandFuerToken("unbekannt")).stand).toBe("keine");
      expect((await sitzungsStandFuerToken(null)).stand).toBe("keine");
    });

    it("TOTP: einrichten, Sitzung ohne Bestätigung hat keinen Akteur, Code bestätigt, Wiederverwendung abgelehnt", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { nutzer, akteur } = await zugangFuer(n.admin.sitzung, mieterA.id);
      const eigene = await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      const andere = await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);

      await starteTotpEinrichtung(akteur);
      expect(await fehlerVon(bestaetigeTotpEinrichtung(akteur, "000000", eigene.sessionToken))).toBeInstanceOf(EingabeFehler);
      const code = await codeFuer(nutzer.id);
      const codes = await bestaetigeTotpEinrichtung(akteur, code, eigene.sessionToken);
      expect(codes).toHaveLength(10);
      const gespeichert = await db.wiederherstellungsCode.findMany({ where: { userId: nutzer.id } });
      expect(gespeichert).toHaveLength(10);
      expect(JSON.stringify(gespeichert)).not.toContain(codes[0]);
      const u = await db.user.findUniqueOrThrow({ where: { id: nutzer.id } });
      expect(u.totpGeheimnisVerschluesselt).toMatch(/^v1\./);
      expect(JSON.stringify(await db.auditLog.findMany())).not.toContain(codes[0]);

      // Die einrichtende Sitzung ist bestätigt, die andere nicht.
      expect((await sitzungsStandFuerToken(eigene.sessionToken)).stand).toBe("ok");
      expect(await sitzungsStandFuerToken(andere.sessionToken)).toEqual({ stand: "zweiter-faktor", userId: nutzer.id });

      // Neue Anmeldung: zweiter Faktor nötig; derselbe Code ein zweites Mal gilt nicht.
      const r = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "t");
      if (!r.ok) throw new Error();
      expect(r.zweiterFaktor).toBe(true);
      expect((await sitzungsStandFuerToken(r.sessionToken)).stand).toBe("zweiter-faktor");
      expect(await bestaetigeSitzung(r.sessionToken, code)).toEqual({ status: "falsch" });
      expect(await bestaetigeSitzung(r.sessionToken, await codeFuer(nutzer.id, 1))).toEqual({ status: "ok" });
      expect((await sitzungsStandFuerToken(r.sessionToken)).stand).toBe("ok");

      // Wiederherstellungscode: einmal verwendbar.
      expect(await bestaetigeSitzung(andere.sessionToken, codes[3].toUpperCase())).toEqual({ status: "ok" });
      const dritte = await erstelleSitzung(db, nutzer.id, MIETER_SITZUNG_MS);
      expect(await bestaetigeSitzung(dritte.sessionToken, codes[3])).toEqual({ status: "falsch" });

      // Abschalten verlangt einen gültigen Code.
      expect(await fehlerVon(schalteTotpAb(akteur, "123456"))).toBeInstanceOf(EingabeFehler);
      await schalteTotpAb(akteur, codes[4]);
      expect((await sitzungsStandFuerToken(dritte.sessionToken)).stand).toBe("ok");
      expect(await db.wiederherstellungsCode.count({ where: { userId: nutzer.id } })).toBe(0);
    });

    it("TOTP auf der Konto-Seite: Versuchsgrenze je Nutzer beim Einrichten und Abschalten (Paket „sicher“)", async () => {
      const { mieterA } = await zweiMietverhaeltnisse(n.admin.sitzung);
      const { akteur } = await zugangFuer(n.admin.sitzung, mieterA.id);
      await starteTotpEinrichtung(akteur);
      for (let i = 0; i < 10; i++) expect(await fehlerVon(bestaetigeTotpEinrichtung(akteur, "000000", null))).toBeInstanceOf(EingabeFehler);
      expect(await fehlerVon(bestaetigeTotpEinrichtung(akteur, "000000", null))).toBeInstanceOf(ZuVieleAnfragenFehler);
      expect(await fehlerVon(schalteTotpAb(akteur, "000000"))).toBeInstanceOf(ZuVieleAnfragenFehler);
    });

    it("TOTP gilt auch für Verwalter-Konten; nach zu vielen falschen Codes wird die Sitzung verworfen", async () => {
      const admin = n.admin.sitzung;
      const eigene = await erstelleSitzung(db, n.admin.id, 30 * TAG);
      await starteTotpEinrichtung(admin);
      await bestaetigeTotpEinrichtung(admin, await codeFuer(n.admin.id), eigene.sessionToken);
      const neu = await erstelleSitzung(db, n.admin.id, 30 * TAG);
      expect(await sitzungsStandFuerToken(neu.sessionToken)).toEqual({ stand: "zweiter-faktor", userId: n.admin.id });
      for (let i = 0; i < 5; i++) expect(await bestaetigeSitzung(neu.sessionToken, "000000")).toEqual({ status: "falsch" });
      expect(await bestaetigeSitzung(neu.sessionToken, await codeFuer(n.admin.id, 1))).toEqual({ status: "verworfen" });
      expect(await db.session.count({ where: { sessionToken: neu.sessionToken } })).toBe(0);
      expect((await sitzungsStandFuerToken(eigene.sessionToken)).stand).toBe("ok");
      expect(await db.auditLog.count({ where: { aktion: "zweiter-faktor-verworfen" } })).toBe(1);
    });
  });
});
