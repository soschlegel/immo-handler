// Datenbank-Tests des Dienstes api-keys gegen DATABASE_URL_TEST.

import { describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { hashKey } from "@/server/schnittstellen/key-format";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { legeApiKeyAn, listeApiKeys, MAX_AKTIVE_KEYS, pruefeApiKey, widerrufeApiKey } from "./api-keys";
import { aendereHausverwaltung, legeHausverwaltungAn, listeHausverwaltungen } from "./hausverwaltungen";
import { hatTestDatenbank } from "./test-hilfe";

describe.skipIf(!hatTestDatenbank)("API-Keys (Datenbank)", () => {
  const n = mitNutzern();

  it("legt an: Key nur in der Antwort, gespeichert nur Hash und Präfix, AuditLog ohne Key und Hash", async () => {
    const { key, eintrag } = await legeApiKeyAn(n.editor.sitzung, { name: "Claude", scope: "WRITE" });
    expect(key).toMatch(/^immo_/);
    expect(eintrag).not.toHaveProperty("hash");
    const gespeichert = await db.apiKey.findUniqueOrThrow({ where: { id: eintrag.id } });
    expect(gespeichert.hash).toBe(hashKey(key));
    expect(gespeichert.praefix).toBe(key.slice(0, 13));
    expect(JSON.stringify(gespeichert)).not.toContain(key);

    const audit = await db.auditLog.findMany({ where: { objektArt: "ApiKey" } });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ aktion: "anlegen", kanal: "WEB", nutzerId: n.editor.id, objektId: eintrag.id });
    const text = JSON.stringify(audit);
    expect(text).not.toContain(key);
    expect(text).not.toContain(gespeichert.hash);
  });

  it("prüft: gültiger Key ergibt Key-Akteur, zuletztGenutztAm höchstens einmal je Minute", async () => {
    const k = await neuerKey(n.editor, "WRITE");
    const t0 = new Date();
    const akteur = await pruefeApiKey(k.key, t0);
    expect(akteur).toEqual({
      art: "key",
      nutzer: { id: n.editor.id, email: n.editor.email, name: "EDITOR", rolle: "EDITOR", eingeschraenkt: false },
      scope: "WRITE",
      keyPraefix: k.praefix,
    });
    const erst = await db.apiKey.findUniqueOrThrow({ where: { id: k.id } });
    expect(erst.zuletztGenutztAm?.getTime()).toBe(t0.getTime());
    await pruefeApiKey(k.key, new Date(t0.getTime() + 30_000));
    expect((await db.apiKey.findUniqueOrThrow({ where: { id: k.id } })).zuletztGenutztAm?.getTime()).toBe(t0.getTime());
    const spaeter = new Date(t0.getTime() + 61_000);
    await pruefeApiKey(k.key, spaeter);
    expect((await db.apiKey.findUniqueOrThrow({ where: { id: k.id } })).zuletztGenutztAm?.getTime()).toBe(spaeter.getTime());
  });

  it("unbekannt, widerrufen, abgelaufen → null", async () => {
    const k = await neuerKey(n.editor, "READ");
    expect(await pruefeApiKey(k.key.slice(0, -1) + (k.key.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(await pruefeApiKey("kein-key")).toBeNull();

    await db.apiKey.update({ where: { id: k.id }, data: { laeuftAbAm: new Date(Date.now() - 1000) } });
    expect(await pruefeApiKey(k.key)).toBeNull();
    await db.apiKey.update({ where: { id: k.id }, data: { laeuftAbAm: new Date(Date.now() + 60_000) } });
    expect(await pruefeApiKey(k.key)).not.toBeNull();

    await widerrufeApiKey(n.editor.sitzung, k.id);
    expect(await pruefeApiKey(k.key)).toBeNull();
    const audit = await db.auditLog.findMany({ where: { objektArt: "ApiKey", aktion: "widerrufen" } });
    expect(audit).toHaveLength(1);
    // Ein zweites Widerrufen ist harmlos und erzeugt keinen weiteren Eintrag.
    await widerrufeApiKey(n.editor.sitzung, k.id);
    expect(await db.auditLog.count({ where: { objektArt: "ApiKey", aktion: "widerrufen" } })).toBe(1);
  });

  it("Ablaufdatum: gültig bis Ende des Tages, Vergangenheit abgelehnt", async () => {
    const { eintrag } = await legeApiKeyAn(n.editor.sitzung, { name: "X", scope: "READ", laeuftAb: "2099-06-30" });
    expect(eintrag.laeuftAbAm?.toISOString()).toBe("2099-06-30T22:00:00.000Z");
    const e = await legeApiKeyAn(n.editor.sitzung, { name: "X", scope: "READ", laeuftAb: "2000-01-01" }).catch((x) => x);
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler.laeuftAb).toMatch(/Vergangenheit/);
    const e2 = await legeApiKeyAn(n.editor.sitzung, { name: "", scope: "ADMIN" }).catch((x) => x);
    expect(Object.keys(e2.feldFehler).sort()).toEqual(["name", "scope"]);
  });

  it("Rechte: eigene Keys; fremde nur als ADMIN; Key-Akteur verwaltet keine Keys", async () => {
    const vonAdmin = await neuerKey(n.admin, "WRITE");
    const vonEditor = await neuerKey(n.editor, "READ");

    expect((await listeApiKeys(n.editor.sitzung)).map((k) => k.id)).toEqual([vonEditor.id]);
    expect((await listeApiKeys(n.admin.sitzung)).map((k) => k.id).sort()).toEqual([vonAdmin.id, vonEditor.id].sort());
    expect(JSON.stringify(await listeApiKeys(n.admin.sitzung))).not.toMatch(/hash/);

    await expect(widerrufeApiKey(n.editor.sitzung, vonAdmin.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(widerrufeApiKey(n.viewer.sitzung, vonEditor.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    await widerrufeApiKey(n.admin.sitzung, vonEditor.id);
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "widerrufen" } });
    expect(audit).toMatchObject({ nutzerId: n.admin.id, details: { nutzerId: n.editor.id } });

    const keyAkteur = (await pruefeApiKey(vonAdmin.key))!;
    await expect(listeApiKeys(keyAkteur)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeApiKeyAn(keyAkteur, { name: "X", scope: "WRITE" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(widerrufeApiKey(keyAkteur, vonAdmin.id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("wirksame Rolle: VIEWER mit WRITE-Key und ADMIN mit READ-Key schreiben nicht", async () => {
    const viewerWrite = (await pruefeApiKey((await neuerKey(n.viewer, "WRITE")).key))!;
    const adminRead = (await pruefeApiKey((await neuerKey(n.admin, "READ")).key))!;
    const adminWrite = (await pruefeApiKey((await neuerKey(n.admin, "WRITE")).key))!;

    await expect(legeHausverwaltungAn(viewerWrite, { name: "A" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(legeHausverwaltungAn(adminRead, { name: "A" })).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await listeHausverwaltungen(adminRead)).toEqual([]);

    const hv = await legeHausverwaltungAn(adminWrite, { name: "A" });
    await aendereHausverwaltung(adminWrite, hv.id, 1, { name: "B" });
    const eintraege = await db.auditLog.findMany({ where: { objektArt: "Hausverwaltung" }, orderBy: { zeitpunkt: "asc" } });
    expect(eintraege.map((e) => [e.aktion, e.kanal, e.keyPraefix])).toEqual([
      ["anlegen", "KEY", adminWrite.art === "key" ? adminWrite.keyPraefix : ""],
      ["aendern", "KEY", adminWrite.art === "key" ? adminWrite.keyPraefix : ""],
    ]);
  });

  it("Herabstufung wirkt sofort (Einladung), Entzug der Freischaltung sperrt den Key", async () => {
    const k = await neuerKey(n.editor, "WRITE");
    expect((await pruefeApiKey(k.key))?.nutzer.rolle).toBe("EDITOR");
    // Gespeicherte Rolle bleibt EDITOR bis zur nächsten Anmeldung, die Einladung sagt schon VIEWER.
    await db.einladung.update({ where: { email: n.editor.email }, data: { rolle: "VIEWER" } });
    const herabgestuft = (await pruefeApiKey(k.key))!;
    expect(herabgestuft.nutzer.rolle).toBe("VIEWER");
    await expect(legeHausverwaltungAn(herabgestuft, { name: "A" })).rejects.toBeInstanceOf(VerbotenFehler);
    // Ebenso, wenn nur die gespeicherte Rolle sinkt.
    await db.einladung.update({ where: { email: n.editor.email }, data: { rolle: "EDITOR" } });
    await db.user.update({ where: { id: n.editor.id }, data: { rolle: "VIEWER" } });
    expect((await pruefeApiKey(k.key))?.nutzer.rolle).toBe("VIEWER");
    await db.einladung.delete({ where: { email: n.editor.email } });
    expect(await pruefeApiKey(k.key)).toBeNull();
  });

  it(`höchstens ${MAX_AKTIVE_KEYS} aktive Keys je Person; widerrufene und abgelaufene zählen nicht`, async () => {
    const ids: string[] = [];
    for (let i = 0; i < MAX_AKTIVE_KEYS; i++) ids.push((await neuerKey(n.viewer, "READ", `K${i}`)).id);
    await expect(neuerKey(n.viewer, "READ")).rejects.toBeInstanceOf(RegelFehler);
    // Andere Personen sind nicht betroffen.
    await neuerKey(n.editor, "READ");
    await widerrufeApiKey(n.viewer.sitzung, ids[0]);
    await neuerKey(n.viewer, "READ");
    await db.apiKey.update({ where: { id: ids[1] }, data: { laeuftAbAm: new Date(Date.now() - 1) } });
    await neuerKey(n.viewer, "READ");
    await expect(neuerKey(n.viewer, "READ")).rejects.toBeInstanceOf(RegelFehler);
  });
});
