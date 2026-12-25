import { describe, expect, it } from "vitest";
import { leseAngaben, type AngabenAnmietung, type AngabenEntscheidung } from "./angaben";
import { FRAGE, frageSchwelle } from "./fragen";
import { ablaufText, LEERE_EINSTELLUNGEN } from "./link";
import { nachweisFrist } from "./regeln";
import { KEINE_ANGABE, selbstauskunft, type SelbstauskunftQuelle } from "./selbstauskunft";

const zeit = { linkVom: new Date("2026-12-01T09:00:00Z"), gespeichertAm: new Date("2026-12-05T11:30:00Z"), fassungen: 2 };
const b = (json: object) => leseAngaben("ANMIETUNG", json)!.daten as AngabenAnmietung;
const c = (json: object) => leseAngaben("ENTSCHEIDUNG", json)!.daten as AngabenEntscheidung;
const basis: SelbstauskunftQuelle = { mietsache: "Wohnung Seeweg 1, 12345 Berlin", anmietung: null, entscheidung: null, nachweise: [] };
const antwort = (q: SelbstauskunftQuelle, frage: string) => selbstauskunft(q)!.abschnitte.flatMap((a) => a.zeilen).find(([f]) => f === frage)?.[1];

describe("Selbstauskunft als Niederschrift", () => {
  it("ohne Antworten zur Anmietung oder nach der Entscheidung gibt es keine", () => {
    expect(selbstauskunft(basis)).toBeNull();
  });

  it("jede gestellte Frage mit Antwort oder „keine Angabe“, nicht gestellte fehlen", () => {
    const q = { ...basis, anmietung: { ...zeit, daten: b({ personen: [{ vorname: "Mara", name: "Muster", beruf: "Gärtnerin" }], schwelleErreicht: true, insolvenz: false }), einstellungen: { ...LEERE_EINSTELLUNGEN, schwelleCent: 249000 } } };
    expect(antwort(q, frageSchwelle(249000))).toBe("ja");
    expect(antwort(q, FRAGE.insolvenz)).toBe("nein");
    expect(antwort(q, FRAGE.raeumungstitel)).toBe(KEINE_ANGABE);
    expect(antwort(q, "Derzeitiger Arbeitgeber")).toBe(KEINE_ANGABE);
    expect(antwort(q, FRAGE.haustiere)).toBeUndefined();
    expect(antwort(q, "Frage nach Haustieren")).toBe("nicht gestellt");
    expect(selbstauskunft(q)).toMatchObject({ titel: "Selbstauskunft vom 05.12.2026" });
  });

  it("nach dem Betrag gefragt, mehrere Personen; zahlt eine öffentliche Stelle, entfällt die Frage", () => {
    const einstellungen = { ...LEERE_EINSTELLUNGEN, einkommenArt: "BETRAG" as const, haustiereFragen: true };
    const personen = [{ vorname: "Mara", name: "Muster", einkommenCent: 210000 }, { vorname: "Kim", name: "Muster" }];
    const q = { ...basis, anmietung: { ...zeit, daten: b({ personen, haustiere: true, haustiereWelche: "Dackel" }), einstellungen } };
    expect(antwort(q, `1. Person: ${FRAGE.einkommenBetrag}`)).toMatch(/^2\.100,00/);
    expect(antwort(q, `2. Person: ${FRAGE.einkommenBetrag}`)).toBe(KEINE_ANGABE);
    expect(antwort(q, "Welche Tiere?")).toBe("Dackel");
    expect(antwort({ ...q, anmietung: { ...q.anmietung, daten: b({ personen, oeffentlicheStelle: true }) } }, `1. Person: ${FRAGE.einkommenBetrag}`)).toContain("entfallen");
  });

  it("nach der Entscheidung: Vertragsdaten, Folgefragen nur wenn gestellt, Nachweise mit Zeitpunkt; Datum der letzten Angabe", () => {
    const entscheidung = { ...zeit, gespeichertAm: new Date("2026-12-09T11:30:00Z"), daten: c({ personen: [{ vorname: "Mara", name: "Muster", anrede: "FRAU", geburtsdatum: "1990-05-06" }], verzugLaenger: true, gruende: "Neue Stelle" }), einstellungen: LEERE_EINSTELLUNGEN };
    const q: SelbstauskunftQuelle = { ...basis, anmietung: { ...zeit, daten: b({}), einstellungen: LEERE_EINSTELLUNGEN }, entscheidung, nachweise: [{ art: "BONITAET", hochgeladenAm: new Date("2026-12-09T11:40:00Z") }] };
    expect(selbstauskunft(q)!.titel).toBe("Selbstauskunft vom 09.12.2026");
    expect(antwort(q, "Geburtsdatum")).toBe("06.05.1990");
    expect(antwort(q, FRAGE.gruende)).toBe("Neue Stelle");
    expect(antwort(q, FRAGE.kuendigungWelche)).toBeUndefined();
    expect(antwort(q, "Bonitätsnachweis")).toMatch(/^hochgeladen am 09\.12\.2026/);
  });
});

describe("Nur Prüfangaben (Paket „ansicht“)", () => {
  it("Bankverbindung und Notfallkontakt stehen nie in der Niederschrift", () => {
    const daten = c({ personen: [{ vorname: "Mara", name: "Muster" }], iban: "DE02120300000000202051", kontoinhaber: "KONTO-MARA", notfallName: "NOTFALL-KIM", notfallBeziehung: "SCHWESTER", notfallTelefon: "0341 998877" });
    expect(daten).toMatchObject({ iban: "DE02120300000000202051", notfallName: "NOTFALL-KIM" });
    const schrift = selbstauskunft({ ...basis, entscheidung: { ...zeit, daten, einstellungen: LEERE_EINSTELLUNGEN } })!;
    expect(JSON.stringify(schrift).replace(/\s/g, "")).not.toMatch(/DE0212|202051|KONTO-MARA|NOTFALL-KIM|SCHWESTER|998877/);
    expect(schrift.abschnitte.flatMap((a) => a.zeilen.map(([f]) => f)).join()).not.toMatch(/IBAN|Kontoinhaber|Notfall/);
  });
});

describe("Fristen der Links und Nachweise", () => {
  it("Löschdatum ein Jahr nach Mietbeginn, auch am 29. Februar", () => {
    expect(nachweisFrist(new Date("2027-02-01"))).toEqual(new Date("2028-02-01"));
    expect(nachweisFrist(new Date("2028-02-29"))).toEqual(new Date("2029-02-28"));
  });

  it("Ablauf in Kalendertagen", () => {
    const jetzt = new Date("2026-12-10T20:00:00Z");
    expect(["2026-12-10T19:00:00Z", "2026-12-10T22:30:00Z", "2026-12-11T08:00:00Z", "2026-12-15T08:00:00Z"].map((t) => ablaufText(new Date(t), jetzt))).toEqual(["abgelaufen", "läuft heute ab", "läuft morgen ab", "läuft in 5 Tagen ab"]);
  });
});
