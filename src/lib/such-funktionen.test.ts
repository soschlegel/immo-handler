import { THEMEN } from "@/lib/auswertungen/wahl";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EINHEIT_REITER } from "./einheit-reiter";
import { SCHLUESSEL_ANKER } from "./formular/adresse";
import { hinzufuegenFuer } from "./hinzufuegen";
import { MV_ABSCHNITTE, MV_REITER } from "./mietverhaeltnis-reiter";
import { OBJEKT_ABSCHNITTE, OBJEKT_REITER } from "./objekt-reiter";
import { findeFunktionen, SUCH_FUNKTIONEN, type FunktionsSicht, type SuchFunktion } from "./such-funktionen";

const ADMIN: FunktionsSicht = { schreiben: true, verwalten: true, eingeschraenkt: false, ansicht: "BEIDES" };
const BEARBEITER: FunktionsSicht = { ...ADMIN, verwalten: false };
const BETRACHTER: FunktionsSicht = { ...BEARBEITER, schreiben: false };
const ids = (q: string, sicht = ADMIN) => findeFunktionen(q, sicht, 5).map((t) => t.funktion.id);

const APP = join(process.cwd(), "src", "app", "(app)");
const ORT = { wohnungId: "x", wohnobjektId: "x", mietverhaeltnisId: "x", neuvermietungId: "x" };

/** Gibt es unter src/app/(app) eine Seite zu diesem Weg („x“ = dynamischer Teil)? */
function gibtSeite(pfad: string): boolean {
  let ordner = APP;
  for (const teil of pfad.split("/").filter(Boolean)) {
    const name = readdirSync(ordner).find((n) => (teil === "x" ? /^\[\w+\]$/.test(n) : n === teil) && statSync(join(ordner, n)).isDirectory());
    if (!name) return false;
    ordner = join(ordner, name);
  }
  return readdirSync(ordner).includes("page.tsx");
}

function tsx(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsx(join(ordner, e.name)) : e.name.endsWith(".tsx") ? [readFileSync(join(ordner, e.name), "utf8")] : []));
}
const QUELLTEXT = [...tsx(APP), ...tsx(join(process.cwd(), "src", "components"))].join("\n");

const adressen = (f: SuchFunktion): string[] => (f.braucht === undefined ? [f.href] : [f.auswahl, f.sprung(ORT)!]);

describe("Funktionen der Suche", () => {
  it.each(SUCH_FUNKTIONEN.map((f) => [f.id, f] as const))("%s führt auf eine vorhandene Seite, einen vorhandenen Reiter, ein vorhandenes Formular", (_, f) => {
    for (const adresse of adressen(f)) {
      const u = new URL(adresse, "http://x");
      expect(gibtSeite(u.pathname), adresse).toBe(true);
      const reiter = u.searchParams.get("reiter");
      if (reiter) {
        const da: readonly string[] = u.pathname.startsWith("/wohnungen/") ? EINHEIT_REITER : u.pathname.startsWith("/mietverhaeltnisse/") ? MV_REITER : u.pathname.startsWith("/wohnobjekte/") ? OBJEKT_REITER : u.pathname === "/auswertungen" ? THEMEN : ["buchungen", "darlehen", "grundsteuer", "report"];
        expect(da, adresse).toContain(reiter);
      }
      const formular = u.searchParams.get("formular");
      if (formular) {
        const stamm = formular.replace(/-neu$/, "");
        // als feste Adresse („eingang-neu“) oder über formularName(„schaden“)
        expect(QUELLTEXT.includes(`"${formular}"`) || new RegExp(`formularName\\([^)]*"${stamm}"`).test(QUELLTEXT), adresse).toBe(true);
      }
      const anker = u.hash.slice(1);
      if (anker) expect(anker in MV_ABSCHNITTE || anker in OBJEKT_ABSCHNITTE || QUELLTEXT.includes(`id="${anker}"`) || (anker === SCHLUESSEL_ANKER && QUELLTEXT.includes("SCHLUESSEL_ANKER")), adresse).toBe(true);
    }
  });

  it("„Mietzahlung“ öffnet nach der Wahl des Mieters gleich das Formular", () => {
    const f = SUCH_FUNKTIONEN.find((x) => x.id === "mietzahlung")!;
    expect(f.braucht && f.sprung(ORT)).toBe("/mietverhaeltnisse/x?reiter=geld&formular=mietzahlung-neu");
  });

  it("jede Kennung gibt es einmal", () => {
    expect(new Set(SUCH_FUNKTIONEN.map((f) => f.id)).size).toBe(SUCH_FUNKTIONEN.length);
  });

  it.each([
    ["Schlüssel", "schluessel"],
    ["schluessel", "schluessel"],
    ["Schlüssel eintragen", "schluessel"],
    ["Bescheid", "bescheid"],
    ["Jobcenter", "bescheid"],
    ["Vertragsbedingungen", "vertragsbedingungen"],
    ["Kontoabgleich", "kontoabgleich"],
    ["Kontoauszug einlesen", "kontoauszug"],
    ["Nebenkostenabrechnung", "nebenkosten-neu"],
    ["Betriebskostenabrechnung erstellen", "nebenkosten-neu"],
    ["Steuer-Report", "steuer-report"],
    ["Steuererklärung", "steuer-report"],
    ["Jahresmappe", "jahresmappe"],
    ["Mieter-Adresse", "einstellungen-mieter-adresse"],
    ["Versorger", "versorger"],
    ["Rechnung fotografieren", "beleg"],
    ["Miete erhöhen", "mieterhoehung"],
    ["Zählerstand", "zaehlerstand"],
    ["Wo trage ich die Schlüssel ein", "schluessel"],
  ])("„%s“ findet zuerst %s", (q, id) => expect(ids(q)[0]).toBe(id));

  it("übrige Wörter kommen als Ort zurück; ohne Ort in der Funktion ist es kein Treffer", () => {
    expect(findeFunktionen("Schlüssel WE 1", ADMIN, 1)[0]).toMatchObject({ rest: "WE 1", genau: false, funktion: { id: "schluessel" } });
    expect(findeFunktionen("Mietkonto Müller", ADMIN, 1)[0]).toMatchObject({ rest: "Müller", funktion: { id: "mietkonto" } });
    expect(ids("Kontoabgleich Müller")).not.toContain("kontoabgleich");
  });

  it("Orte, Namen und kurze Wörter treffen keine Funktion", () => {
    for (const q of ["WE 1", "Demir", "Lindenhof", "ab", "der", "??"]) expect(ids(q), q).toEqual([]);
  });

  it("zeigt nur, was Rolle, Sicht und Ansicht erlauben", () => {
    expect(ids("Schlüssel eintragen", BETRACHTER)).not.toContain("schluessel");
    expect(ids("Mietkonto", BETRACHTER)).toContain("mietkonto");
    expect(ids("Mieter-Adresse", BEARBEITER)).not.toContain("einstellungen-mieter-adresse");
    expect(ids("Regeln E-Mails", { ...BEARBEITER, eingeschraenkt: true })).not.toContain("postregeln");
    expect(ids("Mietkonto", { ...ADMIN, ansicht: "EIGENHEIM" })).not.toContain("mietkonto");
    expect(ids("Darlehen", { ...ADMIN, ansicht: "EIGENHEIM" })).toContain("darlehen");
  });
});

describe("„Hinzufügen“ in der Leiste", () => {
  it("nennt für Bearbeiter sechs Dinge; was einen Ort braucht, führt über die Suche", () => {
    const e = hinzufuegenFuer(BEARBEITER);
    expect(e.map((x) => x.id)).toEqual(["beleg", "mietzahlung", "aufgabe", "schaden", "zaehlerstand", "anfahrt"]);
    expect(e.filter((x) => x.href === null).map((x) => x.id)).toEqual(["mietzahlung", "zaehlerstand", "anfahrt"]);
    for (const x of e.filter((y) => y.href === null)) expect(ids(x.suchtext)[0]).toBe(x.id);
  });
  it("ist für Betrachter leer und folgt der Ansicht", () => {
    expect(hinzufuegenFuer(BETRACHTER)).toEqual([]);
    expect(hinzufuegenFuer({ ...BEARBEITER, ansicht: "EIGENHEIM" }).map((x) => x.id)).toEqual(["beleg", "aufgabe", "schaden", "zaehlerstand"]);
  });
});
