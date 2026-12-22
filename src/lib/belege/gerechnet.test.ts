import { describe, expect, it } from "vitest";
import { gerechneteZeilen } from "./gerechnet";
import { baueJahresmappe } from "./mappe";
import { ORT_WE1, tag } from "./test-daten";
import { mappenCsv } from "./csv";

const reihe = { id: "r1", bezeichnung: "Kauf", bemessungCent: 15_000_000, satzBp: 200, beginn: tag("2024-04-01"), ende: null, ort: ORT_WE1 };
const verteilt = { id: "b1", betragCent: 900_000, datum: tag("2024-06-01"), verteilungJahre: 3, restAnsetzenJahr: null, beschreibung: "Fenster", ort: ORT_WE1 };

describe("Jahresmappe: gerechnete Zeilen (Paket „steuer“)", () => {
  it("AfA des Jahres und Teile verteilter Instandhaltung aus Vorjahren, voll, mit Vermerk", () => {
    const z = gerechneteZeilen(2025, [reihe], [verteilt]);
    expect(z.map((x) => [x.titel, x.cent])).toEqual([
      ["AfA Kauf", 300_000],
      ["Fenster (Teil 2/3 aus 2024)", 300_000],
    ]);
    expect(z[0].vermerk).toMatch(/^gerechnet, ohne Beleg: /);
    // im Jahr der Zahlung steht Teil 1 als Buchung, hier nichts
    expect(gerechneteZeilen(2024, [], [verteilt])).toEqual([]);
  });

  it("nur in der Sicht „steuerlich“ ohne Art-Filter; in der Übersicht.csv als eigene Gruppe", () => {
    const daten = { jahr: 2025, bereichTitel: "Alle", buchungen: [], abrechnungen: [], dokumente: [], hinweise: [], reihen: [reihe], verteilte: [verteilt] };
    const steuerlich = baueJahresmappe(daten, { sicht: "steuerlich", steuer: "alle", art: null });
    expect(steuerlich.gerechnet).toHaveLength(2);
    expect(baueJahresmappe(daten, { sicht: "angefallen", steuer: "alle", art: null }).gerechnet).toEqual([]);
    expect(baueJahresmappe(daten, { sicht: "steuerlich", steuer: "alle", art: "rechnung" }).gerechnet).toEqual([]);
    const csv = mappenCsv(steuerlich, () => "");
    expect(csv).toContain("Steuerlich gerechnet (ohne Beleg);31.12.2025;Abschreibung;AfA Kauf;Lindenhof · WE 1;;3000,00;ja;;;;gerechnet, ohne Beleg: 150.000,00 € × 2 % = 3.000,00 €");
  });
});
