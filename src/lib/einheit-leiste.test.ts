import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aktiverPunkt } from "@/components/rahmen/navigation";
import { aktivesZiel, baueEinheitLeiste, LEISTEN_SEITEN, leistenSeite, waehleMietverhaeltnis, type LeistenAngaben, type LeistenMietverhaeltnis } from "./einheit-leiste";

const tag = (t: string) => new Date(`${t}T00:00:00Z`);
const HEUTE = tag("2026-06-15");
const mv = (id: string, beginn: string, ende: string | null, rest: Partial<LeistenMietverhaeltnis> = {}): LeistenMietverhaeltnis => ({ id, beginn: tag(beginn), ende: ende ? tag(ende) : null, mieter: [`Mia ${id}`], vertrag: null, herkunft: null, ...rest });
const angaben = (x: Partial<LeistenAngaben> = {}): LeistenAngaben => ({
  einheit: { id: "w", bezeichnung: "WE 1", art: "WOHNUNG" },
  objekt: { id: "o", name: "Lindenhof" },
  bestand: true,
  bearbeiten: true,
  mietverhaeltnisse: [],
  selbstnutzungen: [],
  offeneNeuvermietung: null,
  hier: {},
  ...x,
});
const baue = (x: Partial<LeistenAngaben> = {}, ansicht: "BEIDES" | "EIGENHEIM" = "BEIDES") => baueEinheitLeiste(angaben(x), ansicht, HEUTE);
const texte = (x: Partial<LeistenAngaben> = {}, ansicht?: "EIGENHEIM") => baue(x, ansicht).ziele.map((z) => [z.text, z.zusatz].filter(Boolean).join(" | "));

const frueher = mv("a", "2020-01-01", "2024-03-31");
const laufend = mv("b", "2024-04-01", null, { vertrag: { id: "v" } });
const naechstes = mv("c", "2026-08-01", null);
const spaeteres = mv("d", "2028-08-01", null);

describe("welches Mietverhältnis", () => {
  it("laufend, sonst das nächste künftige, sonst das letzte", () => {
    expect(waehleMietverhaeltnis([naechstes, laufend, frueher], [], HEUTE)?.id).toBe("b");
    expect(waehleMietverhaeltnis([spaeteres, frueher, naechstes], [], HEUTE)?.id).toBe("c");
    expect(waehleMietverhaeltnis([mv("z", "2015-01-01", "2019-12-31"), frueher], [], HEUTE)?.id).toBe("a");
    expect(waehleMietverhaeltnis([], [], HEUTE)).toBeNull();
  });

  it("beginnt oder endet es heute, läuft es", () => {
    expect(waehleMietverhaeltnis([mv("alt", "2020-01-01", "2026-06-15"), mv("neu", "2026-06-16", null)], [], HEUTE)?.id).toBe("alt");
    expect(waehleMietverhaeltnis([mv("alt", "2020-01-01", "2026-06-14"), mv("neu", "2026-06-15", null)], [], HEUTE)?.id).toBe("neu");
  });

  it("selbst genutzt: kein früheres, ein künftiges schon", () => {
    const selbst = [{ beginn: tag("2024-04-01"), ende: null }];
    expect(waehleMietverhaeltnis([frueher], selbst, HEUTE)).toBeNull();
    expect(waehleMietverhaeltnis([frueher, naechstes], [{ ...selbst[0], ende: tag("2026-07-31") }], HEUTE)?.id).toBe("c");
    expect(texte({ mietverhaeltnisse: [frueher], selbstnutzungen: selbst })).toEqual(["Wohnung"]);
  });

  it("die offene Seite geht vor, auch ein früheres", () => {
    const l = baue({ mietverhaeltnisse: [frueher, laufend], hier: { mietverhaeltnisId: "a" } });
    expect(l.ziele.map((z) => [z.id, z.href, z.zusatz])).toEqual([
      ["wohnung", "/wohnungen/w", undefined],
      ["mieter", "/mietverhaeltnisse/a", "bis 31.03.2024"],
      ["mietkonto", "/mietverhaeltnisse/a?reiter=geld", undefined],
    ]);
    expect(l.alleMieter).toEqual({ anzahl: 2, href: "/wohnungen/w?reiter=vermietung" });
  });
});

describe("Ziele", () => {
  it("vollständig, mit Verweis nur bei weiteren Mietern", () => {
    const l = baue({ mietverhaeltnisse: [laufend], offeneNeuvermietung: { id: "n" }, hier: { interessent: { id: "i", name: "Mara Muster" } } });
    expect(l.ziele.map((z) => z.href)).toEqual(["/wohnungen/w", "/mietverhaeltnisse/b", "/mietvertraege/v", "/mietverhaeltnisse/b?reiter=geld", "/neuvermietungen/n", "/interessenten/i"]);
    expect(l.alleMieter).toBeNull();
  });

  it("Mietvertrag erstellen: nur mit Recht, im Bestand, für Wohnraum und nicht nach dem Ende", () => {
    const ohne = { mietverhaeltnisse: [naechstes] };
    expect(texte(ohne)).toContain("Mietvertrag erstellen");
    expect(texte({ ...ohne, bearbeiten: false })).toEqual(["Wohnung", "Mieter: Mia c | ab 01.08.2026", "Mietkonto"]);
    expect(texte({ ...ohne, bestand: false })).toEqual(["Wohnung", "Mieter: Mia c | ab 01.08.2026"]);
    expect(texte({ ...ohne, einheit: { id: "w", bezeichnung: "P 1", art: "STELLPLATZ" } })).toEqual(["Stellplatz", "Mieter: Mia c | ab 01.08.2026", "Mietkonto"]);
    expect(texte({ mietverhaeltnisse: [frueher] })).not.toContain("Mietvertrag erstellen");
  });

  it("Vertrag ohne Vertragsseite führt in den Reiter", () => {
    expect(baue({ mietverhaeltnisse: [mv("b", "2024-04-01", null, { vertrag: "reiter" })] }).ziele.find((z) => z.id === "mietvertrag")).toMatchObject({ text: "Mietvertrag", href: "/mietverhaeltnisse/b?reiter=vertrag" });
  });

  it("Neuvermietung: offene Seite, laufende, beginnen, Herkunft, sonst keine", () => {
    const aus = mv("b", "2024-04-01", null, { herkunft: { id: "alt" } });
    expect(texte({ mietverhaeltnisse: [aus], offeneNeuvermietung: { id: "n" }, hier: { neuvermietung: { id: "x", offen: false } } })).toContain("Neuvermietung | abgeschlossen");
    expect(texte({ mietverhaeltnisse: [aus], offeneNeuvermietung: { id: "n" } })).toContain("Neuvermietung");
    expect(texte({ mietverhaeltnisse: [aus] })).toContain("Neuvermietung | abgeschlossen");
    expect(texte({ mietverhaeltnisse: [{ ...aus, ende: tag("2026-09-30") }] })).toContain("Neuvermietung beginnen");
    expect(texte()).toEqual(["Wohnung", "Neuvermietung beginnen"]);
    expect(texte({ bearbeiten: false })).toEqual(["Wohnung"]);
    expect(texte({ bestand: false })).toEqual(["Wohnung"]);
    expect(texte({ mietverhaeltnisse: [laufend] }).filter((t) => t.startsWith("Neuvermietung"))).toEqual([]);
  });

  it("„Alle Interessenten“ nur am Interessenten und an der Neuvermietung, nicht in der Ansicht „Eigenheim“", () => {
    const nv = { neuvermietung: { id: "n", offen: true } };
    expect(baue({ hier: nv }).alleInteressenten).toEqual({ href: "/interessenten" });
    expect(baue({ hier: { interessent: { id: "i", name: "Mara Muster" } } }).alleInteressenten).toEqual({ href: "/interessenten" });
    expect(baue({ offeneNeuvermietung: { id: "n" } }).alleInteressenten).toBeNull();
    expect(baue({ hier: nv }, "EIGENHEIM").alleInteressenten).toBeNull();
  });

  it("Ansicht „Eigenheim“: nur die Einheit", () => {
    const l = baue({ mietverhaeltnisse: [frueher, laufend], offeneNeuvermietung: { id: "n" } }, "EIGENHEIM");
    expect(l.ziele.map((z) => z.id)).toEqual(["wohnung"]);
    expect(l.alleMieter).toBeNull();
  });
});

describe("Markierung", () => {
  const ziele = baue({ mietverhaeltnisse: [laufend], offeneNeuvermietung: { id: "n" }, hier: { interessent: { id: "i", name: "Mara Muster" } } }).ziele;

  it.each([
    ["/wohnungen/w", null, "wohnung", true],
    ["/wohnungen/w", "finanzen", "wohnung", true],
    ["/wohnungen/w/bearbeiten", null, "wohnung", false],
    ["/mietverhaeltnisse/b", null, "mieter", true],
    ["/mietverhaeltnisse/b", "geld", "mietkonto", true],
    ["/mietverhaeltnisse/b", "vertrag", "mieter", true],
    ["/mietverhaeltnisse/b/kaution-abrechnen", null, "mieter", false],
    ["/mietvertraege/v", null, "mietvertrag", true],
    ["/uebergaben/u", null, "mieter", false],
    ["/aufhebungsvertraege/u", null, "mieter", false],
    ["/neuvermietungen/n", null, "neuvermietung", true],
    ["/neuvermietungen/n/bedingungen", null, "neuvermietung", false],
    ["/interessenten/i", null, "interessent", true],
  ])("%s ?reiter=%s → %s", (pfad, reiter, id, seite) => {
    expect(aktivesZiel(ziele, pfad, reiter)).toEqual({ id, seite });
  });

  it("ist der Reiter „Vertrag“ das Ziel, ist er dort markiert", () => {
    expect(aktivesZiel(baue({ mietverhaeltnisse: [naechstes] }).ziele, "/mietverhaeltnisse/c", "vertrag")).toEqual({ id: "mietvertrag", seite: true });
  });

  it("fehlt das Ziel (Ansicht „Eigenheim“) oder gehört die Adresse nicht dazu: nichts", () => {
    expect(aktivesZiel(ziele.slice(0, 1), "/mietverhaeltnisse/b", null)).toBeNull();
    expect(aktivesZiel(ziele, "/wohnobjekte/o", null)).toBeNull();
  });
});

describe("Seiten mit Leiste", () => {
  it("jede hat ihr Layout und den Menüpunkt „Objekte“", () => {
    for (const s of LEISTEN_SEITEN) {
      const datei = `src/app/(app)/${s}/[id]/layout.tsx`;
      expect(existsSync(datei), datei).toBe(true);
      expect(readFileSync(datei, "utf8")).toContain(`<EinheitLeiste seite="${s}"`);
      expect(aktiverPunkt(`/${s}/abc`), s).toBe("objekte");
      expect(aktiverPunkt(`/${s}/abc/bearbeiten`), s).toBe("objekte");
    }
  });

  it("Listen und Anlegen gehören nicht dazu", () => {
    for (const p of ["/wohnungen", "/wohnungen/neu", "/mietverhaeltnisse/neu", "/interessenten", "/interessenten/neu", "/interessenten/alle", "/interessenten/links", "/mieter"]) expect(leistenSeite(p), p).toBeNull();
    expect(aktiverPunkt("/interessenten/alle")).toBe("mieter");
    expect(aktiverPunkt("/interessenten/neu")).toBe("mieter");
  });
});
