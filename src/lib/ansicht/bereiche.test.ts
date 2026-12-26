// Ansicht je Person (Paket „ansicht“): welcher Bereich in welcher Ansicht zu sehen ist.

import { describe, expect, it } from "vitest";
import { PRUEFUNGEN } from "@/lib/einrichtung/pruefungen";
import { ANSICHT_BEREICHE, ANSICHTEN, ansichtVon, bereichDerAdresse, istAnsicht, PRUEFUNG_BEREICH, sichtbarFuer, zeigt, type AnsichtBereich } from "./bereiche";

const ALLE = Object.keys(ANSICHT_BEREICHE) as AnsichtBereich[];
const NUR_EIGENHEIM: AnsichtBereich[] = ["selbstnutzung", "steuerSelbst"];
const adresse = (a: string) => {
  const u = new URL(a, "http://localhost");
  return bereichDerAdresse(u.pathname, u.searchParams);
};

describe("Bereiche je Ansicht", () => {
  it("„Beides“ zeigt alles, auch ohne gespeicherte Wahl", () => {
    expect(ALLE.every((b) => zeigt("BEIDES", b))).toBe(true);
    expect(ansichtVon({ nutzer: {} })).toBe("BEIDES");
    expect(ALLE.every(sichtbarFuer({ nutzer: {} }))).toBe(true);
  });

  it("„Eigenheim“ blendet alles rund ums Vermieten aus, „Vermietung“ nur, was allein Selbstgenutztes betrifft", () => {
    expect(ALLE.filter((b) => zeigt("EIGENHEIM", b))).toEqual(NUR_EIGENHEIM);
    expect(ALLE.filter((b) => !zeigt("VERMIETUNG", b))).toEqual(NUR_EIGENHEIM);
  });

  it("jeder Bereich ist in mindestens einer der beiden Ansichten zu sehen, sonst gehörte er nicht in die Tabelle", () => {
    for (const b of ALLE) expect([zeigt("EIGENHEIM", b), zeigt("VERMIETUNG", b)].sort(), b).toEqual([false, true]);
  });

  it("erkennt nur bekannte Ansichten", () => {
    expect(ANSICHTEN.every(istAnsicht)).toBe(true);
    expect([istAnsicht("eigenheim"), istAnsicht(""), istAnsicht(null), istAnsicht("toString")]).toEqual([false, false, false, false]);
  });
});

describe("Bereich einer Adresse", () => {
  it("Seiten rund ums Vermieten, samt Unterseiten", () => {
    expect(adresse("/mieter")).toBe("mietverhaeltnisse");
    expect(adresse("/mietverhaeltnisse/abc")).toBe("mietverhaeltnisse");
    expect(adresse("/mietverhaeltnisse/abc?reiter=geld")).toBe("mietkonto");
    expect(adresse("/mietverhaeltnisse/abc?reiter=vertrag")).toBe("mietvertraege");
    expect(adresse("/mietverhaeltnisse/abc?reiter=abrechnungen")).toBe("nebenkosten");
    expect(adresse("/mietverhaeltnisse/abc?reiter=dokumente")).toBe("mietverhaeltnisse");
    expect(adresse("/interessenten/links?ort=wohnung:x")).toBe("interessenten");
    expect(adresse("/mietvertraege/abc")).toBe("mietvertraege");
    expect(adresse("/wissen/kaution")).toBe("wissen");
    expect(adresse("/uebergaben/abc/drucken")).toBe("uebergaben");
    expect(adresse("/abrechnungen/abc/nebenkosten?schritt=kosten")).toBe("nebenkosten");
    expect(adresse("/wohnobjekte/abc/hauskosten?jahr=2025")).toBe("nebenkosten");
    expect(adresse("/wohnungen/abc?reiter=expose")).toBe("expose");
  });

  it("gemischte Seiten gehören zu keinem Bereich", () => {
    for (const a of ["/", "/wohnobjekte/abc", "/wohnungen/abc", "/wohnungen/abc?reiter=mietverhaeltnisse", "/wohnungen/abc/bearbeiten?reiter=expose", "/abrechnungen", "/abrechnungen?art=HAUSGELD", "/abrechnungen/abc", "/finanzen?reiter=report", "/kontakte", "/mieterhaus"]) {
      expect(adresse(a), a).toBeNull();
    }
    expect(adresse("/abrechnungen?art=NEBENKOSTEN")).toBe("nebenkosten");
  });
});

describe("Prüfungen „Was noch fehlt“", () => {
  it("nennt nur vorhandene Prüfungen, und jede zu Mietverhältnissen ist zugeordnet", () => {
    const ids = PRUEFUNGEN.map((p) => p.id);
    for (const id of Object.keys(PRUEFUNG_BEREICH)) expect(ids).toContain(id);
    for (const p of PRUEFUNGEN.filter((x) => x.bereich === "vermietung")) expect(PRUEFUNG_BEREICH, p.id).toHaveProperty(p.id);
  });
});
