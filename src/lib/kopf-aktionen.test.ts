import { describe, expect, it } from "vitest";
import { menueReihenfolge, sichtbareAktionen, type AktionsArt } from "./kopf-aktionen";

const namen = (arten: AktionsArt[], schmal: boolean) => sichtbareAktionen(arten, schmal).map((i) => `${i}:${arten[i]}`);

describe("Aktionen im Seitenkopf", () => {
  it("zeigt am Handy genau eine: hervorgehoben vor Bearbeiten vor der ersten übrigen", () => {
    expect(namen(["sonst", "bearbeiten", "hervorgehoben", "loeschen"], true)).toEqual(["2:hervorgehoben"]);
    expect(namen(["sonst", "bearbeiten", "loeschen"], true)).toEqual(["1:bearbeiten"]);
    expect(namen(["sonst", "sonst", "loeschen"], true)).toEqual(["0:sonst"]);
    expect(namen(["hervorgehoben", "hervorgehoben"], true)).toEqual(["0:hervorgehoben"]);
  });

  it("eine Seite kann eine andere Aktion bevorzugen: vor Bearbeiten, nach der hervorgehobenen; am Rechner immer sichtbar", () => {
    expect(namen(["bevorzugt", "bearbeiten", "loeschen"], true)).toEqual(["0:bevorzugt"]);
    expect(namen(["bearbeiten", "bevorzugt"], true)).toEqual(["1:bevorzugt"]);
    expect(namen(["bevorzugt", "bearbeiten", "hervorgehoben"], true)).toEqual(["2:hervorgehoben"]);
    expect(sichtbareAktionen(["sonst", "bearbeiten", "sonst", "sonst", "sonst", "bevorzugt", "loeschen"], false)).toEqual([0, 1, 2, 3, 5, 6]);
  });

  it("stellt Löschen am Handy nie frei, auch nicht allein", () => {
    expect(sichtbareAktionen(["loeschen"], true)).toEqual([]);
    expect(namen(["loeschen", "sonst"], true)).toEqual(["1:sonst"]);
  });

  it("zeigt am Rechner vier Aktionen, dazu Hervorgehobenes und Löschen", () => {
    expect(sichtbareAktionen(["hervorgehoben", "bearbeiten", "sonst", "loeschen"], false)).toEqual([0, 1, 2, 3]);
    expect(sichtbareAktionen(["sonst", "sonst", "sonst", "sonst", "sonst", "hervorgehoben", "loeschen"], false)).toEqual([0, 1, 2, 3, 5, 6]);
  });

  it("setzt im Menü Löschen ans Ende und behält sonst die Reihenfolge", () => {
    const e = (text: string, loeschen = false) => ({ text, loeschen });
    expect(menueReihenfolge([e("Löschen", true), e("A"), e("B")]).map((x) => x.text)).toEqual(["A", "B", "Löschen"]);
  });
});
