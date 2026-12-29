import { describe, expect, it } from "vitest";
import { planeZusammenfuehrung, type KontaktAngaben } from "./zusammenfuehren";

const leer: KontaktAngaben = { rolle: "HANDWERKER", name: "", firma: null, bezeichnung: null, email: null, telefon: null, mobil: null, anschrift: null, notiz: null, gewerke: [], bevorzugt: false };
const plane = (bleibt: Partial<KontaktAngaben>, weg: Partial<KontaktAngaben>) => {
  const p = planeZusammenfuehrung({ ...leer, ...bleibt }, { ...leer, ...weg });
  return { daten: p.daten, feld: (f: string) => p.felder.find((x) => x.feld === f) };
};

describe("Kontakte zusammenführen: Angaben", () => {
  it("leere Felder werden gefüllt, bei Abweichungen gewinnt der bleibende", () => {
    const p = plane({ name: "Rita Rohr", telefon: "0341 111111", notiz: " " }, { name: "R. Rohr", firma: "Rohr GmbH", telefon: "0341 222222", notiz: "Nur vormittags" });
    expect(p.daten).toEqual({ firma: "Rohr GmbH", notiz: "Nur vormittags" });
    expect(p.feld("name")).toMatchObject({ danach: "Rita Rohr", uebernommen: false, entfaellt: "R. Rohr" });
    expect(p.feld("firma")).toMatchObject({ danach: "Rohr GmbH", uebernommen: true, entfaellt: null });
    expect(p.feld("telefon")).toMatchObject({ danach: "0341 111111", entfaellt: "0341 222222" });
    expect(p.feld("mobil")).toMatchObject({ danach: null, uebernommen: false, entfaellt: null });
  });

  it("dieselbe Nummer oder Adresse in anderer Schreibweise ist keine Abweichung", () => {
    const p = plane({ telefon: "+49 (0)341 / 111 111", email: "Rita@Example.com" }, { telefon: "0341 111111", email: "rita@example.com" });
    expect([p.feld("telefon")?.entfaellt, p.feld("email")?.entfaellt]).toEqual([null, null]);
    expect(p.daten).toEqual({});
  });

  it("Rolle, Gewerke und „bevorzugt“", () => {
    expect(plane({}, { gewerke: ["DACH"], bevorzugt: true })).toMatchObject({ daten: { gewerke: ["DACH"] } });
    expect(plane({}, { bevorzugt: true }).feld("bevorzugt")).toMatchObject({ danach: "nein", entfaellt: "ja" });
    const hausmeister = plane({ rolle: "HAUSMEISTER" }, { gewerke: ["DACH"] });
    expect(hausmeister.daten).toEqual({});
    expect(hausmeister.feld("gewerke")).toMatchObject({ danach: null, uebernommen: false, entfaellt: "Dach" });
    expect(hausmeister.feld("rolle")).toMatchObject({ danach: "Hausmeister", entfaellt: "Handwerker" });
    expect(plane({ gewerke: ["DACH", "MALER"] }, { gewerke: ["DACH"] }).feld("gewerke")?.entfaellt).toBeNull();
  });
});
