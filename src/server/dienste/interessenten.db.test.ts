// Datenbank-Tests: Interessenten in der Verwaltung (Paket „interessenten“): Stand mit Verlauf, Termin und Fristen, Links, Vorschläge
// übernehmen, „Als Mieter übernehmen“, Löschwege, Erinnerungen und was Leser und API-Keys nicht sehen.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { plusMonate } from "@/lib/interessenten/regeln";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden } from "@/server/speicher";
import { listeMeineErinnerungen } from "./erinnerungen";
import { listeAdressbuch } from "./adressbuch";
import { aendereInteressent, holeInteressent, listeInteressenten, sageUebrigenAb, setzeInteressentStand } from "./interessenten";
import { interessentenBestand, linkFuer, LINK_EINGABE, neuerInteressent, version } from "./interessenten-test-hilfe";
import { erzeugeInteressentLink, linkVorgaben, MELDUNG_VERMIETER_FEHLT } from "./interessenten-links";
import { ladeNachweis, nachweisAngaben, loescheInteressent, loeschePruefdaten, setzeLoeschfrist } from "./interessenten-loeschen";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { uebernimmVorschlaege } from "./interessenten-vorschlaege";
import { ladeNachweisHoch, speichereAngaben } from "./interessentenportal";
import { holeMieterBank } from "./mieter-bank";
import { mitFrischenBegrenzungen } from "./mieter-test-hilfe";
import { legeMietvertragsentwurfAn } from "./mietvertraege";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const IP = "203.0.113.8";
const IBAN = "DE89370400440532013000";
const C = {
  verzugZweiMonate: "ja",
  gruende: "EHRLICHE-ERKLAERUNG",
  personen: [
    { anrede: "FRAU", vorname: "Mara", name: "Muster", geburtsdatum: "1990-05-06", anschrift: "Altweg 3, 04109 Leipzig", telefon: "0341 999", email: "mara@example.com" },
    { anrede: "HERR", vorname: "Kim", name: "Muster", geburtsdatum: "1991-07-08" },
  ],
  iban: IBAN,
  kontoinhaber: "Mara Muster",
  notfallName: "Nora Not",
  notfallTelefon: "0170 5",
  notfallBeziehung: "Schwester",
};
const quelle = (t: string) => ({ name: "x.pdf", groesse: 500, lese: async () => new Uint8Array(testPdf(t)) });

describe.skipIf(!hatTestDatenbank)("Interessenten in der Verwaltung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-interessenten-v-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Ausgewählter Interessent mit Eingaben nach der Entscheidung und einem Nachweis. */
  async function ausgewaehlt() {
    const ed = n.editor.sitzung;
    const b = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, b.w1.id, "AUSGEWAEHLT");
    const token = await linkFuer(ed, id, "ENTSCHEIDUNG");
    await speichereAngaben(token, IP, C);
    await ladeNachweisHoch(token, IP, "EINKOMMEN", [quelle(`Lohn ${id}`)]);
    return { ...b, ed, id, token };
  }

  it("Stand mit Verlauf, Termin als eine Aufgabe ohne Namen, Fristen nach der Absage", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id);
    await expect(setzeInteressentStand(ed, id, await version(id), { stand: "BESICHTIGUNG_GEPLANT" })).rejects.toBeInstanceOf(EingabeFehler);
    await setzeInteressentStand(ed, id, await version(id), { stand: "BESICHTIGUNG_GEPLANT", besichtigungAm: "2099-02-03", besichtigungUm: "17:30" });
    await setzeInteressentStand(ed, id, await version(id), { stand: "BESICHTIGUNG_GEPLANT", besichtigungAm: "2099-02-04", besichtigungUm: "" });
    const aufgaben = await db.aufgabe.findMany({ where: { interessentId: id } });
    expect(aufgaben).toHaveLength(1);
    expect(aufgaben[0]).toMatchObject({ wohnungId: w1.id, faelligAm: new Date("2099-02-04"), status: "OFFEN" });
    expect(`${aufgaben[0].titel} ${aufgaben[0].beschreibung}`).not.toMatch(/Mara|Muster/);
    await setzeInteressentStand(ed, id, await version(id), { stand: "BESICHTIGT", verlaufNotiz: "freundlich" });
    expect((await db.aufgabe.findFirstOrThrow()).status).toBe("ERLEDIGT");
    await setzeInteressentStand(ed, id, await version(id), { stand: "ABGESAGT" });
    const x = await holeInteressent(ed, id);
    expect(x.verlauf.map((v) => v.nachStand)).toEqual(["ABGESAGT", "BESICHTIGT", "BESICHTIGUNG_GEPLANT", "ANFRAGE"]);
    expect(x.loeschenAb).toEqual(plusMonate(heute(), 6));
    // früher ja, später und Vergangenheit nein
    const frist = async (tag: Date) => setzeLoeschfrist(ed, id, await version(id), { loeschenAb: datumZuEingabe(tag) });
    await frist(plusTage(heute(), 10));
    await expect(frist(plusTage(plusMonate(heute(), 6), 1))).rejects.toBeInstanceOf(EingabeFehler);
    await expect(frist(plusTage(heute(), -1))).rejects.toBeInstanceOf(EingabeFehler);
    await expect(setzeInteressentStand(ed, id, "1", { stand: "ANFRAGE" })).rejects.toBeInstanceOf(KonfliktFehler);
    // Namen stehen nie im AuditLog
    expect(JSON.stringify(await db.auditLog.findMany({ where: { objektArt: { in: ["Interessent", "Aufgabe"] } } }))).not.toMatch(/Mara|freundlich|INTERNE/);
  });

  it("Links nur zum passenden Zeitpunkt, mit Vermieterangaben und nur in der Web-Oberfläche", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "BESICHTIGT");
    await expect(erzeugeInteressentLink(ed, id, "ANMIETUNG", LINK_EINGABE)).rejects.toThrow("will anmieten");
    await setzeInteressentStand(ed, id, await version(id), { stand: "WILL_ANMIETEN" });
    await expect(erzeugeInteressentLink(ed, id, "ENTSCHEIDUNG", {})).rejects.toThrow("ausgewählt");
    await expect(erzeugeInteressentLink(ed, id, "ANMIETUNG", { ...LINK_EINGABE, schwelle: "" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(erzeugeInteressentLink(ed, id, "ANMIETUNG", { ...LINK_EINGABE, tage: "31" })).rejects.toBeInstanceOf(EingabeFehler);
    const { laeuftAbAm } = await erzeugeInteressentLink(ed, id, "ANMIETUNG", LINK_EINGABE);
    expect(Math.round((laeuftAbAm.getTime() - Date.now()) / 86_400_000)).toBe(14);
    await db.vermieterangaben.updateMany({ data: { anschrift: " " } });
    expect((await linkVorgaben(ed, w1.id)).vermieterFehlt).toBe(true);
    await expect(erzeugeInteressentLink(ed, id, "ANMIETUNG", LINK_EINGABE)).rejects.toThrow(MELDUNG_VERMIETER_FEHLT);
    await expect(erzeugeInteressentLink(n.viewer.sitzung, id, "ANMIETUNG", LINK_EINGABE)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("übernimmt gewählte Vorschläge, nie den Rest; ein veralteter Stand wird abgelehnt", async () => {
    const { ed, id, token } = await ausgewaehlt();
    const x = (await holeInteressent(ed, id)).pruefung!;
    expect(x.vorschlaege.map((v) => v.schluessel)).toEqual(expect.arrayContaining(["person.0.telefon", "person.0.geburtsdatum", "person.1.name", "eigen.iban", "eigen.notfallName"]));
    await uebernimmVorschlaege(ed, id, x.kennzeichen, ["person.0.telefon", "person.1.geburtsdatum", "person.0.stand", "eigen.notiz"]);
    const y = (await holeInteressent(ed, id)).pruefung!;
    expect(y.stamm.personen).toMatchObject([
      { vorname: "Mara", telefon: "0341 999", geburtsdatum: null, email: null },
      { vorname: "Kim", name: "Muster", geburtsdatum: new Date("1991-07-08") },
    ]);
    expect(y.stamm.iban).toBeNull();
    await expect(uebernimmVorschlaege(ed, id, x.kennzeichen, ["eigen.iban"])).rejects.toBeInstanceOf(KonfliktFehler);
    // Ändert die Person ihre Angaben, passt das gezeigte Kennzeichen nicht mehr
    await speichereAngaben(token, IP, { ...C, iban: "" });
    await expect(uebernimmVorschlaege(ed, id, y.kennzeichen, ["eigen.notfallName"])).rejects.toBeInstanceOf(KonfliktFehler);
    expect(await db.interessent.findUniqueOrThrow({ where: { id } })).toMatchObject({ notiz: "INTERNE-NOTIZ", stand: "AUSGEWAEHLT", notfallName: null });
  });

  it("Leser und API-Keys sehen keine Eingaben, Bankverbindung und Nachweise; Datei nur für Bearbeiter, mit Eintrag im AuditLog", async () => {
    const { ed, id, w1 } = await ausgewaehlt();
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, x.vorschlaege.map((v) => v.schluessel));
    const key = { art: "key" as const, nutzer: ed.nutzer, scope: "WRITE" as const, keyPraefix: "immo_x" };
    for (const a of [n.viewer.sitzung, key]) {
      const y = await holeInteressent(a, id);
      expect(y.pruefung).toBeNull();
      expect(JSON.stringify(y)).not.toMatch(/DE89|1990|EHRLICHE|Nora|sha256/);
      expect(y.unterlagenArten).toHaveLength(1);
      expect(JSON.stringify(await listeInteressenten(a))).not.toMatch(/DE89|1990|EHRLICHE|Nora/);
      await expect(ladeNachweis(a, id, x.unterlagen[0].id)).rejects.toBeInstanceOf(VerbotenFehler);
    }
    await expect(setzeInteressentStand(key, id, await version(id), { stand: "VERTRAG" })).rejects.toBeInstanceOf(VerbotenFehler);
    // Dateiansicht: Name und Typ zu lesen ist kein Abruf (kein Eintrag), braucht aber dieselben Rechte.
    expect(await nachweisAngaben(ed, id, x.unterlagen[0].id)).toMatchObject({ mimeTyp: "application/pdf", dateiname: "Einkommensnachweis-1.pdf" });
    await expect(nachweisAngaben(key, id, x.unterlagen[0].id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await db.auditLog.count({ where: { aktion: "nachweis-ansehen", objektId: id } })).toBe(0);
    const d = await ladeNachweis(ed, id, x.unterlagen[0].id);
    expect([d.mimeTyp, d.dateiname]).toEqual(["application/pdf", "Einkommensnachweis-1.pdf"]);
    expect(await db.auditLog.count({ where: { aktion: "nachweis-ansehen", objektId: id } })).toBe(1);
    const anderer = await neuerInteressent(ed, w1.id);
    await expect(ladeNachweis(ed, anderer, x.unterlagen[0].id)).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("„Als Mieter übernehmen“: Mietverhältnis, Bank, Notfallkontakt, Aufgabe, Vertragsdaten am Mieter; am Interessenten bleibt nur der Rumpf", async () => {
    const { ed, id, w1 } = await ausgewaehlt();
    const andere = await neuerInteressent(ed, w1.id);
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, x.vorschlaege.map((v) => v.schluessel));
    const v = await uebernahmeVorgaben(ed, id);
    expect(v.mieter).toMatchObject([{ name: "Mara Muster", anrede: "FRAU", email: "mara@example.com" }, { name: "Kim Muster", anrede: "HERR" }]);
    const beginn = datumZuEingabe(plusTage(heute(), 20));
    const eingabe = { beginn, kaltmiete: "650", nebenkostenVorauszahlung: "180", kaution: "1950", personen: "2", mieter: v.mieter.map(({ name, email, telefon, anrede, geburtsdatum, bisherigeAnschrift }) => ({ name, email, telefon, anrede, geburtsdatum: datumZuEingabe(geburtsdatum), bisherigeAnschrift })), iban: v.iban, kontoinhaber: v.kontoinhaber, notfallName: v.notfallName, notfallTelefon: v.notfallTelefon, notfallBeziehung: v.notfallBeziehung, wgbAufgabe: "ja", pruefdatenWochen: "2", gezeigt: v.gezeigt, nachweise: [{ id: v.nachweise[0].id, wahl: "NICHT" }] };
    await expect(uebernimmAlsMieter(ed, id, String(v.version), { ...eingabe, iban: "DE00" })).rejects.toBeInstanceOf(EingabeFehler);
    expect(await db.mietverhaeltnis.count()).toBe(0);
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, String(v.version), eingabe);
    const mv = await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mietverhaeltnisId }, include: { mieter: { orderBy: { erstelltAm: "asc" } }, kontakte: true, aufgaben: true, dokumente: true, mietstufen: true } });
    expect(mv).toMatchObject({ wohnungId: w1.id, kaltmieteCent: 65000, personen: 2, mieter: [{ name: "Mara Muster", anrede: "FRAU", geburtsdatum: new Date("1990-05-06"), bisherigeAnschrift: "Altweg 3, 04109 Leipzig" }, { name: "Kim Muster", bisherigeAnschrift: null }], kontakte: [{ rolle: "ANGEHOERIGE", name: "Nora Not", telefon: "0170 5", bezeichnung: "Notfallkontakt, Schwester" }], dokumente: [{ geschuetzt: true, text: null, fuerMieter: false, loeschenAb: null }] });
    expect(mv.mietstufen).toHaveLength(1);
    expect(mv.aufgaben).toMatchObject([{ einzugSchritt: "WOHNUNGSGEBERBESTAETIGUNG", faelligAm: plusTage(mv.beginn, 14) }]);
    expect(await holeMieterBank(ed, mietverhaeltnisId)).toEqual({ iban: IBAN, kontoinhaber: "Mara Muster" });
    // Nichts aus der Prüfung am Mietverhältnis, IBAN nicht im AuditLog
    expect(JSON.stringify(mv)).not.toMatch(/EHRLICHE|DE89/);
    expect(JSON.stringify(await db.auditLog.findMany())).not.toMatch(/EHRLICHE|DE89/);
    const y = await holeInteressent(ed, id);
    expect(y).toMatchObject({ stand: "VERTRAG", mietverhaeltnisId, pruefdatenLoeschenAb: plusTage(heute(), 14), loeschen: { grund: "pruefdaten" } });
    // Der abgewählte Nachweis bleibt hier, alles andere ist geleert
    expect(y.pruefung).toMatchObject({ eingaben: [], unterlagen: [{ art: "EINKOMMEN" }], stamm: { iban: null, notfallName: null, personen: [{ name: "Muster", geburtsdatum: null, telefon: null }, {}] } });
    expect(y.pruefung!.links.every((l) => !l.gueltig && l.angaben === null)).toBe(true);
    await expect(uebernimmAlsMieter(ed, id, await version(id), eingabe)).rejects.toBeInstanceOf(RegelFehler);
    // Vertragsdaten stehen im Entwurf des Mietvertrags bereit (vom Mieter, nicht vom Interessenten)
    const entwurf = await legeMietvertragsentwurfAn(ed, mietverhaeltnisId);
    expect((await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id: entwurf.id } })).angaben).toMatchObject({ mieter: [{ name: "Mara Muster", geburtsdatum: "1990-05-06", anschrift: "Altweg 3, 04109 Leipzig" }, { name: "Kim Muster", geburtsdatum: "1991-07-08" }] });
    expect(await sageUebrigenAb(ed, id)).toEqual({ abgesagt: 1 });
    expect((await holeInteressent(ed, andere)).stand).toBe("ABGESAGT");
  });

  it("Prüfangaben löschen: Antworten und Nachweise samt Datei weg, Stammdaten bleiben; erst nach dem Vertrag", async () => {
    const { ed, id } = await ausgewaehlt();
    await expect(loeschePruefdaten(ed, id)).rejects.toBeInstanceOf(RegelFehler);
    await setzeInteressentStand(ed, id, await version(id), { stand: "VERTRAG" });
    const { sha256 } = await db.interessentUnterlage.findFirstOrThrow();
    await loeschePruefdaten(ed, id);
    expect([await db.interessentLink.count(), await db.interessentUnterlage.count(), await dateiVorhanden(sha256)]).toEqual([0, 0, false]);
    const x = await holeInteressent(ed, id);
    expect(x.personen).toHaveLength(1);
    expect(x.loeschen).toBeNull();
    // ohne Rückweg über alte Links
    expect(x.pruefung).toMatchObject({ links: [], eingaben: [], unterlagen: [], vorschlaege: [] });
    await expect(loeschePruefdaten(n.viewer.sitzung, id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Nach der Übernahme ohne Rest: am Interessenten nur Name, Stand, Verlauf und Verweis, am Mietverhältnis bleibt das Übernommene", async () => {
    const { ed, id } = await ausgewaehlt();
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, x.vorschlaege.map((v) => v.schluessel));
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: datumZuEingabe(heute()), kaltmiete: "650", mieter: [{ name: "Mara Muster", telefon: "0341 999", anrede: "FRAU" }], iban: IBAN, kontoinhaber: "Mara Muster", notfallName: "Nora Not", notfallTelefon: "0170 5" });
    expect((await holeInteressent(ed, id)).loeschen).toBeNull();
    await loeschePruefdaten(ed, id);
    expect(await db.interessentPerson.findMany({ where: { interessentId: id }, orderBy: { reihenfolge: "asc" } })).toMatchObject([
      { vorname: "Mara", name: "Muster", anrede: null, geburtsdatum: null, anschrift: null, telefon: null, email: null },
      { vorname: "Kim", name: "Muster", geburtsdatum: null },
    ]);
    expect(await db.interessent.findUniqueOrThrow({ where: { id } })).toMatchObject({ stand: "VERTRAG", mietverhaeltnisId, iban: null, kontoinhaber: null, notfallName: null, notfallTelefon: null, notfallBeziehung: null, erwachsene: null, kinder: null, notiz: null, wunschtermine: null, besichtigungAm: null });
    expect((await holeInteressent(ed, id)).verlauf.length).toBeGreaterThan(1);
    expect(await holeMieterBank(ed, mietverhaeltnisId)).toEqual({ iban: IBAN, kontoinhaber: "Mara Muster" });
    expect(await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId } })).toMatchObject({ telefon: "0341 999", anrede: "FRAU" });
    // Der Notfallkontakt gehört genau zu diesem Mietverhältnis, nie „für alle Objekte“; der Mieter bekommt nichts Automatisches
    expect(await db.kontakt.findMany({ include: { objekte: true } })).toMatchObject([{ mietverhaeltnisId, name: "Nora Not", fuerAlleObjekte: false, objekte: [] }]);
    expect((await listeAdressbuch(ed, { allgemein: true })).eintraege).toEqual([]);
    expect([await db.mieterZugang.count(), await db.mieterEinladung.count(), await db.pushAbo.count()]).toEqual([0, 0, 0]);
  });

  it("fällige Löschung erinnert täglich einmal, bis gelöscht ist; neue Angaben nur einmal", async () => {
    const { ed, id } = await ausgewaehlt();
    const am = (tage: number, stunde: number) => new Date(heute().getTime() + tage * 86_400_000 + stunde * 3_600_000);
    const hinweis = (anlass: string) => db.erinnerung.findFirst({ where: { nutzerId: ed.nutzer.id, anlass, erledigtAm: null } });
    const gelesen = () => db.erinnerung.updateMany({ data: { gelesenAm: new Date(), gesendetAm: am(0, 10), erzeugtAm: am(0, 10) } });
    await fuehreErinnerungslaufAus({ jetzt: am(0, 10) });
    await gelesen();
    await fuehreErinnerungslaufAus({ jetzt: am(1, 12) });
    expect(await hinweis("interessent-angaben")).toMatchObject({ wiederholtAm: null });
    expect((await hinweis("interessent-angaben"))!.gelesenAm).not.toBeNull();

    await setzeInteressentStand(ed, id, await version(id), { stand: "ABGESAGT" });
    await db.interessent.update({ where: { id }, data: { loeschenAb: heute(), geprueftAm: new Date() } });
    await fuehreErinnerungslaufAus({ jetzt: am(0, 10) });
    await gelesen();
    await fuehreErinnerungslaufAus({ jetzt: am(0, 14) });
    expect((await hinweis("interessent-loeschen"))!.gelesenAm).not.toBeNull();
    await fuehreErinnerungslaufAus({ jetzt: am(1, 12) });
    expect(await hinweis("interessent-loeschen")).toMatchObject({ gelesenAm: null, wiederholtAm: am(1, 12) });
    await fuehreErinnerungslaufAus({ jetzt: am(1, 15) });
    expect(await hinweis("interessent-loeschen")).toMatchObject({ wiederholtAm: am(1, 12) });
    await loescheInteressent(ed, id);
    await fuehreErinnerungslaufAus({ jetzt: am(2, 12) });
    expect(await hinweis("interessent-loeschen")).toBeNull();
  });

  it("Interessent löschen: nichts bleibt, auch keine Datei und kein Name; im AuditLog nur, dass gelöscht wurde", async () => {
    const { ed, id, w1 } = await ausgewaehlt();
    await setzeInteressentStand(ed, id, await version(id), { stand: "BESICHTIGUNG_GEPLANT", besichtigungAm: "2099-01-01" });
    const { sha256 } = await db.interessentUnterlage.findFirstOrThrow();
    expect(await loescheInteressent(ed, id)).toEqual({ wohnungId: w1.id, neuvermietungId: expect.any(String) });
    expect([await db.interessent.count(), await db.interessentPerson.count(), await db.interessentLink.count(), await db.interessentEingang.count(), await db.interessentUnterlage.count(), await db.interessentVerlauf.count(), await db.aufgabe.count(), await dateiVorhanden(sha256)]).toEqual([0, 0, 0, 0, 0, 0, 0, false]);
    const alles = JSON.stringify(await db.auditLog.findMany());
    expect(alles).not.toMatch(/Mara|Muster|Nora|DE89|EHRLICHE|INTERNE/);
    expect(await db.auditLog.findFirst({ where: { objektId: id, aktion: "loeschen" } })).toMatchObject({ details: { wohnungId: w1.id, unterlagen: 1 } });
    const key = { art: "key" as const, nutzer: ed.nutzer, scope: "WRITE" as const, keyPraefix: "immo_x" };
    await expect(loescheInteressent(key, id)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Erinnerung: neue Angaben gebündelt je Prüfstand, fällige Löschungen; ohne Namen", async () => {
    const { ed, id, token } = await ausgewaehlt();
    await speichereAngaben(token, IP, C);
    const lauf = () => fuehreErinnerungslaufAus({ jetzt: new Date() });
    const meine = async () => (await db.erinnerung.findMany({ where: { nutzerId: ed.nutzer.id, erledigtAm: null, anlass: { startsWith: "interessent-" } } })).map((e) => e.anlass);
    await lauf();
    expect(await meine()).toEqual(["interessent-angaben"]);
    const x = (await holeInteressent(ed, id)).pruefung!;
    await uebernimmVorschlaege(ed, id, x.kennzeichen, ["eigen.iban"]);
    await lauf();
    expect(await meine()).toEqual([]);
    await speichereAngaben(token, IP, C);
    await lauf();
    expect(await meine()).toEqual(["interessent-angaben"]);
    await setzeInteressentStand(ed, id, await version(id), { stand: "ABGESAGT" });
    await db.interessent.update({ where: { id }, data: { loeschenAb: heute(), geprueftAm: new Date() } });
    await lauf();
    expect(await meine()).toEqual(["interessent-loeschen"]);
    const texte = JSON.stringify(await listeMeineErinnerungen(ed));
    expect(texte).toContain("Daten eines Interessenten löschen");
    expect(texte).not.toMatch(/Mara|Muster/);
    await loescheInteressent(ed, id);
    expect(await db.erinnerung.count({ where: { bezugId: id } })).toBe(0);
  });

  it("Adressbuch: nur offene Interessenten, je künftigem Vertragspartner eine Zeile", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id);
    await aendereInteressent(ed, id, await version(id), { personen: [{ vorname: "Mara", name: "Muster", telefon: "0341 111" }, { vorname: "Kim", name: "Test" }] });
    const namen = async () => (await listeAdressbuch(ed, { arten: ["INTERESSENT"] })).eintraege.map((e) => [e.name, e.href]);
    expect(await namen()).toEqual([["Mara Muster", `/interessenten/${id}`], ["Kim Test", `/interessenten/${id}`]]);
    await setzeInteressentStand(ed, id, await version(id), { stand: "ZURUECKGEZOGEN" });
    expect(await namen()).toEqual([]);
  });
});
