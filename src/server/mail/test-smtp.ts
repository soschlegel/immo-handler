// Nachgestellter SMTP-Server für Tests und Browser-Durchlauf (Paket „mailversand“): nimmt auf 127.0.0.1 Nachrichten an und merkt sie sich,
// verschickt nie etwas. Spricht wie ein echter Server TLS bzw. STARTTLS, verlangt AUTH und verdoppelte Punkte (RFC 5321, 4.5.2).
// Das Zertifikat entsteht beim Aufruf (kein Schlüssel im Repository); der Aufrufer macht es dem Client bekannt. Nur in Tests verwenden.

import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { createServer, type Server, type Socket } from "node:net";
import { createSecureContext, TLSSocket } from "node:tls";

export interface TestZertifikat {
  cert: string;
  key: string;
}

/** Selbst signiertes Zertifikat (ECDSA P-256, einen Tag gültig) für localhost und 127.0.0.1, in DER von Hand gesetzt. */
export function erzeugeZertifikat(namen: string[] = ["localhost"]): TestZertifikat {
  const der = (tag: number, ...teile: Buffer[]) => {
    const inhalt = Buffer.concat(teile);
    const n = inhalt.length;
    return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), inhalt]);
  };
  const folge = (...t: Buffer[]) => der(0x30, ...t);
  const oid = (hex: string) => der(0x06, Buffer.from(hex, "hex"));
  const zeit = (d: Date) => der(0x17, Buffer.from(`${d.toISOString().slice(2, 19).replace(/[-:T]/g, "")}Z`));
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const ecdsa = folge(oid("2a8648ce3d040302"));
  const name = folge(der(0x31, folge(oid("550403"), der(0x0c, Buffer.from("Testserver")))));
  const jetzt = Date.now();
  const san = folge(...namen.map((n) => der(0x82, Buffer.from(n))), der(0x87, Buffer.from([127, 0, 0, 1])));
  const erweiterungen = der(0xa3, folge(folge(oid("551d11"), der(0x04, san)), folge(oid("551d13"), der(0x01, Buffer.from([255])), der(0x04, folge(der(0x01, Buffer.from([255])))))));
  const inhalt = folge(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, Buffer.concat([Buffer.from([1]), randomBytes(8)])),
    ecdsa,
    name,
    folge(zeit(new Date(jetzt - 3_600_000)), zeit(new Date(jetzt + 86_400_000))),
    name,
    publicKey.export({ type: "spki", format: "der" }),
    erweiterungen,
  );
  const cert = folge(inhalt, ecdsa, der(0x03, Buffer.from([0]), sign("sha256", inhalt, privateKey)));
  return {
    cert: `-----BEGIN CERTIFICATE-----\n${cert.toString("base64").replace(/(.{64})/g, "$1\n")}\n-----END CERTIFICATE-----\n`,
    key: privateKey.export({ type: "pkcs8", format: "pem" }) as string,
  };
}

export interface EmpfangeneMail {
  von: string;
  an: string[];
  roh: Buffer;
  verschluesselt: boolean;
}

/**
 * Störungen: vor der Antwort auf DATA abbrechen; nach der vollständigen Nachricht schweigen bzw. die Verbindung kappen (angenommen, aber ohne
 * Bestätigung); Nachricht ablehnen; einen Empfänger ablehnen; kein STARTTLS anbieten.
 */
export type SmtpModus = "ok" | "abbruch-vor-data" | "schweigen-nach-data" | "abbruch-nach-data" | "nachricht-ablehnen" | "empfaenger-ablehnen" | "ohne-starttls";

export async function starteTestSmtp(o: { zertifikat: TestZertifikat; sicherheit: "TLS" | "STARTTLS"; benutzer?: string; passwort?: string; port?: number }) {
  const zustand = { modus: "ok" as SmtpModus, mails: [] as EmpfangeneMail[], verbindungen: 0, anmeldungen: [] as { benutzer: string; passwort: string; verschluesselt: boolean }[] };
  const offen = new Set<Socket>();
  const kontext = createSecureContext({ cert: o.zertifikat.cert, key: o.zertifikat.key });

  const bediene = (s: Socket, verschluesselt: boolean) => {
    let puffer = Buffer.alloc(0);
    let von = "";
    let an: string[] = [];
    let imText = false;
    const sage = (t: string) => s.write(`${t}\r\n`);
    const befehl = (z: string): boolean => {
      const wort = z.slice(0, 4).toUpperCase();
      if (wort === "EHLO") {
        const kann = [...(!verschluesselt && zustand.modus !== "ohne-starttls" ? ["STARTTLS"] : []), ...(verschluesselt && o.benutzer ? ["AUTH PLAIN"] : []), "8BITMIME"];
        sage(["test.example", ...kann].map((k, i, a) => `250${i === a.length - 1 ? " " : "-"}${k}`).join("\r\n"));
      } else if (wort === "STAR" && zustand.modus === "ohne-starttls") {
        sage("502 Kenne ich nicht");
      } else if (wort === "STAR") {
        sage("220 Bereit");
        s.removeAllListeners("data");
        const tls = new TLSSocket(s, { isServer: true, secureContext: kontext });
        tls.on("error", () => tls.destroy());
        bediene(tls, true);
        return false;
      } else if (wort === "AUTH") {
        const [, benutzer, passwort] = Buffer.from(z.split(" ")[2] ?? "", "base64").toString().split("\0");
        zustand.anmeldungen.push({ benutzer, passwort, verschluesselt });
        sage(benutzer === o.benutzer && passwort === o.passwort ? "235 Angemeldet" : `535 Falsch: ${benutzer} ${passwort}`);
      } else if (wort === "MAIL") {
        von = /<([^>]*)>/.exec(z)?.[1] ?? "";
        an = [];
        sage("250 OK");
      } else if (wort === "RCPT") {
        const wer = /<([^>]*)>/.exec(z)?.[1] ?? "";
        if (zustand.modus === "empfaenger-ablehnen" && wer.startsWith("unbekannt")) sage(`550 Kein Postfach ${wer}`);
        else {
          an.push(wer);
          sage("250 OK");
        }
      } else if (wort === "DATA") {
        if (zustand.modus === "abbruch-vor-data") {
          s.destroy();
          return false;
        }
        imText = true;
        sage("354 Los");
      } else if (wort === "QUIT") {
        sage("221 Tschuess");
        s.end();
      } else sage("250 OK");
      return true;
    };
    s.on("error", () => s.destroy());
    s.on("data", (d: Buffer) => {
      puffer = Buffer.concat([puffer, d]);
      for (;;) {
        const ende = puffer.indexOf(imText ? "\r\n.\r\n" : "\r\n");
        if (ende < 0) return;
        const teil = puffer.subarray(0, ende);
        puffer = puffer.subarray(ende + (imText ? 5 : 2));
        if (!imText) {
          if (!befehl(teil.toString("latin1"))) return;
          continue;
        }
        imText = false;
        if (zustand.modus === "nachricht-ablehnen") {
          sage("554 Abgelehnt");
          continue;
        }
        zustand.mails.push({ von, an, roh: Buffer.from(teil.toString("latin1").replace(/^\.\./gm, "."), "latin1"), verschluesselt });
        if (zustand.modus === "schweigen-nach-data") return;
        if (zustand.modus === "abbruch-nach-data") {
          s.destroy();
          return;
        }
        sage("250 Angenommen");
      }
    });
  };

  const server: Server = createServer((roh) => {
    zustand.verbindungen++;
    offen.add(roh);
    roh.on("close", () => offen.delete(roh));
    roh.on("error", () => roh.destroy());
    const s = o.sicherheit === "TLS" ? new TLSSocket(roh, { isServer: true, secureContext: kontext }) : roh;
    s.on("error", () => s.destroy());
    bediene(s, o.sicherheit === "TLS");
    s.write("220 test.example\r\n");
  });
  await new Promise<void>((fertig) => server.listen(o.port ?? 0, "127.0.0.1", fertig));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    zustand,
    schliessen: () =>
      new Promise<void>((fertig) => {
        for (const s of offen) s.destroy();
        server.close(() => fertig());
      }),
  };
}
