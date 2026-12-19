import { describe, expect, it } from "vitest";
import { emailZuordnung } from "./anzeige";

const leer = { wohnobjekt: null, wohnung: null, mietverhaeltnis: null, abrechnung: null, hausverwaltung: null };

describe("emailZuordnung", () => {
  it("Ort vor Hausverwaltung", () => {
    expect(emailZuordnung({ ...leer, wohnobjekt: { id: "w1", name: "Haus" }, hausverwaltung: { id: "h1", name: "HV" } })).toEqual({
      text: "Haus",
      href: "/wohnobjekte/w1",
      nurHausverwaltung: false,
    });
  });

  it("nur Hausverwaltung: „Hausverwaltung · Name“ statt „nicht zugeordnet“", () => {
    expect(emailZuordnung({ ...leer, hausverwaltung: { id: "h1", name: "Muster GmbH" } })).toEqual({
      text: "Hausverwaltung · Muster GmbH",
      href: "/hausverwaltungen/h1",
      nurHausverwaltung: true,
    });
  });

  it("weder Ort noch Hausverwaltung: null", () => {
    expect(emailZuordnung(leer)).toBeNull();
  });
});
