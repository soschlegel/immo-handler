import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { testAnmeldungErlaubt } from "@/server/anmeldung/test-schalter";
import { browserFuer, datenbankFuer, gehoertZumLauf, gleichzeitig, gleichzeitigeAbfrage, gruppenAus, leseAufruf, stammAus, waehleSchritte } from "./lauf-logik.mjs";

const url = (name: string) => `postgresql://immo:immo@localhost:5432/${name}`;

describe("Gruppen des Browser-Durchlaufs", () => {
  it("nimmt jede Datei <gruppe>.spec.ts als Gruppe", () => {
    expect(gruppenAus(["hilfen.ts", "konto.spec.ts", "anlegen.spec.ts", "lauf-logik.test.ts", "daten"])).toEqual(["anlegen", "konto"]);
    expect(() => gruppenAus(["Großes Haus.spec.ts"])).toThrow(/Kleinbuchstaben/);
    expect(() => gruppenAus(["vorlage.spec.ts"])).toThrow(/vergeben/);
  });

  it("der Workflow fragt die Gruppen ab, statt sie aufzuzählen, und das Image wartet auf alle", () => {
    const workflow = readFileSync(".github/workflows/images.yml", "utf8");
    expect(workflow).toContain("node e2e/lauf.mjs --liste");
    expect(workflow).toContain("gruppe: ${{ fromJSON(needs.gruppen.outputs.gruppen) }}");
    expect(workflow).toMatch(/needs: \[checks, browser\]/);
  });
});

describe("Browser je Gruppe", () => {
  it("die Gruppe „browser“ läuft in allen dreien, jede andere in Chromium", () => {
    const gruppen = gruppenAus(readdirSync("e2e"));
    expect(gruppen).toContain("browser");
    for (const g of gruppen) expect(browserFuer(g), g).toEqual(g === "browser" ? ["chromium", "firefox", "webkit"] : ["chromium"]);
  });

  it("der Workflow lädt die Browser der Gruppe und fragt sie ab, statt sie zu nennen", () => {
    expect(readFileSync(".github/workflows/images.yml", "utf8")).toContain('npx playwright install --with-deps $(node e2e/lauf.mjs --browser "$GRUPPE")');
    const frage = (g: string) => execFileSync(process.execPath, ["e2e/lauf.mjs", "--browser", g], { encoding: "utf8", stdio: "pipe" }).trim();
    expect(frage("browser")).toBe("chromium firefox webkit");
    expect(frage("anlegen")).toBe("chromium");
    expect(() => frage("gibtesnicht")).toThrow(/Unbekannt/);
  });
});

describe("Datenbanken des Browser-Durchlaufs", () => {
  it("nimmt nur Datenbanken auf _dev als Stamm, nie eine eigene Kopie", () => {
    expect(stammAus(`${url("immo_paket_dev")}?schema=public`)).toBe("immo_paket");
    for (const n of ["immo", "immo_test", "immo_dev_alt", "immo_lauf_konto_dev", ""]) expect(() => stammAus(url(n)), n).toThrow(/_dev/);
    expect(() => stammAus(undefined)).toThrow(/_dev/);
  });

  it("die Kopien erfüllen die Schranke der Test-Anmeldung, aber nur außerhalb von production", () => {
    const name = datenbankFuer("immo", "neue-ansicht");
    expect(name).toBe("immo_lauf_neue_ansicht_dev");
    expect(testAnmeldungErlaubt("development", url(name))).toBe(true);
    expect(testAnmeldungErlaubt("production", url(name))).toBe(false);
    expect(() => datenbankFuer("a".repeat(60), "konto")).toThrow(/länger/);
  });

  it("räumt nur die eigenen Kopien weg", () => {
    expect(gehoertZumLauf("immo", "immo_lauf_konto_dev")).toBe(true);
    for (const n of ["immo_dev", "immo_test", "immo_paket_lauf_konto_dev", "immo_lauf_konto_test", "immo_lauf_dev"]) expect(gehoertZumLauf("immo", n), n).toBe(false);
  });
});

describe("Aufruf des Browser-Durchlaufs", () => {
  const alle = ["anlegen", "fotos", "konto"];

  it("ohne Angabe alle Gruppen, sonst die genannten in dieser Reihenfolge", () => {
    expect(leseAufruf([], alle).gruppen).toEqual(alle);
    expect(leseAufruf(["konto", "anlegen", "konto"], alle).gruppen).toEqual(["konto", "anlegen"]);
    expect(leseAufruf(["fotos", "--schritt", "Drei Fotos", "--", "--headed"], alle)).toMatchObject({ gruppen: ["fotos"], schritte: ["Drei Fotos"], weiter: ["--headed"] });
    expect(() => leseAufruf(["foto"], alle)).toThrow(/Unbekannt: foto/);
    expect(() => leseAufruf(["--schritt"], alle)).toThrow(/fehlt/);
  });

  it("wählt zu einem Schritt einer Kette alle Schritte davor, sonst nur ihn", () => {
    const schritt = (title: string, line: number) => ({ title, line });
    const bericht = {
      suites: [
        { file: "konto.spec.ts", specs: [schritt("Allein A", 10), schritt("Allein B", 20)], suites: [{ specs: [schritt("Haus anlegen", 30), schritt("Haus ändern", 40), schritt("Haus löschen", 50)] }] },
        { file: "fotos.spec.ts", specs: [schritt("Foto", 5)] },
      ],
    };
    expect([...waehleSchritte(bericht, ["haus ändern"])]).toEqual([["konto", [30, 40]]]);
    expect([...waehleSchritte(bericht, ["Allein B", "Foto"])]).toEqual([["konto", [20]], ["fotos", [5]]]);
    expect(() => waehleSchritte(bericht, ["Foto", "gibt es nicht"])).toThrow(/„gibt es nicht“/);
  });

  it("gleichzeitige Gruppen: Vorgabe nach Kernen und Speicher, sonst der Wunsch", () => {
    expect(gleichzeitig(undefined, { kerne: 16, freieGb: 40, gruppen: 6 })).toBe(6);
    expect(gleichzeitig(undefined, { kerne: 16, freieGb: 40, gruppen: 7 })).toBe(6);
    expect(gleichzeitig("", { kerne: 16, freieGb: 9, gruppen: 6 })).toBe(3);
    expect(gleichzeitig(undefined, { kerne: 2, freieGb: 3, gruppen: 6 })).toBe(1);
    expect(gleichzeitig("4", { kerne: 2, freieGb: 3, gruppen: 6 })).toBe(4);
    for (const w of ["0", "zwei", "1.5"]) expect(() => gleichzeitig(w, { kerne: 8, freieGb: 9, gruppen: 6 })).toThrow(/ganze Zahl/);
  });

  it("erkennt gleichzeitige Abfragen auf einer Verbindung im Mitschnitt und nennt den Aufrufweg", () => {
    const warnung = "(node:4711) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0.";
    const text = gleichzeitigeAbfrage([" ✓ Ready", warnung, "    at PgTransaction.performIO (index.mjs:645:40)", "    at async lade (dienst.ts:12:3)", " GET / 200"].join("\r\n"));
    expect(text).toContain("dienst.ts:12:3");
    expect(text).not.toContain("GET /");
    expect(gleichzeitigeAbfrage(` ✓ Ready\n${warnung}`)).toMatch(/pg 9/);
    expect(gleichzeitigeAbfrage(" ✓ Ready\n(node:1) DeprecationWarning: etwas anderes")).toBeNull();
  });
});
