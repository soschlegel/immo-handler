import { describe, expect, it } from "vitest";
import { absenderAus } from "./absender";

const k = (werte: Record<string, string>) => new Headers(werte);

describe("Absender für Begrenzungen (Paket „sicher“)", () => {
  it("nimmt den letzten Eintrag von X-Forwarded-For (den setzt der eigene Proxy)", () => {
    expect(absenderAus(k({ "x-forwarded-for": "1.2.3.4, 10.0.0.7" }))).toBe("10.0.0.7");
    expect(absenderAus(k({ "x-forwarded-for": "beliebig-vom-client, 203.0.113.9 " }))).toBe("203.0.113.9");
    expect(absenderAus(k({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
  });
  it("vom Client vorangestellte Einträge ändern den Absender nicht", () => {
    const a = absenderAus(k({ "x-forwarded-for": "1.1.1.1, 198.51.100.4" }));
    const b = absenderAus(k({ "x-forwarded-for": "2.2.2.2, 198.51.100.4" }));
    expect(a).toBe(b);
  });
  it("sonst X-Real-IP, sonst „unbekannt“; höchstens 64 Zeichen", () => {
    expect(absenderAus(k({ "x-real-ip": "198.51.100.5" }))).toBe("198.51.100.5");
    expect(absenderAus(k({ "x-forwarded-for": " , ", "x-real-ip": "198.51.100.5" }))).toBe("198.51.100.5");
    expect(absenderAus(k({}))).toBe("unbekannt");
    expect(absenderAus(k({ "x-forwarded-for": "x".repeat(100) }))).toHaveLength(64);
  });
});
