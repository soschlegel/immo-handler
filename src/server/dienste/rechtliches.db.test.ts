// Datenbank-Test: schmale Lesefunktion der öffentlichen Rechtsseiten – liefert nur die veröffentlichten Felder.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { oeffentlicheAngaben } from "./rechtliches";
import { admin, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { legeWohnobjektAn } from "./wohnobjekte";

const VERMIETER = {
  name: "Beispiel Vermietung GmbH",
  anschrift: "Testweg 1\n12345 Teststadt",
  vertretenDurch: "Erika Test",
  email: "kontakt@example.org",
  telefon: "0123 456789",
  iban: "DE89 3704 0044 0532 0130 00",
  kontoinhaber: "Beispiel Vermietung GmbH",
  bank: "Testbank",
};

describe.skipIf(!hatTestDatenbank)("Öffentliche Angaben für die Rechtsseiten (Datenbank)", () => {
  mitLeererDatenbank();
  const umgebung = process.env.ANTHROPIC_API_KEY;
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });
  afterEach(() => {
    if (umgebung === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = umgebung;
  });

  it("ohne Angaben: kein Betreiber, kein Gmail, keine KI", async () => {
    expect(await oeffentlicheAngaben()).toEqual({ betreiber: null, gmail: null, versand: null, ki: null });
  });

  it("liefert nur Name, Anschrift, vertreten durch, E-Mail und Telefon der Angaben für alle Wohnobjekte – nie Bankdaten", async () => {
    const w = await legeWohnobjektAn(admin, { name: "Haus A", strasse: "Weg 1", plz: "12345", ort: "Ort" });
    // Alte abweichende Angaben je Wohnobjekt (vor Paket „eigentuemer“, Zeile bleibt in der Tabelle) zählen nicht als Betreiber.
    await db.vermieterangaben.create({ data: { name: "Andere GbR", anschrift: "X", iban: "DE89370400440532013000", wohnobjektId: w.id } });
    expect((await oeffentlicheAngaben()).betreiber).toBeNull();

    await legeVermieterangabenAn(admin, VERMIETER);
    const { betreiber } = await oeffentlicheAngaben();
    expect(betreiber).toEqual({
      name: "Beispiel Vermietung GmbH",
      anschrift: "Testweg 1\n12345 Teststadt",
      vertretenDurch: "Erika Test",
      email: "kontakt@example.org",
      telefon: "0123 456789",
    });
    expect(Object.keys(betreiber!).sort()).toEqual(["anschrift", "email", "name", "telefon", "vertretenDurch"]);
    expect(JSON.stringify(await oeffentlicheAngaben())).not.toMatch(/DE89|Testbank|Andere GbR|kontoinhaber|"id"/);
  });

  it("schreibt nichts (auch nicht ins AuditLog)", async () => {
    await legeVermieterangabenAn(admin, VERMIETER);
    const vorher = await db.auditLog.count();
    await oeffentlicheAngaben();
    expect(await db.auditLog.count()).toBe(vorher);
  });

  it("Gmail: verbunden, getrennt mit gespeicherten E-Mails, sonst null – ohne Adresse", async () => {
    await db.user.upsert({ where: { id: admin.nutzer.id }, create: { id: admin.nutzer.id, email: admin.nutzer.email, rolle: "ADMIN" }, update: {} });
    await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "a@example.org", an: "b@example.org", betreff: "Test", datum: new Date(), text: "x" } });
    expect((await oeffentlicheAngaben()).gmail).toBe("getrennt");
    await db.gmailVerbindung.create({ data: { nutzerId: admin.nutzer.id, adresse: "ich@gmail.test", refreshTokenVerschluesselt: "x" } });
    const angaben = await oeffentlicheAngaben();
    expect(angaben.gmail).toBe("verbunden");
    expect(JSON.stringify(angaben)).not.toContain("ich@gmail.test");
    // Paket „mailversand“: nur die Art der Wege, nie Bezeichnung, Server oder Adresse; nach dem Ausschalten „früher“, solange E-Mails gespeichert sind
    const eigentuemer = await db.eigentuemer.create({ data: { name: "Geheim", anschrift: "geheim.test" } });
    const weg = await db.versandweg.create({ data: { eigentuemerId: eigentuemer.id, bezeichnung: "geheim.test", art: "SMTP", smtpHost: "smtp.geheim.test", smtpPort: 465, smtpSicherheit: "TLS", smtpAdresse: "absender@geheim.test" } });
    const mitVersand = await oeffentlicheAngaben();
    expect(mitVersand.versand).toEqual({ gmail: false, smtp: true });
    expect(JSON.stringify(mitVersand)).not.toContain("geheim.test");
    await db.versandweg.update({ where: { id: weg.id }, data: { aktiv: false } });
    expect((await oeffentlicheAngaben()).versand).toBeNull();
    await db.ausgehendeMail.create({ data: { art: "TEST", betreff: "x", text: "x" } });
    expect((await oeffentlicheAngaben()).versand).toBe("frueher");
  });

  it("KI: nur die Art des wirksamen Endpunkts, nie Name, Modell oder Adresse", async () => {
    const basis = { modell: "geheim-modell", kannDateien: true, aktiv: true };
    const lokal = await db.kiEndpunkt.create({ data: { ...basis, name: "Heim-Ollama", art: "OPENAI_KOMPATIBEL", basisUrl: "http://192.168.1.20:11434/v1" } });
    expect((await oeffentlicheAngaben()).ki).toBe("lokal");
    await db.kiEndpunkt.update({ where: { id: lokal.id }, data: { basisUrl: "https://ki.example.com/v1" } });
    const fremd = await oeffentlicheAngaben();
    expect(fremd.ki).toBe("fremd");
    expect(JSON.stringify(fremd)).not.toMatch(/Heim-Ollama|geheim-modell|example\.com/);
    // Eingerichtet, aber keiner aktiv: keine KI (kein Rückfall auf die Umgebung).
    await db.kiEndpunkt.update({ where: { id: lokal.id }, data: { aktiv: false } });
    process.env.ANTHROPIC_API_KEY = "sk-ant-test";
    expect((await oeffentlicheAngaben()).ki).toBeNull();
    // Ohne Endpunkte gilt der Key aus der Umgebung: Anthropic = fremd.
    await db.kiEndpunkt.deleteMany();
    expect((await oeffentlicheAngaben()).ki).toBe("fremd");
  });
});
