// Versand an Push-Dienste: nur zugelassene Hosts, nur öffentliche Adressen, Verbindung an die geprüfte Adresse,
// Ergebnis je Status. Gegen einen nachgestellten Transport (nichts geht ins Netz).

import { describe, expect, it } from "vitest";
import { pushDienstName, pushHost } from "@/server/push/dienste";
import { sendeAnPushDienst } from "./push";
import type { Transport } from "./transport";

describe("Push-Dienste: zugelassene Adressen", () => {
  it("die Dienste der Browser-Hersteller", () => {
    expect(pushHost("https://fcm.googleapis.com/fcm/send/abc:def")).toBe("fcm.googleapis.com");
    expect(pushHost("https://updates.push.services.mozilla.com/wpush/v2/gAAA")).toBe("updates.push.services.mozilla.com");
    expect(pushHost("https://web.push.apple.com/QGx")).toBe("web.push.apple.com");
    expect(pushHost("https://wns2-db5p.notify.windows.com/w/?token=x")).toBe("wns2-db5p.notify.windows.com");
    expect(pushDienstName("web.push.apple.com")).toBe("Apple");
  });

  it("alles andere nicht: fremde Hosts, ähnliche Namen, http, Port, Zugangsdaten, interne Adressen", () => {
    for (const a of [
      "https://example.org/push",
      "https://push.apple.com/x", // ohne Unterdomain
      "https://evilpush.apple.com.example.org/x",
      "https://fcm.googleapis.com.evil.org/x",
      "https://xfcm.googleapis.com/x",
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://user:pw@fcm.googleapis.com/x",
      "https://127.0.0.1/x",
      "https://localhost/x",
      "kein-link",
    ]) {
      expect(pushHost(a), a).toBeNull();
    }
  });
});

describe("Push-Dienste: Versand", () => {
  const anfrage = { kopf: { ttl: "60" }, rumpf: Buffer.from("x") };

  function nachgestellt(status: number | Error) {
    const aufrufe: Parameters<Transport>[] = [];
    const transport: Transport = async (ziel, o) => {
      aufrufe.push([ziel, o]);
      if (status instanceof Error) throw status;
      return { status, kopf: {}, inhalt: Buffer.alloc(0) };
    };
    return { transport, aufrufe };
  }
  const oeffentlich = async () => [{ address: "142.250.185.10", family: 4 }];

  it("verbindet per POST an die geprüfte Adresse mit Host-Kopf; 201 → ok", async () => {
    const t = nachgestellt(201);
    expect(await sendeAnPushDienst("https://fcm.googleapis.com/fcm/send/abc?x=1", anfrage, { transport: t.transport, aufloeser: oeffentlich })).toEqual({ ergebnis: "ok", status: 201 });
    const [ziel, o] = t.aufrufe[0];
    expect(ziel).toEqual({ ip: "142.250.185.10", familie: 4, host: "fcm.googleapis.com", port: 443, pfad: "/fcm/send/abc?x=1" });
    expect(o).toMatchObject({ methode: "POST", rumpf: anfrage.rumpf, zeitlimitMs: 10_000 });
  });

  it("404/410 → Abonnement weg, 429/5xx/Netz → später, sonst Fehler; 3xx wird nicht verfolgt", async () => {
    const e = async (s: number | Error) => (await sendeAnPushDienst("https://fcm.googleapis.com/x", anfrage, { transport: nachgestellt(s).transport, aufloeser: oeffentlich })).ergebnis;
    expect(await e(410)).toBe("weg");
    expect(await e(404)).toBe("weg");
    expect(await e(429)).toBe("spaeter");
    expect(await e(503)).toBe("spaeter");
    expect(await e(new Error("netz"))).toBe("spaeter");
    expect(await e(400)).toBe("fehler");
    expect(await e(301)).toBe("fehler");
  });

  it("löst der Name auf eine interne Adresse auf, wird nicht verbunden", async () => {
    const t = nachgestellt(201);
    const r = await sendeAnPushDienst("https://fcm.googleapis.com/x", anfrage, {
      transport: t.transport,
      aufloeser: async () => [{ address: "142.250.185.10", family: 4 }, { address: "10.0.0.5", family: 4 }],
    });
    expect(r.ergebnis).toBe("fehler");
    expect(t.aufrufe).toHaveLength(0);
  });

  it("nicht zugelassener Endpunkt: kein Aufruf", async () => {
    const t = nachgestellt(201);
    expect((await sendeAnPushDienst("https://example.org/push", anfrage, { transport: t.transport, aufloeser: oeffentlich })).ergebnis).toBe("fehler");
    expect(t.aufrufe).toHaveLength(0);
  });
});
