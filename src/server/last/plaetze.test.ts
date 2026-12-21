import { describe, expect, it } from "vitest";
import { ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { Plaetze, strom } from "./plaetze";

describe("Plätze für teure Arbeiten (Paket „sicher“)", () => {
  it("höchstens `anzahl` gleichzeitig; danach 429 mit Wartezeit; Freigabe gibt den Platz zurück (nur einmal)", async () => {
    const p = new Plaetze(2, "voll", 30);
    const a = p.belege();
    const b = p.belege();
    expect(() => p.belege()).toThrow(ZuVieleAnfragenFehler);
    try {
      p.belege();
    } catch (e) {
      expect((e as ZuVieleAnfragenFehler).wartenSekunden).toBe(30);
      expect((e as Error).message).toBe("voll");
    }
    a();
    a();
    expect(p.frei).toBe(1);
    b();
    expect(p.frei).toBe(2);
    await expect(p.mit(async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(p.frei).toBe(2);
  });

  it("Strom: Platz frei nach dem Lesen bis zum Ende bzw. nach Abbruch", async () => {
    const p = new Plaetze(1, "voll");
    const quelle = () => new ReadableStream<Uint8Array>({ start: (c) => (c.enqueue(new Uint8Array([1])), c.close()) });
    const s = strom(quelle(), p.belege());
    expect(p.frei).toBe(0);
    await new Response(s).arrayBuffer();
    expect(p.frei).toBe(1);
    const s2 = strom(quelle(), p.belege());
    await s2.cancel();
    expect(p.frei).toBe(1);
  });
});
