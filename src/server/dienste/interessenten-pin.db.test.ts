// Datenbank-Tests: PIN der persönlichen Einladungslinks und Übersicht der offenen Links (Paket „interessenten“). Gegenversuche: ohne
// PIN, falsche PIN, gleichzeitig, gesperrt, Freigabe eines anderen Links, nach Widerruf, Ablauf und neuer PIN.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { heute, TAG_MS } from "@/lib/datum";
import { MAX_PIN_VERSUCHE, PIN_FREIGABE_MINUTEN } from "@/lib/interessenten/arten";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import * as passwort from "@/server/anmeldung/passwort";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { erstelleFreigabe, freigabeGilt } from "@/server/interessenten/pin";
import { hashLinkToken } from "@/server/interessenten/token";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { listeMeineErinnerungen } from "./erinnerungen";
import { setzeInteressentStand } from "./interessenten";
import { leseLinkFilter } from "./interessenten-filter";
import { holeEinladungslink, listeEinladungslinks } from "./interessenten-linkliste";
import { entsperreLink, erzeugeInteressentLink, erzeugeOffenenLink, neueLinkPin, widerrufeLink } from "./interessenten-links";
import { interessentenBestand, linkFuer, LINK_EINGABE, neuerInteressent, version } from "./interessenten-test-hilfe";
import { entferneNachweis, ladeNachweisHoch, LinkGesperrtFehler, LinkUngueltigFehler, oeffneLink, PinNoetigFehler, pruefeLinkPin, speichereAngaben, verlaengereFreigabe } from "./interessentenportal";
import { mitFrischenBegrenzungen, tokenAus } from "./mieter-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const IP = "203.0.113.9";
const C = { personen: [{ vorname: "Mara", name: "Muster" }], iban: "DE89 3704 0044 0532 0130 00" };
const pdf = () => ({ name: "x.pdf", groesse: 500, lese: vi.fn(async () => new Uint8Array(testPdf("Lohn"))) });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const falsch = (pin: string) => (pin === "000000" ? "000001" : "000000");

describe.skipIf(!hatTestDatenbank)("PIN und Übersicht der Einladungslinks (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-interessenten-pin-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function mitPin(phase: "ENTSCHEIDUNG" | "ANMIETUNG" = "ENTSCHEIDUNG") {
    const ed = n.editor.sitzung;
    const b = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, b.w1.id, "AUSGEWAEHLT");
    const l = await erzeugeInteressentLink(ed, id, phase, { ...LINK_EINGABE, mitPin: "ja" });
    const token = tokenAus(l.pfad);
    const zeile = () => db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(token) } });
    return { ...b, ed, id, token, pin: l.pin!, zeile, linkId: (await zeile()).id };
  }

  it("PIN: sechs Ziffern, gespeichert nur als Argon2id, nirgends im AuditLog; ohne Wunsch und beim offenen Link keine", async () => {
    const { ed, w1, id, pin, zeile } = await mitPin();
    expect(pin).toMatch(/^\d{6}$/);
    const { pinHash } = await zeile();
    expect(pinHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(pinHash).not.toContain(pin);
    expect((await erzeugeInteressentLink(ed, id, "ANMIETUNG", LINK_EINGABE)).pin).toBeNull();
    await expect(erzeugeOffenenLink(ed, w1.id, { mitPin: "ja" })).rejects.toBeInstanceOf(EingabeFehler);
    // Auch die Datenbank selbst lässt am offenen Link keine PIN zu
    const offen = await erzeugeOffenenLink(ed, w1.id, {});
    await expect(db.interessentLink.update({ where: { tokenHash: hashLinkToken(tokenAus(offen.pfad)) }, data: { pinHash: "x" } })).rejects.toThrow();
    expect(JSON.stringify(await db.auditLog.findMany())).not.toMatch(new RegExp(`${pin}|argon2`));
  });

  it("ohne PIN kommt auf keinem Weg etwas heraus oder hinein, nur „PIN nötig“", async () => {
    const { token, pin, zeile } = await mitPin();
    const gut = (await pruefeLinkPin(token, IP, pin))!.wert;
    await speichereAngaben(token, IP, C, gut);
    await ladeNachweisHoch(token, IP, "EINKOMMEN", [pdf()], gut);
    const vorher = [await zeile(), await db.interessentUnterlage.findMany(), await db.interessentEingang.count(), await db.auditLog.count()];
    const u = await db.interessentUnterlage.findFirstOrThrow();
    for (const freigabe of [undefined, null, "", pin, "x", `${Date.now() + 60_000}.${"A".repeat(43)}`, 5, { a: 1 }]) {
      const datei = pdf();
      for (const p of [() => oeffneLink(token, IP, freigabe), () => speichereAngaben(token, IP, { personen: [{ vorname: "X", name: "Y" }] }, freigabe), () => ladeNachweisHoch(token, IP, "BONITAET", [datei], freigabe), () => entferneNachweis(token, IP, u.id, freigabe), () => verlaengereFreigabe(token, IP, freigabe)]) {
        const f = (await fehlerVon(p())) as Error;
        expect(f).toBeInstanceOf(PinNoetigFehler);
        expect(JSON.stringify([f.message, { ...f }])).not.toMatch(/Vera|Seeweg|Berlin|Mara|Haus am See/);
      }
      expect(datei.lese).not.toHaveBeenCalled();
    }
    expect([await zeile(), await db.interessentUnterlage.findMany(), await db.interessentEingang.count(), await db.auditLog.count()]).toEqual(vorher);
  });

  it("falsche PIN zählt, die fünfte sperrt; gesperrt gilt auch die richtige nicht, auch keine offene Freigabe; Richtige setzt zurück", async () => {
    const { token, pin, zeile, id } = await mitPin();
    const gut = (await pruefeLinkPin(token, IP, pin))!.wert;
    for (const x of ["", "12345", "1234567", "abcdef", null, { a: 1 }]) expect(await fehlerVon(pruefeLinkPin(token, IP, x))).toBeInstanceOf(EingabeFehler);
    expect(await zeile()).toMatchObject({ pinFehlversuche: 0 });
    for (let i = 1; i < MAX_PIN_VERSUCHE; i++) {
      expect(await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)))).toBeInstanceOf(EingabeFehler);
      expect(await zeile()).toMatchObject({ pinFehlversuche: i, pinGesperrtAm: null });
    }
    // auch mit Leerzeichen, wie man sie am Telefon mitschreibt
    expect(await pruefeLinkPin(token, IP, `${pin.slice(0, 3)} ${pin.slice(3)}`)).not.toBeNull();
    expect(await zeile()).toMatchObject({ pinFehlversuche: 0, pinGesperrtAm: null });
    for (let i = 1; i < MAX_PIN_VERSUCHE; i++) await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));
    expect(await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)))).toBeInstanceOf(LinkGesperrtFehler);
    expect(await zeile()).toMatchObject({ pinFehlversuche: 5, pinGesperrtAm: expect.any(Date) });
    for (const p of [() => pruefeLinkPin(token, IP, pin), () => oeffneLink(token, IP), () => oeffneLink(token, IP, gut), () => speichereAngaben(token, IP, C, gut), () => verlaengereFreigabe(token, IP, gut)]) expect(await fehlerVon(p())).toBeInstanceOf(LinkGesperrtFehler);
    expect(await db.auditLog.findMany({ where: { aktion: "link-gesperrt" } })).toMatchObject([{ objektId: id, kanal: "SYSTEM", nutzerId: null }]);
    // Ein unbekanntes Token sieht davon nichts
    expect(await oeffneLink("x".repeat(43), IP)).toBeNull();
    expect(await fehlerVon(pruefeLinkPin("x".repeat(43), IP, pin))).toBeInstanceOf(LinkUngueltigFehler);
  });

  it("gleichzeitig geraten: nie mehr als fünf Prüfungen, danach gesperrt; richtige und falsche rechnen denselben Hash", async () => {
    const { token, pin, zeile } = await mitPin();
    const hash = vi.spyOn(passwort, "pruefePasswort");
    const alle = await Promise.all(Array.from({ length: 12 }, () => fehlerVon(pruefeLinkPin(token, IP, falsch(pin)))));
    expect(hash).toHaveBeenCalledTimes(MAX_PIN_VERSUCHE);
    expect(alle.filter((f) => f instanceof EingabeFehler)).toHaveLength(MAX_PIN_VERSUCHE - 1);
    expect(alle.filter((f) => f instanceof LinkGesperrtFehler)).toHaveLength(12 - MAX_PIN_VERSUCHE + 1);
    expect(await zeile()).toMatchObject({ pinFehlversuche: MAX_PIN_VERSUCHE, pinGesperrtAm: expect.any(Date) });
    await entsperreLink(n.editor.sitzung, (await zeile()).id);
    hash.mockClear();
    await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));
    await pruefeLinkPin(token, IP, pin);
    const gespeichert = (await zeile()).pinHash;
    expect(hash.mock.calls).toEqual([[falsch(pin), gespeichert], [pin, gespeichert]]);
    hash.mockRestore();
  });

  it("Entsperren und neue PIN: alte Freigaben gelten nicht mehr, die alte PIN nach „Neue PIN“ auch nicht", async () => {
    const { token, pin, linkId, ed, zeile } = await mitPin();
    const erste = (await pruefeLinkPin(token, IP, pin))!.wert;
    for (let i = 0; i < MAX_PIN_VERSUCHE; i++) await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));
    for (const verboten of [n.viewer.sitzung, { art: "key" as const, nutzer: ed.nutzer, scope: "WRITE" as const, keyPraefix: "immo_x" }]) {
      await expect(entsperreLink(verboten, linkId)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(neueLinkPin(verboten, linkId)).rejects.toBeInstanceOf(VerbotenFehler);
    }
    await entsperreLink(ed, linkId);
    expect(await zeile()).toMatchObject({ pinFehlversuche: 0, pinGesperrtAm: null });
    expect(await fehlerVon(oeffneLink(token, IP, erste))).toBeInstanceOf(PinNoetigFehler);
    const zweite = (await pruefeLinkPin(token, IP, pin))!.wert;
    expect(await oeffneLink(token, IP, zweite)).toMatchObject({ mitPin: true });
    const neu = await neueLinkPin(ed, linkId);
    expect(neu.pin).toMatch(/^\d{6}$/);
    expect(await fehlerVon(oeffneLink(token, IP, zweite))).toBeInstanceOf(PinNoetigFehler);
    if (neu.pin !== pin) expect(await fehlerVon(pruefeLinkPin(token, IP, pin))).toBeInstanceOf(EingabeFehler);
    expect(await pruefeLinkPin(token, IP, neu.pin)).not.toBeNull();
    expect(JSON.stringify(await db.auditLog.findMany())).not.toMatch(new RegExp(`${pin}|${neu.pin}`));
    // Links ohne PIN bekommen nachträglich keine
    const ohne = tokenAus((await erzeugeInteressentLink(ed, (await zeile()).interessentId!, "ANMIETUNG", LINK_EINGABE)).pfad);
    const ohneId = (await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(ohne) } })).id;
    await expect(neueLinkPin(ed, ohneId)).rejects.toBeInstanceOf(RegelFehler);
    await expect(neueLinkPin(ed, "gibtesnicht")).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect(await pruefeLinkPin(ohne, IP, "123456")).toBeNull();
    await widerrufeLink(ed, linkId);
    await expect(entsperreLink(ed, linkId)).rejects.toBeInstanceOf(RegelFehler);
  });

  it("eine Freigabe gilt nur für ihren Link und nur 30 Minuten; nach Widerruf und Ablauf ist sie wertlos", async () => {
    const { token, pin, ed, id, linkId, zeile } = await mitPin();
    const f = (await pruefeLinkPin(token, IP, pin))!;
    expect(f.dauerSekunden).toBe(PIN_FREIGABE_MINUTEN * 60);
    expect(f.wert).not.toMatch(new RegExp(`${pin}|${linkId}|${token}`));
    const zweiter = await erzeugeInteressentLink(ed, id, "ANMIETUNG", { ...LINK_EINGABE, mitPin: "ja" });
    expect(await fehlerVon(oeffneLink(tokenAus(zweiter.pfad), IP, f.wert))).toBeInstanceOf(PinNoetigFehler);
    const { pinFassung } = await zeile();
    const jetzt = Date.now();
    const alt = erstelleFreigabe(linkId, pinFassung, jetzt - PIN_FREIGABE_MINUTEN * 60_000);
    expect(freigabeGilt(alt.wert, linkId, pinFassung, jetzt - 1)).toBe(true);
    expect(await fehlerVon(oeffneLink(token, IP, alt.wert))).toBeInstanceOf(PinNoetigFehler);
    // Ablauf im Cookie verlängern hilft nicht: Er ist mit unterschrieben
    expect(freigabeGilt(`${jetzt + 9e8}.${alt.wert.split(".")[1]}`, linkId, pinFassung)).toBe(false);
    expect(await verlaengereFreigabe(token, IP, f.wert)).toMatchObject({ dauerSekunden: 1800 });
    await db.interessentLink.update({ where: { id: linkId }, data: { laeuftAbAm: new Date(jetzt - 1000) } });
    expect(await oeffneLink(token, IP, f.wert)).toBeNull();
    await db.interessentLink.update({ where: { id: linkId }, data: { laeuftAbAm: new Date(jetzt + TAG_MS) } });
    expect(await oeffneLink(token, IP, f.wert)).not.toBeNull();
    await widerrufeLink(ed, linkId);
    expect(await oeffneLink(token, IP, f.wert)).toBeNull();
    expect(await fehlerVon(speichereAngaben(token, IP, C, f.wert))).toBeInstanceOf(LinkUngueltigFehler);
    expect(await fehlerVon(pruefeLinkPin(token, IP, pin))).toBeInstanceOf(LinkUngueltigFehler);
  });

  it("Übersicht: gültige Links aller Einheiten mit Stand, Filter und Beendeten; nie Token, PIN oder Eingaben", async () => {
    const { ed, token, pin, linkId, objekt, w1, w2 } = await mitPin();
    const andere = await neuerInteressent(ed, w2.id, "ANFRAGE", { vorname: "Olga", name: "Offen" });
    const a = await linkFuer(ed, andere, "BESICHTIGUNG");
    const offen = tokenAus((await erzeugeOffenenLink(ed, w2.id, { tage: "1" })).pfad);
    await speichereAngaben(offen, IP, { vorname: "Neu", name: "Dazu", telefon: "1" });
    expect(await fehlerVon(oeffneLink(token, IP))).toBeInstanceOf(PinNoetigFehler);
    // „Zuletzt geöffnet“ erst nach der PIN und höchstens einmal je Minute
    expect((await holeEinladungslink(ed, linkId)).zuletztGeoeffnetAm).toBeNull();
    const gut = (await pruefeLinkPin(token, IP, pin))!.wert;
    await oeffneLink(token, IP, gut);
    const erste = (await holeEinladungslink(ed, linkId)).zuletztGeoeffnetAm!;
    await oeffneLink(token, IP, gut);
    expect((await holeEinladungslink(ed, linkId)).zuletztGeoeffnetAm).toEqual(erste);
    await db.interessentLink.update({ where: { id: linkId }, data: { zuletztGeoeffnetAm: new Date(Date.now() - 61_000) } });
    await oeffneLink(token, IP, gut);
    expect((await holeEinladungslink(ed, linkId)).zuletztGeoeffnetAm!.getTime()).toBeGreaterThanOrEqual(erste.getTime());
    await speichereAngaben(token, IP, C, gut);
    await ladeNachweisHoch(token, IP, "EINKOMMEN", [pdf()], gut);
    await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));

    const l = await listeEinladungslinks(ed);
    expect(l.eintraege.map((x) => [x.interessentId === null, x.phase, x.status])).toEqual([[true, "BESICHTIGUNG", "gueltig"], expect.anything(), expect.anything()]);
    expect(l.eintraege[0]).toMatchObject({ speicherungen: 1, mitPin: false, erstelltVon: expect.any(String), darfAendern: true });
    expect(l.eintraege.find((x) => x.id === linkId)).toMatchObject({ mitPin: true, pinFehlversuche: 1, speicherungen: 1, nachweise: 1, personen: [{ vorname: "Mara" }], wohnung: { bezeichnung: "WE 1" } });
    expect(JSON.stringify(l)).not.toMatch(new RegExp(["argon2", "pinHash", "tokenHash", hashLinkToken(token), "DE89", pin].join("|")));
    // Lesende sehen die Liste, aber keine Aktionen; Mieter nie
    expect((await listeEinladungslinks(n.viewer.sitzung)).eintraege.every((x) => !x.darfAendern)).toBe(true);
    await expect(listeEinladungslinks({ ...ed, nutzer: { ...ed.nutzer, rolle: "MIETER" } })).rejects.toThrow();

    const zahl = async (roh: Record<string, unknown>) => (await listeEinladungslinks(ed, leseLinkFilter(roh))).gesamt;
    expect([await zahl({ ort: `wohnung:${w1.id}` }), await zahl({ ort: `wohnobjekt:${objekt.id}` }), await zahl({ phase: "BESICHTIGUNG" }), await zahl({ zustand: "bald" }), await zahl({ zustand: "gesperrt" })]).toEqual([1, 3, 2, 1, 0]);
    expect(() => leseLinkFilter({ phase: "X" })).toThrow(EingabeFehler);
    expect(() => leseLinkFilter({ zustand: "X" })).toThrow(EingabeFehler);
    for (let i = 0; i < 4; i++) await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));
    expect(await zahl({ zustand: "gesperrt" })).toBe(1);

    // Beendete: nur auf Wunsch und nur 30 Tage
    await db.interessentLink.update({ where: { tokenHash: hashLinkToken(offen) }, data: { laeuftAbAm: new Date(Date.now() - 5 * TAG_MS) } });
    await widerrufeLink(ed, linkId);
    expect(await zahl({})).toBe(1);
    const alle = await listeEinladungslinks(ed, leseLinkFilter({ beendete: "1" }));
    expect(alle.eintraege.map((x) => x.status).sort()).toEqual(["abgelaufen", "gueltig", "widerrufen"]);
    await db.interessentLink.update({ where: { id: linkId }, data: { widerrufenAm: new Date(Date.now() - 31 * TAG_MS) } });
    expect(await zahl({ beendete: "1" })).toBe(2);
    await setzeInteressentStand(ed, andere, await version(andere), { stand: "ABGESAGT" });
    expect(await oeffneLink(a, IP)).toBeNull();
    expect(await zahl({})).toBe(0);
  });

  it("Erinnerungen: gesperrter Link und Ablauf ohne Angaben, einmal je Link, ohne Namen", async () => {
    const { ed, token, pin, linkId, id } = await mitPin();
    const lauf = () => fuehreErinnerungslaufAus({ jetzt: new Date() });
    const meine = async () => (await db.erinnerung.findMany({ where: { nutzerId: ed.nutzer.id, erledigtAm: null, anlass: { startsWith: "interessent-link" } } })).map((e) => e.anlass);
    await lauf();
    expect(await meine()).toEqual([]);
    await db.interessentLink.update({ where: { id: linkId }, data: { laeuftAbAm: new Date(heute().getTime() + 1.9 * TAG_MS) } });
    await lauf();
    await lauf();
    expect(await meine()).toEqual(["interessent-link-ablauf"]);
    expect(await db.erinnerung.count({ where: { nutzerId: ed.nutzer.id, anlass: "interessent-link-ablauf" } })).toBe(1);
    for (let i = 0; i < MAX_PIN_VERSUCHE; i++) await fehlerVon(pruefeLinkPin(token, IP, falsch(pin)));
    await lauf();
    expect(await meine()).toEqual(["interessent-link-gesperrt"]);
    const texte = JSON.stringify(await listeMeineErinnerungen(ed));
    expect(texte).toContain("Einladungslink gesperrt");
    expect(texte).not.toMatch(/Mara|Muster/);
    await entsperreLink(ed, linkId);
    await speichereAngaben(token, IP, C, (await pruefeLinkPin(token, IP, pin))!.wert);
    await lauf();
    expect(await meine()).toEqual([]);
    expect(await db.erinnerung.count({ where: { bezugId: id, anlass: "interessent-angaben", nutzerId: ed.nutzer.id } })).toBe(1);
  });
});
