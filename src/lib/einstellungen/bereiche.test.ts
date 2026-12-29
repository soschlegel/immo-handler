import { describe, expect, it } from "vitest";
import { istAktiv } from "@/components/rahmen/navigation";
import {
  aktiverBereich,
  ANKER_ZIELE,
  bereichAdresse,
  darfBereich,
  EINSTELLUNGS_BEREICHE,
  sichtbareBereiche,
  zielFuerAnker,
} from "./bereiche";

describe("Einstellungen: Bereiche", () => {
  it("Admin sieht alle Bereiche, andere Rollen nur Allgemein, Schnittstellen und Erinnerungen", () => {
    expect(sichtbareBereiche(true).map((b) => b.id)).toEqual(["allgemein", "zugang", "automatik", "mieter-adresse", "schnittstellen", "erinnerungen", "kaufrechner", "steuer", "audit"]);
    expect(sichtbareBereiche(false).map((b) => b.id)).toEqual(["allgemein", "schnittstellen", "erinnerungen"]);
    expect(darfBereich("zugang", false)).toBe(false);
    expect(darfBereich("automatik", false)).toBe(false);
    expect(darfBereich("audit", false)).toBe(false);
    expect(darfBereich("schnittstellen", false)).toBe(true);
  });

  it("Adressen eindeutig und unter /einstellungen; Allgemein ist die Einstiegsseite", () => {
    const hrefs = EINSTELLUNGS_BEREICHE.map((b) => b.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.every((h) => h === "/einstellungen" || h.startsWith("/einstellungen/"))).toBe(true);
    expect(bereichAdresse("allgemein")).toBe("/einstellungen");
    expect(bereichAdresse("automatik", { abfrage: "gmail=verbunden", anker: "gmail" })).toBe("/einstellungen/automatik?gmail=verbunden#gmail");
    expect(bereichAdresse("automatik", { abfrage: "?gmail=x" })).toBe("/einstellungen/automatik?gmail=x");
  });

  it("aktiver Bereich aus dem Pfad", () => {
    expect(aktiverBereich("/einstellungen")).toBe("allgemein");
    expect(aktiverBereich("/einstellungen/")).toBe("allgemein");
    expect(aktiverBereich("/einstellungen/zugang")).toBe("zugang");
    expect(aktiverBereich("/einstellungen/automatik")).toBe("automatik");
    expect(aktiverBereich("/einstellungen/schnittstellen")).toBe("schnittstellen");
    expect(aktiverBereich("/einstellungen/audit")).toBe("audit");
    expect(aktiverBereich("/einstellungen/audit/x")).toBe("audit");
    expect(aktiverBereich("/einstellungen/unbekannt")).toBeNull();
    expect(aktiverBereich("/einstellungenx")).toBeNull();
    expect(aktiverBereich("/hilfe")).toBeNull();
  });

  it("alte Anker: Weiche zum neuen Bereich, Abfrageteil wandert mit", () => {
    expect(zielFuerAnker("#gmail", true, "?gmail=verbunden")).toBe("/einstellungen/automatik?gmail=verbunden#gmail");
    expect(zielFuerAnker("gmail", true)).toBe("/einstellungen/automatik#gmail");
    expect(zielFuerAnker("#KI", true)).toBe("/einstellungen/automatik#ki");
    expect(zielFuerAnker("#personen", true)).toBe("/einstellungen/zugang#personen");
    expect(zielFuerAnker("#api-keys", false)).toBe("/einstellungen/schnittstellen#api-keys");
    expect(zielFuerAnker("#verbinden", false)).toBe("/einstellungen/schnittstellen#verbinden");
    expect(zielFuerAnker("#audit", true)).toBe("/einstellungen/audit");
  });

  it("Weiche bleibt auf Allgemein: Abschnitt dort, unbekannt, kaputt oder für die Rolle nicht erreichbar", () => {
    expect(zielFuerAnker("#vermieter", true)).toBeNull();
    expect(zielFuerAnker("#app", false)).toBeNull();
    expect(zielFuerAnker("#gibtsnicht", true)).toBeNull();
    expect(zielFuerAnker("#constructor", true)).toBeNull();
    expect(zielFuerAnker("#%E0%A4%A", true)).toBeNull();
    expect(zielFuerAnker("", true)).toBeNull();
    expect(zielFuerAnker("#gmail", false)).toBeNull();
    expect(zielFuerAnker("#personen", false)).toBeNull();
    expect(zielFuerAnker("#audit", false)).toBeNull();
  });

  it("Seitenleiste markiert „Einstellungen“ auf allen Bereichen", () => {
    for (const b of EINSTELLUNGS_BEREICHE) expect(istAktiv(b.href, "/einstellungen"), b.href).toBe(true);
    expect(istAktiv("/einstellungenx", "/einstellungen")).toBe(false);
  });

  it("jedes Anker-Ziel zeigt auf einen bekannten Bereich", () => {
    const ids = new Set<string>(EINSTELLUNGS_BEREICHE.map((b) => b.id));
    for (const [anker, ziel] of Object.entries(ANKER_ZIELE)) expect(ids.has(ziel.bereich), anker).toBe(true);
  });
});
