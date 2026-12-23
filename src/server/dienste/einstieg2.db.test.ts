// Paket „einstieg2“ gegen DATABASE_URL_TEST: „Konto geführt ab“ beim Anlegen und Ändern (Mietkonto, Rückstände,
// Mahnwesen, Erinnerungen), „Was steht an“ beim ersten Aufruf, Zuordnung gleich beim Einladen, neue Prüfungen unter
// Einrichten (Wohnobjekt ohne Eigentümer, Vermieter ohne Bankverbindung, Zugang ohne Zuordnung), kein Vorschlag einer
// neuen Vorauszahlung bei eingetragenem Ende.

import { describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeAbrechnungAn } from "./abrechnungen";
import { holeEigentumAmOrt, setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { holeEinrichtung, ladeErsteSchritte } from "./einrichtung";
import { aktualisiereMeineErinnerungenVorgemerkt, listeMeineErinnerungen } from "./erinnerungen";
import { holeMahnStand } from "./mahnwesen";
import { holeMietkonto, listeMietrueckstaende } from "./mietkonto";
import { setzeKontoAb } from "./mietkonto-altbestand";
import { aendereMietverhaeltnis, beendeMietverhaeltnis, holeMietverhaeltnis, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { erstelleNebenkostenabrechnung, holeNebenkostenStand, uebernimmNeueVorauszahlung } from "./nebenkosten";
import { ladeEin, listePersonen } from "./nutzer";
import { hatTestDatenbank } from "./test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { holeZugang } from "./zugang";

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Erster des Monats vor `n` Monaten. */
const monatsErsterVor = (n: number) => {
  const h = heute();
  return iso(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - n, 1)));
};
const MIETER = [{ name: "Nina Nachtrag", email: "nina@example.com" }];

describe.skipIf(!hatTestDatenbank)("Paket „einstieg2“ (Datenbank)", () => {
  const n = mitNutzern();

  async function einheit(name = "Nachtraghaus") {
    const o = await legeWohnobjektAn(n.editor.sitzung, { name, strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(n.editor.sitzung, o.id, { bezeichnung: "WE 1" });
    return { o, w };
  }

  it("Beginn vor zwei Jahren ohne Startpunkt: alle Monate seit Mietbeginn offen (Befund nachgestellt)", async () => {
    const { w } = await einheit();
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, w.id, { beginn: monatsErsterVor(24), kaltmiete: "500", mieter: MIETER });
    const { konto } = await holeMietkonto(n.viewer.sitzung, mv.id);
    expect(konto!.posten).toHaveLength(25);
    expect(konto!.rueckstandCent).toBeGreaterThanOrEqual(24 * 50_000);
    expect((await listeMietrueckstaende(n.viewer.sitzung)).map((r) => r.id)).toContain(mv.id);
  });

  it("Anlegen mit „Konto führen ab“ (laufender Monat): alte Monate erscheinen nicht – nicht im Konto, nicht in Rückständen, nicht im Mahnwesen, nicht in Erinnerungen", async () => {
    const { w } = await einheit();
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, w.id, { beginn: monatsErsterVor(24), kaltmiete: "500", mieter: MIETER, kontoAb: iso(heute()) });
    const gespeichert = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } });
    expect(iso(gespeichert.kontoAb!)).toBe(monatsErsterVor(0));
    expect(gespeichert.kontoAnfangssaldoCent).toBe(0);
    const { konto } = await holeMietkonto(n.viewer.sitzung, mv.id);
    expect(konto!.posten.map((p) => p.schluessel)).toEqual([monatsErsterVor(0).slice(0, 7)]);
    // höchstens der laufende Monat kann rückständig sein, nie die 24 Monate davor
    expect(konto!.rueckstandCent).toBeLessThanOrEqual(50_000);
    const mahn = await holeMahnStand(n.viewer.sitzung, mv.id);
    expect(mahn.konto!.rueckstandCent).toBeLessThanOrEqual(50_000);
    expect(iso(mahn.konto!.kontoAb!)).toBe(monatsErsterVor(0));
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "anlegen", objektId: mv.id } });
    expect(audit.details).toMatchObject({ kontoAb: expect.stringMatching(/^01\./), anfangssaldoCent: 0 });

    // Erinnerung zum Rückstand nennt höchstens den laufenden Monat
    await aktualisiereMeineErinnerungenVorgemerkt(n.editor.sitzung);
    const rueck = (await listeMeineErinnerungen(n.editor.sitzung)).filter((h) => h.anlass === "rueckstand");
    for (const h of rueck) expect(h.text ?? "").not.toMatch(new RegExp(`${monatsErsterVor(24).slice(0, 4)}`));
  });

  it("Anfangsstand, „ab Mietbeginn“, Startpunkt im Monat des Beginns; Bearbeiten ohne die Felder behält den Startpunkt", async () => {
    const { w } = await einheit();
    const mv = await legeMietverhaeltnisAn(n.editor.sitzung, w.id, { beginn: monatsErsterVor(30), ende: monatsErsterVor(14), kaltmiete: "400", mieter: MIETER, kontoAb: "", kontoAnfangssaldo: "120" });
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } })).kontoAb).toBeNull();
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } })).kontoAnfangssaldoCent).toBe(0);

    const w2 = await legeWohnungAn(n.editor.sitzung, w.wohnobjektId, { bezeichnung: "WE 2" });
    const mv2 = await legeMietverhaeltnisAn(n.editor.sitzung, w2.id, { beginn: monatsErsterVor(6), kaltmiete: "400", mieter: MIETER, kontoAb: monatsErsterVor(1), kontoAnfangssaldo: "−50,00" });
    let g = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv2.id } });
    expect([iso(g.kontoAb!), g.kontoAnfangssaldoCent]).toEqual([monatsErsterVor(1), -5_000]);
    // Bearbeiten über das Formular (ohne die Felder) lässt beides stehen
    const m = await holeMietverhaeltnis(n.editor.sitzung, mv2.id);
    await aendereMietverhaeltnis(n.editor.sitzung, mv2.id, m.version, { beginn: monatsErsterVor(6), kaltmiete: "410", mieter: m.mieter });
    g = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv2.id } });
    expect([iso(g.kontoAb!), g.kontoAnfangssaldoCent, g.kaltmieteCent]).toEqual([monatsErsterVor(1), -5_000, 41_000]);
    // nur der Anfangsstand geändert: Startpunkt bleibt
    await aendereMietverhaeltnis(n.editor.sitzung, mv2.id, g.version, { beginn: monatsErsterVor(6), kaltmiete: "410", mieter: m.mieter, kontoAnfangssaldo: "75" });
    g = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv2.id } });
    expect([iso(g.kontoAb!), g.kontoAnfangssaldoCent]).toEqual([monatsErsterVor(1), 7_500]);
    // Startpunkt im Monat des Beginns → ab Mietbeginn, Anfangsstand entfällt; nachträglich wie bisher über setzeKontoAb
    await aendereMietverhaeltnis(n.editor.sitzung, mv2.id, g.version, { beginn: monatsErsterVor(6), kaltmiete: "410", mieter: m.mieter, kontoAb: monatsErsterVor(6) });
    g = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv2.id } });
    expect([g.kontoAb, g.kontoAnfangssaldoCent]).toEqual([null, 0]);
    await setzeKontoAb(n.editor.sitzung, mv2.id, g.version, { kontoAb: monatsErsterVor(0), anfangssaldo: "10" });
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv2.id } })).kontoAnfangssaldoCent).toBe(1_000);
    // falscher Betrag: Feldfehler am Feld
    await expect(legeMietverhaeltnisAn(n.editor.sitzung, w2.id, { beginn: monatsErsterVor(40), ende: monatsErsterVor(35), kaltmiete: "1", mieter: MIETER, kontoAb: monatsErsterVor(37), kontoAnfangssaldo: "zwölf" })).rejects.toMatchObject({
      feldFehler: { kontoAnfangssaldo: expect.any(String) },
    });
    // Betrachter darf nicht
    await expect(legeMietverhaeltnisAn(n.viewer.sitzung, w2.id, { beginn: monatsErsterVor(40), kaltmiete: "1", mieter: MIETER, kontoAb: monatsErsterVor(0) })).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("„Was steht an“: beim ersten Aufruf (neues Konto trägt den Merker) einmal abgleichen (ohne Mitteilung), danach nicht mehr; nur eigene Web-Sitzung", async () => {
    const { w } = await einheit();
    await db.aufgabe.create({ data: { wohnungId: w.id, titel: "Rauchmelder prüfen", faelligAm: plusTage(heute(), -1) } });
    expect(await db.erinnerung.count({ where: { nutzerId: n.editor.id } })).toBe(0);
    expect(await aktualisiereMeineErinnerungenVorgemerkt(n.editor.sitzung)).toBe(true);
    const liste = await listeMeineErinnerungen(n.editor.sitzung);
    expect(liste.some((h) => h.anlass === "aufgabe")).toBe(true);
    // Paket „nachzug2“: ohne Mitteilung entstanden, gilt als zugestellt (der Worker sendet nichts nach)
    expect(await db.erinnerung.count({ where: { nutzerId: n.editor.id, gesendetAm: null } })).toBe(0);
    // zweiter Aufruf: nichts mehr (den Rest macht der Lauf im Worker; Paket „nachzug“: Merker ist gelöscht)
    await db.aufgabe.create({ data: { wohnungId: w.id, titel: "Dachrinne", faelligAm: plusTage(heute(), -1) } });
    expect(await aktualisiereMeineErinnerungenVorgemerkt(n.editor.sitzung)).toBe(false);
    expect((await listeMeineErinnerungen(n.editor.sitzung)).filter((h) => h.anlass === "aufgabe")).toHaveLength(1);
    const key: Akteur = { art: "key", nutzer: n.editor.sitzung.nutzer, scope: "WRITE", keyPraefix: "t" };
    await expect(aktualisiereMeineErinnerungenVorgemerkt(key)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Einladen mit Zuordnung: Eigentümer und Freigabe gelten ab der ersten Anmeldung; ohne Zuordnung markiert", async () => {
    const admin = n.admin.sitzung;
    const E = await legeEigentuemerAn(admin, { name: "Eva Eigen", anschrift: "Eigenweg 1" });
    const eigen = await legeWohnobjektAn(admin, { name: "Evas Haus", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    const frei = await legeWohnobjektAn(admin, { name: "Freigegebenes Haus", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    await setzeEigentumsanteile(admin, { wohnobjektId: eigen.id }, "", [{ eigentuemerId: E.id, anteil: "100" }]);
    await ladeEin(admin, { email: "eva@einstieg2.test", rolle: "EDITOR", eingeschraenkt: "ja", eigentuemerIds: [E.id], freigaben: [{ wohnobjektId: frei.id, recht: "LESEN" }] });
    await ladeEin(admin, { email: "ole@einstieg2.test", rolle: "EDITOR", eingeschraenkt: "ja" });
    const z = await holeZugang(admin, "eva@einstieg2.test");
    expect(z.eigentuemer.map((e) => e.name)).toEqual(["Eva Eigen"]);
    expect(z.objekte.map((o) => [o.name, o.art])).toEqual([
      ["Evas Haus", "eigen"],
      ["Freigegebenes Haus", "lesen"],
    ]);
    const personen = await listePersonen(admin);
    expect(personen.find((p) => p.email === "eva@einstieg2.test")?.ohneZuordnung).toBe(false);
    expect(personen.find((p) => p.email === "ole@einstieg2.test")?.ohneZuordnung).toBe(true);
    // erste Anmeldung: Eva darf anlegen, Ole bekommt die Erklärung
    const u = await db.user.create({ data: { email: "eva@einstieg2.test", name: "Eva", rolle: "EDITOR" } });
    const eva: Akteur = { art: "sitzung", nutzer: { id: u.id, email: u.email, name: "Eva", rolle: "EDITOR", eingeschraenkt: true } };
    expect((await ladeErsteSchritte(eva)).anlegen).toBe("ja");
    const o = await db.user.create({ data: { email: "ole@einstieg2.test", name: "Ole", rolle: "EDITOR" } });
    const ole: Akteur = { art: "sitzung", nutzer: { id: o.id, email: o.email, name: "Ole", rolle: "EDITOR", eingeschraenkt: true } };
    expect((await ladeErsteSchritte(ole)).anlegen).toBe("ohne-eigentuemer");
    // Einrichten (Administrator): Ole fehlt die Zuordnung, Eva nicht
    const zugaenge = (await holeEinrichtung(admin)).bereiche.flatMap((b) => b.pruefungen).find((p) => p.id === "zugang-ohne-zuordnung")!;
    expect(zugaenge.funde.map((f) => f.eintrag.titel)).toEqual(["ole@einstieg2.test"]);
    expect(zugaenge.funde[0].eintrag.href).toMatch(/^\/einstellungen\/zugang\//);
    // Nicht-Administratoren laden nicht ein (Rechte unverändert)
    await expect(ladeEin(n.editor.sitzung, { email: "x@einstieg2.test", rolle: "VIEWER" })).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Einrichten: Wohnobjekt ohne Eigentümer und Vermieter ohne Bankverbindung nach der Regel der Schreiben", async () => {
    const admin = n.admin.sitzung;
    const funde = async (id: string) => (await holeEinrichtung(admin)).bereiche.flatMap((b) => b.pruefungen).find((p) => p.id === id)?.funde ?? [];
    const ohneBank = await legeEigentuemerAn(admin, { name: "Otto Ohnekonto", anschrift: "Weg 3" });
    const mitBank = await legeEigentuemerAn(admin, { name: "Mia Mitkonto", anschrift: "Weg 4", iban: "DE45 1203 0000 1234 5678 90" });
    const { o, w } = await einheit("Ottos Haus");
    const { o: o2, w: w2 } = await einheit("Betreiberhaus");
    await legeMietverhaeltnisAn(n.editor.sitzung, w.id, { beginn: monatsErsterVor(2), kaltmiete: "500", mieter: MIETER });
    await legeMietverhaeltnisAn(n.editor.sitzung, w2.id, { beginn: monatsErsterVor(2), kaltmiete: "500", mieter: MIETER });

    // Objekte ohne Eigentümer; Betreiber-Angaben fehlen ganz
    expect((await funde("objekt-eigentuemer")).map((f) => f.eintrag.id).sort()).toEqual([o.id, o2.id].sort());
    let bank = await funde("bankverbindung");
    expect(bank.map((f) => [f.eintrag.id, f.eintrag.zusatz])).toEqual([["betreiber-bank", "Betreiber-Angaben fehlen – gilt für 2 vermietete Einheiten ohne Eigentümer"]]);

    // Otto am Objekt (ohne IBAN): Fund je Eigentümer mit Link; Betreiber mit IBAN deckt das andere Objekt
    await setzeEigentumsanteile(admin, { wohnobjektId: o.id }, "", [{ eigentuemerId: ohneBank.id, anteil: "100" }]);
    await legeVermieterangabenAn(admin, { name: "Betreiberin", anschrift: "Weg 9", iban: "DE29 1001 0010 0987 6543 21" });
    expect((await funde("objekt-eigentuemer")).map((f) => f.eintrag.id)).toEqual([o2.id]);
    bank = await funde("bankverbindung");
    expect(bank.map((f) => [f.eintrag.art, f.eintrag.id, f.eintrag.href])).toEqual([["eigentuemer", ohneBank.id, `/eigentuemer/${ohneBank.id}`]]);

    // Miteigentümerin mit IBAN: die Schreiben nehmen ihre → kein Fund mehr
    const stand = (await db.eigentumsanteil.findMany({ where: { wohnobjektId: o.id } })).length;
    expect(stand).toBe(1);
    await setzeEigentumsanteile(admin, { wohnobjektId: o.id }, (await holeEigentumAmOrt(admin, { wohnobjektId: o.id })).stand, [
      { eigentuemerId: ohneBank.id, anteil: "50" },
      { eigentuemerId: mitBank.id, anteil: "50" },
    ]);
    expect(await funde("bankverbindung")).toEqual([]);
    // eine Einheit mit eigenem Anteil genügt für „hat Eigentümer“
    await setzeEigentumsanteile(admin, { wohnungId: w2.id }, "", [{ eigentuemerId: mitBank.id, anteil: "100" }]);
    expect(await funde("objekt-eigentuemer")).toEqual([]);
  });

  it("Neue Vorauszahlung: kein Vorschlag, sobald ein Ende eingetragen ist – auch in der Zukunft", async () => {
    const ed = n.editor.sitzung;
    const vorjahr = heute().getUTCFullYear() - 1;
    const objekt = await legeWohnobjektAn(ed, { name: "Kündigungshaus", strasse: "Weg 1", plz: "12345", ort: "Berlin", weg: "ja" });
    const w = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 1", wohnflaecheQm: "60" });
    const mv = await legeMietverhaeltnisAn(ed, w.id, { beginn: `${vorjahr - 1}-01-01`, kaltmiete: "600", nebenkostenVorauszahlung: "100", mieter: MIETER });
    await legeAbrechnungAn(ed, w.id, { art: "HAUSGELD", jahr: vorjahr, posten: [{ bezeichnung: "Müll", betrag: "480", umlagefaehig: "ja" }] });
    const r = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: String(vorjahr) });
    let stand = await holeNebenkostenStand(n.viewer.sitzung, r.id);
    expect(stand.vorschlagEntfaellt).toBeNull();
    expect(stand.neueVorauszahlung).not.toBeNull();
    // gekündigt zum Ende des nächsten Monats → kein Vorschlag mehr, mit Datum im Grund; Übernehmen abgelehnt
    const ende = new Date(Date.UTC(heute().getUTCFullYear(), heute().getUTCMonth() + 2, 0));
    const m = await holeMietverhaeltnis(ed, mv.id);
    await beendeMietverhaeltnis(ed, mv.id, m.version, { ende: iso(ende) });
    stand = await holeNebenkostenStand(n.viewer.sitzung, r.id);
    expect(stand.neueVorauszahlung).toBeNull();
    expect(stand.vorschlagEntfaellt).toContain("endet am");
    const a = await db.abrechnung.findUniqueOrThrow({ where: { id: r.id } });
    await expect(uebernimmNeueVorauszahlung(ed, r.id, a.version, { gueltigAb: iso(plusTage(heute(), 10)), betrag: "50" })).rejects.toThrow(/endet am/);
  });
});
