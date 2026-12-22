import { describe, expect, it } from "vitest";
import { planeUebernahme, uebernahmeArt, type AbrechnungsKopf, type VorhandenerPosten } from "./uebernahme";
import type { AbrechnungsVorschlag } from "./vorschlag";

const tag = (s: string) => new Date(`${s}T00:00:00.000Z`);

const kopf: AbrechnungsKopf = {
  zeitraumVon: tag("2025-01-01"),
  zeitraumBis: tag("2025-12-31"),
  gesamtCent: null,
  umlagefaehigCent: null,
  nichtUmlagefaehigCent: null,
  vorauszahlungenCent: 180000,
  ergebnisCent: null,
  messdienst: null,
  co2KostenCent: null,
  co2AnteilVermieterProzent: null,
  co2AnteilVermieterCent: null,
  ruecklageZufuehrungCent: null,
  ruecklageEntnahmeCent: null,
};

const leer: AbrechnungsVorschlag = {
  art: null,
  dokumentArt: null,
  messdienst: null,
  co2KostenCent: null,
  co2AnteilVermieterProzent: null,
  co2AnteilVermieterCent: null,
  jahr: null,
  zeitraumVon: null,
  zeitraumBis: null,
  gesamtCent: null,
  umlagefaehigCent: null,
  nichtUmlagefaehigCent: null,
  vorauszahlungenCent: null,
  ergebnisCent: null,
  posten: [],
  hinweise: null,
};

const hausgeld: AbrechnungsVorschlag = {
  ...leer,
  art: "HAUSGELD",
  dokumentArt: "HAUSGELDABRECHNUNG",
  zeitraumVon: tag("2025-01-01"),
  zeitraumBis: tag("2025-12-31"),
  gesamtCent: 300000,
  umlagefaehigCent: 200000,
  nichtUmlagefaehigCent: 100000,
  vorauszahlungenCent: 280000,
  ergebnisCent: 20000,
  posten: [
    { bezeichnung: "Grundsteuer", betragCent: 200000, umlagefaehig: true, schluessel: null },
    { bezeichnung: "Verwaltung", betragCent: 100000, umlagefaehig: false, schluessel: null },
  ],
};

const heizkosten: AbrechnungsVorschlag = {
  ...leer,
  art: "NEBENKOSTEN",
  dokumentArt: "HEIZKOSTENABRECHNUNG",
  messdienst: "Metrona",
  co2KostenCent: 12000,
  co2AnteilVermieterProzent: "40",
  zeitraumVon: tag("2024-10-01"),
  gesamtCent: 90000,
  posten: [{ bezeichnung: "Heizung", betragCent: 90000, umlagefaehig: true, schluessel: "Verbrauch" }],
};

const p = (id: string, dokumentId: string | null, betragCent = 1000, umlagefaehig = true): VorhandenerPosten => ({
  id,
  bezeichnung: id,
  betragCent,
  umlagefaehig,
  schluessel: null,
  dokumentId,
});

describe("uebernahmeArt", () => {
  it("gesetzte Rolle vor erkannter; alte Ergebnisse mit Art gelten als Hausgeldabrechnung", () => {
    expect(uebernahmeArt("HEIZKOSTENABRECHNUNG", hausgeld)).toBe("HEIZKOSTEN");
    expect(uebernahmeArt(null, heizkosten)).toBe("HEIZKOSTEN");
    expect(uebernahmeArt(null, { ...hausgeld, dokumentArt: null })).toBe("HAUSGELD");
    expect(uebernahmeArt("BELEG", hausgeld)).toBe("NUR_POSTEN");
    expect(uebernahmeArt(null, leer)).toBe("NUR_POSTEN");
  });
});

describe("planeUebernahme", () => {
  it("Hausgeldabrechnung an NEBENKOSTEN: Zeitraum, Posten, Summen aus Posten; Vorauszahlungen des Mieters bleiben", () => {
    const plan = planeUebernahme("NEBENKOSTEN", kopf, [p("hand", null)], "hg", "HAUSGELDABRECHNUNG", hausgeld);
    expect(plan.art).toBe("HAUSGELD");
    expect(plan.entfernt).toEqual([]);
    expect(plan.rueckfrage).toBe(false);
    expect(plan.reihenfolge).toEqual([{ id: "hand" }, { neu: 0 }, { neu: 1 }]);
    expect(plan.kopf).toEqual({
      gesamtCent: 301000,
      umlagefaehigCent: 201000,
      nichtUmlagefaehigCent: 100000,
      ergebnisCent: 21000, // 201000 − 180000
    });
    expect(plan.aenderungen.map((a) => a.feld)).toEqual(["gesamtCent", "umlagefaehigCent", "nichtUmlagefaehigCent", "ergebnisCent"]);
  });

  it("Heizkostenabrechnung: Messdienst, CO2 und eigene Posten, sonst kein Kopf-Feld (kein Zeitraum)", () => {
    const vorhanden = [p("hg1", "hg", 200000), p("hg2", "hg", 100000, false)];
    const stand = { ...kopf, gesamtCent: 300000, umlagefaehigCent: 200000, nichtUmlagefaehigCent: 100000, ergebnisCent: 20000 };
    const plan = planeUebernahme("NEBENKOSTEN", stand, vorhanden, "hk", "HEIZKOSTENABRECHNUNG", heizkosten);
    expect(plan.kopf).toEqual({
      messdienst: "Metrona",
      co2KostenCent: 12000,
      co2AnteilVermieterProzent: "40",
      co2AnteilVermieterCent: 4800,
      gesamtCent: 390000,
      umlagefaehigCent: 290000,
      ergebnisCent: 290000 - 4800 - 180000,
    });
    expect(plan.reihenfolge).toEqual([{ id: "hg1" }, { id: "hg2" }, { neu: 0 }]);
    expect(plan.co2Fehler).toBeNull();
  });

  it("zweites Übernehmen ersetzt nur die eigenen Posten an ihrer Stelle und braucht eine Rückfrage", () => {
    const vorhanden = [p("hg1", "hg"), p("hk1", "hk"), p("hk2", "hk"), p("hand", null)];
    const plan = planeUebernahme("NEBENKOSTEN", kopf, vorhanden, "hk", "HEIZKOSTENABRECHNUNG", heizkosten);
    expect(plan.entfernt.map((x) => x.id)).toEqual(["hk1", "hk2"]);
    expect(plan.rueckfrage).toBe(true);
    expect(plan.reihenfolge).toEqual([{ id: "hg1" }, { neu: 0 }, { id: "hand" }]);
    expect(plan.bereitsUebernommen).toBe(false);
  });

  it("erkennt einen bereits übernommenen Vorschlag", () => {
    const stand = { ...kopf, messdienst: "Metrona", co2KostenCent: 12000, co2AnteilVermieterProzent: "40.00", co2AnteilVermieterCent: 4800 };
    const vorhanden = [{ id: "hk1", bezeichnung: "Heizung", betragCent: 90000, umlagefaehig: true, schluessel: "Verbrauch", dokumentId: "hk" }];
    const plan = planeUebernahme("HAUSGELD", { ...stand, gesamtCent: 90000, umlagefaehigCent: 90000, nichtUmlagefaehigCent: 0 }, vorhanden, "hk", null, heizkosten);
    expect(plan.aenderungen).toEqual([]);
    expect(plan.bereitsUebernommen).toBe(true);
  });

  it("ohne vorgeschlagene Posten bleiben alle Posten und Summen", () => {
    const vorhanden = [p("hk1", "hk")];
    const plan = planeUebernahme("NEBENKOSTEN", { ...kopf, gesamtCent: 1000 }, vorhanden, "hk", "HEIZKOSTENABRECHNUNG", { ...heizkosten, posten: [] });
    expect(plan.entfernt).toEqual([]);
    expect(plan.rueckfrage).toBe(false);
    expect(plan.kopf.gesamtCent).toBeUndefined();
    expect(plan.reihenfolge).toEqual([{ id: "hk1" }]);
  });

  it("andere Rollen übernehmen nur Posten", () => {
    const plan = planeUebernahme("NEBENKOSTEN", kopf, [], "b", "BELEG", hausgeld);
    expect(plan.art).toBe("NUR_POSTEN");
    expect(plan.kopf.zeitraumVon).toBeUndefined();
    expect(plan.kopf.messdienst).toBeUndefined();
    expect(plan.kopf.gesamtCent).toBe(300000);
  });

  it("HAUSGELD-Abrechnung: Vorauszahlungen des Eigentümers aus der Hausgeldabrechnung, CO2 ändert das Ergebnis nicht", () => {
    const hg = planeUebernahme("HAUSGELD", { ...kopf, vorauszahlungenCent: null }, [], "hg", "HAUSGELDABRECHNUNG", hausgeld);
    expect(hg.kopf).toMatchObject({ vorauszahlungenCent: 280000, gesamtCent: 300000, ergebnisCent: 20000 });
    const stand = { ...kopf, gesamtCent: 300000, vorauszahlungenCent: 280000, ergebnisCent: 20000 };
    const hk = planeUebernahme("HAUSGELD", stand, [], "hk", "HEIZKOSTENABRECHNUNG", { ...heizkosten, posten: [] });
    expect(hk.kopf.ergebnisCent).toBeUndefined();
    expect(hk.kopf.co2AnteilVermieterCent).toBe(4800);
  });

  it("Hausgeldabrechnung ohne Posten setzt die Summen aus dem Vorschlag", () => {
    const plan = planeUebernahme("NEBENKOSTEN", kopf, [], "hg", "HAUSGELDABRECHNUNG", { ...hausgeld, posten: [] });
    expect(plan.kopf).toMatchObject({ gesamtCent: 300000, umlagefaehigCent: 200000, ergebnisCent: 20000 });
  });

  it("ungültiger Zeitraum wird nicht übernommen; eingegebener CO2-Betrag hat Vorrang vor Prozent", () => {
    const plan = planeUebernahme("NEBENKOSTEN", kopf, [], "x", "HAUSGELDABRECHNUNG", {
      ...hausgeld,
      zeitraumVon: tag("2025-12-31"),
      zeitraumBis: tag("2025-01-01"),
    });
    expect(plan.kopf.zeitraumVon).toBeUndefined();
    const hk = planeUebernahme("NEBENKOSTEN", kopf, [], "hk", null, { ...heizkosten, posten: [], co2AnteilVermieterCent: 4700 });
    expect(hk.kopf.co2AnteilVermieterCent).toBe(4700);
  });

  it("meldet einen CO2-Anteil über den umlagefähigen Kosten", () => {
    const plan = planeUebernahme("NEBENKOSTEN", { ...kopf, umlagefaehigCent: 1000 }, [], "hk", null, { ...heizkosten, posten: [] });
    expect(plan.co2Fehler).toMatch(/umlagefähigen/);
  });
});

describe("Erhaltungsrücklage (Paket „steuer“)", () => {
  const v: AbrechnungsVorschlag = { ...leer, art: "HAUSGELD", dokumentArt: "HAUSGELDABRECHNUNG", ruecklageZufuehrungCent: 78_000, ruecklageEntnahmeCent: null };
  it("übernimmt die ausgewiesene Zuführung nur an Hausgeld-Abrechnungen; nicht Ausgewiesenes bleibt", () => {
    const plan = planeUebernahme("HAUSGELD", { ...kopf, ruecklageEntnahmeCent: 5_000 }, [], "d", null, v);
    expect(plan.kopf).toMatchObject({ ruecklageZufuehrungCent: 78_000 });
    expect(plan.kopf).not.toHaveProperty("ruecklageEntnahmeCent");
    expect(planeUebernahme("NEBENKOSTEN", kopf, [], "d", null, v).kopf).not.toHaveProperty("ruecklageZufuehrungCent");
  });
});
