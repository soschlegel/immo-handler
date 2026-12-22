// Datenbank-Tests: Gmail verbinden, trennen, Importzeitraum, Abruf anstoßen – Rechte und Rückweg (Schein-Server).

import { describe, expect, it } from "vitest";
import { KonfliktFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { entpackeCookie } from "@/server/gmail/oauth";
import { APP, mitScheinGoogle, verbinde } from "@/server/gmail/test-verbinden";
import { JOB_GMAIL_ABRUF } from "@/server/jobs/arten/gmail";
import { entschluesseln } from "@/server/secret-box";
import {
  CallbackFehler,
  gmailZustand,
  schliesseGmailVerbindungAb,
  setzeImportzeitraum,
  starteGmailVerbindung,
  stosseGmailAbrufAn,
  trenneGmailVerbindung,
} from "./gmail-verbindung";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";

describe.skipIf(!hatTestDatenbank)("Gmail-Verbindung (Datenbank, Schein-Server)", () => {
  mitLeererDatenbank();
  const g = mitScheinGoogle();

  it("verbinden: Adresse aus dem Profil, Token verschlüsselt, AuditLog ohne Token, erster Abruf eingeplant", async () => {
    const { verbindung, url } = await verbinde(g.s, admin);
    expect(url.origin).toBe(g.s.basis); // umgelenkt auf den Schein-Server
    expect(url.searchParams.get("redirect_uri")).toBe(`${APP}/api/gmail/callback`);
    expect(verbindung.adresse).toBe("ich@gmail.test");
    expect(entschluesseln(verbindung.refreshTokenVerschluesselt, "gmail-refresh-token")).toMatch(/^1\/\/refresh-/);
    const audit = await db.auditLog.findMany({ where: { objektArt: "GmailVerbindung" } });
    expect(audit.map((a) => a.aktion)).toEqual(["verbinden"]);
    expect(JSON.stringify(audit)).not.toMatch(/refresh|ya29|code-/);
    expect(await db.job.count({ where: { typ: JOB_GMAIL_ABRUF } })).toBe(1);
  });

  it("Rückweg: fremder oder fehlender state, fremdes oder fehlendes Cookie, andere Person – kein Code wird getauscht", async () => {
    const start = starteGmailVerbindung(admin, APP);
    const u = new URL(start.url);
    const code = g.s.zustimmen(u.searchParams.get("code_challenge")!);
    const state = u.searchParams.get("state");
    const basis = { code, fehler: null, basis: APP };
    const grund = async (p: Promise<unknown>) => {
      const f = await p.catch((e: unknown) => e);
      return f instanceof CallbackFehler ? f.grund : f;
    };
    expect(await grund(schliesseGmailVerbindungAb(admin, { ...basis, state: "fremd", cookie: start.cookie }))).toBe("state");
    expect(await grund(schliesseGmailVerbindungAb(admin, { ...basis, state: null, cookie: start.cookie }))).toBe("state");
    expect(await grund(schliesseGmailVerbindungAb(admin, { ...basis, state, cookie: undefined }))).toBe("cookie");
    const verfaelscht = start.cookie.slice(0, 20) + (start.cookie[20] === "A" ? "B" : "A") + start.cookie.slice(21);
    expect(await grund(schliesseGmailVerbindungAb(admin, { ...basis, state, cookie: verfaelscht }))).toBe("cookie");
    const andererAdmin = akteur("ADMIN");
    andererAdmin.nutzer.id = "anderer-admin";
    expect(await grund(schliesseGmailVerbindungAb(andererAdmin, { ...basis, state, cookie: start.cookie }))).toBe("nutzer");
    expect(await grund(schliesseGmailVerbindungAb(admin, { ...basis, state, fehler: "access_denied", cookie: start.cookie }))).toBe("abgelehnt");
    // Code noch unbenutzt beim Schein-Server
    expect(g.s.zustand.codes.has(code)).toBe(true);
    expect(await db.gmailVerbindung.count()).toBe(0);
  });

  it("derselbe Code zweimal: der zweite Versuch scheitert", async () => {
    const { code, state, cookie } = await verbinde(g.s, admin);
    const f = await schliesseGmailVerbindungAb(admin, { code, state, fehler: null, cookie, basis: APP }).catch((e: unknown) => e);
    expect(f).toBeInstanceOf(CallbackFehler);
    // invalid_grant beim Code-Tausch: eigene Kennung statt „google“
    expect((f as CallbackFehler).grund).toBe("code-ungueltig");
    expect((f as Error).message).not.toMatch(/code-|geheim/);
  });

  it.each([
    ["codeModus", "ohne-scope", "scope"],
    ["codeModus", "ohne-refresh", "refresh-token"],
    ["codeModus", "invalid_client", "client"],
    ["codeModus", "redirect_uri_mismatch", "weiterleitung"],
    ["profilModus", "api-aus", "api"],
    ["tokenModus", "fehler500", "erreichbar"],
  ] as const)("Ursache beim Verbinden: %s = %s → Kennung „%s“, nichts gespeichert", async (feld, modus, kennung) => {
    (g.s.zustand as unknown as Record<string, string>)[feld] = modus;
    const f = await verbinde(g.s, admin).catch((e: unknown) => e);
    expect(f).toBeInstanceOf(CallbackFehler);
    expect((f as CallbackFehler).grund).toBe(kennung);
    expect((f as Error).message).not.toMatch(/ya29|refresh|geheim|project 123/);
    expect(await db.gmailVerbindung.count()).toBe(0);
  });

  it("unbekannte Ablehnung beim Profil bleibt „google“ (Verweis aufs Server-Log)", async () => {
    // Profil ohne Adresse: abgelehnt, aber keine der bekannten Ursachen.
    g.s.zustand.adresse = "";
    const f = await verbinde(g.s, admin).catch((e: unknown) => e);
    expect((f as CallbackFehler).grund).toBe("google");
  });

  it("Cookie enthält state und Verifier nur verschlüsselt", async () => {
    const start = starteGmailVerbindung(admin, APP);
    const inhalt = entpackeCookie(start.cookie)!;
    expect(start.cookie).not.toContain(inhalt.verifier);
    expect(start.cookie).not.toContain(inhalt.state);
    expect(inhalt.nutzerId).toBe(admin.nutzer.id);
  });

  it("Rechte: EDITOR, VIEWER und Keys verwalten Gmail nicht", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    for (const a of [editor, viewer, adminKey]) {
      expect(() => starteGmailVerbindung(a, APP)).toThrow(VerbotenFehler);
      await expect(gmailZustand(a)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(stosseGmailAbrufAn(a, verbindung.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(trenneGmailVerbindung(a, verbindung.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(setzeImportzeitraum(a, verbindung.id, verbindung.version, "3")).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(
        schliesseGmailVerbindungAb(a, { code: "x", state: "x", fehler: null, cookie: undefined, basis: APP }),
      ).rejects.toBeInstanceOf(VerbotenFehler);
    }
    expect(await db.gmailVerbindung.count()).toBe(1);
  });

  it("ohne Client-Daten: kein Verbinden, Zustand meldet „nicht eingerichtet“", async () => {
    const id = process.env.AUTH_GOOGLE_ID;
    delete process.env.AUTH_GOOGLE_ID;
    try {
      expect(() => starteGmailVerbindung(admin, APP)).toThrow(/nicht eingerichtet/);
      expect((await gmailZustand(admin)).eingerichtet).toBe(false);
    } finally {
      process.env.AUTH_GOOGLE_ID = id;
    }
  });

  it("Importzeitraum: nur erlaubte Werte, mit Version, setzt erledigte Adressen zurück", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    await db.gmailVerbindung.update({ where: { id: verbindung.id }, data: { erledigteAdressen: ["a@b.de"] } });
    await expect(setzeImportzeitraum(admin, verbindung.id, verbindung.version, "7")).rejects.toThrow();
    await setzeImportzeitraum(admin, verbindung.id, verbindung.version, "alles");
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v).toMatchObject({ importMonate: null, erledigteAdressen: [], version: verbindung.version + 1 });
    await expect(setzeImportzeitraum(admin, verbindung.id, verbindung.version, "3")).rejects.toBeInstanceOf(KonfliktFehler);
  });

  it("Jetzt abrufen: höchstens ein offener Job je Verbindung", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    await stosseGmailAbrufAn(admin, verbindung.id);
    await stosseGmailAbrufAn(admin, verbindung.id);
    expect(await db.job.count({ where: { typ: JOB_GMAIL_ABRUF } })).toBe(1);
  });

  it("trennen: Token bei Google widerrufen, Verbindung gelöscht, E-Mails bleiben", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    await db.email.create({ data: { gmailId: "g1", threadId: "t", von: "a@b.de", an: "", betreff: "x", datum: new Date(), text: "" } });
    const r = await trenneGmailVerbindung(admin, verbindung.id);
    expect(r.widerrufFehler).toBeNull();
    expect(g.s.zustand.widerrufen).toHaveLength(1);
    expect(g.s.zustand.widerrufen[0]).toMatch(/^1\/\/refresh-/);
    expect(await db.gmailVerbindung.count()).toBe(0);
    expect(await db.email.count()).toBe(1);
    expect(await db.job.count({ where: { typ: JOB_GMAIL_ABRUF, status: "OFFEN" } })).toBe(0);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "trennen" } });
    expect(JSON.stringify(audit)).not.toMatch(/refresh/);
  });

  it("trennen: scheitert der Widerruf, wird nur gemeldet (ohne Token) und trotzdem getrennt", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    g.s.zustand.widerrufModus = "fehler";
    const r = await trenneGmailVerbindung(admin, verbindung.id);
    expect(r.widerrufFehler).toMatch(/503/);
    expect(r.widerrufFehler).not.toMatch(/refresh-\d+-geheim/);
    expect(await db.gmailVerbindung.count()).toBe(0);
  });

  it("neu verbinden setzt „neu verbinden nötig“ zurück", async () => {
    const { verbindung } = await verbinde(g.s, admin);
    await db.gmailVerbindung.update({ where: { id: verbindung.id }, data: { neuVerbindenNoetig: true, letzterFehler: "weg" } });
    await verbinde(g.s, admin);
    const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindung.id } });
    expect(v).toMatchObject({ neuVerbindenNoetig: false, letzterFehler: null });
    expect((await db.auditLog.findMany({ where: { objektArt: "GmailVerbindung" } })).map((a) => a.aktion)).toEqual(["verbinden", "neu_verbinden"]);
  });
});
