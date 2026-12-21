import { describe, expect, it } from "vitest";
import { bestaetigungsHinweis } from "./email-bestaetigung-hinweis";

describe("Hinweis auf unbestätigte E-Mail-Adressen", () => {
  it("nur für ADMIN und nur bei mindestens einer Adresse", () => {
    expect(bestaetigungsHinweis(0, true)).toBeNull();
    expect(bestaetigungsHinweis(3, false)).toBeNull();
    expect(bestaetigungsHinweis(1, true)).toContain("1 E-Mail-Adresse wartet");
    expect(bestaetigungsHinweis(2, true)).toContain("2 E-Mail-Adressen warten");
  });
});
