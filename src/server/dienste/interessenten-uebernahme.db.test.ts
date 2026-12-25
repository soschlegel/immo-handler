// Datenbank-Tests: Was beim Übernehmen als Mieter wohin geht (Paket „interessenten“) – Selbstauskunft als PDF, Nachweise als geschützte
// Dokumente mit Löschdatum – und dass geschützte Dokumente nirgends mit Inhalt auftauchen: nicht für Mieter, nicht in Texterkennung, KI,
// Suche, Jahresmappe, Auswahl oder über Schnittstellen.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { FRAGE, frageSchwelle } from "@/lib/interessenten/fragen";
import { nachweisFrist } from "@/lib/interessenten/regeln";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { ladeBereich, ladeMappenDaten } from "@/server/belege/laden";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { ladeDokument, leseTextAus, textAuslesen } from "@/server/jobs/arten/dokumente";
import { texterkennung } from "@/server/jobs/arten/texterkennung";
import type { AbgeholterJob } from "@/server/jobs/registry";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { sucheAuswahlDokumente } from "./dokument-auswahl";
import { aendereDokument, ladeDokumentDatei, listeDokumente, loescheDokument, sendeDokumentAnKi } from "./dokumente";
import { listeMeineErinnerungen } from "./erinnerungen";
import { holeInteressent } from "./interessenten";
import { interessentenBestand, linkFuer, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { uebernimmVorschlaege } from "./interessenten-vorschlaege";
import { ladeNachweisHoch, speichereAngaben } from "./interessentenportal";
import { mitFrischenBegrenzungen, zugangFuer } from "./mieter-test-hilfe";
import { holeMeinMietverhaeltnis, ladeMeineDokumentDatei, listeMeineDokumente } from "./mieterportal";
import { aendereMietverhaeltnis, holeMietverhaeltnis } from "./mietverhaeltnisse";
import { suche } from "./suche";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const IP = "203.0.113.10";
const B = { oeffentlicheStelle: "nein", personen: [{ vorname: "Mara", name: "Muster", beruf: "GAERTNERIN", arbeitgeber: "Grün GmbH" }], erwachsene: "2", schwelleErreicht: "ja", haustiere: "ja", haustiereWelche: "Dackel", insolvenz: "nein" };
const C = { verzugZweiMonate: "nein", kuendigung: "nein", personen: [{ anrede: "FRAU", vorname: "Mara", name: "Muster", geburtsdatum: "1990-05-06", anschrift: "Altweg 3, 04109 Leipzig" }] };
const quelle = (t: string) => ({ name: "x.pdf", groesse: 500, lese: async () => new Uint8Array(testPdf(t)) });
const job = (id: string) => ({ id: "j", nutzlast: { objekt: id }, versuche: 1 }) as unknown as AbgeholterJob;

describe.skipIf(!hatTestDatenbank)("Übernahme ins Mietverhältnis und geschützte Dokumente (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-interessenten-ue-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  const beginn = plusTage(heute(), 20);
  async function bereit() {
    const ed = n.editor.sitzung;
    const { w1, objekt } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    await speichereAngaben(await linkFuer(ed, id, "ANMIETUNG"), IP, B);
    const c = await linkFuer(ed, id, "ENTSCHEIDUNG");
    await speichereAngaben(c, IP, C);
    await ladeNachweisHoch(c, IP, "EINKOMMEN", [quelle("LOHNZETTEL-INHALT")]);
    await ladeNachweisHoch(c, IP, "BONITAET", [quelle("BONITAET-INHALT")]);
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, x.vorschlaege.map((v) => v.schluessel));
    const v = await uebernahmeVorgaben(ed, id);
    const eingabe = { beginn: datumZuEingabe(beginn), kaltmiete: "650", mieter: v.mieter.map((m) => ({ name: m.name, geburtsdatum: datumZuEingabe(m.geburtsdatum), bisherigeAnschrift: m.bisherigeAnschrift })), gezeigt: v.gezeigt };
    return { ed, w1, objekt, id, c, v, eingabe };
  }
  const dokumente = (mietverhaeltnisId: string) => db.dokument.findMany({ where: { mietverhaeltnisId }, orderBy: { titel: "asc" } });

  it("Selbstauskunft als PDF mit allen gestellten Fragen, Antworten und Nachweisliste; danach stehen die Antworten nirgends sonst", async () => {
    const { ed, id, v, eingabe } = await bereit();
    expect(v).toMatchObject({ selbstauskunft: true, nachweise: [{ art: "EINKOMMEN", typ: "PDF" }, { art: "BONITAET" }] });
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const d = (await dokumente(mietverhaeltnisId)).find((x) => x.titel.startsWith("Selbstauskunft vom "))!;
    expect(d).toMatchObject({ geschuetzt: true, fuerMieter: false, text: null, loeschenAb: null, kategorie: "SONSTIGES", mimeTyp: "application/pdf" });
    const text = (await leseTextAus(await leseAbgelegteDatei(d.sha256), "application/pdf")).replace(/\s+/g, " ");
    for (const t of [FRAGE.oeffentlicheStelle, frageSchwelle(249000), FRAGE.haustiere, FRAGE.insolvenz, FRAGE.raeumungstitel, FRAGE.verzugZweiMonate, FRAGE.verzugLaenger, FRAGE.kuendigung, "GAERTNERIN", "Grün GmbH", "Dackel", "keine Angabe", "Künftiger Vertragspartner", "Mara Muster", "06.05.1990", "Einkommensnachweis", "Bonitätsnachweis", "Seite 1 von"]) {
      expect(text.replace(/\s/g, ""), t).toContain(t.replace(/\s/g, ""));
    }
    expect(text).not.toMatch(/LOHNZETTEL|BONITAET-INHALT|INTERNE-NOTIZ/);
    expect(await db.auditLog.findFirst({ where: { aktion: "erzeugen", objektArt: "Selbstauskunft", objektId: mietverhaeltnisId } })).toMatchObject({ details: { dokumentId: d.id } });
    expect(JSON.stringify(await db.auditLog.findMany())).not.toMatch(/GAERTNERIN|Dackel/);
    expect([await db.interessentLink.count({ where: { interessentId: id } }), await db.interessentUnterlage.count()]).toEqual([0, 0]);
    expect(await holeInteressent(ed, id)).toMatchObject({ stand: "VERTRAG", mietverhaeltnisId, loeschen: null, eingaenge: [], notiz: null });
  });

  it("Nachweise gehen mit: Vorgabe ein Jahr nach Mietbeginn, eigenes Datum, ohne Frist oder gar nicht; derselbe Inhalt, keine Kopie", async () => {
    const { ed, id, v, eingabe } = await bereit();
    const vorher = await db.interessentUnterlage.findMany({ orderBy: { erstelltAm: "asc" } });
    const mit = (nachweise: unknown[]) => uebernimmAlsMieter(ed, id, String(v.version), { ...eingabe, nachweise });
    await expect(mit([{ id: vorher[0].id, wahl: "DATUM", loeschenAb: "" }])).rejects.toBeInstanceOf(EingabeFehler);
    await expect(mit([{ id: vorher[0].id, wahl: "IRGENDWAS" }])).rejects.toBeInstanceOf(EingabeFehler);
    expect(await db.mietverhaeltnis.count()).toBe(0);
    const { mietverhaeltnisId } = await mit([{ id: vorher[0].id, wahl: "JAHR" }, { id: vorher[1].id, wahl: "NICHT" }]);
    const nachweise = (await dokumente(mietverhaeltnisId)).filter((d) => !d.titel.startsWith("Selbstauskunft"));
    expect(nachweise).toMatchObject([{ sha256: vorher[0].sha256, geschuetzt: true, loeschenAb: nachweisFrist(beginn), titel: expect.stringMatching(/^Einkommensnachweis vom /) }]);
    expect(await db.interessentUnterlage.findMany()).toMatchObject([{ id: vorher[1].id }]);
    expect((await holeInteressent(ed, id)).loeschen).toMatchObject({ grund: "pruefdaten" });
    expect([await dateiVorhanden(vorher[0].sha256), await dateiVorhanden(vorher[1].sha256)]).toEqual([true, true]);
  });

  it("kommt nach dem Öffnen der Maske noch etwas dazu, wird nichts übernommen und kein PDF bleibt liegen", async () => {
    const { ed, id, c, v, eingabe } = await bereit();
    await ladeNachweisHoch(c, IP, "BONITAET", [quelle("ZUSAETZLICH")]);
    await expect(uebernimmAlsMieter(ed, id, String(v.version), eingabe)).rejects.toBeInstanceOf(KonfliktFehler);
    expect([await db.mietverhaeltnis.count(), await db.dokument.count(), (await holeInteressent(ed, id)).stand]).toEqual([0, 0, "AUSGEWAEHLT"]);
  });

  it("geschützt: keine Aufträge, keine Texterkennung, KI, Suche, Mappe oder Auswahl; die Datenbank verhindert Text und Freigabe", async () => {
    const { ed, id, v, eingabe, w1 } = await bereit();
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const alle = await dokumente(mietverhaeltnisId);
    expect(alle).toHaveLength(3);
    expect(await db.job.count()).toBe(0);
    for (const d of alle) {
      // auch ein untergeschobener Auftrag liest nichts
      await expect(ladeDokument(d.id)).rejects.toThrow(/geschützt/);
      await expect(textAuslesen.ausfuehren(job(d.id))).rejects.toThrow(/geschützt/);
      await texterkennung.ausfuehren(job(d.id));
      expect(await db.dokument.findUniqueOrThrow({ where: { id: d.id } })).toEqual(d);
      await expect(sendeDokumentAnKi(ed, d.id)).rejects.toBeInstanceOf(RegelFehler);
      await expect(db.dokument.update({ where: { id: d.id }, data: { text: "x" } })).rejects.toThrow();
      await expect(db.dokument.update({ where: { id: d.id }, data: { fuerMieter: true } })).rejects.toThrow();
      const werte = { titel: d.titel, kategorie: "SONSTIGES", datum: "", notiz: "" };
      await expect(aendereDokument(ed, d.id, d.version, { ...werte, fuerMieter: "ja" })).rejects.toBeInstanceOf(EingabeFehler);
      await expect(aendereDokument(ed, d.id, d.version, { ...werte, wohnungId: w1.id })).rejects.toBeInstanceOf(EingabeFehler);
    }
    for (const q of ["Selbstauskunft", "Einkommensnachweis", "LOHNZETTEL"]) expect(JSON.stringify(await suche(ed, { q })), q).not.toMatch(new RegExp(alle.map((d) => d.id).join("|")));
    expect((await sucheAuswahlDokumente(ed, `vertrag:${mietverhaeltnisId}`)).eintraege).toEqual([]);
    expect(JSON.stringify(await ladeMappenDaten(await ladeBereich({ art: "gesamt" }), heute().getUTCFullYear()))).not.toMatch(new RegExp(alle.map((d) => d.id).join("|")));
    // In der Dokumentenliste stehen sie, mit Kennzeichen und Löschdatum
    expect((await listeDokumente(ed, { art: "mietverhaeltnis", id: mietverhaeltnisId })).map((d) => d.eintrag.geschuetzt)).toEqual([true, true, true]);
  });

  it("Inhalt nur für Bearbeiter in der Web-Oberfläche, jeder Abruf im AuditLog; Leser, Keys, REST und Mieter bekommen ihn nie", async () => {
    const { ed, id, v, eingabe } = await bereit();
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), { ...eingabe, mieter: [{ ...eingabe.mieter[0], email: "mara@mieter.test" }] });
    const d = (await dokumente(mietverhaeltnisId)).find((x) => x.titel.startsWith("Einkommen"))!;
    expect((await ladeDokumentDatei(ed, d.id)).inhalt.length).toBeGreaterThan(100);
    expect(await db.auditLog.count({ where: { aktion: "ansehen", objektArt: "Dokument", objektId: d.id } })).toBe(1);
    await expect(ladeDokumentDatei(n.viewer.sitzung, d.id)).rejects.toBeInstanceOf(VerbotenFehler);
    const { key } = await neuerKey(n.editor, "WRITE");
    const kopf = { headers: { authorization: `Bearer ${key}` } };
    const pfad = `http://localhost/api/v1/dokumente/${d.id}`;
    const ctx = { art: "dokumente", id: d.id };
    await db.dokument.update({ where: { id: d.id }, data: { notiz: "NOTIZ-GEHEIM" } });
    const r = await einzel.GET(new Request(`${pfad}?text=true`, kopf), { params: Promise.resolve(ctx) });
    const rumpf = await r.text();
    expect(r.status).toBe(200);
    expect(JSON.parse(rumpf).daten).toMatchObject({ geschuetzt: true, notiz: null, text: null, loeschenAb: datumZuEingabe(d.loeschenAb) });
    expect(rumpf).not.toMatch(/NOTIZ-GEHEIM|LOHNZETTEL/);
    for (const [u, methode] of [["datei", "GET"], ["ki-auswertung", "POST"], ["texterkennung", "POST"]] as const) {
      const a = await unterpfad[methode](new Request(`${pfad}/${u}`, { method: methode, ...kopf }), { params: Promise.resolve({ ...ctx, unterpfad: u }) });
      expect(a.status, u).toBeGreaterThanOrEqual(400);
    }
    const patch = await einzel.PATCH(new Request(pfad, { method: "PATCH", headers: { ...kopf.headers, "content-type": "application/json" }, body: JSON.stringify({ base_version: d.version, titel: "X" }) }), { params: Promise.resolve(ctx) });
    expect(patch.status).toBe(403);

    const m = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId } });
    const mieter = await zugangFuer(n.admin.sitzung, m.id);
    expect(await listeMeineDokumente(mieter.akteur, mietverhaeltnisId)).toEqual([]);
    await expect(ladeMeineDokumentDatei(mieter.akteur, d.id)).rejects.toThrow();
    await expect(ladeDokumentDatei(mieter.akteur, d.id)).rejects.toThrow();
    // Geburtsdatum und bisherige Anschrift sieht der Mieterbereich nicht
    expect(JSON.stringify(await holeMeinMietverhaeltnis(mieter.akteur, mietverhaeltnisId))).not.toMatch(/1990|Altweg|geburtsdatum|bisherigeAnschrift/);
  });

  it("Löschdatum: änderbar, erinnert täglich, gelöscht wird nur durch Menschen; am normalen Dokument ebenso", async () => {
    const { ed, id, v, eingabe } = await bereit();
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const d = (await dokumente(mietverhaeltnisId)).find((x) => x.titel.startsWith("Einkommen"))!;
    const am = (tage: number, stunde: number) => new Date(heute().getTime() + tage * 86_400_000 + stunde * 3_600_000);
    const hinweis = () => db.erinnerung.findFirst({ where: { nutzerId: ed.nutzer.id, anlass: "dokument-loeschen", erledigtAm: null } });
    await fuehreErinnerungslaufAus({ jetzt: am(0, 10) });
    expect(await hinweis()).toBeNull();
    const werte = { titel: d.titel, kategorie: "SONSTIGES", datum: "", notiz: "" };
    await aendereDokument(ed, d.id, d.version, { ...werte, loeschenAb: datumZuEingabe(heute()) });
    await fuehreErinnerungslaufAus({ jetzt: am(0, 10) });
    expect(await hinweis()).toMatchObject({ bezugId: d.id });
    expect(JSON.stringify(await listeMeineErinnerungen(ed))).toContain("Dokument löschen: Einkommensnachweis");
    await db.erinnerung.updateMany({ data: { gelesenAm: new Date(), gesendetAm: am(0, 10), erzeugtAm: am(0, 10) } });
    await fuehreErinnerungslaufAus({ jetzt: am(1, 12) });
    expect(await hinweis()).toMatchObject({ gelesenAm: null, wiederholtAm: am(1, 12) });
    expect(await db.dokument.count({ where: { id: d.id } })).toBe(1);
    // ohne das Feld bleibt das Datum, leer heißt ohne Löschdatum
    await aendereDokument(ed, d.id, d.version + 1, werte);
    expect((await db.dokument.findUniqueOrThrow({ where: { id: d.id } })).loeschenAb).toEqual(heute());
    await aendereDokument(ed, d.id, d.version + 2, { ...werte, loeschenAb: "" });
    await fuehreErinnerungslaufAus({ jetzt: am(1, 13) });
    expect(await hinweis()).toBeNull();
    await loescheDokument(n.admin.sitzung, d.id);
    expect(await dateiVorhanden(d.sha256)).toBe(false);
  });

  it("Bankverbindung und Notfallkontakt gehen ans Mietverhältnis, aber nicht ins PDF (Paket „ansicht“)", async () => {
    const { ed, id, c } = await bereit();
    await speichereAngaben(c, IP, { ...C, iban: "DE02120300000000202051", kontoinhaber: "KONTO-MARA", notfallName: "NOTFALL-KIM", notfallTelefon: "0341 998877" });
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, x.vorschlaege.map((v) => v.schluessel));
    const v = await uebernahmeVorgaben(ed, id);
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), {
      beginn: datumZuEingabe(beginn), kaltmiete: "650", mieter: [{ name: "Mara Muster" }], gezeigt: v.gezeigt,
      iban: v.iban, kontoinhaber: v.kontoinhaber, notfallName: v.notfallName, notfallTelefon: v.notfallTelefon,
    });
    expect(await db.mieterBankverbindung.count({ where: { mietverhaeltnisId } })).toBe(1);
    expect(await db.kontakt.count({ where: { name: "NOTFALL-KIM" } })).toBe(1);
    const d = (await dokumente(mietverhaeltnisId)).find((y) => y.titel.startsWith("Selbstauskunft vom "))!;
    const text = (await leseTextAus(await leseAbgelegteDatei(d.sha256), "application/pdf")).replace(/\s+/g, "");
    expect(text).toContain("MaraMuster");
    expect(text).not.toMatch(/DE0212|202051|KONTO-MARA|NOTFALL-KIM|998877|IBAN|Kontoinhaber/);
  });

  it("Löschen: neben Administratoren auch Bearbeiter am Objekt, nur geschützte Dokumente und nur in der Web-Oberfläche (Paket „ansicht“)", async () => {
    const { ed, id, v, eingabe, objekt } = await bereit();
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const alle = await dokumente(mietverhaeltnisId);
    const [erstes, zweites, drittes] = alle;
    const da = (dokId: string) => db.dokument.count({ where: { id: dokId } });

    // Leser, Keys und Bearbeiter ohne Recht am Objekt
    await expect(loescheDokument(n.viewer.sitzung, erstes.id)).rejects.toBeInstanceOf(VerbotenFehler);
    for (const wer of [n.editor, n.admin]) await expect(loescheDokument({ art: "key", nutzer: wer.sitzung.nutzer, scope: "WRITE", keyPraefix: "x" }, erstes.id)).rejects.toBeInstanceOf(VerbotenFehler);
    const einladung = await db.einladung.upsert({ where: { email: ed.nutzer.email }, update: { eingeschraenkt: true, rolle: "EDITOR" }, create: { email: ed.nutzer.email, rolle: "EDITOR", eingeschraenkt: true } });
    const eng = (): typeof ed => ({ ...ed, nutzer: { ...ed.nutzer, eingeschraenkt: true } });
    await expect(loescheDokument(eng(), erstes.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    const freigabe = await db.objektFreigabe.create({ data: { einladungId: einladung.id, wohnobjektId: objekt.id, recht: "LESEN" } });
    await expect(loescheDokument(eng(), erstes.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await da(erstes.id)).toBe(1);

    // Freigabe zum Bearbeiten genügt; ein gewöhnliches Dokument am selben Ort bleibt Administratoren vorbehalten
    await db.objektFreigabe.update({ where: { id: freigabe.id }, data: { recht: "BEARBEITEN" } });
    const normal = await db.dokument.create({ data: { titel: "Brief", kategorie: "SONSTIGES", dateiname: "b.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64), mietverhaeltnisId } });
    await expect(loescheDokument(eng(), normal.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(loescheDokument(ed, normal.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheDokument(eng(), erstes.id);
    await loescheDokument(ed, zweites.id);
    await loescheDokument(n.admin.sitzung, drittes.id);
    expect([await da(erstes.id), await da(zweites.id), await da(drittes.id), await da(normal.id)]).toEqual([0, 0, 0, 1]);
    expect(await dateiVorhanden(erstes.sha256)).toBe(false);
    expect(await db.auditLog.count({ where: { aktion: "loeschen", objektArt: "Dokument" } })).toBe(3);
  });

  it("Geburtsdatum und bisherige Anschrift am Mieter: ändern, leeren, fehlende Felder bleiben", async () => {
    const { ed, id, v, eingabe } = await bereit();
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const mv = await holeMietverhaeltnis(ed, mietverhaeltnisId);
    const [m] = mv.mieter;
    expect(m).toMatchObject({ geburtsdatum: new Date("1990-05-06"), bisherigeAnschrift: "Altweg 3, 04109 Leipzig" });
    const basis = { beginn: eingabe.beginn, kaltmiete: "650" };
    await aendereMietverhaeltnis(ed, mietverhaeltnisId, mv.version, { ...basis, mieter: [{ id: m.id, name: "Mara Muster" }] });
    expect(await db.mieter.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({ version: m.version, bisherigeAnschrift: "Altweg 3, 04109 Leipzig" });
    await aendereMietverhaeltnis(ed, mietverhaeltnisId, mv.version + 1, { ...basis, mieter: [{ id: m.id, name: "Mara Muster", geburtsdatum: "1990-05-07", bisherigeAnschrift: "" }] });
    expect(await db.mieter.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({ geburtsdatum: new Date("1990-05-07"), bisherigeAnschrift: null, version: m.version + 1 });
    expect(await version(id)).toMatch(/^\d+$/);
  });
});
