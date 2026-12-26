// Paket „einstieg“ gegen DATABASE_URL_TEST: Liste „Was noch fehlt“ – je Prüfung ein Fall „fehlt“ und „vorhanden“,
// ausdrücklich je Prüfung die Sicht (eine eingeschränkte Person sieht keine fremden Funde, keine Betreiber- und
// Automatik-Punkte), Kaufkandidaten zählen nicht, Ausblenden je Person, Karte der Übersicht, erster Tag, Mieter nie.

import { afterEach, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { setzeAufrufer } from "@/server/texterkennung/aufrufer";
import { testAufrufer } from "@/server/texterkennung/test-aufrufer";
import { vergissVerfuegbarkeit } from "@/server/texterkennung/verfuegbar";
import { setzeEigentumsanteile } from "./eigentum";
import { legeEigentuemerAn } from "./eigentuemer";
import { blendeKarteAus, blendePruefungAus, blendePruefungEin, einrichtungsKarte, holeEinrichtung, ladeErsteSchritte } from "./einrichtung";
import { ladeEin } from "./nutzer";
import { hatTestDatenbank } from "./test-hilfe";

const VORJAHR = new Date().getUTCFullYear() - 1;
const tag = (s: string) => new Date(`${s}T00:00:00Z`);

/** Ein Objekt mit allen Lücken: je Prüfung mindestens ein Fund. */
async function lueckenhaft(name: string, eigentuemerId: string | null) {
  const o = await db.wohnobjekt.create({ data: { name, strasse: "Weg 1", plz: "12345", ort: "Berlin", weg: true } });
  const leer = await db.wohnobjekt.create({ data: { name: `${name} leer`, strasse: "Weg 2", plz: "12345", ort: "Berlin", bundesland: "BE", baujahr: 1990 } });
  if (eigentuemerId) {
    await db.eigentumsanteil.create({ data: { eigentuemerId, wohnobjektId: o.id, anteilProzent: "100" } });
    await db.eigentumsanteil.create({ data: { eigentuemerId, wohnobjektId: leer.id, anteilProzent: "100" } });
  }
  const w = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: `${name} WE 1` } });
  const mv = await db.mietverhaeltnis.create({
    data: { wohnungId: w.id, beginn: tag("2019-03-01"), kaltmieteCent: 50_000, mieter: { create: [{ name: `Mieter ${name}` }] }, mietstufen: { create: [{ gueltigAb: tag("2019-03-01"), kaltmieteCent: 50_000 }] } },
  });
  // Umlage nach Personen im Objekt
  await db.hauskosten.create({
    data: { wohnobjektId: o.id, jahr: VORJAHR, zeitraumVon: tag(`${VORJAHR}-01-01`), zeitraumBis: tag(`${VORJAHR}-12-31`), posten: { create: [{ kostenart: 2, bezeichnung: "Müll", betragCent: 100, umlageschluessel: "PERSONEN", reihenfolge: 1 }] } },
  });
  // Mietbuchung ohne Mietverhältnis in der Laufzeit; Hausgeld des Vorjahres ohne Angabe zur Rücklage
  const bu = await db.buchung.create({ data: { wohnungId: w.id, art: "EINNAHME", kategorie: "MIETE", betragCent: 50_000, datum: tag("2020-01-01"), steuerrelevant: true } });
  await db.buchung.create({ data: { wohnungId: w.id, art: "AUSGABE", kategorie: "HAUSGELD", betragCent: 30_000, datum: tag(`${VORJAHR}-03-01`), steuerrelevant: true } });
  // Allgemeinzähler ohne Stand (die Einheit hat keinen eigenen Zähler)
  const z = await db.zaehler.create({ data: { wohnobjektId: o.id, art: "STROM", nummer: `Z-${name}`, einheit: "kWh" } });
  return { o, leer, w, mv, bu, z };
}

type Bestand = Awaited<ReturnType<typeof lueckenhaft>>;

/** Behebt alle Lücken des Bestands über die Daten (der Weg über die Oberfläche ist im Browser-Durchlauf geprüft). */
async function behebe(b: Bestand) {
  await db.wohnobjekt.update({ where: { id: b.o.id }, data: { bundesland: "BE", baujahr: 1990 } });
  await db.wohnung.create({ data: { wohnobjektId: b.leer.id, bezeichnung: "Stellplatz", art: "STELLPLATZ" } });
  await db.wohnung.update({ where: { id: b.w.id }, data: { wohnflaecheQm: "60" } });
  await db.energieausweis.create({ data: { wohnobjektId: b.o.id, liegtVor: false } });
  await db.mieter.updateMany({ where: { mietverhaeltnisId: b.mv.id }, data: { email: "mieter@example.com" } });
  await db.mietverhaeltnis.update({ where: { id: b.mv.id }, data: { kautionCent: 0, personen: 2, kontoAb: tag("2026-12-01") } });
  await db.buchung.update({ where: { id: b.bu.id }, data: { mietverhaeltnisId: b.mv.id } });
  await db.abschreibung.create({ data: { wohnungId: b.w.id, bezeichnung: "Kauf", bemessungCent: 10_000_000, satzBp: 200, beginn: tag("2019-01-01") } });
  await db.ruecklagenplan.create({ data: { wohnungId: b.w.id, jahr: VORJAHR, zufuehrungCent: 5_000 } });
  await db.zaehler.create({ data: { wohnungId: b.w.id, art: "WASSER_KALT", nummer: "W1", einheit: "m³", staende: { create: [{ datum: new Date(), stand: "1", quelle: "ABLESUNG" }] } } });
  await db.zaehlerstand.create({ data: { zaehlerId: b.z.id, datum: new Date(), stand: "1", quelle: "ABLESUNG" } });
}

/** Funde je Prüfung als Liste der Eintrag-Ids. */
async function funde(a: Akteur): Promise<Map<string, string[]>> {
  const e = await holeEinrichtung(a);
  const alle = [...e.bereiche.flatMap((b) => b.pruefungen), ...e.ausgeblendet];
  return new Map(alle.map((p) => [p.id, p.funde.map((f) => f.eintrag.id)]));
}

describe.skipIf(!hatTestDatenbank)("Paket „einstieg“: Liste „Was noch fehlt“ (Datenbank)", () => {
  const n = mitNutzern();
  afterEach(() => {
    setzeAufrufer();
    vergissVerfuegbarkeit();
    delete process.env.ANTHROPIC_API_KEY;
  });

  async function aufbau() {
    await db.einrichtungAusblendung.deleteMany();
    await db.$executeRawUnsafe(`TRUNCATE "Hauskosten", "Hauskostenposten", "Abschreibung", "Ruecklagenplan", "Energieausweis", "Selbstnutzung", "Mietstufe", "PushAbo", "EinladungEigentuemer" CASCADE`);
    const E = await legeEigentuemerAn(n.admin.sitzung, { name: "Erna Eigen", anschrift: "Eigenweg 1" });
    const F = await legeEigentuemerAn(n.admin.sitzung, { name: "Fritz Fremd", anschrift: "Fremdweg 9" });
    const eigen = await lueckenhaft("Eigenhof", E.id);
    const fremd = await lueckenhaft("Fremdhof", F.id);
    const ohne = await lueckenhaft("Ohnehof", null);
    // Kaufkandidat mit denselben Lücken zählt nie
    const kand = await lueckenhaft("Kandidat", E.id);
    await db.wohnobjekt.update({ where: { id: kand.o.id }, data: { status: "KAUFINTERESSE" } });
    await db.wohnobjekt.update({ where: { id: kand.leer.id }, data: { status: "KAUFINTERESSE" } });
    await ladeEin(n.admin.sitzung, { email: "erna@einstieg.test", rolle: "EDITOR", eingeschraenkt: true, eigentuemerIds: [E.id] });
    const u = await db.user.create({ data: { email: "erna@einstieg.test", name: "Erna", rolle: "EDITOR" } });
    const erna: Akteur = { art: "sitzung", nutzer: { id: u.id, email: "erna@einstieg.test", name: "Erna", rolle: "EDITOR", eingeschraenkt: true } };
    return { E, F, eigen, fremd, ohne, kand, erna };
  }

  it("je Prüfung: fehlt → Fund, vorhanden → kein Fund; Sicht je Prüfung; Kandidaten nie", async () => {
    const { F, eigen, fremd, ohne, kand, erna } = await aufbau();
    const erwartet = (b: Bestand): Record<string, string[]> => ({
      "objekt-ohne-einheit": [b.leer.id],
      wohnflaeche: [b.w.id],
      "objekt-angaben": [b.o.id],
      energieausweis: [b.o.id],
      "mieter-email": [b.mv.id],
      kaution: [b.mv.id],
      personen: [b.mv.id],
      "mietkonto-alt": [b.mv.id],
      "mietbuchungen-ohne-mv": [b.mv.id],
      abschreibung: [b.w.id],
      ruecklage: [b.w.id],
      zaehler: [b.w.id],
      zaehlerstand: [b.z.id],
    });
    const ortsPruefungen = Object.keys(erwartet(eigen));

    const admin = await funde(n.admin.sitzung);
    const ernaFunde = await funde(erna);
    for (const id of ortsPruefungen) {
      const e = erwartet(eigen)[id];
      const f = erwartet(fremd)[id];
      const o = erwartet(ohne)[id];
      expect(admin.get(id)?.sort(), `${id}: Admin sieht alles`).toEqual([...e, ...f, ...o].sort());
      expect(ernaFunde.get(id), `${id}: Erna nur Eigenes`).toEqual(e);
      for (const x of erwartet(kand)[id]) expect(admin.get(id), `${id}: Kandidat`).not.toContain(x);
    }
    // Eigentum, Betreiber und Automatik nur für Administratoren
    expect(admin.get("eigentum")).toEqual([ohne.w.id]);
    expect(admin.get("betreiber")).toEqual(["betreiber"]);
    expect(admin.get("ki")).toEqual(["ki"]);
    expect(admin.get("gmail")).toEqual(["gmail"]);
    for (const id of ["eigentum", "betreiber", "texterkennung", "ki", "gmail"]) expect(ernaFunde.has(id), `${id}: nicht für Erna`).toBe(false);
    // Mitteilungen je Person
    expect(admin.get("mitteilungen")).toEqual(["mitteilungen"]);
    expect(ernaFunde.get("mitteilungen")).toEqual(["mitteilungen"]);
    // Texte und Links nennen nichts Fremdes
    const text = JSON.stringify(await holeEinrichtung(erna));
    for (const x of ["Fremdhof", "Ohnehof", "Kandidat", fremd.o.id, fremd.w.id, fremd.mv.id, fremd.z.id]) expect(text).not.toContain(x);

    // vorhanden: Lücken des eigenen Objekts beheben, dazu Betreiber, Automatik und Gerät
    await behebe(eigen);
    await setzeEigentumsanteile(n.admin.sitzung, { wohnungId: ohne.w.id }, "", [{ eigentuemerId: F.id, anteil: "100" }]);
    await db.vermieterangaben.create({ data: { name: "Betreiber", anschrift: "Weg 1" } });
    await db.pushAbo.create({ data: { nutzerId: n.admin.id, endpunktHash: "h".repeat(64), abo: "x", host: "fcm.googleapis.com", geraet: "Test" } });
    process.env.ANTHROPIC_API_KEY = "sk-test";
    setzeAufrufer(testAufrufer().aufrufer);
    vergissVerfuegbarkeit();
    const nachher = await funde(n.admin.sitzung);
    const ernaNachher = await funde(erna);
    for (const id of ortsPruefungen) {
      for (const x of erwartet(eigen)[id]) expect(nachher.get(id), `${id}: behoben`).not.toContain(x);
      expect(ernaNachher.get(id), `${id}: Erna ohne Funde`).toEqual([]);
      for (const x of erwartet(fremd)[id]) expect(nachher.get(id), `${id}: Fremdes bleibt`).toContain(x);
    }
    expect(nachher.get("eigentum")).toEqual([]);
    expect(nachher.get("betreiber")).toEqual([]);
    expect(nachher.get("ki")).toEqual([]);
    expect(nachher.get("texterkennung")).toEqual([]);
    expect(nachher.get("mitteilungen")).toEqual([]);
    expect(ernaNachher.get("mitteilungen")).toEqual(["mitteilungen"]);
  });

  it("Haus ohne Energieausweis an der Einheit; Stellplätze brauchen weder Fläche noch Zähler noch Kaution", async () => {
    await aufbau();
    const o = await db.wohnobjekt.create({ data: { name: "Haus am See", strasse: "Weg", plz: "12345", ort: "Berlin", weg: false, bundesland: "BE", baujahr: 2000 } });
    const haus = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: "Haus", art: "HAUS", wohnflaecheQm: "120" } });
    const sp = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: "Garage", art: "STELLPLATZ" } });
    const mvSp = await db.mietverhaeltnis.create({ data: { wohnungId: sp.id, beginn: tag("2026-01-01"), kaltmieteCent: 5_000, mieter: { create: [{ name: "Garagen-Mieter" }] } } });
    let f = await funde(n.admin.sitzung);
    expect(f.get("energieausweis")).toContain(haus.id);
    expect(f.get("energieausweis")).not.toContain(o.id);
    for (const id of ["wohnflaeche", "zaehler"]) expect(f.get(id)).not.toContain(sp.id);
    expect(f.get("kaution")).not.toContain(mvSp.id);
    await db.energieausweis.create({ data: { wohnungId: haus.id, liegtVor: false } });
    f = await funde(n.admin.sitzung);
    expect(f.get("energieausweis")).not.toContain(haus.id);
  });

  it("Ausblenden je Person, Fortschritt, Karte kehrt mit neuen nötigen Funden zurück; nur Web-Sitzung", async () => {
    const { erna, eigen } = await aufbau();
    let e = await holeEinrichtung(n.admin.sitzung);
    const gesamt = e.fortschritt.gesamt;
    expect(e.fortschritt.erledigt).toBeLessThan(gesamt);
    expect(e.bereiche.flatMap((b) => b.pruefungen).some((p) => p.id === "wohnflaeche")).toBe(true);

    await blendePruefungAus(n.admin.sitzung, { pruefung: "wohnflaeche" });
    e = await holeEinrichtung(n.admin.sitzung);
    expect(e.bereiche.flatMap((b) => b.pruefungen).some((p) => p.id === "wohnflaeche")).toBe(false);
    expect(e.ausgeblendet.map((p) => p.id)).toEqual(["wohnflaeche"]);
    expect(e.fortschritt.gesamt).toBe(gesamt - 1);
    // andere Person unberührt
    expect((await holeEinrichtung(erna)).ausgeblendet).toEqual([]);
    await blendePruefungEin(n.admin.sitzung, { pruefung: "wohnflaeche" });
    expect((await holeEinrichtung(n.admin.sitzung)).ausgeblendet).toEqual([]);
    await expect(blendePruefungAus(n.admin.sitzung, { pruefung: "gibt-es-nicht" })).rejects.toThrow();
    const key: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "t" };
    await expect(blendePruefungAus(key, { pruefung: "kaution" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(blendeKarteAus(key)).rejects.toBeInstanceOf(VerbotenFehler);

    // Karte: erscheint, weggeklickt weg, ein neuer nötiger Fund bringt sie zurück
    const karte = await einrichtungsKarte(n.admin.sitzung);
    expect(karte?.fortschritt.gesamt).toBe(gesamt);
    expect(karte!.pruefungen.length).toBeGreaterThan(0);
    await blendeKarteAus(n.admin.sitzung);
    expect(await einrichtungsKarte(n.admin.sitzung)).toBeNull();
    await db.wohnung.create({ data: { wohnobjektId: eigen.o.id, bezeichnung: "Neu ohne Fläche" } });
    expect(await einrichtungsKarte(n.admin.sitzung)).not.toBeNull();
    // Mieter und Betrachter: Mieter nie, Betrachter lesen
    const mieter: Akteur = { art: "sitzung", nutzer: { id: "m", email: "m@x.test", name: "M", rolle: "MIETER", eingeschraenkt: false } };
    await expect(holeEinrichtung(mieter)).rejects.toBeInstanceOf(VerbotenFehler);
    expect((await holeEinrichtung(n.viewer.sitzung)).fortschritt.gesamt).toBeGreaterThan(0);
  });

  it("erster Tag: Schritte nach dem Stand; nur selbst genutzt lässt Mietverhältnis und Zahlung entfallen", async () => {
    await aufbau();
    const neu = await db.user.create({ data: { email: "neu@einstieg.test", name: "Neu", rolle: "EDITOR" } });
    const F = await legeEigentuemerAn(n.admin.sitzung, { name: "Nora Neu", anschrift: "Neuweg 1" });
    await ladeEin(n.admin.sitzung, { email: "neu@einstieg.test", rolle: "EDITOR", eingeschraenkt: true, eigentuemerIds: [F.id] });
    const neuAkteur = (): Akteur => ({ art: "sitzung", nutzer: { id: neu.id, email: "neu@einstieg.test", name: "Neu", rolle: "EDITOR", eingeschraenkt: true } });
    let s = await ladeErsteSchritte(neuAkteur());
    expect(s.schritte.map((x) => x.stand)).toEqual(["offen", "offen", "offen", "offen", "offen"]);
    expect(s.naechster?.id).toBe("objekt");
    const o = await db.wohnobjekt.create({ data: { name: "Neubau", strasse: "Weg", plz: "12345", ort: "Berlin" } });
    await db.eigentumsanteil.create({ data: { eigentuemerId: F.id, wohnobjektId: o.id, anteilProzent: "100" } });
    s = await ladeErsteSchritte(neuAkteur());
    expect(s.naechster).toMatchObject({ id: "einheit", href: `/wohnobjekte/${o.id}?reiter=einheiten` });
    const w = await db.wohnung.create({ data: { wohnobjektId: o.id, bezeichnung: "WE 1" } });
    await db.selbstnutzung.create({ data: { wohnungId: w.id, beginn: tag("2026-01-01") } });
    s = await ladeErsteSchritte(neuAkteur());
    expect(s.schritte.map((x) => x.stand)).toEqual(["erledigt", "erledigt", "erledigt", "entfaellt", "entfaellt"]);
    expect(s.fertig).toBe(true);
  });
});
