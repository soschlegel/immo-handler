// Datenbank-Test (Paket „kauf2“): Exposé-Vorschlag (Assistent und KI der App), Prüfen und Übernehmen (nur
// Angekreuztes, nichts doppelt, Konflikte, nur Mensch), Kandidat aus Exposé, Vergleichsmiete (Setzen, KI-Vorschlag,
// Übernehmen, Karte an der Einheit) und Anzeige-Abruf (Ablage, Begrenzung, nur Web-Sitzung).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { leseEingaben } from "@/lib/kaufrechner";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { AbrufFehler } from "@/server/abruf/abrufer";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { setzeKiAufruf } from "@/server/ki/aufruf";
import { rufeAnzeigeAb, setzeAnzeigeAbrufer } from "./anzeige-abruf";
import { holeAuslesevorschlag, legeExposeVorschlagAn, listeAuslesevorschlaege, starteExposeAuslesen, starteVergleichsmieteVorschlag, verwerfeAuslesevorschlag } from "./auslesevorschlaege";
import { legeDokumentAn } from "./dokumente";
import { legeInEingangAb } from "./eingang";
import { holeExposePruefung, uebernimmExposeVorschlag } from "./expose-uebernahme";
import { legeKandidatAusExposeAn } from "./kandidat-aus-expose";
import { legeKandidatAn } from "./kaufkandidaten";
import { holeSzenario } from "./szenarien";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { holeMieteImVergleich, setzeVergleichsmiete } from "./vergleichsmiete";
import { holeVergleichsmietePruefung, uebernimmVergleichsmieteVorschlag } from "./vergleichsmiete-uebernahme";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { aendereWohnobjekt, legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const alsKey = (a: { nutzer: Akteur["nutzer"] }): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const txt = (name: string, text: string) => ({ name, inhalt: new TextEncoder().encode(text) });

const EXPOSE_TEXT = "3-Zimmer-Wohnung am Park\nParkweg 3, 04109 Leipzig\nKaufpreis: 249.000 €\nWohnfläche ca. 72,5 m²\nProvision 3,57 %";
const DATEN = {
  bezeichnung: "3-Zimmer-Wohnung am Park",
  strasse: "Parkweg 3",
  plz: "04109",
  ort: "Leipzig",
  bundesland: "SN",
  wohnflaecheQm: 72.5,
  kaufpreisCent: 24_900_000,
  provisionBp: 357,
  hausgeldMonatCent: 32_000,
  energieausweisArt: "VERBRAUCH",
  energieKennwert: 112.4,
  anbieterName: "Maria Makler",
  anbieterEmail: "maria@example.com",
  fundstellen: { kaufpreisCent: "Kaufpreis: 249.000 €" },
};

describe.skipIf(!hatTestDatenbank)("Paket kauf2 (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kauf2-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => {
    setzeKiAufruf(null);
    setzeAnzeigeAbrufer(null);
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function alleJobs() {
    for (let i = 0; i < 20; i++) if ((await bearbeiteNaechstenJob()) === "leer") return;
  }

  it("Assistent: Vorschlag ohne Objekt legt einen Kandidaten „Zu prüfen“ an, ändert aber nichts an dessen Angaben", async () => {
    const { vorschlag, neuerKandidat } = await legeExposeVorschlagAn(alsKey(editor), { daten: DATEN });
    expect(neuerKandidat).toBe(true);
    expect(vorschlag).toMatchObject({ art: "EXPOSE", quelle: "ASSISTENT", status: "OFFEN", keyPraefix: "immo_test", anzahlAngaben: 13 });
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: vorschlag.wohnobjektId } });
    expect(o).toMatchObject({ status: "ZU_PRUEFEN", name: "Neuer Kandidat aus Exposé", angebotspreisCent: null });
    expect(await db.auditLog.count({ where: { objektArt: "Auslesevorschlag", aktion: "anlegen", kanal: "KEY" } })).toBe(1);
    // ungültige Daten und Bestand werden abgelehnt
    expect(await fehlerVon(legeExposeVorschlagAn(alsKey(editor), { daten: { preis: 1 } }))).toBeInstanceOf(EingabeFehler);
    const bestand = await legeWohnobjektAn(editor, { name: "Bestand", strasse: "W 1", plz: "12345", ort: "O" });
    expect(await fehlerVon(legeExposeVorschlagAn(alsKey(editor), { wohnobjektId: bestand.id, daten: DATEN }))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(legeExposeVorschlagAn(viewer, { daten: DATEN }))).toBeInstanceOf(VerbotenFehler);
  });

  it("Übernehmen: nur Angekreuztes, Finanzierung beim neuen Kandidaten, Energieausweis und Kontakt, nichts doppelt", async () => {
    const { vorschlag } = await legeExposeVorschlagAn(alsKey(editor), { daten: DATEN });
    const p = await holeExposePruefung(editor, vorschlag.id);
    expect(p.zeilen.find((z) => z.schluessel === "kaufpreis")).toMatchObject({ vorgabe: true, fundstelle: "Kaufpreis: 249.000 €" });
    const felder = ["bezeichnung", "plz", "ort", "bundesland", "kaufpreis", "wohnflaeche", "provision", "energie", "anbieter"];
    const versionen = { objektVersion: p.versionen.objekt, einheitVersion: p.versionen.einheit, szenarioVersion: p.versionen.szenario };
    // Key darf nicht übernehmen
    expect(await fehlerVon(uebernimmExposeVorschlag(alsKey(editor), vorschlag.id, vorschlag.version, { felder, ...versionen }))).toBeInstanceOf(VerbotenFehler);
    const r = await uebernimmExposeVorschlag(editor, vorschlag.id, vorschlag.version, { felder, ...versionen });
    expect(r.felder).toEqual(felder);
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: vorschlag.wohnobjektId }, include: { wohnungen: true, kontakte: { include: { kontakt: true } }, energieausweis: true } });
    expect(o).toMatchObject({ name: "3-Zimmer-Wohnung am Park", strasse: "–", plz: "04109", ort: "Leipzig", bundesland: "SN", angebotspreisCent: 24_900_000 });
    expect(o.wohnungen[0].wohnflaecheQm?.toString()).toBe("72.5");
    expect(o.energieausweis).toMatchObject({ art: "VERBRAUCH", liegtVor: true });
    expect(o.kontakte).toHaveLength(1);
    expect(o.kontakte[0]!.kontakt).toMatchObject({ name: "Maria Makler", email: "maria@example.com", rolle: "SONSTIGE" });
    const sz = await db.szenario.findFirstOrThrow({ where: { wohnobjektId: o.id, hauptszenario: true } });
    const e = leseEingaben(sz.eingaben);
    expect(e.kauf).toMatchObject({ kaufpreisCent: 24_900_000, maklerBp: 357 });
    expect(e.vermietung.nichtUmlagefaehigMonatCent).toBe(0); // Hausgeld nicht angekreuzt
    expect(e.finanzierung.eigenkapitalCent).toBeGreaterThan(0); // Nebenkosten
    expect(e.finanzierung.darlehen[0].betragCent).toBe(24_900_000); // Gesamt − EK (= Kaufpreis)
    // erledigt, zweites Übernehmen geht nicht
    expect(await holeAuslesevorschlag(editor, vorschlag.id)).toMatchObject({ status: "UEBERNOMMEN", erledigtAm: expect.any(String) });
    expect(await fehlerVon(uebernimmExposeVorschlag(editor, vorschlag.id, vorschlag.version + 1, { felder, ...versionen }))).toBeInstanceOf(RegelFehler);
    expect(await db.kontakt.count()).toBe(1);
    expect(await db.energieausweis.count()).toBe(1);
  });

  it("Konflikt: Objekt inzwischen geändert → nichts übernommen", async () => {
    const { vorschlag } = await legeExposeVorschlagAn(alsKey(editor), { daten: DATEN });
    const p = await holeExposePruefung(editor, vorschlag.id);
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: vorschlag.wohnobjektId } });
    await aendereWohnobjekt(editor, o.id, o.version, { name: "Von Hand", strasse: o.strasse, plz: o.plz, ort: o.ort });
    const e = await fehlerVon(
      uebernimmExposeVorschlag(editor, vorschlag.id, vorschlag.version, { felder: ["ort", "wohnflaeche"], objektVersion: p.versionen.objekt, einheitVersion: p.versionen.einheit }),
    );
    expect(e).toBeInstanceOf(KonfliktFehler);
    expect((await db.wohnobjekt.findUniqueOrThrow({ where: { id: o.id } })).ort).toBe("–");
    expect((await db.wohnung.findFirstOrThrow({ where: { wohnobjektId: o.id } })).wohnflaecheQm).toBeNull();
    expect((await db.auslesevorschlag.findUniqueOrThrow({ where: { id: vorschlag.id } })).status).toBe("OFFEN");
  });

  it("Verwerfen nur ein Mensch; erledigte Vorschläge bleiben stehen", async () => {
    const { vorschlag } = await legeExposeVorschlagAn(alsKey(editor), { daten: DATEN });
    expect(await fehlerVon(verwerfeAuslesevorschlag(alsKey(editor), vorschlag.id, 1))).toBeInstanceOf(VerbotenFehler);
    await verwerfeAuslesevorschlag(editor, vorschlag.id, 1);
    const l = await listeAuslesevorschlaege(editor, { wohnobjektId: vorschlag.wohnobjektId });
    expect(l.eintraege.map((v) => v.status)).toEqual(["VERWORFEN"]);
    expect((await listeAuslesevorschlaege(editor, { wohnobjektId: vorschlag.wohnobjektId, nurOffen: true })).gesamt).toBe(0);
  });

  it("KI der App: Exposé auslesen über einen Job; Vorschlag mit Fundstellen, Auftrag „expose“; auch per Schreib-Key (REST)", async () => {
    const k = await legeKandidatAusExposeAn(editor, {}, txt("expose.txt", EXPOSE_TEXT));
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: k.dokumentId } });
    expect(dok).toMatchObject({ kategorie: "KAUFEXPOSE", wohnobjektId: k.wohnobjektId });
    const auftraege: string[] = [];
    setzeKiAufruf(async (_datei, _e, auftrag) => {
      auftraege.push(auftrag?.name ?? "abrechnung");
      return { kaufpreis: 249000, wohnflaeche: 72.5, provisionProzent: 3.57, plz: "04109", fundstellen: [{ feld: "kaufpreis", zitat: "Kaufpreis: 249.000 €" }] };
    });
    const start = await starteExposeAuslesen(alsKey(editor), k.dokumentId);
    expect(start.neu).toBe(true);
    expect((await starteExposeAuslesen(editor, k.dokumentId)).neu).toBe(false); // läuft schon
    await alleJobs();
    expect(auftraege).toEqual(["expose"]);
    const v = await holeAuslesevorschlag(editor, start.vorschlagId);
    expect(v).toMatchObject({ status: "OFFEN", quelle: "KI", grundlage: "TEXT", daten: { kaufpreisCent: 24_900_000, wohnflaecheQm: 72.5, provisionBp: 357, plz: "04109", fundstellen: { kaufpreisCent: "Kaufpreis: 249.000 €" } } });
    expect(await db.auditLog.count({ where: { aktion: "ki_senden", objektId: k.dokumentId } })).toBe(1);
    // falsche Kategorie
    const anders = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: k.wohnobjektId }, txt("a.txt", "x"));
    expect(await fehlerVon(starteExposeAuslesen(editor, anders.id))).toBeInstanceOf(RegelFehler);
  });

  it("KI scheitert endgültig → Vorschlag FEHLER mit Meldung", async () => {
    const k = await legeKandidatAusExposeAn(editor, {}, txt("expose.txt", EXPOSE_TEXT));
    setzeKiAufruf(async () => "kein Objekt");
    const start = await starteExposeAuslesen(editor, k.dokumentId);
    await alleJobs();
    expect(await holeAuslesevorschlag(editor, start.vorschlagId)).toMatchObject({ status: "FEHLER", fehler: expect.stringMatching(/Format/) });
  });

  it("Kandidat aus dem Eingang; scheitert das Ablegen, bleibt kein leerer Kandidat", async () => {
    await db.user.upsert({ where: { id: editor.nutzer.id }, create: { id: editor.nutzer.id, email: editor.nutzer.email, rolle: "EDITOR" }, update: {} });
    const e = await legeInEingangAb(editor, [txt("geteilt.txt", EXPOSE_TEXT)], {});
    const k = await legeKandidatAusExposeAn(editor, { eingangId: e.angelegt[0] }, null);
    expect(await db.eingangsDatei.count()).toBe(0);
    expect(await db.dokument.findUniqueOrThrow({ where: { id: k.dokumentId } })).toMatchObject({ kategorie: "KAUFEXPOSE", wohnobjektId: k.wohnobjektId });
    const vorher = await db.wohnobjekt.count();
    expect(await fehlerVon(legeKandidatAusExposeAn(editor, {}, { name: "x.exe", inhalt: new Uint8Array([0x4d, 0x5a, 1, 2]) }))).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(legeKandidatAusExposeAn(editor, { eingangId: "gibtsnicht" }, null))).not.toBeNull();
    expect(await db.wohnobjekt.count()).toBe(vorher);
  });

  it("Vergleichsmiete: setzen mit Prüfung der Spanne, Bremse nur am Objekt, Karte an der Einheit mit Kappung", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "W 1", plz: "12345", ort: "Leipzig", baujahr: "1995" });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1", wohnflaecheQm: "65" });
    await legeMietverhaeltnisAn(editor, w.id, { beginn: "2024-01-01", kaltmiete: "450", mieter: [{ name: "M" }] });
    expect(await fehlerVon(setzeVergleichsmiete(editor, { wohnobjektId: o.id }, o.version, { vergleichsmieteVon: "11", vergleichsmieteBis: "8" }))).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(setzeVergleichsmiete(editor, { wohnungId: w.id }, w.version, { mietpreisbremse: "ja" }))).toBeInstanceOf(EingabeFehler);
    const neu = await setzeVergleichsmiete(editor, { wohnobjektId: o.id }, o.version, {
      vergleichsmieteVon: "8,00",
      vergleichsmieteBis: "11,00",
      vergleichsmieteMittel: "9,50",
      vergleichsmieteQuelle: "Mietspiegel Leipzig 2025",
      mietpreisbremse: "ja",
    });
    expect(neu).toMatchObject({ vergleichsmieteVonCent: 800, vergleichsmieteBisCent: 1100, vergleichsmieteMittelCent: 950, mietpreisbremse: true, kappungsgrenze15: false });
    // nur ein Feld ändern: die Spanne bleibt gültig geprüft
    expect(await fehlerVon(setzeVergleichsmiete(editor, { wohnobjektId: o.id }, neu.version, { vergleichsmieteMittel: "12" }))).toBeInstanceOf(EingabeFehler);
    const karte = await holeMieteImVergleich(viewer, w.id);
    expect(karte).toMatchObject({ herkunft: "objekt", aktuellQmCent: 692, einordnung: "unter", vergleichMonatCent: 61_750, kappung: { runden: [54_000, 61_750] } });
  });

  it("Vergleichsmiete per KI aus dem Mietspiegel, übernommen an die Einheit", async () => {
    const o = await legeWohnobjektAn(editor, { name: "Haus", strasse: "W 1", plz: "12345", ort: "Leipzig" });
    const w = await legeWohnungAn(editor, o.id, { bezeichnung: "WE 1", wohnflaecheQm: "65" });
    const spiegel = await legeDokumentAn(editor, { kategorie: "MIETSPIEGEL", wohnobjektId: o.id }, txt("mietspiegel.txt", "Baualter 1991–2002: 8,00–11,00 €/m², Mittel 9,50"));
    let anweisung = "";
    setzeKiAufruf(async (_d, _e, auftrag) => {
      anweisung = auftrag?.anweisung ?? "";
      return { vonEuroQm: 8, bisEuroQm: 11, mittelEuroQm: 9.5, quelle: "Mietspiegel Leipzig 2025", stand: "2025-01-01", zitat: "1991–2002: 8,00–11,00", hinweis: null };
    });
    const start = await starteVergleichsmieteVorschlag(editor, spiegel.id, { wohnungId: w.id });
    await alleJobs();
    expect(anweisung).toContain("Wohnfläche: 65 m²");
    expect(anweisung).not.toMatch(/Mieter/);
    const p = await holeVergleichsmietePruefung(editor, start.vorschlagId);
    expect(p.ziel).toMatchObject({ art: "einheit", name: "WE 1" });
    expect(p.zeilen.map((z) => z.schluessel)).toEqual(["spanne", "quelle", "stand", "dokument"]);
    await uebernimmVergleichsmieteVorschlag(editor, start.vorschlagId, (await holeAuslesevorschlag(editor, start.vorschlagId)).version, { felder: ["spanne", "dokument"], zielVersion: p.ziel.version });
    expect(await db.wohnung.findUniqueOrThrow({ where: { id: w.id } })).toMatchObject({ vergleichsmieteVonCent: 800, vergleichsmieteMittelCent: 950, vergleichsmieteQuelle: null, vergleichsmieteDokumentId: spiegel.id });
    expect((await holeMieteImVergleich(editor, w.id)).dokument).toEqual({ id: spiegel.id, titel: "Mietspiegel – Haus" });
  });

  it("Kaufrechner: Rahmen mit Vergleichsmiete und Bremse, Ergebnisgruppe in holeSzenario", async () => {
    const k = await legeKandidatAn(editor, { name: "K", strasse: "W 1", plz: "12345", ort: "O", wohnflaecheQm: "80", kaufpreis: "300000", kaltmiete: "1000" });
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: k.wohnobjekt.id } });
    await setzeVergleichsmiete(editor, { wohnobjektId: o.id }, o.version, { vergleichsmieteVon: "9", vergleichsmieteBis: "12", vergleichsmieteMittel: "10,50", mietpreisbremse: true });
    const s = await holeSzenario(viewer, k.szenario.id);
    expect(s.rahmen.vergleichsmiete).toEqual({ vonCent: 900, bisCent: 1200, mittelCent: 1050 });
    expect(s.ergebnis.mieteVergleich).toMatchObject({ ueberZulaessigCent: 7_600, einordnung: "ueber" });
  });

  it("Anzeige abrufen: Dokument mit Vermerk, je Kandidat alle 10 Minuten, nur Web-Sitzung, Fehler als Meldung", async () => {
    const k = await legeKandidatAn(editor, { name: "K", strasse: "W 1", plz: "12345", ort: "O", anzeigeUrl: "https://makler.example/expose/1" });
    setzeAnzeigeAbrufer(async () => ({ art: "html", host: "makler.example", url: "https://makler.example/expose/1", text: "Schöne Wohnung" }));
    expect(await fehlerVon(rufeAnzeigeAb(alsKey(editor), k.wohnobjekt.id))).toBeInstanceOf(VerbotenFehler);
    const r = await rufeAnzeigeAb(editor, k.wohnobjekt.id);
    expect(r.ok).toBe(true);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.ok ? r.dokumentId : "" } });
    expect(dok).toMatchObject({ kategorie: "KAUFEXPOSE", mimeTyp: "text/plain", titel: "Anzeige makler.example", notiz: expect.stringMatching(/^abgerufen am \d\d\.\d\d\.\d{4} von makler\.example$/) });
    expect(await fehlerVon(rufeAnzeigeAb(editor, k.wohnobjekt.id))).toBeInstanceOf(ZuVieleAnfragenFehler);
    // anderer Kandidat: Fehler des Abrufs als Meldung, kein Dokument, Versuch zählt
    const k2 = await legeKandidatAn(editor, { name: "K2", strasse: "W 1", plz: "12345", ort: "O", anzeigeUrl: "https://portal.example/1" });
    setzeAnzeigeAbrufer(async () => {
      throw new AbrufFehler("robots");
    });
    const r2 = await rufeAnzeigeAb(editor, k2.wohnobjekt.id);
    expect(r2).toEqual({ ok: false, meldung: expect.stringMatching(/erlaubt keinen automatischen Abruf.*als PDF speichern/) });
    expect(await db.dokument.count({ where: { wohnobjektId: k2.wohnobjekt.id } })).toBe(0);
    expect(await db.auditLog.count({ where: { aktion: "anzeige-abrufen" } })).toBe(2);
    // ohne Link bzw. im Bestand
    const ohne = await legeKandidatAn(editor, { name: "K3", strasse: "W 1", plz: "12345", ort: "O" });
    expect(await fehlerVon(rufeAnzeigeAb(editor, ohne.wohnobjekt.id))).toBeInstanceOf(RegelFehler);
  });

  it("insgesamt höchstens 10 Abrufe je Stunde", async () => {
    setzeAnzeigeAbrufer(async () => {
      throw new AbrufFehler("gesperrt");
    });
    for (let i = 0; i < 10; i++) {
      const k = await legeKandidatAn(admin, { name: `K${i}`, strasse: "W 1", plz: "12345", ort: "O", anzeigeUrl: `https://p.example/${i}` });
      expect((await rufeAnzeigeAb(admin, k.wohnobjekt.id)).ok).toBe(false);
    }
    const k = await legeKandidatAn(admin, { name: "K11", strasse: "W 1", plz: "12345", ort: "O", anzeigeUrl: "https://p.example/11" });
    expect(await fehlerVon(rufeAnzeigeAb(admin, k.wohnobjekt.id))).toBeInstanceOf(ZuVieleAnfragenFehler);
  });
});
