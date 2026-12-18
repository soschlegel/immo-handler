import { describe, expect, it } from "vitest";
import {
  base32Dekodieren,
  base32Kodieren,
  erzeugeTotpGeheimnis,
  erzeugeWiederherstellungsCode,
  hashWiederherstellungsCode,
  hotp,
  otpauthAdresse,
  pruefeTotp,
  siehtAusWieWiederherstellungsCode,
  zeitschritt,
} from "./totp";

// RFC 6238, Anhang B (SHA-1, Schlüssel „12345678901234567890“, 8 Stellen).
const RFC_SCHLUESSEL = Buffer.from("12345678901234567890", "ascii");
const RFC_VEKTOREN: [number, string][] = [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
];

describe("TOTP nach RFC 6238", () => {
  it.each(RFC_VEKTOREN)("Testvektor T=%i → %s", (sekunden, erwartet) => {
    expect(hotp(RFC_SCHLUESSEL, zeitschritt(sekunden * 1000), 8)).toBe(erwartet);
  });

  it("6 Stellen sind die letzten 6 der 8-stelligen Werte", () => {
    for (const [sekunden, erwartet] of RFC_VEKTOREN) {
      expect(hotp(RFC_SCHLUESSEL, zeitschritt(sekunden * 1000))).toBe(erwartet.slice(2));
    }
  });

  it("Base32 hin und zurück; Geheimnis hat 160 Bit", () => {
    expect(base32Kodieren(RFC_SCHLUESSEL)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Dekodieren("gezd gnbv gy3t qojq gezd gnbv gy3t qojq")).toEqual(RFC_SCHLUESSEL);
    const g = erzeugeTotpGeheimnis();
    expect(g).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Dekodieren(g)).toHaveLength(20);
    expect(() => base32Dekodieren("01!")).toThrow();
  });

  it("Zeitfenster ±1 Schritt, nicht weiter", () => {
    const g = base32Kodieren(RFC_SCHLUESSEL);
    const jetzt = 1_111_111_111_000;
    const s = zeitschritt(jetzt);
    const code = (schritt: number) => hotp(RFC_SCHLUESSEL, schritt);
    expect(pruefeTotp(g, code(s), jetzt)).toBe(s);
    expect(pruefeTotp(g, code(s - 1), jetzt)).toBe(s - 1);
    expect(pruefeTotp(g, code(s + 1), jetzt)).toBe(s + 1);
    expect(pruefeTotp(g, code(s - 2), jetzt)).toBeNull();
    expect(pruefeTotp(g, code(s + 2), jetzt)).toBeNull();
    expect(pruefeTotp(g, ` ${code(s).slice(0, 3)} ${code(s).slice(3)} `, jetzt)).toBe(s);
    expect(pruefeTotp(g, "12345", jetzt)).toBeNull();
    expect(pruefeTotp(g, "abcdef", jetzt)).toBeNull();
  });

  it("Wiederverwendung: Schritte bis zum zuletzt benutzten gelten nicht mehr", () => {
    const g = base32Kodieren(RFC_SCHLUESSEL);
    const jetzt = 1_234_567_890_000;
    const s = zeitschritt(jetzt);
    const c = hotp(RFC_SCHLUESSEL, s);
    expect(pruefeTotp(g, c, jetzt, null)).toBe(s);
    expect(pruefeTotp(g, c, jetzt, s)).toBeNull();
    expect(pruefeTotp(g, hotp(RFC_SCHLUESSEL, s - 1), jetzt, s)).toBeNull();
    expect(pruefeTotp(g, hotp(RFC_SCHLUESSEL, s + 1), jetzt, s)).toBe(s + 1);
  });

  it("otpauth-Adresse mit Aussteller, Algorithmus, Stellen und Periode", () => {
    const a = otpauthAdresse("ABCDEF", "mieterin@example.com");
    expect(a).toBe(
      "otpauth://totp/Immobilienverwaltung%3Amieterin%40example.com?secret=ABCDEF&issuer=Immobilienverwaltung&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("Wiederherstellungscodes", () => {
  it("Form, Zufall und Hash unabhängig von Schreibweise", () => {
    const codes = new Set(Array.from({ length: 50 }, erzeugeWiederherstellungsCode));
    expect(codes.size).toBe(50);
    for (const c of codes) {
      expect(c).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
      expect(siehtAusWieWiederherstellungsCode(c)).toBe(true);
    }
    const c = [...codes][0];
    expect(hashWiederherstellungsCode(c)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashWiederherstellungsCode(c.toUpperCase().replace(/-/g, " "))).toBe(hashWiederherstellungsCode(c));
    expect(hashWiederherstellungsCode(c)).not.toContain(c.replace(/-/g, ""));
    expect(siehtAusWieWiederherstellungsCode("123456")).toBe(false);
  });
});
