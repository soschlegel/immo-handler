import { describe, expect, it } from "vitest";
import { auszugText, begrenzeTreffer, bereiteSuchanfrageAuf, gruppiere, likeMuster, MARKE_ENDE, MARKE_START, zerlegeAuszug } from "./suche";

const S = MARKE_START;
const E = MARKE_ENDE;

describe("bereiteSuchanfrageAuf", () => {
  it("leer, zu kurz, zu lang", () => {
    expect(bereiteSuchanfrageAuf("")).toMatchObject({ ok: false, grund: "leer" });
    expect(bereiteSuchanfrageAuf("   \n\t ")).toMatchObject({ ok: false, grund: "leer" });
    expect(bereiteSuchanfrageAuf(undefined)).toMatchObject({ ok: false, grund: "leer" });
    expect(bereiteSuchanfrageAuf(["ab"])).toMatchObject({ ok: false, grund: "leer" });
    expect(bereiteSuchanfrageAuf(" a ")).toMatchObject({ ok: false, grund: "kurz" });
    expect(bereiteSuchanfrageAuf("x".repeat(201))).toMatchObject({ ok: false, grund: "lang" });
    expect(bereiteSuchanfrageAuf("x".repeat(200))).toMatchObject({ ok: true });
  });

  it("Leerraum und Steuerzeichen; Markierungszeichen fliegen raus", () => {
    const a = bereiteSuchanfrageAuf(`  Wärme\u0000zähler \n  Müller${S}x${E} `);
    expect(a).toEqual({ ok: true, text: "Wärme zähler Müller x", woerter: ["wärme", "zähler", "müller", "x"] });
  });

  it("Sonderzeichen bleiben im Text (websearch_to_tsquery verträgt sie), Wörter ohne Operatoren", () => {
    const a = bereiteSuchanfrageAuf(`"Hausgeld 2025" -Garten or '; DROP TABLE x; -- & | ! :* ( )`);
    if (!a.ok) throw new Error("erwartet ok");
    expect(a.text).toBe(`"Hausgeld 2025" -Garten or '; DROP TABLE x; -- & | ! :* ( )`);
    expect(a.woerter).not.toContain("or");
    expect(a.woerter).toContain("garten");
    expect(a.woerter).toContain("hausgeld");
    expect(a.woerter.length).toBeLessThanOrEqual(10);
  });

  it("Bindestriche in Wörtern bleiben (Namen, Datum); nur der private Unicode-Bereich der Markierungen fliegt raus", () => {
    expect(bereiteSuchanfrageAuf("Müller-Schmidt 2026-12-22")).toEqual({ ok: true, text: "Müller-Schmidt 2026-12-22", woerter: ["müller-schmidt", "2026-12-22"] });
  });

  it("Teilwort-Muster maskiert % _ und \\", () => {
    expect(likeMuster("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
});

describe("zerlegeAuszug", () => {
  it("zerlegt in Abschnitte mit Treffern", () => {
    expect(zerlegeAuszug(`Die ${S}Wärmezähler${E} wurden  abgelesen`)).toEqual([
      { text: "Die ", treffer: false },
      { text: "Wärmezähler", treffer: true },
      { text: " wurden abgelesen", treffer: false },
    ]);
  });

  it("HTML bleibt Text (<script>, <b>) – nichts wird als Markup gedeutet", () => {
    const a = zerlegeAuszug(`<script>alert(1)</script> und <b>${S}fett${E}</b>`)!;
    expect(a).toEqual([
      { text: "<script>alert(1)</script> und <b>", treffer: false },
      { text: "fett", treffer: true },
      { text: "</b>", treffer: false },
    ]);
    expect(auszugText(a)).toBe("<script>alert(1)</script> und <b>fett</b>");
  });

  it("unpaarige oder doppelte Markierungen, leere Eingabe", () => {
    expect(zerlegeAuszug(`${E}a${S}${S}b${E}${E}c${S}`)).toEqual([
      { text: "a", treffer: false },
      { text: "b", treffer: true },
      { text: "c", treffer: false },
    ]);
    expect(zerlegeAuszug("")).toBeNull();
    expect(zerlegeAuszug(null)).toBeNull();
    expect(zerlegeAuszug(`${S}  ${E}`)).toBeNull();
  });
});

describe("Rangfolge und Gruppierung", () => {
  const t = (id: string, rang: number, datum: string | null) => ({ id, rang, datum });

  it("Relevanz, dann Datum (ohne Datum zuletzt), dann Id; „mehr“ bei Überschuss", () => {
    const r = begrenzeTreffer([t("a", 0.1, "2025-01-01"), t("b", 0.5, null), t("c", 0.5, "2024-01-01"), t("d", 0.5, "2026-01-01"), t("e", 0.1, "2025-01-01")], 4);
    expect(r.treffer.map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
    expect(r.mehr).toBe(true);
    expect(begrenzeTreffer([t("a", 1, null)], 4).mehr).toBe(false);
  });

  it("nachrangige Treffer (erledigte Aufgaben) nach allen übrigen, untereinander nach Relevanz", () => {
    const r = begrenzeTreffer([{ ...t("x", 2, null), nachrangig: true }, t("a", 0.1, null), { ...t("y", 3, null), nachrangig: true }, t("b", 0.5, null)], 4);
    expect(r.treffer.map((x) => x.id)).toEqual(["b", "a", "y", "x"]);
  });

  it("Gruppen in Reihenfolge der Quellen, leere fallen weg", () => {
    const quellen = [
      { name: "dokumente", bezeichnung: "Dokumente" },
      { name: "emails", bezeichnung: "E-Mails" },
      { name: "mieter", bezeichnung: "Mieter" },
    ];
    const g = gruppiere(quellen, { mieter: [t("m", 1, null)], dokumente: [t("x", 0.1, null), t("y", 0.9, null), t("z", 0.5, null)], emails: [] }, 2);
    expect(g.map((x) => x.quelle)).toEqual(["dokumente", "mieter"]);
    expect(g[0]).toMatchObject({ bezeichnung: "Dokumente", mehr: true });
    expect(g[0].treffer.map((x) => x.id)).toEqual(["y", "z"]);
  });
});
