import { describe, expect, it } from "vitest";
import { verschluesseln } from "@/server/secret-box";
import { erzeugeSiegelSchluessel, istVersiegelt, oeffneSiegel, versiegle } from "./versiegelung";

describe("Versiegelung der Abonnements aus dem Eingang der Mieter", () => {
  const s = erzeugeSiegelSchluessel();

  it("nur der private Schlüssel öffnet, jedes Siegel ist anders", () => {
    const box = versiegle('{"endpoint":"https://example.org/ä"}', s.oeffentlich, "abo");
    expect(oeffneSiegel(box, s, "abo")).toBe('{"endpoint":"https://example.org/ä"}');
    expect(box).not.toContain("example");
    expect(versiegle("x", s.oeffentlich, "abo")).not.toBe(versiegle("x", s.oeffentlich, "abo"));
    const fremd = erzeugeSiegelSchluessel();
    expect(() => oeffneSiegel(box, fremd, "abo")).toThrow();
    // Was der Eingang kennt – sein eigenes Siegel und der öffentliche Schlüssel –, reicht nicht zum Öffnen.
    expect(() => oeffneSiegel(box, { oeffentlich: s.oeffentlich, privat: fremd.privat }, "abo")).toThrow();
  });

  it("lehnt anderen Zweck, veränderten Inhalt, kurzes Tag und fremde Formate ab", () => {
    const box = versiegle("geheim", s.oeffentlich, "abo");
    expect(() => oeffneSiegel(box, s, "anderer")).toThrow();
    const teile = box.split(".");
    const inhalt = Buffer.from(teile[3], "base64url");
    inhalt[0] ^= 1;
    expect(() => oeffneSiegel([...teile.slice(0, 3), inhalt.toString("base64url")].join("."), s, "abo")).toThrow();
    expect(() => oeffneSiegel([teile[0], teile[1], teile[2].slice(0, 6), teile[3]].join("."), s, "abo")).toThrow("Unbekanntes Format.");
    const alt = verschluesseln("x", "push-abo", "ein-geheimnis");
    expect([istVersiegelt(box), istVersiegelt(alt)]).toEqual([true, false]);
    expect(() => oeffneSiegel(alt, s, "abo")).toThrow("Unbekanntes Format.");
  });
});
