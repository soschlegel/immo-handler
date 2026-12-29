import { describe, expect, it } from "vitest";
import { ANLAESSE } from "@/lib/erinnerungen/anlaesse";
import { alsNaechstes, buendle, ordne, stufeVon, ZUSATZ_QUELLEN, type Punkt, type Quelle } from "./dringlichkeit";
import { buendelTitel, listenBuendelText, listenBuendelTitel, QUELLEN_TEXT, umsaetzeTitel, wann } from "./texte";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const HEUTE = tag("2026-12-29");
let nr = 0;
const punkt = (quelle: Quelle, termin: string | null, rest: Partial<Punkt> = {}): Punkt => ({ schluessel: `${quelle}:${String(++nr).padStart(3, "0")}`, quelle, bezugId: `b${nr}`, termin: termin ? tag(termin) : null, ...rest });
const quellen = (liste: readonly Punkt[]) => liste.map((p) => p.quelle);

describe("Dringlichkeit", () => {
  it("ordnet alle Stufen: Notfall, Rechtsfrist, Geld, überfällige Aufgabe, Antwort, bald, später, Sammelpunkte", () => {
    const erwartet = [
      punkt("schaden-notfall", "2026-12-28"),
      punkt("mieterhoehung-frist", "2026-12-20"),
      punkt("nebenkosten", "2026-12-31"),
      punkt("rueckstand", "2026-10-05"),
      punkt("aufgabe", "2026-09-01"),
      punkt("schaden-meldung", "2026-12-27"),
      punkt("aufgabe", "2026-12-29"),
      punkt("aufgabe-bald", "2027-01-02"),
      punkt("vertrag", "2027-01-15"),
      punkt("zinsbindung", "2027-08-01"),
      punkt("unterschrift-fehlt", null),
      punkt("kontoumsaetze", null),
      punkt("emails", null),
    ];
    expect(quellen(ordne([...erwartet].reverse(), HEUTE))).toEqual(quellen(erwartet));
  });

  it("Rechtsfrist: abgelaufen oder in höchstens 7 Tagen, sonst nach Termin", () => {
    expect(stufeVon(punkt("nebenkosten", "2027-01-05"), HEUTE)).toBe("rechtsfrist");
    expect(stufeVon(punkt("nebenkosten", "2027-01-06"), HEUTE)).toBe("bald");
    expect(stufeVon(punkt("kaution-abrechnen", "2027-05-01"), HEUTE)).toBe("spaeter");
    expect(stufeVon(punkt("aufgabe", "2026-12-20", { rechtsfrist: true }), HEUTE)).toBe("rechtsfrist");
    expect(stufeVon(punkt("aufgabe", "2026-12-20"), HEUTE)).toBe("ueberfaellig");
  });

  it("Kündigungstermin eines Vertrags: ein gewöhnlicher Termin der nächsten 30 Tage, auch kurz davor", () => {
    expect(stufeVon(punkt("vertrag", "2026-12-29"), HEUTE)).toBe("bald");
    expect(stufeVon(punkt("vertrag", "2027-01-28"), HEUTE)).toBe("bald");
    expect(stufeVon(punkt("vertrag", "2027-01-29"), HEUTE)).toBe("spaeter");
    const alt = punkt("aufgabe", "2026-12-20");
    const vertrag = punkt("vertrag", "2026-12-30");
    expect(ordne([vertrag, alt], HEUTE)).toEqual([alt, vertrag]);
  });

  it("„Dringend“ geht innerhalb der Stufe vor, aber nicht über die Stufe hinaus", () => {
    const alt = punkt("aufgabe", "2026-11-01");
    const dringend = punkt("aufgabe", "2026-12-20", { dringend: true });
    const ohneTermin = punkt("aufgabe-bald", null, { dringend: true });
    expect(ordne([alt, ohneTermin, dringend], HEUTE)).toEqual([dringend, alt, ohneTermin]);
  });

  it("jede Quelle hat eine Stufe und einen Knopf; Ereignisse sind keine Punkte", () => {
    for (const q of [...ANLAESSE.filter((a) => a !== "woche" && a !== "ausgeglichen"), ...ZUSATZ_QUELLEN] as Quelle[]) {
      expect(stufeVon(punkt(q, null), HEUTE), q).toBeTruthy();
      expect(QUELLEN_TEXT[q].knopf, q).toBeTruthy();
    }
  });
});

describe("Als Nächstes", () => {
  const n = (anzahl: number, quelle: Quelle, termin: string | null) => Array.from({ length: anzahl }, () => punkt(quelle, termin));
  const kurz = (punkte: Punkt[]) => alsNaechstes(punkte, HEUTE).zeilen.map((z) => (z.art === "einzeln" ? z.punkt.quelle : `${z.weitere ? "+" : ""}${z.punkte.length}×${z.quelle}`));

  it("passt alles, steht jeder Punkt einzeln da", () => {
    expect(kurz(n(5, "rueckstand", "2026-10-05"))).toEqual(Array(5).fill("rueckstand"));
    expect(alsNaechstes([], HEUTE)).toEqual({ zeilen: [], gesamt: 0 });
  });

  it("sonst wird ab drei gleichartigen eine Zeile daraus", () => {
    const punkte = [...n(4, "nebenkosten", "2026-12-31"), ...n(3, "rueckstand", "2026-10-05"), ...n(2, "aufgabe", "2026-12-20"), punkt("kontoumsaetze", null)];
    expect(kurz(punkte)).toEqual(["4×nebenkosten", "3×rueckstand", "aufgabe", "aufgabe", "kontoumsaetze"]);
    expect(alsNaechstes(punkte, HEUTE).gesamt).toBe(10);
  });

  it("freie Plätze füllen einzelne aus dem dringendsten Bündel; es bleibt nie „1 weiterer“", () => {
    expect(kurz([...n(6, "aufgabe", "2026-12-20"), punkt("rueckstand", "2026-10-05")])).toEqual(["rueckstand", "aufgabe", "aufgabe", "aufgabe", "+3×aufgabe"]);
    expect(kurz(n(9, "rueckstand", "2026-10-05"))).toEqual(["rueckstand", "rueckstand", "rueckstand", "rueckstand", "+5×rueckstand"]);
    expect(kurz([...n(3, "rueckstand", "2026-10-05"), ...n(3, "aufgabe", "2026-12-20")])).toEqual(["rueckstand", "rueckstand", "rueckstand", "aufgabe", "+2×aufgabe"]);
  });

  it("höchstens fünf Zeilen, kein Punkt doppelt oder verloren, solange Bündel reichen", () => {
    const arten: Quelle[] = ["nebenkosten", "rueckstand", "aufgabe", "schaden-meldung", "befristung", "zinsbindung"];
    for (let i = 0; i < 200; i++) {
      const punkte = arten.flatMap((q, j) => n((i * (j + 3) + j * j) % 7, q, q === "zinsbindung" ? "2027-09-01" : "2026-12-28"));
      const { zeilen, gesamt } = alsNaechstes(punkte, HEUTE);
      const alle = zeilen.flatMap((z) => (z.art === "einzeln" ? [z.punkt] : z.punkte));
      expect(zeilen.length).toBe(Math.min(5, zeilen.length));
      expect(new Set(alle).size).toBe(alle.length);
      expect(gesamt).toBe(punkte.length);
      if (punkte.length <= 5) expect(alle).toHaveLength(punkte.length);
      if (zeilen.length < 5) expect(alle).toHaveLength(punkte.length);
      for (const z of zeilen) if (z.art === "buendel") expect(z.punkte.length).toBeGreaterThan(1);
    }
  });

  it("gleiche Quelle in verschiedenen Stufen ist nicht gleichartig", () => {
    const punkte = [...n(3, "nebenkosten", "2026-12-31"), ...n(3, "nebenkosten", "2027-03-31")];
    expect(kurz(punkte)).toEqual(["nebenkosten", "nebenkosten", "nebenkosten", "nebenkosten", "+2×nebenkosten"]);
  });
});

describe("Bündel der ganzen Liste („Was steht an“)", () => {
  const n = (anzahl: number, quelle: Quelle, termin: string | null) => Array.from({ length: anzahl }, () => punkt(quelle, termin));
  const kurz = (punkte: Punkt[]) => buendle(punkte, HEUTE).map((z) => (z.art === "einzeln" ? z.punkt.quelle : `${z.punkte.length}×${z.quelle}`));

  it("ab drei gleichartigen eine Zeile an der Stelle der ersten, auch wenn wenig dasteht; die Reihenfolge bleibt", () => {
    expect(kurz([...n(3, "nebenkosten", "2026-12-31"), ...n(2, "aufgabe", "2026-12-20")])).toEqual(["3×nebenkosten", "aufgabe", "aufgabe"]);
    const [a, b, c] = n(3, "rueckstand", "2026-12-04");
    const liste = [a, punkt("vertrag", "2027-01-05"), b, punkt("befristung", "2027-01-06"), c];
    expect(kurz(liste)).toEqual(["3×rueckstand", "vertrag", "befristung"]);
    expect(kurz(n(2, "nebenkosten", "2026-12-31"))).toEqual(["nebenkosten", "nebenkosten"]);
    expect(kurz([])).toEqual([]);
  });
  it("andere Stufe, andere Zeile: Frist in zwei Tagen nicht mit einer in drei Monaten; kein Punkt geht verloren", () => {
    const punkte = [...n(3, "nebenkosten", "2026-12-31"), ...n(4, "nebenkosten", "2027-03-31"), ...n(1, "aufgabe", "2026-12-20")];
    expect(kurz(punkte)).toEqual(["3×nebenkosten", "4×nebenkosten", "aufgabe"]);
    expect(buendle(punkte, HEUTE).flatMap((z) => (z.art === "einzeln" ? [z.punkt] : z.punkte))).toEqual(punkte);
  });
  it("Überschrift mit gemeinsamer Frist, sonst Spanne darunter; Zustände nennen den ältesten", () => {
    const gleich = n(15, "nebenkosten", "2026-12-31");
    expect([listenBuendelTitel("nebenkosten", gleich), listenBuendelText("nebenkosten", gleich)]).toEqual(["15 Nebenkostenabrechnungen mit Frist 31.12.2026", ""]);
    const zwei = [punkt("nebenkosten", "2026-12-31"), punkt("nebenkosten", "2027-01-31")];
    expect([listenBuendelTitel("nebenkosten", zwei), listenBuendelText("nebenkosten", zwei)]).toEqual(["2 Nebenkostenabrechnungen mit Frist", "Termine 31.12.2026 bis 31.01.2027"]);
    expect(listenBuendelText("rueckstand", [punkt("rueckstand", "2026-12-04"), punkt("rueckstand", "2026-10-05")])).toBe("ältester seit 05.10.2026");
    expect(listenBuendelText("unterschrift-fehlt", n(3, "unterschrift-fehlt", null))).toBe("");
  });
});

describe("Texte", () => {
  it("Titel der Bündel und Sammelpunkte", () => {
    expect(buendelTitel("rueckstand", 3, false)).toBe("3 Mieter im Rückstand");
    expect(buendelTitel("aufgabe", 2, true)).toBe("2 weitere fällige Aufgaben");
    expect([umsaetzeTitel(1), umsaetzeTitel(4)]).toEqual(["1 Umsatz zu prüfen", "4 Umsätze zu prüfen"]);
  });

  it("wann: überfällig, heute, morgen, in n Tagen, seit n Tagen", () => {
    expect(wann(punkt("aufgabe", "2026-12-22"), HEUTE)).toEqual({ text: "überfällig seit 22.12.2026", ton: "fehler" });
    expect(wann(punkt("aufgabe", "2026-12-29"), HEUTE)).toEqual({ text: "heute", ton: "warnung" });
    expect(wann(punkt("aufgabe-bald", "2026-12-30"), HEUTE)?.text).toBe("morgen");
    expect(wann(punkt("nebenkosten", "2026-12-31"), HEUTE)).toEqual({ text: "in 2 Tagen", ton: "fehler" });
    expect(wann(punkt("rueckstand", "2026-12-28"), HEUTE)?.text).toBe("seit 1 Tag");
    expect(wann(punkt("zinsbindung", "2027-08-01"), HEUTE)).toEqual({ text: "bis 01.08.2027", ton: "neutral" });
    expect(wann(punkt("kontoumsaetze", null), HEUTE)).toBeNull();
  });
});
