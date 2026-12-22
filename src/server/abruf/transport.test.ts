// Echter Transport gegen einen lokalen HTTP-Server (statt HTTPS, sonst gleich): verbindet an die übergebene Adresse,
// ohne den Hostnamen selbst aufzulösen (ein nicht auflösbarer Name erreicht trotzdem den Server), schickt Host-Kopf
// und User-Agent, hält Größen- und Zeitlimit ein. Zertifikatsprüfung und SNI über `node:https` sind nur über den
// Hostnamen in den Anfrageoptionen abgedeckt (siehe Bericht: nicht gegen einen echten TLS-Server geprüft).

import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { erzeugeTransport, TransportFehler } from "./transport";

let server: Server;
let port = 0;
const gesehen: IncomingHttpHeaders[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    gesehen.push(req.headers);
    if (req.url === "/gross") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("x".repeat(5_000));
    } else if (req.url === "/gross-ohne-laenge") {
      res.writeHead(200, { "content-type": "text/html", "transfer-encoding": "chunked" });
      for (let i = 0; i < 10; i++) res.write("y".repeat(1_000));
      res.end();
    } else if (req.url === "/push" && req.method === "POST") {
      // Paket „erinnerungen“: Rumpf lesen und mit Länge zurückmelden
      const teile: Buffer[] = [];
      req.on("data", (c: Buffer) => teile.push(c));
      req.on("end", () => {
        res.writeHead(201, { "content-type": "text/plain" });
        res.end(`erhalten ${Buffer.concat(teile).length} ${req.headers["content-encoding"]}`);
      });
    } else if (req.url === "/haengt") {
      // antwortet nie
    } else {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<p>Hallo</p>");
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
});

const transport = erzeugeTransport(request);
const optionen = { zeitlimitMs: 2_000, maxBytes: 2_000, kopf: { "user-agent": "Test-Agent/1.0", accept: "text/html" } };

describe("Transport (lokaler Server)", () => {
  it("verbindet an die geprüfte Adresse, ohne den Namen aufzulösen; Host-Kopf = Name", async () => {
    const a = await transport({ ip: "127.0.0.1", familie: 4, host: "anzeige.example.invalid", port, pfad: "/expose?x=1" }, optionen);
    expect(a.status).toBe(200);
    expect(a.inhalt.toString()).toBe("<p>Hallo</p>");
    const kopf = gesehen.at(-1)!;
    expect(kopf.host).toBe("anzeige.example.invalid");
    expect(kopf["user-agent"]).toBe("Test-Agent/1.0");
    expect(kopf["accept-encoding"]).toBe("identity");
  });

  it("bricht bei zu großer Antwort ab (mit und ohne Content-Length)", async () => {
    for (const pfad of ["/gross", "/gross-ohne-laenge"]) {
      const e = await transport({ ip: "127.0.0.1", familie: 4, host: "a.invalid", port, pfad }, optionen).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(TransportFehler);
      expect((e as TransportFehler).grund).toBe("gross");
    }
  });

  it("POST mit Rumpf (Paket „erinnerungen“, Web Push)", async () => {
    const a = await transport(
      { ip: "127.0.0.1", familie: 4, host: "fcm.example.invalid", port, pfad: "/push" },
      { ...optionen, methode: "POST", rumpf: Buffer.alloc(123, 1), kopf: { "content-encoding": "aes128gcm", "content-length": "123" } },
    );
    expect(a.status).toBe(201);
    expect(a.inhalt.toString()).toBe("erhalten 123 aes128gcm");
  });

  it("hält das Zeitlimit ein", async () => {
    const start = Date.now();
    const e = await transport({ ip: "127.0.0.1", familie: 4, host: "a.invalid", port, pfad: "/haengt" }, { ...optionen, zeitlimitMs: 300 }).catch((x: unknown) => x);
    expect((e as TransportFehler).grund).toBe("zeit");
    expect(Date.now() - start).toBeLessThan(2_000);
  });

  it("nicht erreichbare Adresse → Netzfehler", async () => {
    const e = await transport({ ip: "127.0.0.1", familie: 4, host: "a.invalid", port: 1, pfad: "/" }, optionen).catch((x: unknown) => x);
    expect((e as TransportFehler).grund).toBe("netz");
  });
});
