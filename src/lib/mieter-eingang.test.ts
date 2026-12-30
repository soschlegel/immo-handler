import { describe, expect, it } from "vitest";
import { eingangGrenzen } from "./mieter-eingang";

const MB = 1024 * 1024;

describe("Grenzen für den Eingang des Mieter-Images", () => {
  it("nimmt ganze MB aus den Variablen", () => {
    expect(eingangGrenzen({ MIETER_EINGANG_MAX_MB: " 500 ", MIETER_EINGANG_MAX_MB_JE_ABSENDER: "60" })).toEqual({ gesamtBytes: 500 * MB, jeAbsenderBytes: 60 * MB });
  });

  it("leer, 0 oder unlesbar ergibt die Vorgabe, nie „ohne Grenze“", () => {
    const vorgabe = { gesamtBytes: 1000 * MB, jeAbsenderBytes: 100 * MB };
    for (const w of [undefined, "", "0", "-5", "viel"]) expect(eingangGrenzen({ MIETER_EINGANG_MAX_MB: w, MIETER_EINGANG_MAX_MB_JE_ABSENDER: w })).toEqual(vorgabe);
  });
});
