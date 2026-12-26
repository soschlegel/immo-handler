// Paket „konto“: Die Datenschutzerklärung nennt den Kontoabgleich (was eingelesen, was gespeichert, wie lange,
// IBAN nur als Schlüssel mit Maske, Namen Dritter nur in offenen Vorschlägen) – auch für Mieter.

import { describe, expect, it } from "vitest";
import { datenschutzAbschnitte } from "./datenschutz";
import type { RechtlicherKontext } from "./kontext";

const ohne: RechtlicherKontext = { betreiber: null, anmeldewege: ["GitHub"], gmail: null, versand: null, ki: null };

describe("Datenschutz: Kontoabgleich", () => {
  it("nennt Umfang, Speicherung und Frist", () => {
    const text = JSON.stringify(datenschutzAbschnitte(ohne).map((a) => [a.titel, a.absaetze, a.punkte].map((x) => (typeof x === "string" ? x : JSON.stringify(x ?? "")))));
    expect(text).toContain("Kontoumsätze (Kontoabgleich)");
    expect(text).toContain("Die Datei selbst wird nicht gespeichert");
    expect(text).toContain("höchstens 90 Tage");
    expect(text).toContain("nie im Klartext");
    expect(text).toContain("merkt sie sich Ihre IBAN nur als Schlüssel");
  });
});
