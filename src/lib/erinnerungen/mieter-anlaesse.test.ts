import { describe, expect, it } from "vitest";
import { ANLAESSE } from "./anlaesse";
import { FENSTER_MS, MAX_JE_TAG, MIETER_ANLAESSE, MIETER_ANLASS, mieterMitteilung, mitteilungFaellig, type MitteilungsLage } from "./mieter-anlaesse";

const regel = MIETER_ANLASS["schaden-neues"];
// Dienstag, 22.12.2026; Berlin = UTC + 1
const um = (zeit: string, tag = "22") => new Date(`2026-12-${tag}T${zeit}:00+01:00`);
const lage = (x: Partial<MitteilungsLage> = {}): MitteilungsLage => ({ neuAm: um("10:00"), mitgeteiltBis: null, zuletztAm: null, zahlAmTag: 0, ...x });
const faellig = (l: MitteilungsLage, jetzt: Date) => mitteilungFaellig(l, regel, jetzt);

describe("Mieter-Anlässe", () => {
  it("fester, neutraler Text; nur das Ziel ändert sich; keine Überschneidung mit den Anlässen der Verwaltung", () => {
    expect(mieterMitteilung("schaden-neues", "/mein/a/schaeden/b")).toEqual({ titel: "Neues zu Ihrer Meldung", text: "Zu Ihrer Schadensmeldung gibt es eine Neuigkeit.", ziel: "/mein/a/schaeden/b" });
    expect(MIETER_ANLAESSE).toEqual(["schaden-neues"]);
    expect(MIETER_ANLAESSE.filter((a) => (ANLAESSE as readonly string[]).includes(a))).toEqual([]);
  });

  it("Bündelung: erst fünf Minuten nach der letzten Änderung, je Eintrag höchstens alle 15 Minuten", () => {
    expect(faellig(lage(), um("10:04"))).toBe(false);
    expect(faellig(lage(), um("10:05"))).toBe(true);
    // zweite Änderung um 10:03: Es zählt die jüngste
    expect(faellig(lage({ neuAm: um("10:03") }), um("10:05"))).toBe(false);
    // mitgeteilt bis 10:00, neue Änderung um 10:07, letzte Mitteilung um 10:05
    const danach = lage({ neuAm: um("10:07"), mitgeteiltBis: um("10:00"), zuletztAm: um("10:05") });
    expect(faellig(danach, um("10:19"))).toBe(false);
    expect(faellig(danach, um("10:20"))).toBe(true);
    expect(faellig(lage({ mitgeteiltBis: um("10:00"), zuletztAm: um("10:05") }), um("12:00"))).toBe(false);
  });

  it("höchstens zehn je Mietverhältnis und Tag", () => {
    expect(faellig(lage({ zahlAmTag: MAX_JE_TAG - 1 }), um("11:00"))).toBe(true);
    expect(faellig(lage({ zahlAmTag: MAX_JE_TAG }), um("11:00"))).toBe(false);
  });

  it("Ruhezeit 21–7 Uhr deutscher Zeit, danach nachgeholt; nach zwei Tagen nicht mehr", () => {
    const spaet = lage({ neuAm: um("20:58") });
    expect(faellig(lage({ neuAm: um("20:50") }), um("20:59"))).toBe(true);
    expect(faellig(spaet, um("21:03"))).toBe(false);
    expect(faellig(spaet, um("06:59", "23"))).toBe(false);
    expect(faellig(spaet, um("07:00", "23"))).toBe(true);
    // Sommerzeit: 21:30 in Berlin ist 19:30 UTC
    expect(faellig(lage({ neuAm: new Date("2026-07-01T19:00:00Z") }), new Date("2026-07-01T19:30:00Z"))).toBe(false);
    expect(faellig(lage(), new Date(um("10:00").getTime() + FENSTER_MS + 1))).toBe(false);
  });
});
