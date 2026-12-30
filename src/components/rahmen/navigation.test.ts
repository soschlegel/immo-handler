import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { aktiverPunkt, NAVIGATION, punkteFuer, reiterleisteFuer, sichtbareNavigation } from "./navigation";

const MIT_EINGANG = { eingang: true };
const OHNE_EINGANG = { eingang: false };

/** Alle Seiten unter src/app/(app) als Adresse (dynamische Teile als „x“). */
function seiten(): string[] {
  const wurzel = join(process.cwd(), "src", "app", "(app)");
  const ergebnis: string[] = [];
  const gehe = (ordner: string) => {
    for (const name of readdirSync(ordner)) {
      const voll = join(ordner, name);
      if (statSync(voll).isDirectory()) gehe(voll);
      else if (name === "page.tsx") {
        const teile = relative(wurzel, ordner).split(sep).filter(Boolean).map((t) => (t.startsWith("[") ? "x" : t));
        ergebnis.push(`/${teile.join("/")}`);
      }
    }
  };
  gehe(wurzel);
  return ergebnis;
}

/** Die 18 Menüpunkte bis 0.2.62 (Bewertung 0.2.59, Abschnitt 2 Punkt 7). */
const BISHERIGES_MENUE = [
  "/suche",
  "/",
  "/wohnobjekte",
  "/wohnungen",
  "/mieter",
  "/hausverwaltungen",
  "/eigentuemer",
  "/kaufkandidaten",
  "/aufgaben",
  "/vertraege",
  "/abrechnungen",
  "/finanzen",
  "/kontoabgleich",
  "/belege",
  "/postfach",
  "/postfach/gesendet",
  "/eingang",
  "/einstellungen",
  "/hilfe",
];

describe("Hauptnavigation", () => {
  it("hat elf Menüpunkte in vier Gruppen, dazu Suche oben und Einstellungen · Wissen · Hilfe unten", () => {
    const mitte = NAVIGATION.filter((g) => !g.unten);
    expect(mitte.flatMap((g) => g.punkte.map((p) => p.titel))).toEqual([
      "Übersicht",
      "Objekte",
      "Mieter",
      "Kontakte",
      "Buchungen",
      "Abrechnungen",
      "Auswertungen",
      "Steuer",
      "Aufgaben",
      "Post & Dokumente",
      "Kaufkandidaten",
    ]);
    expect(mitte.map((g) => g.titel).filter(Boolean)).toEqual(["Bestand", "Geld", "Vorgänge", "Kauf"]);
    expect(NAVIGATION.find((g) => g.unten)?.punkte.map((p) => p.titel)).toEqual(["Einstellungen", "Wissen", "Hilfe"]);
  });

  it("ordnet jede Seite genau einem Menüpunkt zu", () => {
    const liste = seiten();
    expect(liste.length).toBeGreaterThan(30);
    for (const pfad of liste) {
      expect(punkteFuer(pfad).map((p) => p.id), pfad).toHaveLength(1);
    }
  });

  it("ordnet jede bisherige Menü-Adresse genau einem Punkt zu, und dort steht sie als Reiter", () => {
    for (const pfad of BISHERIGES_MENUE) {
      expect(punkteFuer(pfad), pfad).toHaveLength(1);
      const p = punkteFuer(pfad)[0];
      expect(p.reiter.some((r) => r.pfad === pfad), pfad).toBe(true);
    }
  });

  it("aktiviert den Menüpunkt für jeden Reiter und für Unterseiten", () => {
    expect(aktiverPunkt("/wohnungen")).toBe("objekte");
    expect(aktiverPunkt("/wohnungen/abc", { reiter: "finanzen" })).toBe("objekte");
    expect(aktiverPunkt("/wohnobjekte/abc/rechner")).toBe("objekte");
    expect(aktiverPunkt("/eigentuemer/abc")).toBe("kontakte");
    expect(aktiverPunkt("/kontoabgleich/import/abc")).toBe("buchungen");
    expect(aktiverPunkt("/finanzen")).toBe("buchungen");
    expect(aktiverPunkt("/finanzen", { reiter: "darlehen" })).toBe("buchungen");
    expect(aktiverPunkt("/finanzen", { reiter: "unbekannt" })).toBe("buchungen");
    expect(aktiverPunkt("/finanzen", new URLSearchParams("reiter=report&rjahr=2025"))).toBe("steuer");
    expect(aktiverPunkt("/belege", { jahr: "2025" })).toBe("steuer");
    expect(aktiverPunkt("/abrechnungen", { art: "HAUSGELD" })).toBe("abrechnungen");
    expect(aktiverPunkt("/abrechnungen/abc/nebenkosten", { schritt: "kosten" })).toBe("abrechnungen");
    expect(aktiverPunkt("/eingang")).toBe("post");
    expect(aktiverPunkt("/postfach/regeln")).toBe("post");
    expect(aktiverPunkt("/dokumente", { ort: "wohnung:abc" })).toBe("post");
    expect(aktiverPunkt("/dokumente/abc")).toBe("objekte");
    expect(aktiverPunkt("/mietverhaeltnisse/abc")).toBe("objekte");
    expect(aktiverPunkt("/uebergaben/abc")).toBe("objekte");
    expect(aktiverPunkt("/")).toBe("uebersicht");
    expect(aktiverPunkt("/konto")).toBe("einstellungen");
    expect(aktiverPunkt("/mein")).toBeNull();
  });
});

describe("Rechte", () => {
  it("zeigt den Eingang nur mit Recht; der Menüpunkt „Post & Dokumente“ bleibt und führt aufs Postfach", () => {
    const ohne = sichtbareNavigation(OHNE_EINGANG).flatMap((g) => g.punkte);
    const post = ohne.find((p) => p.id === "post")!;
    expect(post.reiter.map((r) => r.id)).toEqual(["postfach", "gesendet", "dokumente"]);
    expect(post.href).toBe("/postfach");
    const mit = sichtbareNavigation(MIT_EINGANG).flatMap((g) => g.punkte);
    expect(mit.find((p) => p.id === "post")!.reiter.map((r) => r.id)).toEqual(["postfach", "gesendet", "eingang", "dokumente"]);
  });

  it("ein Menüpunkt führt auf den ersten erlaubten Reiter", () => {
    const punkt = NAVIGATION.flatMap((g) => g.punkte).find((p) => p.id === "post")!;
    const urspruenglich = punkt.reiter;
    // Nachstellen: erster Reiter gesperrt
    punkt.reiter = [...urspruenglich.filter((r) => r.recht), ...urspruenglich.filter((r) => !r.recht)];
    try {
      const post = sichtbareNavigation(OHNE_EINGANG).flatMap((g) => g.punkte).find((p) => p.id === "post")!;
      expect(post.href).toBe("/postfach");
      expect(sichtbareNavigation(MIT_EINGANG).flatMap((g) => g.punkte).find((p) => p.id === "post")!.href).toBe("/eingang");
    } finally {
      punkt.reiter = urspruenglich;
    }
  });

  it("ohne Recht fehlt der gesperrte Reiter in der Leiste, und er selbst hat keine; ein einzelner Reiter hat nie eine", () => {
    expect(reiterleisteFuer("/postfach", {}, OHNE_EINGANG)?.reiter.map((r) => r.titel)).toEqual(["Postfach", "Gesendet", "Dokumente"]);
    expect(reiterleisteFuer("/kaufkandidaten", {}, MIT_EINGANG)).toBeNull();
    expect(reiterleisteFuer("/eingang", {}, OHNE_EINGANG)).toBeNull();
    expect(reiterleisteFuer("/postfach", {}, MIT_EINGANG)?.reiter.map((r) => r.titel)).toEqual(["Postfach", "Gesendet", "Eingang", "Dokumente"]);
    expect(reiterleisteFuer("/eingang", {}, MIT_EINGANG)?.reiter.find((r) => r.id === "eingang")?.zaehler).toBe("eingang");
  });
});

describe("Reiterleiste", () => {
  it("steht auf den Seiten der Reiter, nicht auf Unterseiten oder Seiten ohne Reiter", () => {
    expect(reiterleisteFuer("/wohnobjekte", {}, MIT_EINGANG)).toMatchObject({ aktiv: "wohnobjekte" });
    expect(reiterleisteFuer("/wohnungen", {}, MIT_EINGANG)).toMatchObject({ aktiv: "einheiten" });
    expect(reiterleisteFuer("/wohnungen/abc", {}, MIT_EINGANG)).toBeNull();
    expect(reiterleisteFuer("/mieter", {}, MIT_EINGANG)).toMatchObject({ aktiv: "mieter" });
    expect(reiterleisteFuer("/interessenten", {}, MIT_EINGANG)).toMatchObject({ aktiv: "interessenten" });
    expect(reiterleisteFuer("/interessenten/links", {}, MIT_EINGANG)).toMatchObject({ aktiv: "einladungslinks" });
    expect(reiterleisteFuer("/interessenten/abc", {}, MIT_EINGANG)).toBeNull();
    expect(reiterleisteFuer("/kaufkandidaten", {}, MIT_EINGANG)).toBeNull();
    expect(reiterleisteFuer("/", {}, MIT_EINGANG)).toBeNull();
  });

  it("bildet die Reiter auf die bestehenden Adressen ab", () => {
    const buchungen = reiterleisteFuer("/finanzen", {}, MIT_EINGANG)!;
    expect(buchungen.reiter.map((r) => [r.titel, r.href])).toEqual([
      ["Buchungen", "/finanzen"],
      ["Darlehen", "/finanzen?reiter=darlehen"],
      ["Grundsteuer", "/finanzen?reiter=grundsteuer"],
      ["Kontoabgleich", "/kontoabgleich"],
    ]);
    const steuer = reiterleisteFuer("/finanzen", { reiter: "report" }, MIT_EINGANG)!;
    expect(steuer.aktiv).toBe("report");
    expect(steuer.reiter.map((r) => [r.titel, r.href])).toEqual([
      ["Steuer-Report", "/finanzen?reiter=report"],
      ["Jahresmappe", "/belege"],
    ]);
    expect(reiterleisteFuer("/abrechnungen", { art: "NEBENKOSTEN" }, MIT_EINGANG)!.aktiv).toBe("nebenkosten");
    expect(reiterleisteFuer("/abrechnungen", {}, MIT_EINGANG)!.reiter.map((r) => r.href)).toEqual([
      "/abrechnungen",
      "/abrechnungen?art=NEBENKOSTEN",
      "/abrechnungen?art=HAUSGELD",
    ]);
    expect(reiterleisteFuer("/vertraege", {}, MIT_EINGANG)!.reiter.map((r) => r.titel)).toEqual(["Aufgaben", "Schäden", "Versorger & Wartung"]);
    expect(reiterleisteFuer("/eigentuemer", {}, MIT_EINGANG)!.reiter.map((r) => r.titel)).toEqual(["Adressbuch", "Hausverwaltungen", "Eigentümer"]);
  });

  it("Auswertungen: vier Themen, der ganze Filter bleibt beim Wechsel; in der Ansicht „Eigenheim“ nur Darlehen und Vermögen", () => {
    const l = reiterleisteFuer("/auswertungen", { reiter: "ausgaben", von: "2022", bis: "2025", ort: "wohnung:x", eigentuemer: "e1" }, MIT_EINGANG)!;
    expect(l.aktiv).toBe("ausgaben");
    expect(l.reiter.map((r) => r.titel)).toEqual(["Überschuss", "Ausgaben", "Steuer", "Darlehen & Vermögen"]);
    expect(l.reiter[3].href).toBe("/auswertungen?reiter=darlehen&von=2022&bis=2025&ort=wohnung%3Ax&eigentuemer=e1");
    const punkt = sichtbareNavigation(OHNE_EINGANG, "EIGENHEIM").flatMap((g) => g.punkte).find((p) => p.id === "auswertungen")!;
    expect(punkt.href).toBe("/auswertungen?reiter=darlehen");
  });

  it("behält den Eigentümer-Filter beim Wechsel innerhalb der Finanzen", () => {
    const l = reiterleisteFuer("/finanzen", { reiter: "darlehen", eigentuemer: "e1", jahr: "2025" }, MIT_EINGANG)!;
    expect(l.reiter.find((r) => r.id === "buchungen")!.href).toBe("/finanzen?eigentuemer=e1");
    expect(l.reiter.find((r) => r.id === "grundsteuer")!.href).toBe("/finanzen?reiter=grundsteuer&eigentuemer=e1");
    expect(l.reiter.find((r) => r.id === "kontoabgleich")!.href).toBe("/kontoabgleich");
  });
});
