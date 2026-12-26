// SMTP gegen den nachgestellten Server auf 127.0.0.1 mit echtem TLS; kein Zugriff nach außen.

import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sendeSmtp, SMTP_ZEIT, istSmtpHost, smtpZielErlaubt, type SmtpZugang } from "./smtp";
import { erzeugeZertifikat, starteTestSmtp } from "./test-smtp";

const zertifikat = erzeugeZertifikat();
const MIME = Buffer.from("Subject: Test\r\n\r\nHallo\r\n.\r\n.. zwei Punkte\r\nEnde");
const umschlag = { von: "absender@example.com", an: ["erika@example.com"] };

let server: Awaited<ReturnType<typeof starteTestSmtp>>;
const starte = async (sicherheit: "TLS" | "STARTTLS") => {
  server = await starteTestSmtp({ zertifikat, sicherheit, benutzer: "app", passwort: "geheim-äö" });
  return { host: "localhost", port: server.port, sicherheit, benutzer: "app", passwort: "geheim-äö", eigenesNetz: true } satisfies SmtpZugang;
};

beforeAll(() => {
  setDefaultCACertificates([...getCACertificates("default"), zertifikat.cert]);
});
afterEach(async () => {
  vi.restoreAllMocks();
  Object.assign(SMTP_ZEIT, { verbindung: 15_000, antwort: 60_000 });
  await server?.schliessen();
});

describe("SMTP-Versand", () => {
  it.each(["TLS", "STARTTLS"] as const)("%s: meldet sich nur verschlüsselt an und übergibt die Nachricht unverändert", async (sicherheit) => {
    const z = await starte(sicherheit);
    expect(await sendeSmtp(z, umschlag, MIME)).toEqual({ art: "gesendet", gmailId: null, abgelehnt: [] });
    expect(server.zustand.anmeldungen).toEqual([{ benutzer: "app", passwort: "geheim-äö", verschluesselt: true }]);
    expect(server.zustand.mails).toMatchObject([{ von: "absender@example.com", an: ["erika@example.com"], verschluesselt: true }]);
    expect(server.zustand.mails[0].roh.toString()).toBe(MIME.toString());
  });

  it("ohne STARTTLS beim Server geht nichts hinaus, auch keine Zugangsdaten", async () => {
    const z = await starte("STARTTLS");
    server.zustand.modus = "ohne-starttls";
    expect(await sendeSmtp(z, umschlag, MIME)).toMatchObject({ art: "fehlgeschlagen" });
    expect([server.zustand.anmeldungen, server.zustand.mails]).toEqual([[], []]);
  });

  it("fremdes oder nicht passendes Zertifikat: nichts wird gesendet", async () => {
    server = await starteTestSmtp({ zertifikat: erzeugeZertifikat(), sicherheit: "TLS" });
    const r = await sendeSmtp({ host: "localhost", port: server.port, sicherheit: "TLS", benutzer: null, passwort: null, eigenesNetz: true }, umschlag, MIME);
    expect(r).toEqual({ art: "fehlgeschlagen", meldung: expect.stringContaining("Zertifikat") });
    expect(server.zustand.mails).toEqual([]);
  });

  it("falsches Passwort: fester Text ohne die Antwort des Servers, nichts davon im Log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const z = await starte("TLS");
    const r = await sendeSmtp({ ...z, passwort: "falsches-geheimnis" }, umschlag, MIME);
    expect(r).toEqual({ art: "fehlgeschlagen", meldung: "Der Server hat Benutzername oder Passwort nicht angenommen (Code 535)." });
    expect(JSON.stringify(log.mock.calls)).not.toContain("geheimnis");
  });

  it("sicher nicht gesendet: Abbruch vor dem Text, Nachricht abgelehnt, alle Empfänger abgelehnt, nicht erreichbar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const z = await starte("TLS");
    server.zustand.modus = "abbruch-vor-data";
    expect(await sendeSmtp(z, umschlag, MIME)).toMatchObject({ art: "fehlgeschlagen" });
    server.zustand.modus = "nachricht-ablehnen";
    expect(await sendeSmtp(z, umschlag, MIME)).toEqual({ art: "fehlgeschlagen", meldung: "Der Server hat die Nachricht abgelehnt (Code 554)." });
    server.zustand.modus = "empfaenger-ablehnen";
    expect(await sendeSmtp(z, { ...umschlag, an: ["unbekannt@example.com"] }, MIME)).toMatchObject({ art: "fehlgeschlagen" });
    expect(server.zustand.mails).toEqual([]);
    await server.schliessen();
    expect(await sendeSmtp(z, umschlag, MIME)).toMatchObject({ art: "fehlgeschlagen" });
  });

  it("unklar: vollständig übergeben, aber Schweigen oder Abbruch statt Bestätigung – ein Versuch, kein zweiter", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    SMTP_ZEIT.antwort = 400;
    const z = await starte("TLS");
    server.zustand.modus = "schweigen-nach-data";
    expect(await sendeSmtp(z, umschlag, MIME)).toEqual({ art: "unklar" });
    server.zustand.modus = "abbruch-nach-data";
    expect(await sendeSmtp(z, umschlag, Buffer.concat([MIME, Buffer.alloc(300_000, "x")]))).toEqual({ art: "unklar" });
    expect([server.zustand.mails.length, server.zustand.verbindungen]).toEqual([2, 2]);
  });

  it("nennt einzelne abgelehnte Empfänger", async () => {
    const z = await starte("TLS");
    server.zustand.modus = "empfaenger-ablehnen";
    expect(await sendeSmtp(z, { ...umschlag, an: ["erika@example.com", "unbekannt@example.com"] }, MIME)).toEqual({ art: "gesendet", gmailId: null, abgelehnt: ["unbekannt@example.com"] });
  });
});

describe("Ziel", () => {
  it("eigenes Netz ja, Metadaten-Dienst, Multicast und unbestimmte Adressen nein", () => {
    for (const ip of ["127.0.0.1", "192.168.1.5", "10.0.0.2", "8.8.8.8", "::1", "fd00::1", "2a00:1450::1", "::ffff:192.168.1.5"]) expect(smtpZielErlaubt(ip), ip).toBe(true);
    for (const ip of ["0.0.0.0", "169.254.169.254", "224.0.0.1", "255.255.255.255", "::", "fe80::1", "ff02::1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe", "::7f00:1", "quatsch"]) expect(smtpZielErlaubt(ip), ip).toBe(false);
  });
  it("gesperrte Adresse: keine Verbindung", async () => {
    expect(await sendeSmtp({ host: "169.254.169.254", port: 25, sicherheit: "TLS", benutzer: null, passwort: null, eigenesNetz: true }, umschlag, MIME)).toEqual({ art: "fehlgeschlagen", meldung: "Unter dieser Serveradresse sendet die App nicht." });
  });
  it("eigenes Netz nur, wenn ein Administrator den Server eingetragen hat", async () => {
    for (const host of ["localhost", "127.0.0.1", "192.168.1.5", "::1"]) {
      expect(await sendeSmtp({ host, port: 25, sicherheit: "TLS", benutzer: null, passwort: null, eigenesNetz: false }, umschlag, MIME), host).toEqual({ art: "fehlgeschlagen", meldung: "Der Server liegt im eigenen Netz. Solche Server trägt nur ein Administrator ein." });
    }
  });
  it("Hostname ohne Schema, Port, Zugangsdaten und Steuerzeichen", () => {
    expect(["mail.example.com", "localhost", "nas", "192.168.1.5", "fd00::1"].every(istSmtpHost)).toBe(true);
    expect(["", "https://mail.example.com", "mail.example.com:465", "a@b.example", "mail example", "mail\r\nx", "-x", "a..b"].some(istSmtpHost)).toBe(false);
  });
});
