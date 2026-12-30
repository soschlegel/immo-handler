import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holeNach, KLICK_GUELTIG_MS, KLICK_SKRIPT, NACHTIPPEN_MS, type FrueherKlick } from "./klick-nachholen";

/** Knopf, so weit ihn Skript und Nachholen brauchen */
function knopf(o: { imFormular?: boolean; ohneKennzeichen?: boolean; bereit?: boolean } = {}) {
  const attribute = new Map<string, string>();
  const el = {
    attribute,
    isConnected: true,
    disabled: false,
    klickBereit: o.bereit,
    click: vi.fn(),
    closest: (s: string): unknown => (s === "[data-nachholen]" ? (o.ohneKennzeichen ? null : el) : s.includes("form") && o.imFormular ? {} : null),
    setAttribute: (n: string, w: string) => attribute.set(n, w),
    removeAttribute: (n: string) => attribute.delete(n),
  };
  return el;
}

let tippe: (el: unknown, mehr?: Record<string, unknown>) => { abgefangen: boolean };
let f: FrueherKlick;
let dialogOffen: boolean;

beforeEach(() => {
  vi.useFakeTimers();
  dialogOffen = false;
  const hoerer: Record<string, (e: unknown) => void> = {};
  const fenster: { __frueherKlick?: FrueherKlick } = {};
  const ort = { pathname: "/finanzen", search: "?jahr=alle" };
  vi.stubGlobal("location", ort);
  vi.stubGlobal("document", { querySelector: () => (dialogOffen ? {} : null) });
  new Function("window", "location", "addEventListener", KLICK_SKRIPT)(fenster, ort, (n: string, fn: (e: unknown) => void) => (hoerer[n] = fn));
  f = fenster.__frueherKlick!;
  tippe = (el, mehr = {}) => {
    let abgefangen = false;
    hoerer.click({ isTrusted: true, target: el, timeStamp: 1000, clientX: 50, clientY: 50, button: 0, preventDefault: () => {}, stopImmediatePropagation: () => (abgefangen = true), ...mehr });
    return { abgefangen };
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Skript: merken", () => {
  it("merkt den Klick, zeigt ihn an und hält ihn von React fern", () => {
    const k = knopf();
    expect(tippe(k).abgefangen).toBe(true);
    expect(f).toMatchObject({ el: k, zeit: 1000, ort: "/finanzen?jahr=alle" });
    expect([...k.attribute]).toEqual([["data-klick-wartet", ""], ["aria-busy", "true"]]);
  });

  it("lässt alles andere unberührt: ohne Kennzeichen, im Formular, schon bereit, mit Taste, von Programmen", () => {
    for (const [el, mehr] of [[knopf({ ohneKennzeichen: true })], [knopf({ imFormular: true })], [knopf({ bereit: true })], [knopf(), { ctrlKey: true }], [knopf(), { isTrusted: false }]] as const) {
      expect(tippe(el, mehr).abgefangen).toBe(false);
      expect(f.el).toBeNull();
    }
  });

  it("nur der letzte Klick zählt; ein Klick daneben hebt ihn auf; nach zehn Sekunden verfällt er", () => {
    const [a, b] = [knopf(), knopf()];
    tippe(a);
    tippe(b);
    expect(f.el).toBe(b);
    expect(a.attribute.size).toBe(0);
    tippe(knopf({ ohneKennzeichen: true }));
    expect([f.el, b.attribute.size]).toEqual([null, 0]);
    tippe(a);
    vi.advanceTimersByTime(KLICK_GUELTIG_MS);
    expect([f.el, a.attribute.size]).toEqual([null, 0]);
  });
});

describe("nachholen", () => {
  it("klickt genau einmal und nimmt die Anzeige weg", () => {
    const k = knopf();
    tippe(k);
    expect(holeNach(f, 1500)).toBe(true);
    expect(holeNach(f, 1500)).toBe(false);
    expect(k.click).toHaveBeenCalledTimes(1);
    expect(k.attribute.size).toBe(0);
  });

  it("schluckt danach kurz das Nachtippen auf dieselbe Stelle, sonst nichts", () => {
    const k = knopf({});
    tippe(k);
    holeNach(f, 1500);
    k.klickBereit = true;
    const fremd = knopf({ ohneKennzeichen: true });
    expect(tippe(k, { timeStamp: 1600, clientX: 0, clientY: 0 }).abgefangen).toBe(true);
    // Der Hintergrund des eben geöffneten Dialogs liegt an derselben Stelle.
    expect(tippe(fremd, { timeStamp: 1600 }).abgefangen).toBe(true);
    expect(tippe(fremd, { timeStamp: 1600, clientX: 300 }).abgefangen).toBe(false);
    expect(tippe(k, { timeStamp: 1500 + NACHTIPPEN_MS }).abgefangen).toBe(false);
  });

  it("verfällt nach Seitenwechsel, ohne Knopf, bei Sperre, offenem Dialog oder zu spät", () => {
    const faelle: [(k: ReturnType<typeof knopf>) => void, number?][] = [
      [() => (location.search = "?jahr=2025")],
      [(k) => (k.isConnected = false)],
      [(k) => (k.disabled = true)],
      [() => (dialogOffen = true)],
      [() => {}, 1001 + KLICK_GUELTIG_MS],
    ];
    for (const [aendere, jetzt = 1500] of faelle) {
      location.search = "?jahr=alle";
      dialogOffen = false;
      const k = knopf();
      tippe(k);
      aendere(k);
      expect(holeNach(f, jetzt)).toBe(false);
      expect([k.click.mock.calls.length, k.attribute.size]).toEqual([0, 0]);
    }
  });
});

// Wächter: Das Kennzeichen erlaubt das Nachholen. Es gehört nur an Bausteine, die etwas öffnen oder aufklappen; eine neue Stelle wird hier
// nach dieser Prüfung eingetragen (src/components/ui/nachholen.ts).
const ERLAUBT = [
  // Eine Datei je Zeile (AGENTS.md, Projektregeln).
  "src/components/einstellungen/bereichs-reiter.tsx",
  "src/components/formular/detailfeld.tsx",
  "src/components/formular/gesperrt-knopf.tsx",
  "src/components/rahmen/handy-leiste.tsx",
  "src/components/rahmen/nutzer-menue.tsx",
  "src/components/rahmen/rahmen.tsx",
  "src/components/ui/filter-klappe.tsx",
  "src/components/ui/klapp-knopf.tsx",
  "src/components/ui/klapp-liste.tsx",
  "src/components/ui/klapp-tabelle.tsx",
  "src/components/ui/kopf-aktionen.tsx",
  "src/components/ui/nachholen.ts",
  "src/components/ui/seiten-erklaerung.tsx",
  "src/components/ui/zeilen-aktionen.tsx",
];

describe("Erlaubnis", () => {
  const dateien = (ordner: string): string[] => readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : dateien(join(ordner, e.name))) : /\.tsx?$/.test(e.name) ? [join(ordner, e.name).replaceAll("\\", "/")] : []));
  const stellen = dateien("src").filter((d) => !d.includes("klick-nachholen") && /NACHHOLEN\b|useNachholen|data-nachholen/.test(readFileSync(d, "utf8")));

  it("nur an den geprüften Bausteinen", () => expect(stellen.sort()).toEqual(ERLAUBT));

  it("keiner davon ruft selbst eine Server Action auf oder wählt Dateien", () => {
    for (const d of stellen) expect(readFileSync(d, "utf8"), d).not.toMatch(/\/aktionen"|useActionState|type="file"|window\.open/);
  });
});
