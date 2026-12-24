// Paket „kuendigung“ (Datenbank): Kündigung erfassen, prüfen, bestätigen, zurücknehmen, Schreiben an die Mieter, Aufgaben zum
// Auszug und der Aufhebungsvertrag mit Unterschriften. Fristregeln selbst: src/lib/kuendigung/frist.test.ts.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import {
  aendereAufhebungsvertrag,
  erzeugeAufhebungsvertrag,
  holeAufhebungsvertrag,
  kopiereAufhebungsvertrag,
  legeAufhebungsvertragAn,
  listeAufhebungsvertraege,
  MELDUNG_NICHT_UNTERSCHRIEBEN,
  uebernimmAufhebungsende,
  verwerfeAufhebungsvertrag,
} from "./aufhebungsvertraege";
import { setzeAufgabenStatus } from "./aufgaben";
import { holeAuszugAufgaben, legeAuszugAufgabenAn, MELDUNG_KEIN_VORGANG } from "./auszug-aufgaben";
import { loescheDokument } from "./dokumente";
import { bestaetigeKuendigung, erzeugeKuendigungsbestaetigung, MELDUNG_NUR_MIETER, nimmKuendigungZurueck } from "./kuendigung-ablauf";
import { aendereKuendigung, holeKuendigung, legeKuendigungAn, listeKuendigungen, loescheKuendigung, MELDUNG_SCHON_OFFEN, pruefeKuendigungsfrist, setzeKuendigungsregeln, waehlbareKuendigungsDokumente } from "./kuendigungen";
import { offeneErhoehungHinweise, stufenNachEndeHinweis } from "@/lib/mieterhoehung/mietende";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { holeMietanpassung, setzeMietanpassung } from "./mietanpassung";
import { fuehreAlleMietenNach } from "./mietstufen";
import { beendeMietverhaeltnis, legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { haengeVertragsdokumentAn, listeVertragsdokumente } from "./vertragsdokumente";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const iso = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? null;
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error & { feldFehler?: Record<string, string>; feld?: string });
const PDF = { name: "kuendigung.pdf", inhalt: new Uint8Array(Buffer.from("%PDF-1.4\n%âãÏÓ\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")) };

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 3", anschriftZusatz: "App. 3" });
  const mv = await legeMietverhaeltnisAn(admin, wohnung.id, { beginn: "2020-03-01", kaltmiete: "800", nebenkostenVorauszahlung: "150", kaution: "2400", mieter: [{ name: "Erika Muster", anrede: "FRAU" }] });
  await legeVermieterangabenAn(admin, { name: "Vera Vermieter", anschrift: "Am Markt 1, 10115 Berlin", email: "vera@example.com" });
  return { objekt, wohnung, mv };
}
const mvStand = (id: string) => db.mietverhaeltnis.findUniqueOrThrow({ where: { id } });
/** Zugang Montag, 03.08.2026 = zweiter Werktag im August → Ende 31.10.2026 */
const eingang = (p: Record<string, unknown> = {}) => ({ von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", datumSchreiben: "2026-07-31", zugangAm: "2026-08-03", ...p });

describe.skipIf(!hatTestDatenbank)("Paket „kuendigung“ (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("erfassen rechnet das Ende, ändert das Mietverhältnis nicht; bestätigen setzt es, zurücknehmen nimmt es heraus", async () => {
    const { mv } = await bestand();
    const k = await legeKuendigungAn(editor, mv.id, eingang(), PDF);
    expect([k.status, iso(k.berechnetesEnde), iso(k.mietende), k.vorschrift]).toEqual(["ERFASST", "2026-10-31", "2026-10-31", "§ 573c Abs. 1 BGB"]);
    expect((await mvStand(mv.id)).ende).toBeNull();
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: k.dokumentId! } });
    expect([dok.kategorie, dok.fuerMieter, dok.mietverhaeltnisId, dok.titel]).toEqual(["KORRESPONDENZ", false, mv.id, "Kündigung vom 31.07.2026"]);
    await expect(legeKuendigungAn(editor, mv.id, eingang())).rejects.toThrow(MELDUNG_SCHON_OFFEN);

    await bestaetigeKuendigung(editor, k.id, k.version, {});
    expect(iso((await mvStand(mv.id)).ende)).toBe("2026-10-31");
    const fest = await holeKuendigung(viewer, k.id);
    expect([fest.status, iso(fest.gesetztesEnde), fest.vorigesEnde]).toEqual(["BESTAETIGT", "2026-10-31", null]);
    expect(fest.rechenweg).toEqual(k.rechenweg);
    await expect(bestaetigeKuendigung(editor, k.id, fest.version, {})).rejects.toBeInstanceOf(RegelFehler);
    await expect(loescheKuendigung(editor, k.id)).rejects.toThrow(/zuerst „Zurücknehmen“/);
    await expect(loescheMietverhaeltnis(admin, mv.id)).rejects.toThrow(/1 Kündigung/);
    // nach dem Bestätigen nur noch Notiz und Dokument
    await expect(aendereKuendigung(editor, k.id, fest.version, eingang({ zugangAm: "2026-08-10" }))).rejects.toBeInstanceOf(RegelFehler);
    const mitNotiz = await aendereKuendigung(editor, k.id, fest.version, eingang({ notiz: "per Einschreiben" }));
    expect([mitNotiz.notiz, mitNotiz.dokumentId]).toEqual(["per Einschreiben", k.dokumentId]);

    const r = await nimmKuendigungZurueck(editor, k.id, mitNotiz.version, {});
    expect(r).toMatchObject({ hinweis: null, offeneAufgaben: 0 });
    expect((await mvStand(mv.id)).ende).toBeNull();
    // danach ist eine neue Kündigung möglich, die alte bleibt im Verlauf
    await legeKuendigungAn(editor, mv.id, eingang({ zugangAm: "2026-09-10", datumSchreiben: "" }));
    expect((await listeKuendigungen(viewer, mv.id)).map((x) => x.status)).toEqual(["ERFASST", "ZURUECKGENOMMEN"]);
    expect((await db.auditLog.findMany({ where: { objektArt: "Kuendigung", objektId: k.id }, orderBy: { zeitpunkt: "asc" } })).map((l) => l.aktion)).toEqual(["anlegen", "bestaetigen", "aendern", "zuruecknehmen"]);
  });

  it("festgelegtes Ende: Abweichung nur mit Begründung; vorhandenes Ende wird beim Zurücknehmen wiederhergestellt bzw. bleibt nach einer Änderung", async () => {
    const { mv } = await bestand();
    const ohne = await fehlerVon(legeKuendigungAn(editor, mv.id, eingang({ festgelegtesEnde: "2026-09-30" })));
    expect(ohne?.feldFehler?.abweichungBegruendung).toMatch(/begründen/);
    await beendeMietverhaeltnis(editor, mv.id, 1, { ende: "2027-12-31" });
    const k = await legeKuendigungAn(editor, mv.id, eingang({ festgelegtesEnde: "2026-09-30", abweichungBegruendung: "Einigung vom 05.08.2026" }));
    expect(k.hinweise.join(" ")).toContain("Bestätigen ersetzt es");
    await bestaetigeKuendigung(editor, k.id, k.version, {});
    expect(iso((await mvStand(mv.id)).ende)).toBe("2026-09-30");
    await nimmKuendigungZurueck(editor, k.id, k.version + 1, {});
    expect(iso((await mvStand(mv.id)).ende)).toBe("2027-12-31");

    const zwei = await legeKuendigungAn(editor, mv.id, eingang());
    await bestaetigeKuendigung(editor, zwei.id, zwei.version, {});
    await beendeMietverhaeltnis(editor, mv.id, (await mvStand(mv.id)).version, { ende: "2026-11-15" });
    expect((await holeKuendigung(editor, zwei.id)).hinweise[0]).toContain("ein anderes Ende (15.11.2026)");
    expect((await nimmKuendigungZurueck(editor, zwei.id, zwei.version + 1, {})).hinweis).toContain("15.11.2026 statt 31.10.2026");
    expect(iso((await mvStand(mv.id)).ende)).toBe("2026-11-15");
  });

  it("Eingabefehler: Zugang in der Zukunft, Schreiben nach Zugang; fristlos ohne Ende lässt sich erst nach Festlegen bestätigen", async () => {
    const { mv } = await bestand();
    const morgen = datumZuEingabe(plusTage(heute(), 1));
    const f = await fehlerVon(legeKuendigungAn(editor, mv.id, eingang({ zugangAm: morgen })));
    expect(f?.feldFehler).toHaveProperty("zugangAm");
    expect((await fehlerVon(legeKuendigungAn(editor, mv.id, eingang({ datumSchreiben: "2026-08-10" }))))?.feldFehler).toHaveProperty("datumSchreiben");
    const k = await legeKuendigungAn(editor, mv.id, eingang({ von: "VERMIETER", art: "AUSSERORDENTLICH", form: "E_MAIL" }));
    expect([k.berechnetesEnde, k.mietende]).toEqual([null, null]);
    expect(k.hinweise.join(" ")).toContain("§ 568 Abs. 1 BGB");
    await expect(bestaetigeKuendigung(editor, k.id, k.version, {})).rejects.toThrow(/zuerst unter „Bearbeiten“/);
    const mit = await aendereKuendigung(editor, k.id, k.version, eingang({ von: "VERMIETER", art: "AUSSERORDENTLICH", festgelegtesEnde: "2026-08-15" }));
    await expect(aendereKuendigung(editor, k.id, k.version, eingang())).rejects.toBeInstanceOf(KonfliktFehler);
    await bestaetigeKuendigung(editor, k.id, mit.version, {});
    expect(iso((await mvStand(mv.id)).ende)).toBe("2026-08-15");
    // kein Schreiben an die Mieter bei einer Kündigung des Vermieters
    await expect(erzeugeKuendigungsbestaetigung(editor, k.id, {})).rejects.toThrow(MELDUNG_NUR_MIETER);
  });

  it("Frist prüfen speichert nichts; vereinbarte Frist und Ausschluss am Mietverhältnis wirken", async () => {
    const { mv } = await bestand();
    const frage = { von: "MIETER", zugangAm: "2030-03-04" };
    expect(iso((await pruefeKuendigungsfrist(viewer, mv.id, frage)).berechnetesEnde)).toBe("2030-05-31");
    await setzeKuendigungsregeln(editor, mv.id, 1, { kuendigungsfristMieterMonate: "1" });
    expect(iso((await pruefeKuendigungsfrist(viewer, mv.id, frage)).berechnetesEnde)).toBe("2030-03-31");
    await setzeKuendigungsregeln(editor, mv.id, 2, { kuendigungsausschlussBis: "2030-12-31" });
    expect(iso((await pruefeKuendigungsfrist(viewer, mv.id, frage)).berechnetesEnde)).toBe("2030-12-31");
    expect((await fehlerVon(setzeKuendigungsregeln(editor, mv.id, 3, { kuendigungsfristMieterMonate: "13" })))?.feldFehler).toHaveProperty("kuendigungsfristMieterMonate");
    expect(await db.kuendigung.count()).toBe(0);
  });

  it("versendete Abrechnung berührt: bestätigen und zurücknehmen nur mit ausdrücklicher Bestätigung", async () => {
    const { wohnung, mv } = await bestand();
    const a = await legeAbrechnungAn(editor, wohnung.id, { art: "NEBENKOSTEN", jahr: "2026", mietverhaeltnisId: mv.id, posten: [{ bezeichnung: "Wasser", betrag: "500", umlagefaehig: "ja" }] });
    await setzeAbrechnungsStatus(editor, a.id, a.version, { status: "VERSENDET" });
    const k = await legeKuendigungAn(editor, mv.id, eingang());
    const f = await fehlerVon(bestaetigeKuendigung(editor, k.id, k.version, {}));
    expect([f?.feld, f?.message]).toEqual(["mietzeitBestaetigt", expect.stringContaining("Die Abrechnung 2026 ist schon versendet")]);
    expect((await holeKuendigung(editor, k.id)).status).toBe("ERFASST");
    await bestaetigeKuendigung(editor, k.id, k.version, { mietzeitBestaetigt: "ja" });
    // zurück auf „kein Ende“ stellt die Mietzeit beim Versand wieder her: keine Rückfrage (Regel 8)
    await nimmKuendigungZurueck(editor, k.id, k.version + 1, {});
    expect((await mvStand(mv.id)).ende).toBeNull();
  });

  it("Zusammenspiel mit „mieterhoehung“: Staffel und offenes Verlangen nach dem Mietende bewirken nichts, bleiben aber stehen", async () => {
    const { mv } = await bestand();
    await setzeMietanpassung(editor, mv.id, 0, { art: "STAFFELMIETE" });
    // Staffeln vor (01.10.) und nach (01.12.) dem Mietende 31.10.2026, beide vor heute bzw. künftig je nach Testtag
    for (const [ab, cent] of [["2026-10-01", 85_000], ["2026-12-01", 90_000]] as const) {
      await db.mietstufe.create({ data: { mietverhaeltnisId: mv.id, gueltigAb: new Date(ab), kaltmieteCent: cent, nebenkostenVorauszahlungCent: 15_000, grund: "STAFFEL" } });
    }
    const verlangen = await db.mieterhoehung.create({ data: { mietverhaeltnisId: mv.id, art: "VERGLEICHSMIETE", datum: new Date("2026-09-10"), zugangAngenommen: new Date("2026-09-13"), wirksamAb: new Date("2026-12-01"), fristBis: new Date("2026-11-30"), bisherCent: 85_000, neuCent: 95_000, grundlage: {} } });
    await fuehreAlleMietenNach(new Date("2026-12-15"));
    expect((await mvStand(mv.id)).kaltmieteCent).toBe(90_000);

    const k = await legeKuendigungAn(editor, mv.id, eingang());
    await bestaetigeKuendigung(editor, k.id, k.version, {});
    // Miete zurück auf die zuletzt geltende Stufe, sofort und auch nach dem Lauf des Workers
    expect((await mvStand(mv.id)).kaltmieteCent).toBe(85_000);
    expect(await fuehreAlleMietenNach(new Date("2027-01-15"))).toBe(0);
    const konto = (await ladeMietkonten([mv.id], { stichtag: new Date("2027-02-15") })).get(mv.id)!;
    expect(konto.posten.map((p) => p.schluessel).filter((x) => x > "2026-10")).toEqual([]);
    expect(konto.grundlage.stufen.map((x) => iso(x.gueltigAb))).toEqual(["2020-03-01", "2026-10-01"]);
    const stand = await holeMietanpassung(viewer, mv.id);
    expect(stand.naechsteStaffeln).toEqual([]);
    expect(stufenNachEndeHinweis(stand.stufen, stand.ende)).toContain("ab 01.12.2026");
    expect(offeneErhoehungHinweise(stand.ende, [verlangen])[0]).toContain("bevor die neue Miete am 01.12.2026 gelten würde");
    // nichts wird von selbst zurückgezogen oder gelöscht; entfällt das Ende, gilt wieder alles
    expect(await db.mieterhoehung.findUniqueOrThrow({ where: { id: verlangen.id } })).toEqual(verlangen);
    await nimmKuendigungZurueck(editor, k.id, k.version + 1, {});
    await fuehreAlleMietenNach(new Date("2026-12-15"));
    expect((await mvStand(mv.id)).kaltmieteCent).toBe(90_000);
  });

  it("Zurücknehmen scheitert mit Grund, wenn schon ein Nachmieter eingetragen ist", async () => {
    const { wohnung, mv } = await bestand();
    const k = await legeKuendigungAn(editor, mv.id, eingang());
    await bestaetigeKuendigung(editor, k.id, k.version, {});
    await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2026-11-01", kaltmiete: "900", mieter: [{ name: "Nora Neu" }] });
    await expect(nimmKuendigungZurueck(editor, k.id, k.version + 1, {})).rejects.toThrow(/überschneidet sich mit dem Mietverhältnis ab 01.11.2026/);
    expect((await holeKuendigung(editor, k.id)).status).toBe("BESTAETIGT");
  });

  it("Schreiben „Bestätigung Ihrer Kündigung“: PDF am Mietverhältnis, nicht freigegeben, erst nach dem Bestätigen", async () => {
    const { mv } = await bestand();
    const k = await legeKuendigungAn(editor, mv.id, eingang());
    await expect(erzeugeKuendigungsbestaetigung(editor, k.id, {})).rejects.toThrow(/zuerst bestätigen/);
    await bestaetigeKuendigung(editor, k.id, k.version, {});
    const r = await erzeugeKuendigungsbestaetigung(editor, k.id, { datum: "2026-08-05", zusatz: "Der Keller ist auch zu räumen." });
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: r.dokumentId } });
    expect([dok.kategorie, dok.fuerMieter]).toEqual(["KORRESPONDENZ", false]);
    const text = (await lesePdf(await leseAbgelegteDatei(dok.sha256))).text.replace(/\s+/g, " ");
    for (const x of ["Sehr geehrte Frau Muster", "ich habe Ihre Kündigung vom 31.07.2026 am 03.08.2026 erhalten", "endet am 31.10.2026", "Seeweg 1, App. 3", "Der Keller ist auch zu räumen.", "vera@example.com"]) expect(text).toContain(x);
    expect((await holeKuendigung(editor, k.id)).bestaetigungDokumentId).toBe(r.dokumentId);
    // das eigene Schreiben ist nicht als Kündigung wählbar; gelöscht bleibt die Kündigung ohne Verweis
    expect(await waehlbareKuendigungsDokumente(editor, mv.id)).toEqual([]);
    await loescheDokument(admin, r.dokumentId);
    expect((await holeKuendigung(editor, k.id)).bestaetigungDokumentId).toBeNull();
  });

  it("Aufgaben zum Auszug: erst nach dem Bestätigen, abwählbar, nie doppelt; bleiben beim Zurücknehmen", async () => {
    const { wohnung, mv } = await bestand();
    const k = await legeKuendigungAn(editor, mv.id, eingang());
    expect(await holeAuszugAufgaben(viewer, mv.id)).toBeNull();
    await expect(legeAuszugAufgabenAn(editor, mv.id, { aufgaben: [{ schritt: "TERMIN" }] })).rejects.toThrow(MELDUNG_KEIN_VORGANG);
    await bestaetigeKuendigung(editor, k.id, k.version, {});
    expect((await holeAuszugAufgaben(viewer, mv.id))?.schritte).toHaveLength(7);
    const wahl = { aufgaben: [{ schritt: "KAUTION", faelligAm: "2027-02-15" }, { schritt: "EXPOSE" }] };
    // gleichzeitig zweimal: zusammen genau zwei Aufgaben
    const beide = await Promise.all([legeAuszugAufgabenAn(editor, mv.id, wahl), legeAuszugAufgabenAn(editor, mv.id, wahl)]);
    expect(beide.reduce((s, r) => s + r.angelegt, 0)).toBe(2);
    const liste = await db.aufgabe.findMany({ orderBy: { titel: "asc" } });
    expect(liste.map((a) => [a.titel, a.wohnungId, a.mietverhaeltnisId, a.kuendigungId, iso(a.faelligAm)])).toEqual([
      ["Kaution abrechnen", wohnung.id, mv.id, k.id, "2027-02-15"],
      ["Neuvermietung vorbereiten (Exposé)", wohnung.id, null, k.id, null],
    ]);
    const erledigt = await setzeAufgabenStatus(editor, liste[1].id, 1, { status: "ERLEDIGT" });
    expect(erledigt.auszugSchritt).toBe("EXPOSE");

    expect((await nimmKuendigungZurueck(editor, k.id, k.version + 1, {})).offeneAufgaben).toBe(1);
    expect(await db.aufgabe.count()).toBe(2);
    // neue Kündigung: die offene Aufgabe zählt als vorhanden, die erledigte aus dem alten Vorgang nicht
    const neu = await legeKuendigungAn(editor, mv.id, eingang());
    await bestaetigeKuendigung(editor, neu.id, neu.version, {});
    const vorhanden = (await holeAuszugAufgaben(viewer, mv.id))!.schritte.filter((x) => x.vorhanden).map((x) => x.schritt);
    expect(vorhanden).toEqual(["KAUTION"]);
  });

  it("Rechte: per Key erfassen und ändern ja – bestätigen, zurücknehmen, Schreiben, löschen und Aufhebungsvertrag nein", async () => {
    const { mv } = await bestand();
    const k = await legeKuendigungAn(adminKey, mv.id, eingang());
    await expect(legeKuendigungAn(viewer, mv.id, eingang())).rejects.toBeInstanceOf(VerbotenFehler);
    for (const a of [viewer, adminKey]) {
      await expect(bestaetigeKuendigung(a, k.id, k.version, {})).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(nimmKuendigungZurueck(a, k.id, k.version, {})).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(erzeugeKuendigungsbestaetigung(a, k.id, {})).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(loescheKuendigung(a, k.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(legeAufhebungsvertragAn(a, mv.id)).rejects.toBeInstanceOf(VerbotenFehler);
    }
    await loescheKuendigung(editor, k.id);
    expect(await db.kuendigung.count()).toBe(0);
  });

  it("Aufhebungsvertrag: vorbelegen, speichern, erzeugen, unterschreiben, Ende übernehmen, Aufgaben anbieten", async () => {
    const { mv } = await bestand();
    const { id } = await legeAufhebungsvertragAn(editor, mv.id);
    const a = await holeAufhebungsvertrag(editor, id);
    expect(a.angaben).toMatchObject({ bezeichnung: "WE 3", strasse: "Seeweg 1, App. 3", plz: "12345", mietbeginn: "2020-03-01", ende: "", vermieter: [{ name: "Vera Vermieter" }], mieter: [{ name: "Erika Muster" }] });
    const unvollstaendig = await fehlerVon(erzeugeAufhebungsvertrag(editor, id, 1));
    expect(unvollstaendig).toBeInstanceOf(EingabeFehler);
    expect(Object.keys(unvollstaendig!.feldFehler!)).toEqual(["ende", "rueckgabeAm"]);
    expect((await fehlerVon(aendereAufhebungsvertrag(editor, id, 1, { ...a.angaben, ausgleich: "MIETER", ausgleichBetrag: "viel" })))?.feldFehler).toHaveProperty("ausgleichBetrag");
    await aendereAufhebungsvertrag(editor, id, 1, { ...a.angaben, ende: "2027-04-30", rueckgabeAm: "2027-04-30", ausgleich: "MIETER", ausgleichBetrag: "1500", ausgleichFaelligAm: "2027-05-05" });
    await expect(aendereAufhebungsvertrag(editor, id, 1, a.angaben)).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(haengeVertragsdokumentAn(editor, { aufhebungsvertragId: id, unterschriebenAm: "2026-08-01", mieterUnterschrieben: true }, PDF)).rejects.toThrow(/erst an einen erzeugten Vertrag/);

    const { dokumentId } = await erzeugeAufhebungsvertrag(editor, id, 2);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    expect([dok.kategorie, dok.fuerMieter]).toEqual(["KORRESPONDENZ", false]);
    const pdf = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    const text = pdf.text.replace(/\s+/g, " ");
    for (const x of ["nicht Teil des Aufhebungsvertrags", "schließen folgenden Aufhebungsvertrag", "mit Ablauf des 30.04.2027", "1.500,00 €", "Seeweg 1, App. 3"]) expect(text).toContain(x);
    expect(text).not.toContain("folgenden Mietvertrag");
    await expect(verwerfeAufhebungsvertrag(editor, id)).rejects.toThrow(/schon erzeugt/);

    await expect(uebernimmAufhebungsende(editor, id, {})).rejects.toThrow(MELDUNG_NICHT_UNTERSCHRIEBEN);
    await expect(haengeVertragsdokumentAn(adminKey, { aufhebungsvertragId: id, dokumentId, unterschriebenAm: "2026-08-01", mieterUnterschrieben: true })).rejects.toBeInstanceOf(VerbotenFehler);
    // das erzeugte PDF selbst ist kein unterschriebenes Exemplar
    expect((await fehlerVon(haengeVertragsdokumentAn(editor, { aufhebungsvertragId: id, dokumentId, unterschriebenAm: "2026-08-01", mieterUnterschrieben: true })))?.feldFehler).toHaveProperty("dokumentId");
    const ex = await haengeVertragsdokumentAn(editor, { aufhebungsvertragId: id, unterschriebenAm: "2026-08-01", mieterUnterschrieben: true }, PDF);
    expect((await listeAufhebungsvertraege(viewer, mv.id)).map((x) => [x.zustand, iso(x.ende)])).toEqual([["teilweise", "2027-04-30"]]);
    await expect(uebernimmAufhebungsende(editor, id, {})).rejects.toThrow(MELDUNG_NICHT_UNTERSCHRIEBEN);
    await db.vertragsunterschrift.update({ where: { id: ex.id }, data: { vermieterUnterschrieben: true } });
    await uebernimmAufhebungsende(editor, id, {});
    expect(iso((await mvStand(mv.id)).ende)).toBe("2027-04-30");
    await legeAuszugAufgabenAn(editor, mv.id, { aufgaben: [{ schritt: "TERMIN" }] });
    expect(await db.aufgabe.findFirstOrThrow()).toMatchObject({ aufhebungsvertragId: id, kuendigungId: null });
    // gehört nicht zum Mietvertrag
    expect(await listeVertragsdokumente(viewer, mv.id)).toEqual([]);

    const kopie = await holeAufhebungsvertrag(editor, (await kopiereAufhebungsvertrag(editor, id)).id);
    expect([kopie.status, kopie.angaben.ausgleichBetrag, kopie.akte.zustand]).toEqual(["ENTWURF", "1500", "entwurf"]);
    await verwerfeAufhebungsvertrag(editor, kopie.id);
  });
});
