// Datenbank-Test (Paket „luecken“): „Was steht an“, Glocke und Wochenübersicht zeigen zum selben Anlass nicht Frist und Aufgabe
// nebeneinander. Je Anlass; die Aufgabe bleibt in der Aufgabenliste und kommt zurück, wenn die gerechnete Frist entfällt.

import { describe, expect, it } from "vitest";
import { doppelteZuFristen } from "@/lib/mietverhaeltnis/offene-punkte";
import { leseEinstellungen } from "@/lib/erinnerungen/einstellungen";
import type { AuszugSchritt } from "@/lib/kuendigung/aufgaben";
import { WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";
import { db } from "@/server/db";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { listeMeineErinnerungen, zaehleMeineErinnerungen } from "@/server/dienste/erinnerungen";
import { interessentenBestand } from "@/server/dienste/interessenten-test-hilfe";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { nebenkostenFristen } from "@/server/dienste/nebenkosten-fristen";
import { zaehleObjektReiter } from "@/server/dienste/objekt-reiter";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { fuehreErinnerungslaufAus } from "./lauf";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
// letzter Tag der Abrechnungsfrist für 2025 (Donnerstag), 11 Uhr deutscher Zeit; danach Neujahr und der Montag darauf
const SILVESTER = new Date("2026-12-31T10:00:00Z");
const NEUJAHR = new Date("2027-01-01T10:00:00Z");
const MONTAG = new Date("2026-12-28T10:00:00Z");

describe.skipIf(!hatTestDatenbank)("Erinnerungen ohne Doppel (Datenbank)", () => {
  const n = mitNutzern();

  async function aufbau(kaution: string | null) {
    const ad = n.admin.sitzung;
    const { w1, w2, objekt } = await interessentenBestand(ad);
    const mv = await legeMietverhaeltnisAn(ad, w1.id, { beginn: "2025-01-01", ende: "2025-12-31", kaltmiete: "600", nebenkostenVorauszahlung: "100", ...(kaution ? { kaution } : {}), kontoAb: "2026-12-01", mieter: [{ name: "Mara Muster" }] });
    const aufgabe = (titel: string, faelligAm: string, schritt: { auszugSchritt: AuszugSchritt } | { einzugSchritt: string } | object = {}) =>
      db.aufgabe.create({ data: { titel, wohnungId: w1.id, mietverhaeltnisId: mv.id, faelligAm: tag(faelligAm), ...schritt } });
    const laufe = (jetzt: Date) => fuehreErinnerungslaufAus({ jetzt, ohneVersand: true });
    const aktiv = async () => (await listeMeineErinnerungen(ad)).filter((h) => h.anlass !== "woche").map((h) => (h.anlass === "aufgabe" ? h.titel : h.anlass)).sort();
    const offeneAufgaben = async () => (await listeAufgaben(ad, { status: "offen" })).eintraege.map((a) => a.titel).sort();
    const schalte = (anlaesse: Record<string, boolean>) => {
      const e = leseEinstellungen(null);
      return db.user.update({ where: { id: n.admin.id }, data: { erinnerungsEinstellungen: { ...e, anlaesse: { ...e.anlaesse, ...anlaesse } } } });
    };
    return { ad, w1, w2, objekt, mv, aufgabe, laufe, aktiv, offeneAufgaben, schalte };
  }

  it("Kaution: nur die Frist; abgeschaltet kommt die Aufgabe zurück, auch ein zweites Mal", async () => {
    const { ad, aufgabe, laufe, aktiv, offeneAufgaben, schalte } = await aufbau("1000");
    await aufgabe("Kaution abrechnen", "2026-03-31", { auszugSchritt: "KAUTION" });
    await aufgabe("Kaution bar holen", "2026-03-31");
    // Vor dem Paket standen beide da: Der Hinweis zur Aufgabe wird zurückgezogen.
    await schalte({ kaution: false, nebenkosten: false });
    await laufe(MONTAG);
    expect(await aktiv()).toEqual(["Kaution abrechnen", "Kaution bar holen"]);
    await schalte({ nebenkosten: false });
    await db.kaution.deleteMany();
    await laufe(MONTAG);
    // ohne Eingang gilt die Frist nur sechs Monate; mit Guthaben bleibt sie
    expect(await aktiv()).toEqual(["Kaution abrechnen", "Kaution bar holen"]);
    const mv = await db.mietverhaeltnis.findFirstOrThrow();
    await db.kautionsbewegung.create({ data: { mietverhaeltnisId: mv.id, datum: tag("2025-01-01"), art: "EINZAHLUNG", betragCent: 100_000 } });
    await laufe(MONTAG);
    expect(await aktiv()).toEqual(["Kaution bar holen", "kaution-abrechnen"]);
    expect(await offeneAufgaben()).toEqual(["Kaution abrechnen", "Kaution bar holen"]);
    // Glocke und Wochenübersicht zählen dieselben Hinweise
    const woche = await db.erinnerung.findFirstOrThrow({ where: { nutzerId: n.admin.id, anlass: "woche" } });
    expect(woche.daten).toMatchObject({ faellig: 2, anzahl: 2 });
    expect(await zaehleMeineErinnerungen(ad)).toBe(3);
    await schalte({ kaution: false, nebenkosten: false });
    await laufe(MONTAG);
    expect(await aktiv()).toEqual(["Kaution abrechnen", "Kaution bar holen"]);
  });

  it("Nebenkosten: nur mit demselben Termin; nach Ablauf der Frist steht die Aufgabe da", async () => {
    const { aufgabe, laufe, aktiv, offeneAufgaben } = await aufbau(null);
    await aufgabe("Nebenkosten abrechnen", "2026-12-31", { auszugSchritt: "NEBENKOSTEN" });
    await aufgabe("Nebenkosten anderes Jahr", "2025-12-31", { auszugSchritt: "NEBENKOSTEN" });
    await laufe(SILVESTER);
    expect(await aktiv()).toEqual(["Nebenkosten anderes Jahr", "nebenkosten"]);
    expect(await offeneAufgaben()).toEqual(["Nebenkosten abrechnen", "Nebenkosten anderes Jahr"]);
    await laufe(NEUJAHR);
    expect(await aktiv()).toEqual(["Nebenkosten abrechnen", "Nebenkosten anderes Jahr"]);
  });

  // Paket „luecken2“: Karte „Nebenkostenabrechnungen offen“ neben „Offene Aufgaben“; die Seite ruft dieselben Funktionen.
  it("Startseite: Aufgabe nur ausgelassen, wenn ihre Frist daneben steht; Zahl und Liste passen zusammen", async () => {
    const { ad, w2, aufgabe, objekt } = await aufbau(null);
    const fremd = await legeMietverhaeltnisAn(ad, w2.id, { beginn: "2020-01-01", ende: "2020-12-31", kaltmiete: "500", mieter: [{ name: "Otto Ohne" }] });
    await aufgabe("Nebenkosten abrechnen", "2026-12-31", { auszugSchritt: "NEBENKOSTEN" });
    await aufgabe("Nebenkosten anderes Jahr", "2025-12-31", { auszugSchritt: "NEBENKOSTEN" });
    await aufgabe("Kaution abrechnen", "2026-12-31", { auszugSchritt: "KAUTION" });
    await aufgabe("Eigene Aufgabe", "2026-12-31");
    // gleicher Schritt und Termin, aber ein Mietverhältnis ohne Frist bzw. gar keines
    await db.aufgabe.create({ data: { titel: "Anderes Mietverhältnis", wohnungId: w2.id, mietverhaeltnisId: fremd.id, auszugSchritt: "NEBENKOSTEN", faelligAm: tag("2026-12-31") } });
    await db.aufgabe.create({ data: { titel: "Am Objekt", wohnobjektId: objekt.id, faelligAm: tag("2026-12-31") } });
    const fristen = await nebenkostenFristen(ad, tag("2026-12-31"));
    expect(fristen).toHaveLength(1);
    const karte = await listeAufgaben(ad, { status: "offen", proSeite: 5, ohneAnlaesse: doppelteZuFristen(fristen) });
    expect(karte.eintraege.map((a) => a.titel).sort()).toEqual(["Am Objekt", "Anderes Mietverhältnis", "Eigene Aufgabe", "Kaution abrechnen", "Nebenkosten anderes Jahr"]);
    expect(karte.gesamt).toBe(5);
    // ohne Fristen (Nebenkosten ausgeblendet oder Frist entfallen) steht die Aufgabe wieder da
    expect((await listeAufgaben(ad, { status: "offen", ohneAnlaesse: doppelteZuFristen([]) })).gesamt).toBe(6);

    // Die Übersicht am Wohnobjekt nennt keine Fristen und nur Aufgaben am Objekt selbst: Aufgaben zum Auszug hängen immer an der Einheit.
    const amObjekt = await listeAufgaben(ad, { ort: { art: "wohnobjekt", id: objekt.id }, status: "offen" });
    expect(amObjekt.eintraege.map((a) => a.titel)).toEqual(["Am Objekt"]);
    expect((await zaehleObjektReiter(ad, objekt.id)).offeneVorgaenge).toBe(1);
  });

  it("Wohnungsgeberbestätigung: kein gerechneter Hinweis, die Aufgabe steht genau einmal da", async () => {
    const { aufgabe, laufe, aktiv } = await aufbau(null);
    await aufgabe("Wohnungsgeberbestätigung ausstellen", "2026-12-20", { einzugSchritt: WGB_SCHRITT });
    await laufe(NEUJAHR);
    expect(await aktiv()).toEqual(["Wohnungsgeberbestätigung ausstellen"]);
  });
});
