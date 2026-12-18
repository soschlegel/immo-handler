import { describe, expect, it } from "vitest";
import { formularDaten } from "./formular-daten";

describe("formularDaten", () => {
  it("übernimmt einfache Felder und baut Listen", () => {
    expect(
      formularDaten([
        ["beginn", "2024-01-01"],
        ["mieter.1.name", "B"],
        ["mieter.0.name", "A"],
        ["mieter.0.email", "a@example.com"],
        ["mieter.5.name", "C"],
      ]),
    ).toEqual({
      beginn: "2024-01-01",
      mieter: [{ name: "A", email: "a@example.com" }, { name: "B" }, { name: "C" }],
    });
  });
  it("ignoriert Dateien", () => {
    expect(formularDaten([["datei", new Blob(["x"]) as File]])).toEqual({});
  });
});
