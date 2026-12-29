// Datenbank-Test (Paket „zugang“): Was eingeschränkte Personen dürfen – eigener Bereich, Hülle, Freigaben lesen und
// bearbeiten, Entzug bei der nächsten Anfrage, Keys erben die Einschränkung, neue Wohnobjekte gehören ihrem
// Eigentümer, keine Übernahme fremder Mieter-Konten. ADMIN und uneingeschränkte Personen sehen weiter alles.

import { zaehleObjektReiter } from "./objekt-reiter";
import { describe, expect, it } from "vitest";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { erstelleSitzung } from "@/server/anmeldung/sitzung";
import { sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeApiKeyAn, pruefeApiKey } from "./api-keys";
import * as buchungen from "./buchungen";
import * as dokumente from "./dokumente";
import * as eigentum from "./eigentum";
import * as eigentuemer from "./eigentuemer";
import * as hausverwaltungen from "./hausverwaltungen";
import * as kontakte from "./kontakte";
import { sichtFuerNutzer } from "@/server/access/sicht";
import { ladeZuordnungsDaten, suchAdressen } from "@/server/gmail/adressen";
import { tokenAus, zugangFuer } from "./mieter-test-hilfe";
import { loeseMieterEinladungEin } from "@/server/anmeldung/mieter-einladung";
import * as mieterZugang from "./mieter-zugang";
import * as mietverhaeltnisse from "./mietverhaeltnisse";
import * as mietvertraege from "./mietvertraege";
import * as nutzer from "./nutzer";
import { bauePruefbestand, ERNA, ernaAkteur, MARKE } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import * as wohnobjekte from "./wohnobjekte";
import * as wohnungen from "./wohnungen";
import * as zugang from "./zugang";

async function fehlerVon(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

describe.skipIf(!hatTestDatenbank)("Eingeschränkte Sicht: was erlaubt ist (Datenbank)", () => {
  const n = mitNutzern();

  /** Neue Anfrage = neues Akteur-Objekt: der Bereich wird frisch aus der Datenbank geladen. */
  const erna = (id: string) => ernaAkteur(id);

  async function freigabe(admin: Akteur, wohnobjektId: string | null, recht: "LESEN" | "BEARBEITEN", eigentuemerId: string) {
    const z = await zugang.holeZugang(admin, ERNA);
    return zugang.setzeZugang(admin, ERNA, z.version, {
      eingeschraenkt: true,
      eigentuemerIds: [eigentuemerId],
      freigaben: wohnobjektId ? [{ wohnobjektId, recht }] : [],
    });
  }

  it("eigener Bereich: lesen, ändern, Zusatzrechte (Löschen, Mieter-Zugang)", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const a = erna(b.ernaId);
    expect((await wohnungen.holeWohnung(a, b.eigen.w1.id)).bezeichnung).toBe("E-1");
    const w = await wohnungen.aendereWohnung(a, b.eigen.w1.id, 1, { bezeichnung: "E-1 neu" });
    expect(w.bezeichnung).toBe("E-1 neu");
    const neu = await buchungen.legeBuchungAn(a, { wohnungId: b.eigen.w1.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "5", datum: "2024-06-01" });
    await buchungen.loescheBuchung(a, neu.id);
    await dokumente.loescheDokument(a, b.eigen.dok1.id);
    expect(await db.dokument.count({ where: { id: b.eigen.dok1.id } })).toBe(0);
    const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: b.eigen.mv1.id } });
    expect((await mieterZugang.erzeugeMieterEinladung(a, mieter.id)).pfad).toMatch(/^\/einladung\//);
    // Wohnobjekt selbst löschen bleibt ADMIN
    expect(await fehlerVon(wohnobjekte.loescheWohnobjekt(a, b.eigen.o1.id))).toBeInstanceOf(VerbotenFehler);
    // Über einen Key: ändern ja, Zusatzrechte nein
    const key = ernaAkteur(b.ernaId, "key");
    await wohnungen.aendereWohnung(key, b.eigen.w1.id, 2, { lage: "EG" });
    expect(await fehlerVon(mietverhaeltnisse.loescheMietverhaeltnis(key, b.eigen.mv1.id))).toBeInstanceOf(VerbotenFehler);
  });

  it("Hülle: Stammdaten und Kontakte lesbar, fremde Einheit und Einträge am Objekt nicht, ändern nicht", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await kontakte.legeKontaktAn(n.admin.sitzung, { rolle: "HAUSMEISTER", name: "Hausmeister Misch", wohnobjektId: b.eigen.o3.id });
    const a = erna(b.ernaId);
    const o = await wohnobjekte.holeWohnobjekt(a, b.eigen.o3.id);
    expect(o.wohnungen.map((w) => w.bezeichnung)).toEqual(["Eigene Einheit"]);
    expect(o.kontakte.map((k) => k.name)).toEqual(["Hausmeister Misch"]);
    expect(o.hausverwaltung?.name).toBe("HV Misch");
    // Paket „objektseite“: an den Reitern nur die eigene Einheit, keine Zahlen fremder Einträge
    expect(await zaehleObjektReiter(a, b.eigen.o3.id)).toEqual({ einheiten: 1, dokumenteUndPost: 0, offeneVorgaenge: 0, zaehler: 0 });
    expect(await fehlerVon(wohnobjekte.aendereWohnobjekt(a, b.eigen.o3.id, 1, { name: "X", strasse: "X", plz: "12345", ort: "X" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(buchungen.holeBuchung(a, b.fremd.buO3.id))).toBeInstanceOf(NichtGefundenFehler);
    // eigene Einheit in der Hülle ist voll nutzbar
    await wohnungen.aendereWohnung(a, b.eigen.w3a.id, 1, { lage: "OG" });
  });

  it("Freigabe lesen: sichtbar, nicht änderbar; bearbeiten: änderbar, aber keine Zusatzrechte; Entzug wirkt sofort", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await freigabe(n.admin.sitzung, b.fremd.o2.id, "LESEN", b.eigen.E.id);
    let a = erna(b.ernaId);
    expect((await wohnungen.holeWohnung(a, b.fremd.w2.id)).id).toBe(b.fremd.w2.id);
    expect((await dokumente.holeDokument(a, b.fremd.dokO2.id)).id).toBe(b.fremd.dokO2.id);
    expect(await fehlerVon(wohnungen.aendereWohnung(a, b.fremd.w2.id, 1, { lage: "X" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(buchungen.legeBuchungAn(a, { wohnungId: b.fremd.w2.id, art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2024-01-01" }))).toBeInstanceOf(
      VerbotenFehler,
    );

    await freigabe(n.admin.sitzung, b.fremd.o2.id, "BEARBEITEN", b.eigen.E.id);
    a = erna(b.ernaId);
    await wohnungen.aendereWohnung(a, b.fremd.w2.id, 1, { lage: "X" });
    expect(await fehlerVon(dokumente.loescheDokument(a, b.fremd.dokW2.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(mieterZugang.erzeugeMieterEinladung(a, b.fremd.mieter2.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(dokumente.sendeDokumentAnKi(a, b.fremd.dokW2.id))).toBeInstanceOf(VerbotenFehler);
    // Eigentümer der Freigabe: nur der Name, keine Anschrift oder Bankverbindung
    const liste = await eigentuemer.listeEigentuemer(a);
    const fritz = liste.find((e) => e.id === b.fremd.F.id);
    expect(fritz).toMatchObject({ nurName: true, anschrift: "", email: null, iban: null });

    // Entzug: die nächste Anfrage sieht das Objekt nicht mehr
    await freigabe(n.admin.sitzung, null, "LESEN", b.eigen.E.id);
    expect(await fehlerVon(wohnungen.holeWohnung(erna(b.ernaId), b.fremd.w2.id))).toBeInstanceOf(NichtGefundenFehler);
    // Zugriff „alles“: wie bisher
    const z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: false });
    const frei: Akteur = { art: "sitzung", nutzer: { ...erna(b.ernaId).nutzer, eingeschraenkt: false } };
    expect((await wohnungen.holeWohnung(frei, b.fremd.w2.id)).id).toBe(b.fremd.w2.id);
  });

  it("Sitzung und API-Key bekommen die Einschränkung je Anfrage aus der Einladung; ADMIN nie", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const sitzung = await erstelleSitzung(db, b.ernaId, 60_000);
    const stand = await sitzungsStandFuerToken(sitzung.sessionToken);
    expect(stand.stand === "ok" && stand.akteur.nutzer.eingeschraenkt).toBe(true);
    const { key } = await legeApiKeyAn(erna(b.ernaId), { name: "Erna", scope: "WRITE" });
    const k = await pruefeApiKey(key);
    expect(k?.nutzer.eingeschraenkt).toBe(true);
    expect(await fehlerVon(wohnungen.holeWohnung(k!, b.fremd.w2.id))).toBeInstanceOf(NichtGefundenFehler);
    // Rolle ADMIN hebt die Einschränkung auf (und lässt sich mit Einschränkung nicht setzen)
    await nutzer.aendereRolle(n.admin.sitzung, { email: ERNA, rolle: "ADMIN" });
    await db.user.update({ where: { id: b.ernaId }, data: { rolle: "ADMIN" } });
    const alsAdmin = await sitzungsStandFuerToken(sitzung.sessionToken);
    expect(alsAdmin.stand === "ok" && alsAdmin.akteur.nutzer.eingeschraenkt).toBe(false);
    const z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    expect(await fehlerVon(zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: true }))).toBeInstanceOf(RegelFehler);
    // ADMIN und uneingeschränkte Bearbeiter sehen alles
    expect((await wohnobjekte.listeWohnobjekte(n.admin.sitzung)).length).toBe(3);
    expect((await wohnobjekte.listeWohnobjekte(n.editor.sitzung)).length).toBe(3);
  });

  it("gemischtes Eigentum: Einträge am Objekt lesen alle Eigentümer, ändern nur mit Anteil am Objekt; sonst wie bisher", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const admin = n.admin.sitzung;
    const objekt = async (name: string, einheiten: string[][]) => {
      const o = await wohnobjekte.legeWohnobjektAn(admin, { name, strasse: "G 1", plz: "12345", ort: "Berlin" });
      for (const [i, eigner] of einheiten.entries()) {
        const w = await wohnungen.legeWohnungAn(admin, o.id, { bezeichnung: `${name}-${i}` });
        await eigentum.setzeEigentumsanteile(admin, { wohnungId: w.id }, "", eigner.map((id) => ({ eigentuemerId: id, anteil: String(100 / eigner.length) })));
      }
      const bu = await buchungen.legeBuchungAn(admin, { wohnobjektId: o.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "10", datum: "2024-05-01" });
      return { o, bu };
    };
    const E = b.eigen.E.id;
    const F = b.fremd.F.id;
    const gemischt = await objekt("Geteilt", [[E], [F]]);
    const eineEinheit = await objekt("Einzel", [[E]]);
    const gleich = await objekt("Gleich", [[E, F], [E, F]]);
    const a = () => erna(b.ernaId);
    // gemischt: lesen ja, ändern/löschen/Stammdaten nein
    expect((await buchungen.holeBuchung(a(), gemischt.bu.id)).id).toBe(gemischt.bu.id);
    expect(await fehlerVon(buchungen.aendereBuchung(a(), gemischt.bu.id, 1, { art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "11", datum: "2024-05-01" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(buchungen.loescheBuchung(a(), gemischt.bu.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(buchungen.legeBuchungAn(a(), { wohnobjektId: gemischt.o.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "1", datum: "2024-01-01" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(wohnobjekte.aendereWohnobjekt(a(), gemischt.o.id, gemischt.o.version, { name: "X", strasse: "G 1", plz: "12345", ort: "Berlin" }))).toBeInstanceOf(VerbotenFehler);
    // genau eine Einheit bzw. alle Einheiten gleich: wie bisher „eigen“
    await buchungen.aendereBuchung(a(), eineEinheit.bu.id, 1, { art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "12", datum: "2024-05-01" });
    await buchungen.aendereBuchung(a(), gleich.bu.id, 1, { art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "13", datum: "2024-05-01" });
    // Mit Freigabe „bearbeiten“ änderbar; ADMIN wie bisher
    await freigabe(admin, gemischt.o.id, "BEARBEITEN", E);
    await buchungen.aendereBuchung(a(), gemischt.bu.id, 1, { art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "14", datum: "2024-05-01" });
    await buchungen.aendereBuchung(admin, gemischt.bu.id, 2, { art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "15", datum: "2024-05-01" });
  });

  it("Betrachter mit eingeschränkter Sicht liest den eigenen Bereich, ändert nichts", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await nutzer.aendereRolle(n.admin.sitzung, { email: ERNA, rolle: "VIEWER" });
    void z;
    const v: Akteur = { art: "sitzung", nutzer: { ...erna(b.ernaId).nutzer, rolle: "VIEWER" } };
    expect((await wohnungen.holeWohnung(v, b.eigen.w1.id)).id).toBe(b.eigen.w1.id);
    expect(await fehlerVon(wohnungen.aendereWohnung(v, b.eigen.w1.id, 1, { lage: "X" }))).toBeInstanceOf(VerbotenFehler);
  });

  it("neues Wohnobjekt gehört zu 100 % dem eigenen Eigentümer; ohne Eigentümer abgelehnt, bei mehreren Wahl nötig", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const hv = await hausverwaltungen.legeHausverwaltungAn(erna(b.ernaId), { name: "Meine HV" });
    const o = await wohnobjekte.legeWohnobjektAn(erna(b.ernaId), { name: "Neubau", strasse: "N 1", plz: "12345", ort: "Berlin", hausverwaltungId: hv.id });
    const anteile = await db.eigentumsanteil.findMany({ where: { wohnobjektId: o.id } });
    expect(anteile.map((x) => [x.eigentuemerId, x.anteilProzent.toString()])).toEqual([[b.eigen.E.id, "100"]]);
    expect((await wohnobjekte.holeWohnobjekt(erna(b.ernaId), o.id)).name).toBe("Neubau");
    const haus = await wohnobjekte.legeHausAn(erna(b.ernaId), { name: "Haus", strasse: "H 1", plz: "12345", ort: "Berlin" });
    expect((await wohnungen.holeWohnung(erna(b.ernaId), haus.wohnung.id)).art).toBe("HAUS");
    // eine fremde Hausverwaltung kann sie nicht wählen
    expect(await fehlerVon(wohnobjekte.legeWohnobjektAn(erna(b.ernaId), { name: "X", strasse: "X", plz: "12345", ort: "X", hausverwaltungId: b.fremd.hvFremd.id }))).toBeInstanceOf(
      EingabeFehler,
    );
    // mehrere Eigentümer: Wahl nötig; ohne Eigentümer: abgelehnt
    let z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: true, eigentuemerIds: [b.eigen.E.id, b.fremd.F.id] });
    expect(await fehlerVon(wohnobjekte.legeWohnobjektAn(erna(b.ernaId), { name: "X", strasse: "X", plz: "12345", ort: "X" }))).toBeInstanceOf(EingabeFehler);
    const mitWahl = await wohnobjekte.legeWohnobjektAn(erna(b.ernaId), { name: "Y", strasse: "X", plz: "12345", ort: "X", eigentuemerId: b.fremd.F.id });
    expect((await db.eigentumsanteil.findFirstOrThrow({ where: { wohnobjektId: mitWahl.id } })).eigentuemerId).toBe(b.fremd.F.id);
    z = await zugang.holeZugang(n.admin.sitzung, ERNA);
    await zugang.setzeZugang(n.admin.sitzung, ERNA, z.version, { eingeschraenkt: true, eigentuemerIds: [] });
    expect(await fehlerVon(wohnobjekte.legeWohnobjektAn(erna(b.ernaId), { name: "Z", strasse: "X", plz: "12345", ort: "X" }))).toBeInstanceOf(RegelFehler);
  });

  it("kein Link für ein Mieter-Konto mit Zugängen außerhalb des eigenen Bereichs (keine Kontoübernahme)", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await zugangFuer(n.admin.sitzung, b.fremd.mieter2.id);
    const a = erna(b.ernaId);
    const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: b.eigen.mv1.id } });
    await mietverhaeltnisse.aendereMietverhaeltnis(a, b.eigen.mv1.id, 1, {
      beginn: "2024-01-01",
      kaltmiete: "700",
      mieter: [{ id: mieter.id, name: "Erik Eigenmieter", email: "zacharias@fremd.test" }],
    });
    expect(await fehlerVon(mieterZugang.erzeugeMieterEinladung(a, mieter.id))).toBeInstanceOf(RegelFehler);
    // ein Administrator darf es weiterhin
    expect((await mieterZugang.erzeugeMieterEinladung(n.admin.sitzung, mieter.id)).pfad).toMatch(/^\/einladung\//);
  });

  it("Mietvertragsentwurf: von fremden Miteigentümern nur Name und Anschrift, Entwürfe anderer unverändert", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await eigentum.setzeEigentumsanteile(n.admin.sitzung, { wohnungId: b.eigen.w1.id }, "", [
      { eigentuemerId: b.eigen.E.id, anteil: "50" },
      { eigentuemerId: b.fremd.F.id, anteil: "50" },
    ]);
    await db.eigentuemer.update({ where: { id: b.fremd.F.id }, data: { iban: "DE89370400440532013000", telefon: "030 999", bank: "Fremdbank", vertretenDurch: "Vertreter Fritz" } });
    await db.eigentuemer.update({ where: { id: b.eigen.E.id }, data: { email: "erna@eigen.test", telefon: "030 111" } });
    const geheim = ["fritz@fremd.test", "DE89", "030 999", "Fremdbank", "Vertreter Fritz"];
    const a = erna(b.ernaId);
    const neu = await mietvertraege.legeMietvertragsentwurfAn(a, b.eigen.mv1.id);
    const e = await mietvertraege.holeMietvertragsentwurf(erna(b.ernaId), neu.id);
    const text = JSON.stringify(e);
    expect(geheim.filter((g) => text.includes(g))).toEqual([]);
    // Name und Anschrift des Miteigentümers stehen im Vertragskopf; eigene Kontaktdaten wie bisher
    expect(JSON.stringify([e.angaben.vermieter, e.angaben.weitereVermieter])).toContain(MARKE);
    expect(JSON.stringify(e.angaben.vermieter)).toMatch(/erna@eigen\.test|Fritz/);
    expect(e.konten).toEqual([]);
    // Paket „nacharbeit3“: Es gilt das Konto des fremden Miteigentümers – nur der Hinweis, nie die Bankverbindung
    expect([e.kontoVerborgen, e.angaben.zahlung.iban, e.angaben.zahlung.inhaber]).toEqual([true, "", ""]);
    // Uneingeschränkt: alles wie bisher
    const vomAdmin = await mietvertraege.legeMietvertragsentwurfAn(n.admin.sitzung, b.eigen.mv1.id);
    const alsAdmin = await mietvertraege.holeMietvertragsentwurf(n.admin.sitzung, vomAdmin.id);
    expect(alsAdmin.angaben.zahlung.iban).toContain("DE89");
    // Entwurf eines Administrators: Angaben unverändert (Vertragsinhalt am Mietverhältnis), Konten zur Wahl ohne fremde
    const alsErna = await mietvertraege.holeMietvertragsentwurf(erna(b.ernaId), vomAdmin.id);
    expect(alsErna.angaben.zahlung.iban).toContain("DE89");
    expect(alsErna.konten.map((k) => k.name)).toEqual([]);
  });

  it("Link einer eingeschränkten Person: beim Einlösen erneut geprüft, keine Übernahme eines inzwischen fremden Kontos", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const a = erna(b.ernaId);
    const erik = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: b.eigen.mv1.id } });
    await mietverhaeltnisse.aendereMietverhaeltnis(a, b.eigen.mv1.id, 1, {
      beginn: "2024-01-01",
      kaltmiete: "700",
      mieter: [{ id: erik.id, name: "Erik Eigenmieter", email: "geteilt@mieter.test" }],
    });
    const { pfad } = await mieterZugang.erzeugeMieterEinladung(a, erik.id);
    // Danach bekommt ein Konto mit dieser Adresse einen Zugang zu einem fremden Mietverhältnis (durch den Administrator).
    await db.mieter.update({ where: { id: b.fremd.mieter2.id }, data: { email: "geteilt@mieter.test" } });
    await zugangFuer(n.admin.sitzung, b.fremd.mieter2.id);
    expect(await loeseMieterEinladungEin(tokenAus(pfad), "neues passwort 123", "neues passwort 123")).toEqual({ status: "ungueltig" });
    expect(await db.mieterZugang.count({ where: { mieterId: erik.id } })).toBe(0);
    // Ohne fremde Zugänge wirkt der Link der eingeschränkten Person wie bisher
    await mietverhaeltnisse.aendereMietverhaeltnis(erna(b.ernaId), b.eigen.mv1.id, 2, {
      beginn: "2024-01-01",
      kaltmiete: "700",
      mieter: [{ id: erik.id, name: "Erik Eigenmieter", email: "frisch@mieter.test" }],
    });
    const { pfad: pfad2 } = await mieterZugang.erzeugeMieterEinladung(erna(b.ernaId), erik.id);
    expect(await loeseMieterEinladungEin(tokenAus(pfad2), "neues passwort 123", "neues passwort 123")).toEqual({ status: "ok" });
  });

  it("eigenes Gmail-Postfach: Abruf nur mit Adressen und Zielen des Bereichs, ohne Regeln", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await db.emailRegel.create({ data: { muster: "@regel.test", wohnungId: b.eigen.w1.id } });
    const sicht = await sichtFuerNutzer(b.ernaId);
    expect(sicht?.bereich).toBeTruthy();
    const adressen = (await suchAdressen([], sicht)).map((a) => a.adresse);
    expect(adressen).toContain("erik@eigen.test");
    expect(adressen.filter((a) => a.includes("fremd") || a.includes("regel"))).toEqual([]);
    const daten = await ladeZuordnungsDaten(sicht);
    expect(daten.regeln).toEqual([]);
    expect(daten.mieter.map((m) => m.email)).toEqual(["erik@eigen.test"]);
    // Uneingeschränkt (Admin) wie bisher: alle Adressen und Regeln
    expect((await suchAdressen([], await sichtFuerNutzer(n.admin.id))).map((a) => a.adresse)).toContain("zacharias@fremd.test");
    expect((await ladeZuordnungsDaten(null)).regeln).toHaveLength(1);
  });

  it("Pflege: Zusammenfassung, Personen am Eigentümer und am Objekt, AuditLog", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const z = await freigabe(n.admin.sitzung, b.fremd.o2.id, "LESEN", b.eigen.E.id);
    expect(z.zusammenfassung).toBe(`sieht 3 Objekte: Eigenhof (eigen), Fremdhof FREMDMARKE (freigegeben, nur lesen), Mischhaus (nur eigene Einheiten)`);
    expect(await zugang.zugaengeDesEigentuemers(n.admin.sitzung, b.eigen.E.id)).toMatchObject([{ email: ERNA, rolle: "EDITOR", eingeschraenkt: true }]);
    const wer = await zugang.personenMitZugriff(n.admin.sitzung, b.fremd.o2.id);
    expect(wer.eingeschraenkt).toEqual([{ email: ERNA, rolle: "EDITOR", art: "lesen" }]);
    expect(wer.alles.map((p) => p.email)).toContain("editor@schnittstellen.test");
    const mein = await zugang.meinZugang(erna(b.ernaId));
    expect(mein?.objekte.map((o) => o.name)).toEqual(["Eigenhof", "Fremdhof FREMDMARKE", "Mischhaus"]);
    expect(await zugang.meinZugang(n.editor.sitzung)).toBeNull();
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "zugang-setzen" }, orderBy: { zeitpunkt: "desc" } });
    expect(audit.details).toMatchObject({ email: ERNA, eingeschraenkt: true });
  });
});
