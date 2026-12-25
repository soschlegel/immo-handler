// Paket „schaeden“ (Datenbank): Schadensfall anlegen und ändern, Verlauf, Handwerker, Kostenträger, Versicherung, Verknüpfungen
// mit Buchungen und Dokumenten, Schreiben, Löschen und die Hinweise „Was steht an“. Der Weg des Mieters steht in
// mieterportal-schaeden.db.test.ts.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, formatiereDatum, heute, plusTage } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { legeBuchungAn } from "./buchungen";
import { legeDokumentAn } from "./dokumente";
import { listeMeineErinnerungen } from "./erinnerungen";
import { legeKontaktAn } from "./kontakte";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { ergaenzeSchaden, meldeSchaden } from "./mieterportal-schaeden";
import * as schaeden from "./schaeden";
import * as bezuege from "./schaeden-bezuege";
import { entferneSchadenFoto, fuegeSchadenFotosHinzu } from "./schaeden-fotos";
import * as schreiben from "./schaeden-schreiben";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";
import { legeVertragAn } from "./vertraege";
import { legeVermieterangabenAn } from "./vermieterangaben";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const png = (r = 1) => {
  const inhalt = testPng(40, 30, [r, 90, 160]);
  return { name: "f.png", groesse: inhalt.length, lese: async () => new Uint8Array(inhalt) };
};
const AUSGABE = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "480", datum: "2026-02-01" };

describe.skipIf(!hatTestDatenbank)("Schäden (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-schaden-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function bestand() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const ed = n.editor.sitzung;
    const x = await schaeden.legeSchadenAn(ed, { titel: "Fenster klemmt", beschreibung: "Der Griff dreht durch.", raum: "Bad", wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, gemeldetVon: "MIETER" });
    return { ...b, ed, x };
  }

  it("anlegen mit Vorgaben; Ort, Mietverhältnis, Meldetag und „Mieterbereich“ werden geprüft", async () => {
    const b = await bestand();
    expect(b.x).toMatchObject({ status: "GEMELDET", dringlichkeit: "NORMAL", kategorie: "SONSTIGES", kostentraeger: "OFFEN", gemeldetAm: heute() });
    const neu = (e: object) => fehlerVon(schaeden.legeSchadenAn(b.ed, { titel: "X", wohnungId: b.wohnungA.id, ...e }));
    expect(await neu({ mietverhaeltnisId: b.mvB.id })).toMatchObject({ feldFehler: { mietverhaeltnisId: schaeden.MELDUNG_MV_FREMD } });
    expect(await neu({ wohnungId: "", wohnobjektId: b.objekt.id, mietverhaeltnisId: b.mvA.id })).toMatchObject({ feldFehler: { mietverhaeltnisId: schaeden.MELDUNG_MV_FREMD } });
    expect(await neu({ gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: b.mvA.id })).toMatchObject({ feldFehler: { gemeldetVon: expect.any(String) } });
    expect(await neu({ gemeldetAm: datumZuEingabe(plusTage(heute(), 1)) })).toMatchObject({ feldFehler: { gemeldetAm: expect.any(String) } });
    expect(await neu({ wohnobjektId: b.objekt.id })).toBeInstanceOf(EingabeFehler);
  });

  it("Status mit Verlauf und Abschlusstag; veraltete Version → Konflikt; leerer Eintrag abgelehnt", async () => {
    const b = await bestand();
    const e = await schaeden.aendereSchaden(b.ed, b.x.id, 1, { verlauf: { status: "ERLEDIGT", notiz: "Griff getauscht" } });
    expect(e).toMatchObject({ status: "ERLEDIGT", abgeschlossenAm: heute(), version: 2 });
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { verlauf: { notiz: "x" } }))).toBeInstanceOf(KonfliktFehler);
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 2, { verlauf: {} }))).toBeInstanceOf(EingabeFehler);
    expect((await schaeden.aendereSchaden(b.ed, b.x.id, 2, { verlauf: { status: "IN_PRUEFUNG" } })).abgeschlossenAm).toBeNull();
    const s = await schaeden.holeSchaden(n.viewer.sitzung, b.x.id);
    expect(s.verlauf.map((v) => [v.vonStatus, v.nachStatus, v.notiz, v.nutzer?.name])).toEqual([
      ["ERLEDIGT", "IN_PRUEFUNG", null, "EDITOR"],
      ["GEMELDET", "ERLEDIGT", "Griff getauscht", "EDITOR"],
      [null, "GEMELDET", null, "EDITOR"],
    ]);
  });

  it("Meldung des Mieters: sein Text bleibt, die Einordnung nicht; Mitteilung nur dort und nur ein Mensch", async () => {
    const b = await bestand();
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { id } = await meldeSchaden(anna, b.mvA.id, { titel: "Leck", beschreibung: "Zeile 1\nZeile 2", dringlichkeit: "NOTFALL" });
    const stamm = { titel: "Leck", beschreibung: "Zeile 1\r\nZeile 2", raum: "", gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: b.mvA.id, dringlichkeit: "NORMAL", kategorie: "WASSER" };
    expect(await schaeden.aendereSchaden(b.ed, id, 1, { stammdaten: stamm })).toMatchObject({ dringlichkeit: "NORMAL", kategorie: "WASSER", version: 2 });
    for (const anders of [{ titel: "Anders" }, { beschreibung: "x" }, { mietverhaeltnisId: "" }, { gemeldetVon: "VERMIETER" }]) {
      expect(await fehlerVon(schaeden.aendereSchaden(b.ed, id, 2, { stammdaten: { ...stamm, ...anders } }))).toMatchObject({ message: schaeden.MELDUNG_MIETERTEXT });
    }
    const key: Akteur = { art: "key", nutzer: b.ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    expect(await fehlerVon(schaeden.aendereSchaden(key, id, 2, { verlauf: { mitteilung: "x" } }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { verlauf: { mitteilung: "x" } }))).toMatchObject({ feldFehler: { mitteilung: schaeden.MELDUNG_KEINE_MIETERMELDUNG } });
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { stammdaten: { ...stamm, wohnungId: b.wohnungA.id } }))).toMatchObject({ feldFehler: { gemeldetVon: expect.any(String) } });
  });

  it("Handwerker: vorhandener Kontakt des Objekts oder neu angelegt; Zeitfenster; Status im selben Schritt", async () => {
    const b = await bestand();
    const amMv = await legeKontaktAn(b.ed, { rolle: "BUERGE", name: "Bürge", mietverhaeltnisId: b.mvA.id });
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { vorgang: { kontaktId: amMv.id } }))).toMatchObject({ feldFehler: { kontaktId: schaeden.MELDUNG_KONTAKT_FREMD } });
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { vorgang: { terminAm: "2027-01-14", terminVon: "10:00", terminBis: "08:00" } }))).toMatchObject({ feldFehler: { terminBis: expect.any(String) } });
    expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, 1, { vorgang: { kontaktId: "neu" } }))).toMatchObject({ feldFehler: { neuFirma: expect.any(String) } });
    expect(await db.kontakt.count({ where: { rolle: "HANDWERKER" } })).toBe(0);
    const x = await schaeden.aendereSchaden(b.ed, b.x.id, 1, { vorgang: { kontaktId: "neu", neuFirma: "Fensterbau Muster", neuTelefon: "0123", terminAm: "2027-01-14", terminVon: "08:00", terminBis: "10:00", kostenschaetzung: "250", status: "TERMIN" } });
    expect(x).toMatchObject({ status: "TERMIN", kostenschaetzungCent: 25000, terminVon: "08:00" });
    expect(await db.kontakt.findUniqueOrThrow({ where: { id: x.kontaktId! }, include: { objekte: true } })).toMatchObject({ firma: "Fensterbau Muster", rolle: "HANDWERKER", objekte: [{ wohnobjektId: b.objekt.id, fuerMieter: false }] });
  });

  it("Kostenträger mit Vormerkung legt nichts an; Versicherung nur mit passendem Vertrag, ohne Stand leer", async () => {
    const b = await bestand();
    let x = await schaeden.aendereSchaden(b.ed, b.x.id, 1, { kostentraeger: { kostentraeger: "MIETER", forderung: "120", forderungNotiz: "Griff" } });
    expect(x.forderungCent).toBe(12000);
    expect([await db.buchung.count(), await db.kautionsbewegung.count()]).toEqual([0, 0]);
    x = await schaeden.aendereSchaden(b.ed, b.x.id, x.version, { kostentraeger: { kostentraeger: "VERMIETER", forderung: "120" } });
    expect(x.forderungCent).toBeNull();
    const police = await legeVertragAn(b.ed, { kategorie: "VERSICHERUNG", name: "Wohngebäude", wohnobjektId: b.objekt.id });
    const wartung = await legeVertragAn(b.ed, { kategorie: "WARTUNG", name: "Heizung", wohnobjektId: b.objekt.id });
    const fremd = await legeVertragAn(b.ed, { kategorie: "VERSICHERUNG", name: "Andere", wohnungId: b.wohnungB.id });
    for (const v of [wartung, fremd]) {
      expect(await fehlerVon(schaeden.aendereSchaden(b.ed, b.x.id, x.version, { versicherung: { versicherungStatus: "GEMELDET", versicherungVertragId: v.id } }))).toMatchObject({ feldFehler: { versicherungVertragId: schaeden.MELDUNG_VERTRAG_FREMD } });
    }
    x = await schaeden.aendereSchaden(b.ed, b.x.id, x.version, { versicherung: { versicherungStatus: "GEMELDET", versicherungVertragId: police.id, schadennummer: "S-1", erstattungErwartet: "300" } });
    expect(x).toMatchObject({ versicherungVertragId: police.id, erstattungErwartetCent: 30000 });
    x = await schaeden.aendereSchaden(b.ed, b.x.id, x.version, { versicherung: { versicherungStatus: "", schadennummer: "S-1" } });
    expect(x).toMatchObject({ versicherungStatus: null, versicherungVertragId: null, schadennummer: null, erstattungErwartetCent: null });
  });

  it("Buchungen und Dokumente: anlegen, verknüpfen, summieren, lösen; Fremdes und doppelt Verknüpftes abgelehnt", async () => {
    const b = await bestand();
    const { buchung } = await bezuege.legeSchadenBuchungAn(b.ed, b.x.id, { ...AUSGABE, wohnungId: b.wohnungB.id }, { name: "r.pdf", inhalt: testPdf("Rechnung") });
    expect(buchung).toMatchObject({ wohnungId: b.wohnungA.id, betragCent: 48000, version: 1 });
    expect(buchung.dokumentId).not.toBeNull();
    const amObjekt = await legeBuchungAn(b.ed, { ...AUSGABE, betrag: "20", wohnobjektId: b.objekt.id });
    const erstattung = await legeBuchungAn(b.ed, { art: "EINNAHME", kategorie: "SONSTIGE", betrag: "300", datum: "2026-03-01", wohnungId: b.wohnungA.id });
    const fremd = await legeBuchungAn(b.ed, { ...AUSGABE, wohnungId: b.wohnungB.id });
    await bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, amObjekt.id);
    await bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, erstattung.id);
    expect(await fehlerVon(bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, fremd.id))).toMatchObject({ feldFehler: { buchungId: bezuege.MELDUNG_BUCHUNG_FREMD } });
    const zweiter = await schaeden.legeSchadenAn(b.ed, { titel: "Y", wohnungId: b.wohnungA.id });
    expect(await fehlerVon(bezuege.verknuepfeSchadenBuchung(b.ed, zweiter.id, erstattung.id))).toBeInstanceOf(RegelFehler);
    const kosten = async () => (await bezuege.holeSchadenBezuege(n.viewer.sitzung, b.x.id)).kosten;
    expect(await kosten()).toEqual({ ausgabenCent: 50000, einnahmenCent: 30000, restCent: 20000, erstattungVersicherungCent: 0, einnahmenOhneAngabeCent: 30000 });
    // Herkunft nachtragen; erneut ohne Angabe verknüpft bleibt sie. Schadensersatz des Mieters zählt nicht als Erstattung.
    await bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, erstattung.id, { schadenRolle: "VERSICHERUNG" });
    await bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, erstattung.id);
    const { buchung: ersatz } = await bezuege.legeSchadenBuchungAn(b.ed, b.x.id, { art: "EINNAHME", kategorie: "SONSTIGE", betrag: "50", datum: "2026-03-02", mietverhaeltnisId: b.mvA.id, schadenRolle: "MIETER" }, null);
    expect(await kosten()).toMatchObject({ einnahmenCent: 35000, erstattungVersicherungCent: 30000, einnahmenOhneAngabeCent: 0 });
    expect(await fehlerVon(bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, ersatz.id, { schadenRolle: "ANDERS" }))).toMatchObject({ feldFehler: { schadenRolle: expect.any(String) } });
    // an einer Ausgabe hat die Angabe keine Wirkung; gelöst ist sie weg
    await bezuege.verknuepfeSchadenBuchung(b.ed, b.x.id, amObjekt.id, { schadenRolle: "VERSICHERUNG" });
    await bezuege.loeseSchadenBuchung(b.ed, b.x.id, ersatz.id);
    expect(await db.buchung.findMany({ where: { id: { in: [amObjekt.id, ersatz.id] } }, select: { schadenRolle: true } })).toEqual([{ schadenRolle: null }, { schadenRolle: null }]);
    await bezuege.verknuepfeSchadenBuchung(b.ed, zweiter.id, ersatz.id);
    expect(await db.buchung.findUniqueOrThrow({ where: { id: erstattung.id } })).toMatchObject({ version: 1, betragCent: 30000 });
    await bezuege.loeseSchadenBuchung(b.ed, b.x.id, amObjekt.id);
    expect((await bezuege.holeSchadenBezuege(b.ed, b.x.id)).buchungen).toHaveLength(2);

    const { id: angebot } = await bezuege.legeSchadenDokumentAn(b.ed, b.x.id, { rolle: "ANGEBOT", titel: "Angebot Muster" }, { name: "a.pdf", inhalt: testPdf("Angebot") });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: angebot } })).toMatchObject({ schadenId: b.x.id, schadenRolle: "ANGEBOT", wohnungId: b.wohnungA.id, fuerMieter: false });
    const fremdesDok = await legeDokumentAn(b.ed, { titel: "F", kategorie: "SONSTIGES", mietverhaeltnisId: b.mvB.id }, { name: "f.pdf", inhalt: testPdf("F") });
    expect(await fehlerVon(bezuege.verknuepfeSchadenDokument(b.ed, b.x.id, fremdesDok.id))).toMatchObject({ feldFehler: { dokumentId: bezuege.MELDUNG_DOKUMENT_FREMD } });
    const auswahl = await bezuege.schadenAuswahl(b.ed, b.x.id);
    expect(auswahl.dokumente.map((d) => d.id)).not.toContain(fremdesDok.id);
    expect(auswahl.buchungen.map((y) => y.id)).toEqual([amObjekt.id]);
    // Scheitert die Buchung, entsteht weder Beleg noch Verknüpfung
    const vorher = await db.dokument.count();
    expect(await fehlerVon(bezuege.legeSchadenBuchungAn(b.ed, b.x.id, { ...AUSGABE, mietverhaeltnisId: b.mvB.id }, { name: "z.pdf", inhalt: testPdf("Z") }))).toBeInstanceOf(EingabeFehler);
    expect(await db.dokument.count()).toBe(vorher);
  });

  it("Löschen: Verlauf und Fotos (mit Datei) weg, Buchung, Dokument und Aufgabe bleiben ohne Verweis", async () => {
    const b = await bestand();
    await fuegeSchadenFotosHinzu(b.ed, b.x.id, [png(1), png(200)]);
    const fotos = await db.schadenFoto.findMany({ orderBy: { reihenfolge: "asc" } });
    await entferneSchadenFoto(b.ed, fotos[0].id);
    expect([await dateiVorhanden(fotos[0].sha256), await dateiVorhanden(fotos[1].sha256)]).toEqual([false, true]);
    await bezuege.legeSchadenBuchungAn(b.ed, b.x.id, AUSGABE, null);
    await bezuege.legeSchadenDokumentAn(b.ed, b.x.id, {}, { name: "a.pdf", inhalt: testPdf("A") });
    const aufgabe = await bezuege.legeSchadenAufgabeAn(b.ed, b.x.id, { titel: "Nachfassen" });
    expect((await bezuege.holeSchadenBezuege(b.ed, b.x.id)).aufgaben.map((a) => a.id)).toEqual([aufgabe.id]);
    const key: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    expect(await fehlerVon(schaeden.loescheSchaden(key, b.x.id))).toBeInstanceOf(VerbotenFehler);
    await schaeden.loescheSchaden(b.ed, b.x.id);
    expect(await dateiVorhanden(fotos[1].sha256)).toBe(false);
    expect([await db.schadenVerlauf.count(), await db.schadenFoto.count()]).toEqual([0, 0]);
    expect([await db.buchung.count({ where: { schadenId: null } }), await db.dokument.count({ where: { schadenId: null } }), await db.aufgabe.count({ where: { schadenId: null } })]).toEqual([1, 1, 1]);
  });

  it("Schreiben: Auftrag nennt den Mieter nur mit Haken; Terminankündigung liegt am Mietverhältnis; nichts ist freigegeben", async () => {
    const b = await bestand();
    await legeVermieterangabenAn(n.admin.sitzung, { name: "Vera Vermieter", anschrift: "Ahornallee 1\n12345 Berlin", telefon: "030 1" });
    await db.mieter.update({ where: { id: b.mieterA.id }, data: { telefon: "0170 999" } });
    const auftrag = { beschreibung: "Griff ersetzen", kostenArt: "RAHMEN", kostenrahmen: "250", wunschtermin: "ab 10.01.2027", rechnungAn: "Vera Vermieter\nAhornallee 1" };
    expect(await fehlerVon(schreiben.erzeugeHandwerkerauftrag(b.ed, b.x.id, auftrag))).toMatchObject({ message: schreiben.MELDUNG_OHNE_HANDWERKER });
    const termin = plusTage(heute(), 10);
    await schaeden.aendereSchaden(b.ed, b.x.id, 1, { vorgang: { kontaktId: "neu", neuFirma: "Fensterbau Muster", neuAnschrift: "Werkweg 2\n12345 Berlin", terminAm: datumZuEingabe(termin), terminVon: "08:00", terminBis: "10:00" } });
    await fuegeSchadenFotosHinzu(b.ed, b.x.id, [png()]);
    const fotoIds = (await db.schadenFoto.findMany()).map((f) => f.id);
    const lies = async (id: string) => {
      const d = await db.dokument.findUniqueOrThrow({ where: { id } });
      return { d, text: (await lesePdf(await leseAbgelegteDatei(d.sha256))).text.replace(/\s+/g, " ") };
    };
    const ohne = await lies((await schreiben.erzeugeHandwerkerauftrag(b.ed, b.x.id, { ...auftrag, fotoIds })).dokumentId);
    expect(ohne.d).toMatchObject({ schadenId: b.x.id, schadenRolle: "SCHREIBEN", wohnungId: b.wohnungA.id, fuerMieter: false, kategorie: "KORRESPONDENZ" });
    expect(ohne.text).toMatch(/Fensterbau Muster.*Griff ersetzen.*250,00.*Anlage: Fotos/);
    expect(ohne.text).not.toMatch(/Anna Mieterin|0170 999/);
    const mit = await lies((await schreiben.erzeugeHandwerkerauftrag(b.ed, b.x.id, { ...auftrag, kostenArt: "ANGEBOT", mieterNennen: "ja" })).dokumentId);
    expect(mit.text).toMatch(/Bitte um ein Angebot.*Anna Mieterin \(Telefon 0170 999\)/);
    expect(await fehlerVon(schreiben.erzeugeHandwerkerauftrag(b.ed, b.x.id, { ...auftrag, fotoIds: ["fremd"] }))).toMatchObject({ feldFehler: { fotoIds: expect.any(String) } });

    const t = await lies((await schreiben.erzeugeTerminankuendigung(b.ed, b.x.id, { anlass: "Fenstergriff im Bad" })).dokumentId);
    expect(t.d).toMatchObject({ schadenId: b.x.id, mietverhaeltnisId: b.mvA.id, fuerMieter: false });
    expect(t.text).toContain(`Dafür kommt Fensterbau Muster am ${formatiereDatum(termin)}, zwischen 08:00 und 10:00 Uhr zu Ihnen.`);
    expect(await fehlerVon(schreiben.erzeugeTerminankuendigung(b.ed, b.x.id, { anlass: "x", datum: datumZuEingabe(plusTage(termin, 1)) }))).toBeInstanceOf(RegelFehler);
    const key: Akteur = { art: "key", nutzer: b.ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    expect(await fehlerVon(schreiben.erzeugeTerminankuendigung(key, b.x.id, { anlass: "x" }))).toBeInstanceOf(VerbotenFehler);
    expect((await db.schaden.findUniqueOrThrow({ where: { id: b.x.id } })).status).toBe("GEMELDET");
  });

  it("Hinweise: Meldung, Ergänzung, Notfall und Stillstand – ein offener Notfall immer, ohne Text des Mieters", async () => {
    const b = await bestand();
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { id } = await meldeSchaden(anna, b.mvA.id, { titel: "FREITEXT", beschreibung: "FREITEXT", dringlichkeit: "NOTFALL" });
    await db.schaden.update({ where: { id: b.x.id }, data: { bewegtAm: plusTage(new Date(), -15) } });
    // Kaufkandidat mit offenem Notfall: nie ein Hinweis
    const kandidat = await db.wohnobjekt.create({ data: { name: "Kandidat", strasse: "Weg 1", plz: "12345", ort: "Berlin", status: "ZU_PRUEFEN" } });
    await schaeden.legeSchadenAn(b.ed, { titel: "Kandidat", wohnobjektId: kandidat.id, dringlichkeit: "NOTFALL" });
    const stand = async () => {
      await fuehreErinnerungslaufAus({ nurNutzerId: n.editor.id });
      return (await listeMeineErinnerungen(b.ed)).map((h) => [h.anlass, h.titel, h.ziel]).filter(([a]) => a.startsWith("schaden")).sort();
    };
    const still = ["schaden-stillstand", "Schaden ohne Bewegung seit 14 Tagen: Fenster klemmt", `/schaeden/${b.x.id}`];
    expect(await stand()).toEqual([["schaden-notfallmeldung", "Notfall vom Mieter gemeldet: Anna Mieterin", `/schaeden/${id}`], still]);
    await schaeden.aendereSchaden(b.ed, id, 1, { verlauf: { status: "IN_PRUEFUNG" } });
    await schaeden.aendereSchaden(b.ed, b.x.id, 1, { verlauf: { notiz: "angerufen" } });
    expect((await stand()).map(([a]) => a)).toEqual(["schaden-notfall"]);
    await ergaenzeSchaden(anna, b.mvA.id, id, { text: "FREITEXT" });
    const e = await stand();
    // Paket „nacharbeit7“: Die Ergänzung verdrängt den offenen Notfall nicht
    expect(e.map(([a]) => a)).toEqual(["schaden-ergaenzung", "schaden-notfall"]);
    expect(JSON.stringify(e)).not.toContain("FREITEXT");
    // Handwerker oder Termin eintragen erledigt „Neue Angaben des Mieters“, eine Kostenschätzung allein nicht; danach Neues schon
    await schaeden.aendereSchaden(b.ed, id, 2, { vorgang: { kostenschaetzung: "100" } });
    expect((await stand()).map(([a]) => a)).toEqual(["schaden-ergaenzung", "schaden-notfall"]);
    await schaeden.aendereSchaden(b.ed, id, 3, { vorgang: { kostenschaetzung: "100", terminAm: "2030-01-10" } });
    expect((await stand()).map(([a]) => a)).not.toContain("schaden-ergaenzung");
    await ergaenzeSchaden(anna, b.mvA.id, id, { text: "FREITEXT" });
    expect((await stand()).map(([a]) => a)).toEqual(["schaden-ergaenzung", "schaden-notfall"]);
    await schaeden.aendereSchaden(b.ed, id, 4, { vorgang: { kontaktId: "neu", neuFirma: "Muster", kostenschaetzung: "100", terminAm: "2030-01-10" } });
    expect((await stand()).map(([a]) => a)).not.toContain("schaden-ergaenzung");
    await schaeden.aendereSchaden(b.ed, id, 5, { verlauf: { status: "ERLEDIGT" } });
    expect(await stand()).toEqual([]);
  });
});
