// Datenbank-Tests: E-Mails lesen, zuordnen, löschen; Regeln; Löschsperren (DATABASE_URL_TEST).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { dateiVorhanden, legeDateiAb, sha256 } from "@/server/speicher";
import { aendereRegel, legeRegelAn, listeRegeln, loescheRegel } from "./email-regeln";
import { holeEmail, listeEmails, loescheEmail, neuesteEmails, ordneEmailZu } from "./emails";
import { legeHausverwaltungAn, loescheHausverwaltung } from "./hausverwaltungen";
import { legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { testPdf } from "./test-pdf";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn, loescheWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn, loescheWohnung } from "./wohnungen";

async function bestand() {
  const hv = await legeHausverwaltungAn(editor, { name: "HV", email: "info@hv.de" });
  const objekt = await legeWohnobjektAn(editor, { name: "Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin", hausverwaltungId: hv.id });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  return { hv, objekt, wohnung, mv };
}

let n = 0;
async function mail(daten: Partial<{ von: string; vonAdresse: string; betreff: string; datum: Date; wohnobjektId: string; wohnungId: string; mietverhaeltnisId: string; hausverwaltungId: string }> = {}) {
  n++;
  return db.email.create({
    data: { gmailId: `g${n}`, threadId: `t${n}`, von: "a@b.de", vonAdresse: "a@b.de", an: "ich@gmail.test", betreff: `Mail ${n}`, datum: new Date(Date.UTC(2026, 0, n)), text: "Hallo", ...daten },
  });
}

async function anhang(emailId: string, ort: Record<string, string> = {}, inhalt = testPdf(`Anhang ${emailId}`)) {
  await legeDateiAb(inhalt);
  return db.dokument.create({
    data: { titel: "Anhang", kategorie: "KORRESPONDENZ", dateiname: "a.pdf", mimeTyp: "application/pdf", groesse: inhalt.length, sha256: sha256(inhalt), emailId, ...ort },
  });
}

describe.skipIf(!hatTestDatenbank)("E-Mails und Regeln (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-emails-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Liste: Filter nicht zugeordnet, Ort, Absender, Zeitraum, Freitext, seitenweise", async () => {
    const b = await bestand();
    await mail({ betreff: "Hausgeld 2025", von: "HV <info@hv.de>", vonAdresse: "info@hv.de", wohnobjektId: b.objekt.id });
    await mail({ betreff: "Wasserschaden", wohnungId: b.wohnung.id });
    await mail({ betreff: "Miete Januar", mietverhaeltnisId: b.mv.id });
    await mail({ betreff: "Werbung" });
    expect((await listeEmails(viewer)).gesamt).toBe(4);
    expect((await listeEmails(viewer, { nichtZugeordnet: true })).eintraege.map((e) => e.betreff)).toEqual(["Werbung"]);
    expect((await listeEmails(viewer, { nichtZugeordnet: false })).gesamt).toBe(3);
    expect((await listeEmails(viewer, { ort: { art: "wohnobjekt", id: b.objekt.id } })).eintraege.map((e) => e.betreff)).toEqual(["Hausgeld 2025"]);
    // Wohnung: direkte und die ihrer Mietverhältnisse, nicht die des Wohnobjekts
    expect((await listeEmails(viewer, { ort: { art: "wohnung", id: b.wohnung.id } })).eintraege.map((e) => e.betreff).sort()).toEqual(["Miete Januar", "Wasserschaden"]);
    expect((await listeEmails(viewer, { ort: { art: "mietverhaeltnis", id: b.mv.id } })).gesamt).toBe(1);
    expect((await listeEmails(viewer, { absender: "HV" })).gesamt).toBe(1);
    expect((await listeEmails(viewer, { q: "hausgeld" })).gesamt).toBe(1);
    expect((await listeEmails(viewer, { q: "info@hv" })).gesamt).toBe(1);
    expect((await listeEmails(viewer, { q: "%" })).gesamt).toBe(0);
    expect((await listeEmails(viewer, { q: "_" })).gesamt).toBe(0);
    expect((await listeEmails(viewer, { von: new Date(Date.UTC(2026, 0, n - 1)), bis: new Date(Date.UTC(2026, 0, n - 1)) })).gesamt).toBe(1);
    const s2 = await listeEmails(viewer, { proSeite: 3, seite: 2 });
    expect(s2).toMatchObject({ gesamt: 4, seite: 2, seiten: 2 });
    expect(s2.eintraege).toHaveLength(1);
    expect((await neuesteEmails(viewer, 2)).nichtZugeordnet).toBe(1);
  });

  it("Lesen ab VIEWER; eine Rolle darunter sieht nichts (Übersicht, Zähler)", async () => {
    await mail();
    const ohne = akteur("VIEWER");
    (ohne.nutzer as { rolle: string }).rolle = "KEINE";
    await expect(listeEmails(ohne)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(neuesteEmails(ohne)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(listeRegeln(ohne)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("von Hand zuordnen: ab EDITOR, mit Version, Anhänge am bisherigen Ort gehen mit, AuditLog", async () => {
    const b = await bestand();
    const e = await mail();
    const nurEmail = await anhang(e.id);
    const woanders = await anhang(e.id, { mietverhaeltnisId: b.mv.id });
    await expect(ordneEmailZu(viewer, e.id, e.version, { ort: `wohnung:${b.wohnung.id}` })).rejects.toBeInstanceOf(VerbotenFehler);
    const r = await ordneEmailZu(editor, e.id, e.version, { ort: `wohnung:${b.wohnung.id}` });
    expect(r.version).toBe(e.version + 1);
    const nachher = await holeEmail(viewer, e.id);
    expect(nachher).toMatchObject({ zuordnungVonHand: true, wohnung: { id: b.wohnung.id } });
    expect((await db.dokument.findUniqueOrThrow({ where: { id: nurEmail.id } })).wohnungId).toBe(b.wohnung.id);
    expect((await db.dokument.findUniqueOrThrow({ where: { id: woanders.id } })).mietverhaeltnisId).toBe(b.mv.id);
    await expect(ordneEmailZu(editor, e.id, e.version, { ort: `wohnobjekt:${b.objekt.id}` })).rejects.toThrow(/geändert/);
    // zurück auf „nicht zugeordnet“ – Anhänge hängen wieder nur an der E-Mail
    await ordneEmailZu(editor, e.id, r.version, { ort: "" });
    expect((await db.dokument.findUniqueOrThrow({ where: { id: nurEmail.id } })).wohnungId).toBeNull();
    const audit = await db.auditLog.findMany({ where: { objektArt: "Email" } });
    expect(audit.map((a) => a.aktion)).toEqual(["zuordnen", "zuordnen"]);
    // Key mit Schreibrecht darf zuordnen (EDITOR-Recht), nicht löschen
    await expect(loescheEmail(adminKey, e.id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("löschen nur ADMIN: nur an der E-Mail hängende Dokumente samt Datei mitlöschen, zugeordnete bleiben", async () => {
    const b = await bestand();
    const e = await mail();
    const nurEmail = await anhang(e.id);
    const zugeordnet = await anhang(e.id, { wohnobjektId: b.objekt.id }, testPdf("anders"));
    await expect(loescheEmail(editor, e.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheEmail(admin, e.id);
    expect(await db.email.count()).toBe(0);
    expect(await db.dokument.findUnique({ where: { id: nurEmail.id } })).toBeNull();
    expect(await dateiVorhanden(nurEmail.sha256)).toBe(false);
    const bleibt = await db.dokument.findUniqueOrThrow({ where: { id: zugeordnet.id } });
    expect(bleibt).toMatchObject({ wohnobjektId: b.objekt.id, emailId: null });
    expect(await dateiVorhanden(zugeordnet.sha256)).toBe(true);
  });

  it("Regel anlegen: ab EDITOR, Muster geprüft, doppelt abgelehnt, AuditLog", async () => {
    const b = await bestand();
    await expect(legeRegelAn(viewer, { muster: "a@b.de", ziel: `wohnobjekt:${b.objekt.id}` })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeRegelAn(editor, { muster: 'a"b@b.de', ziel: `wohnobjekt:${b.objekt.id}` })).rejects.toThrow();
    await expect(legeRegelAn(editor, { muster: "a@b.de", ziel: "abrechnung:x" })).rejects.toThrow();
    await expect(legeRegelAn(editor, { muster: "a@b.de", ziel: "wohnobjekt:gibtsnicht" })).rejects.toThrow(/gibt es nicht/);
    await legeRegelAn(editor, { muster: " A@B.de ", ziel: `wohnobjekt:${b.objekt.id}` });
    await expect(legeRegelAn(editor, { muster: "a@b.de", ziel: `wohnung:${b.wohnung.id}` })).rejects.toMatchObject({
      feldFehler: { muster: expect.stringMatching(/schon eine Regel/) },
    });
    const regeln = await listeRegeln(viewer);
    expect(regeln.map((r) => [r.muster, r.wohnobjekt?.id])).toEqual([["a@b.de", b.objekt.id]]);
    expect((await db.auditLog.findMany({ where: { objektArt: "EmailRegel" } })).map((a) => a.aktion)).toEqual(["anlegen"]);
  });

  it("Regel mit „vorhandene mit zuordnen“: nur nicht von Hand zugeordnete Mails des Absenders bzw. der Domain", async () => {
    const b = await bestand();
    const passt = await mail({ vonAdresse: "x@firma.de" });
    const passtAuch = await mail({ vonAdresse: "y@firma.de", wohnobjektId: b.objekt.id });
    const vonHand = await mail({ vonAdresse: "z@firma.de", wohnungId: b.wohnung.id });
    await db.email.update({ where: { id: vonHand.id }, data: { zuordnungVonHand: true } });
    const andere = await mail({ vonAdresse: "x@sub.firma.de" });
    const dok = await anhang(passtAuch.id, { wohnobjektId: b.objekt.id });
    const r = await legeRegelAn(editor, { muster: "@firma.de", ziel: `mietverhaeltnis:${b.mv.id}`, mitZuordnen: "ja" });
    expect(r.zugeordnet).toBe(2);
    expect((await db.email.findUniqueOrThrow({ where: { id: passt.id } })).mietverhaeltnisId).toBe(b.mv.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: passtAuch.id } })).toMatchObject({ mietverhaeltnisId: b.mv.id, wohnobjektId: null });
    expect((await db.dokument.findUniqueOrThrow({ where: { id: dok.id } })).mietverhaeltnisId).toBe(b.mv.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: vonHand.id } })).toMatchObject({ wohnungId: b.wohnung.id, mietverhaeltnisId: null });
    expect((await db.email.findUniqueOrThrow({ where: { id: andere.id } })).mietverhaeltnisId).toBeNull();
  });

  it("Regel mit Hausverwaltung als Ziel ordnet zu Hausverwaltung und deren einzigem Wohnobjekt; ohne Option nichts", async () => {
    const b = await bestand();
    const e = await mail({ vonAdresse: "neu@hv.de" });
    await legeRegelAn(editor, { muster: "neu@hv.de", ziel: `hausverwaltung:${b.hv.id}`, mitZuordnen: "nein" });
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).hausverwaltungId).toBeNull();
    await loescheRegel(editor, (await db.emailRegel.findFirstOrThrow()).id);
    await legeRegelAn(editor, { muster: "neu@hv.de", ziel: `hausverwaltung:${b.hv.id}`, mitZuordnen: "ja" });
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ hausverwaltungId: b.hv.id, wohnobjektId: b.objekt.id });
  });

  it("Regel ändern: ab EDITOR, Muster und Ziel, mit Version, doppelt abgelehnt, AuditLog", async () => {
    const b = await bestand();
    const { regel } = await legeRegelAn(editor, { muster: "a@b.de", ziel: `wohnobjekt:${b.objekt.id}` });
    await legeRegelAn(editor, { muster: "c@d.de", ziel: `wohnobjekt:${b.objekt.id}` });
    const neu = { muster: " @Firma.de ", ziel: `mietverhaeltnis:${b.mv.id}` };
    await expect(aendereRegel(viewer, regel.id, regel.version, neu)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(aendereRegel(editor, regel.id, undefined, neu)).rejects.toMatchObject({ feldFehler: { baseVersion: expect.any(String) } });
    await expect(aendereRegel(editor, regel.id, regel.version, { muster: "", ziel: "x" })).rejects.toMatchObject({
      feldFehler: { muster: expect.any(String), ziel: expect.any(String) },
    });
    await expect(aendereRegel(editor, "gibtsnicht", 1, neu)).rejects.toThrow(/gibt es nicht/);
    await expect(aendereRegel(editor, regel.id, regel.version, { ...neu, ziel: "wohnung:gibtsnicht" })).rejects.toThrow(/gibt es nicht/);
    await expect(aendereRegel(editor, regel.id, regel.version, { muster: "c@d.de", ziel: neu.ziel })).rejects.toMatchObject({
      feldFehler: { muster: expect.stringMatching(/schon eine Regel/) },
    });

    const r = await aendereRegel(editor, regel.id, String(regel.version), neu);
    // genau ein Ziel: das alte Feld ist leer
    expect(r.regel).toMatchObject({ muster: "@firma.de", mietverhaeltnisId: b.mv.id, wohnobjektId: null, version: regel.version + 1 });
    // veraltete Version → verständliche Meldung, nichts geändert
    await expect(aendereRegel(editor, regel.id, regel.version, { muster: "x@y.de", ziel: neu.ziel })).rejects.toBeInstanceOf(KonfliktFehler);
    expect((await db.emailRegel.findUniqueOrThrow({ where: { id: regel.id } })).muster).toBe("@firma.de");
    const audit = await db.auditLog.findMany({ where: { objektArt: "EmailRegel", objektId: regel.id } });
    expect(audit.map((a) => a.aktion).sort()).toEqual(["aendern", "anlegen"]);
    expect(audit.find((a) => a.aktion === "aendern")?.details).toMatchObject({ musterVorher: "a@b.de", muster: "@firma.de", ziel: `mietverhaeltnis:${b.mv.id}` });
  });

  it("Regel ändern mit „vorhandene mit zuordnen“: Mails des neuen Musters folgen, von Hand gesetzte und die des alten bleiben", async () => {
    const b = await bestand();
    const { regel } = await legeRegelAn(editor, { muster: "x@alt.de", ziel: `wohnobjekt:${b.objekt.id}` });
    const alt = await mail({ vonAdresse: "x@alt.de", wohnobjektId: b.objekt.id });
    const passt = await mail({ vonAdresse: "y@neu.de" });
    const vonHand = await mail({ vonAdresse: "z@neu.de", wohnungId: b.wohnung.id });
    await db.email.update({ where: { id: vonHand.id }, data: { zuordnungVonHand: true } });
    const ohne = await aendereRegel(editor, regel.id, regel.version, { muster: "@neu.de", ziel: `mietverhaeltnis:${b.mv.id}`, mitZuordnen: "nein" });
    expect(ohne.zugeordnet).toBe(0);
    expect((await db.email.findUniqueOrThrow({ where: { id: passt.id } })).mietverhaeltnisId).toBeNull();
    const mit = await aendereRegel(editor, regel.id, ohne.regel.version, { muster: "@neu.de", ziel: `mietverhaeltnis:${b.mv.id}`, mitZuordnen: "ja" });
    expect(mit.zugeordnet).toBe(1);
    expect((await db.email.findUniqueOrThrow({ where: { id: passt.id } })).mietverhaeltnisId).toBe(b.mv.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: vonHand.id } })).toMatchObject({ wohnungId: b.wohnung.id, mietverhaeltnisId: null });
    expect(await db.email.findUniqueOrThrow({ where: { id: alt.id } })).toMatchObject({ wohnobjektId: b.objekt.id, mietverhaeltnisId: null });
  });

  it("Regel löschen: ab EDITOR in der Web-Sitzung, nie über Keys", async () => {
    const b = await bestand();
    const { regel } = await legeRegelAn(editor, { muster: "a@b.de", ziel: `wohnobjekt:${b.objekt.id}` });
    await expect(loescheRegel(viewer, regel.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheRegel(adminKey, regel.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheRegel(editor, regel.id);
    expect(await db.emailRegel.count()).toBe(0);
  });

  it("Löschsperren zählen E-Mails und Regeln mit", async () => {
    const b = await bestand();
    await mail({ wohnobjektId: b.objekt.id });
    await mail({ wohnungId: b.wohnung.id });
    await mail({ mietverhaeltnisId: b.mv.id });
    await mail({ hausverwaltungId: b.hv.id });
    await expect(loescheMietverhaeltnis(admin, b.mv.id)).rejects.toThrow(/1 E-Mail/);
    await expect(loescheWohnung(admin, b.wohnung.id)).rejects.toThrow(/E-Mail/);
    await expect(loescheWohnobjekt(admin, b.objekt.id)).rejects.toThrow(/E-Mail/);
    await expect(loescheHausverwaltung(admin, b.hv.id)).rejects.toBeInstanceOf(RegelFehler);
    await db.email.deleteMany();
    await legeRegelAn(editor, { muster: "a@b.de", ziel: `mietverhaeltnis:${b.mv.id}` });
    await expect(loescheMietverhaeltnis(admin, b.mv.id)).rejects.toThrow(/E-Mail-Regel/);
  });
});
