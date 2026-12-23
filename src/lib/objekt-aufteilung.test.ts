import { describe, expect, it } from "vitest";
import { kartenNachLinks } from "./objekt-aufteilung";

const leer = { einheiten: 0, buchungen: 0, darlehen: 0, abschreibungen: 0, kontakte: 0 };

describe("Aufteilung der Objektseite", () => {
  it("wenig Inhalt: die drei Karten bleiben als Reihe unter Steckbrief und Einheiten", () => {
    expect(kartenNachLinks(leer)).toBe(false);
    expect(kartenNachLinks({ ...leer, einheiten: 2 })).toBe(false);
    expect(kartenNachLinks({ ...leer, einheiten: 1, buchungen: 1 })).toBe(false);
  });

  it("viele Buchungen oder viele Einheiten: die Karten wandern unter den Steckbrief", () => {
    expect(kartenNachLinks({ ...leer, einheiten: 1, buchungen: 6 })).toBe(true);
    expect(kartenNachLinks({ ...leer, einheiten: 4, buchungen: 31 })).toBe(true);
    expect(kartenNachLinks({ ...leer, einheiten: 20 })).toBe(true);
  });

  it("rechnet mit der eingeklappten Buchungsliste: Mehr als acht Buchungen zählen nicht weiter", () => {
    // Links so viele Kontakte, dass acht Buchungen gerade nicht mehr reichen – 50 dann auch nicht.
    const o = { ...leer, einheiten: 1, kontakte: 14 };
    expect(kartenNachLinks({ ...o, buchungen: 9 })).toBe(false);
    expect(kartenNachLinks({ ...o, buchungen: 50 })).toBe(false);
    expect(kartenNachLinks({ ...o, kontakte: 0, buchungen: 50 })).toBe(true);
  });

  it("viele Kontakte machen die Karten selbst lang; dann braucht es rechts mehr", () => {
    const o = { ...leer, einheiten: 2, buchungen: 5 };
    expect(kartenNachLinks(o)).toBe(true);
    expect(kartenNachLinks({ ...o, kontakte: 8 })).toBe(false);
  });

  it("Darlehen und Abschreibung stehen nebeneinander und zählen nur einmal", () => {
    const o = { ...leer, einheiten: 3, buchungen: 1 };
    expect(kartenNachLinks({ ...o, darlehen: 2, abschreibungen: 2 })).toBe(kartenNachLinks({ ...o, darlehen: 2 }));
  });

  it("kippt mit wachsendem Inhalt nur einmal", () => {
    const folge = Array.from({ length: 51 }, (_, buchungen) => kartenNachLinks({ ...leer, einheiten: 3, buchungen }));
    expect(folge.filter((x, i) => i > 0 && x !== folge[i - 1])).toHaveLength(1);
  });
});
