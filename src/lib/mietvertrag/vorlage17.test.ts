// Paket „vertragrest“ (Vorlage 1.7): Namensschilder, Kosten weiterer Schlüssel, Teppichböden bei der Rückgabe. Alle Angaben erfunden.

import { describe, expect, it } from "vitest";
import type { Angaben } from "./angaben";
import { vollstaendig, werte } from "./test-daten";
import { setzeVertrag } from "./zusammenbau";

const absaetze = (id: string, aendern: (a: Angaben) => void = () => {}) => setzeVertrag(werte(vollstaendig(aendern))).paragraphen.find((p) => p.id === id)!.absaetze.map((x) => x.text);
const ganz = (aendern: (a: Angaben) => void) => setzeVertrag(werte(vollstaendig(aendern))).paragraphen.flatMap((p) => p.absaetze.map((x) => x.text)).join(" ");
const HAUS = (a: Angaben) => void (a.mietsache.art = "HAUS");
const OHNE_LISTE = (a: Angaben) => void (a.mietsache.schluessel = []);

describe("Ergänzungen der Vorlage 1.7", () => {
  it("weitere Schlüssel auf Kosten des Mieters, mit und ohne Schlüsselliste; Zustimmung und Rückgabe nur einmal", () => {
    expect(absaetze("mietsache")).toContain(
      "Der Mieter erhält folgende Schlüssel. Weitere Schlüssel lässt er nur mit Zustimmung des Vermieters und auf eigene Kosten anfertigen; bei Ende des Mietverhältnisses gibt er alle Schlüssel zurück, auch selbst beschaffte.",
    );
    expect(absaetze("mietsache", OHNE_LISTE)).toContain(
      "Die übergebenen Schlüssel werden bei der Übergabe schriftlich festgehalten. Weitere Schlüssel lässt der Mieter nur mit Zustimmung des Vermieters und auf eigene Kosten anfertigen.",
    );
    for (const x of [() => {}, OHNE_LISTE]) expect(ganz(x).match(/Weitere Schlüssel/g)).toHaveLength(1);
  });

  it("Namensschilder als eigener Absatz nach den Schlüsseln; Haus mit passendem Wortlaut", () => {
    const a = absaetze("mietsache");
    expect(a.at(-2)).toBe(
      "Der Mieter bringt seinen Namen an Klingel, Briefkasten und Wohnungstür an und trägt die Kosten der Schilder. Gibt der Vermieter oder die Hausgemeinschaft eine einheitliche Ausführung vor, hält er sie ein.",
    );
    expect(a.at(-3)).toMatch(/^Der Mieter erhält folgende Schlüssel/);
    expect(absaetze("mietsache", HAUS).at(-2)).toBe(
      "Der Mieter bringt seinen Namen an Klingel, Briefkasten und Haustür an und trägt die Kosten der Schilder. Gibt der Vermieter eine einheitliche Ausführung vor, hält er sie ein.",
    );
  });

  it("Teppichböden: nur soweit mitvermietet, ohne Fachfirma und ohne Pauschale", () => {
    expect(absaetze("rueckgabe")[0]).toBe(
      "Bei Ende des Mietverhältnisses gibt der Mieter die Mietsache geräumt mit allen Schlüsseln zurück. Soweit Teppichböden mitvermietet sind, reinigt er sie vor der Rückgabe, wenn ihr Zustand es nach dem Grad der Verschmutzung erfordert. Den Zustand halten die Parteien gemeinsam in einem Protokoll fest.",
    );
    expect(absaetze("rueckgabe").join(" ")).not.toMatch(/Fachfirma|Fachbetrieb|Pauschale/);
  });
});
