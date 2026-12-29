// Datenbank-Tests: öffentlicher Weg der Interessenten (Paket „interessenten“). Gegenversuche: fremder Token, andere Phase, abgelaufen,
// widerrufen, ersetzt, untergeschobene Ids und Felder, zu viele Speicherungen, falsche Dateien. Dazu: Was der Link zeigt, was in
// Protokoll und Warteschlange landet und dass Nachweise nirgends sonst auftauchen.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MAX_OFFEN_JE_TAG, MAX_SPEICHERN_JE_STUNDE, MAX_SPEICHERN_JE_TAG, MAX_UNTERLAGE_BYTES, MAX_UNTERLAGEN } from "@/lib/interessenten/arten";
import { EingabeFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { anmeldeBegrenzung, Versuchsgrenze } from "@/server/anmeldung/begrenzung";
import { db } from "@/server/db";
import { riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { hashLinkToken } from "@/server/interessenten/token";
import { interessentenBestand, linkFuer, neuerInteressent, version } from "./interessenten-test-hilfe";
import { setzeInteressentStand } from "./interessenten";
import { erzeugeOffenenLink, holeOffenenLink, widerrufeLink } from "./interessenten-links";
import { entferneNachweis, ladeNachweisHoch, LINK_UNGUELTIG, LinkUngueltigFehler, oeffneLink, speichereAngaben } from "./interessentenportal";
import { mitFrischenBegrenzungen, tokenAus } from "./mieter-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { testPdf } from "./test-pdf";

const IP = "203.0.113.7";
const A = { vorname: "Mara", name: "Muster", telefon: "0341 222" };
const B = { personen: [{ vorname: "Mara", name: "Muster", beruf: "Gärtnerin", arbeitgeber: "Grün GmbH" }], erwachsene: "2", kinder: "1", schwelleErreicht: "ja", insolvenz: "nein", raeumungstitel: "nein" };
const C = { personen: [{ anrede: "FRAU", vorname: "Mara", name: "Muster", geburtsdatum: "1990-05-06" }], iban: "DE89 3704 0044 0532 0130 00" };
const quelle = (inhalt: Uint8Array, name = "x.pdf") => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const zaehle = async () => [await db.interessent.count(), await db.interessentEingang.count(), await db.interessentUnterlage.count(), await db.auditLog.count(), await db.dokument.count(), await db.job.count()];

describe.skipIf(!hatTestDatenbank)("Öffentlicher Weg der Interessenten (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-interessenten-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("zeigt nur Vermieter, Freigegebenes und die eigenen Angaben dieses Links", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    await neuerInteressent(ed, w1.id, "ANFRAGE", { vorname: "Fremd", name: "Anders" });
    const b = await linkFuer(ed, id, "ANMIETUNG");
    const c = await linkFuer(ed, id, "ENTSCHEIDUNG");
    await speichereAngaben(b, IP, B);
    const vonB = (await oeffneLink(b, IP))!;
    expect(vonB.einheit).toEqual(["Wohnung Seeweg 1, 12345 Berlin", "3 Zimmer", expect.stringMatching(/^Kaltmiete 650,00\s€$/)]);
    expect(vonB.angaben).toMatchObject({ phase: "ANMIETUNG", daten: { erwachsene: 2, kinder: 1, schwelleErreicht: true, schwelleCent: 249000 } });
    expect(vonB.unterlagenArten).toEqual([]);
    const vonC = (await oeffneLink(c, IP))!;
    expect(vonC.angaben).toBeNull();
    // Nie: andere Interessenten, Notizen, Stand, andere Phasen, Kennungen
    for (const x of [vonB, vonC]) expect(JSON.stringify(x)).not.toMatch(new RegExp(["Anders", "GEHEIM", "INTERNE-NOTIZ", "AUSGEWAEHLT", "0341 111", w1.id, id].join("|")));
    expect(JSON.stringify(vonC)).not.toMatch(/Gärtnerin|Grün GmbH/);
    // Stammdaten bleiben unberührt: Eingaben sind Vorschläge
    expect(await db.interessentPerson.findMany({ where: { interessentId: id } })).toMatchObject([{ telefon: "0341 111" }]);
  });

  it("ungültige Links sind alle gleich: unbekannt, abgelaufen, widerrufen, ersetzt, falscher Stand, ohne Vermieterangaben", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const ersetzt = await linkFuer(ed, id, "ANMIETUNG");
    const gueltig = await linkFuer(ed, id, "ANMIETUNG");
    const c = await linkFuer(ed, id, "ENTSCHEIDUNG");
    const a = await linkFuer(ed, id, "BESICHTIGUNG");
    expect(await oeffneLink(gueltig, IP)).not.toBeNull();
    await db.interessentLink.update({ where: { tokenHash: hashLinkToken(a) }, data: { laeuftAbAm: new Date(Date.now() - 1000) } });
    await widerrufeLink(ed, (await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(gueltig) } })).id);
    // „ausgewählt“ zurückgenommen: Der Link nach der Entscheidung gilt nicht mehr
    await setzeInteressentStand(ed, id, await version(id), { stand: "WILL_ANMIETEN" });
    const vorher = await zaehle();
    const lese = vi.fn(async () => new Uint8Array(testPdf("x")));
    for (const t of [ersetzt, gueltig, c, a, "x".repeat(43), "", "../..", gueltig.slice(0, 42), hashLinkToken(gueltig), undefined, { a: 1 }]) {
      expect(await oeffneLink(t, IP)).toBeNull();
      for (const p of [() => speichereAngaben(t, IP, A), () => ladeNachweisHoch(t, IP, "EINKOMMEN", [{ name: "x", groesse: 5, lese }]), () => entferneNachweis(t, IP, "x")]) {
        const f = await fehlerVon(p());
        expect(f).toBeInstanceOf(LinkUngueltigFehler);
        expect((f as Error).message).toBe(LINK_UNGUELTIG);
      }
    }
    expect(lese).not.toHaveBeenCalled();
    expect(await zaehle()).toEqual(vorher);
    // Vermieterangaben entfernt: auch ein sonst gültiger Link zeigt nichts und nimmt nichts an
    const neu = await linkFuer(ed, id, "ANMIETUNG");
    await db.vermieterangaben.deleteMany();
    expect(await oeffneLink(neu, IP)).toBeNull();
    expect(await fehlerVon(speichereAngaben(neu, IP, B))).toBeInstanceOf(LinkUngueltigFehler);
  });

  it("eine Absage macht alle Links sofort ungültig", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const t = [await linkFuer(ed, id, "BESICHTIGUNG"), await linkFuer(ed, id, "ANMIETUNG")];
    await setzeInteressentStand(ed, id, await version(id), { stand: "ABGESAGT" });
    for (const x of t) expect(await oeffneLink(x, IP)).toBeNull();
    // Auch wenn der Stand wieder geöffnet wird: widerrufen bleibt widerrufen
    await setzeInteressentStand(ed, id, await version(id), { stand: "WILL_ANMIETEN" });
    for (const x of t) expect(await oeffneLink(x, IP)).toBeNull();
  });

  it("untergeschobene Ids und Felder bleiben ohne Wirkung, nicht gestellte Fragen werden verworfen", async () => {
    const ed = n.editor.sitzung;
    const { w1, w2 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const opfer = await neuerInteressent(ed, w2.id, "ANFRAGE", { vorname: "Olga", name: "Opfer" });
    const t = await linkFuer(ed, id, "ANMIETUNG", { tiereErlaubt: "ja" });
    const vorher = await db.interessent.findUniqueOrThrow({ where: { id: opfer } });
    await speichereAngaben(t, IP, { ...B, interessentId: opfer, id: opfer, wohnungId: w2.id, stand: "AUSGEWAEHLT", notiz: "x", phase: "ENTSCHEIDUNG", iban: C.iban, haustiere: "ja", haustiereWelche: "Hund", familienstand: "ledig", personen: [{ ...B.personen[0], einkommen: "5000", id: opfer, staatsangehoerigkeit: "x" }] });
    expect(await db.interessent.findUniqueOrThrow({ where: { id: opfer } })).toEqual(vorher);
    const x = await db.interessent.findUniqueOrThrow({ where: { id } });
    expect(x).toMatchObject({ stand: "WILL_ANMIETEN", wohnungId: w1.id, notiz: "INTERNE-NOTIZ", iban: null });
    const l = await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(t) } });
    expect(l.angaben).toMatchObject({ haustiere: null, haustiereWelche: null, personen: [{ einkommenCent: null }] });
    expect(JSON.stringify(l.angaben)).not.toMatch(/ledig|staatsang|DE89|AUSGEWAEHLT|opfer/i);
    // Zahlt eine öffentliche Stelle, wird auch ein mitgeschicktes Einkommen verworfen
    const betrag = await linkFuer(ed, id, "ANMIETUNG", { einkommenArt: "BETRAG" });
    await speichereAngaben(betrag, IP, { ...B, oeffentlicheStelle: "ja", personen: [{ ...B.personen[0], einkommen: "5000" }] });
    expect((await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(betrag) } })).angaben).toMatchObject({ oeffentlicheStelle: true, schwelleErreicht: null, personen: [{ einkommenCent: null }] });
  });

  it("bis zum Ablauf änderbar: die letzte Fassung gilt; Pflichtfelder, Längen und Zahl der Personen sind begrenzt", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id);
    const t = await linkFuer(ed, id, "BESICHTIGUNG");
    await speichereAngaben(t, IP, A);
    await speichereAngaben(t, IP, { ...A, telefon: "", email: "mara@example.com" });
    expect((await oeffneLink(t, IP))!.angaben).toMatchObject({ daten: { telefon: null, email: "mara@example.com" } });
    expect(await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(t) } })).toMatchObject({ angabenFassung: 2 });
    for (const e of [{ vorname: "Mara", name: "Muster" }, { ...A, name: "" }, { ...A, wunschtermine: "x".repeat(301) }, { ...A, email: "kein-at" }]) expect(await fehlerVon(speichereAngaben(t, IP, e))).toBeInstanceOf(EingabeFehler);
    const s = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const b = await linkFuer(ed, s, "ANMIETUNG");
    expect(await fehlerVon(speichereAngaben(b, IP, { ...B, personen: Array.from({ length: 7 }, () => B.personen[0]) }))).toBeInstanceOf(EingabeFehler);
  });

  it("begrenzt je Link und Stunde bzw. Tag, auch bei gleichzeitigen Anfragen, und je Absender", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id);
    const t = await linkFuer(ed, id, "BESICHTIGUNG");
    const r = await Promise.all(Array.from({ length: MAX_SPEICHERN_JE_STUNDE + 4 }, (_, i) => fehlerVon(speichereAngaben(t, `198.51.100.${i}`, A))));
    expect(r.filter((x) => x === null)).toHaveLength(MAX_SPEICHERN_JE_STUNDE);
    expect(r.filter((x) => x instanceof ZuVieleAnfragenFehler)).toHaveLength(4);
    // Ansehen geht weiter; nach einer Stunde wieder speichern, bis zur Tagesgrenze
    expect(await oeffneLink(t, IP)).not.toBeNull();
    const linkId = (await db.interessentLink.findUniqueOrThrow({ where: { tokenHash: hashLinkToken(t) } })).id;
    await db.interessentEingang.updateMany({ data: { erstelltAm: new Date(Date.now() - 2 * 3_600_000) } });
    expect(await fehlerVon(speichereAngaben(t, IP, A))).toBeNull();
    await db.interessentEingang.createMany({ data: Array.from({ length: MAX_SPEICHERN_JE_TAG }, () => ({ linkId, erstelltAm: new Date(Date.now() - 5 * 3_600_000) })) });
    expect(await fehlerVon(speichereAngaben(t, IP, A))).toBeInstanceOf(ZuVieleAnfragenFehler);
    // je Absender vor allem anderen, gleich ob der Link gilt
    anmeldeBegrenzung.interessentenJeAbsender = new Versuchsgrenze("mieter-interessenten-absender", 2);
    await oeffneLink("x".repeat(43), "192.0.2.1");
    await oeffneLink(t, "192.0.2.1");
    const [f1, f2] = [await fehlerVon(oeffneLink(t, "192.0.2.1")), await fehlerVon(oeffneLink("y".repeat(43), "192.0.2.1"))] as Error[];
    expect(f1).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect(f2.message).toBe(f1.message);
  });

  it("ein neuer Link derselben Phase setzt die Zählung nicht zurück; andere Phase und andere Personen zählen getrennt", async () => {
    const ed = n.editor.sitzung;
    const { w1, w2 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    const alt = await linkFuer(ed, id, "BESICHTIGUNG");
    for (let i = 0; i < MAX_SPEICHERN_JE_STUNDE; i++) await speichereAngaben(alt, IP, A);
    const neu = await linkFuer(ed, id, "BESICHTIGUNG");
    expect(await fehlerVon(speichereAngaben(neu, IP, A))).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect(await fehlerVon(speichereAngaben(await linkFuer(ed, id, "ANMIETUNG"), IP, B))).toBeNull();
    expect(await fehlerVon(speichereAngaben(await linkFuer(ed, await neuerInteressent(ed, w1.id), "BESICHTIGUNG"), IP, A))).toBeNull();
    // offen: je Einheit
    const offen = async (w: string) => tokenAus((await erzeugeOffenenLink(ed, w, {})).pfad);
    await speichereAngaben(await offen(w1.id), IP, A);
    const linkId = (await db.interessentLink.findFirstOrThrow({ where: { interessentId: null } })).id;
    await db.interessentEingang.createMany({ data: Array.from({ length: MAX_OFFEN_JE_TAG }, () => ({ linkId })) });
    expect(await fehlerVon(speichereAngaben(await offen(w1.id), IP, A))).toBeInstanceOf(ZuVieleAnfragenFehler);
    expect((await holeOffenenLink(ed, w1.id))?.eingaenge).toBe(MAX_OFFEN_JE_TAG + 1);
    expect(await fehlerVon(speichereAngaben(await offen(w2.id), IP, A))).toBeNull();
    // Was älter ist als die längste Gültigkeit, zählt nicht mehr: Eine Einheit ist nie für immer gesperrt.
    await db.interessentEingang.createMany({ data: Array.from({ length: 100 }, () => ({ linkId })) });
    await db.interessentEingang.updateMany({ data: { erstelltAm: new Date(Date.now() - 31 * 86_400_000) } });
    expect(await fehlerVon(speichereAngaben(await offen(w1.id), IP, A))).toBeNull();
  });

  it("offener Link: jede Absendung ein neuer Interessent „Anfrage“, nie frühere Absendungen, streng begrenzt", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const t = tokenAus((await erzeugeOffenenLink(ed, w1.id, { zimmer: "ja" })).pfad);
    await speichereAngaben(t, IP, { ...A, wunschtermine: "werktags ab 17 Uhr", stand: "AUSGEWAEHLT", notiz: "x" });
    await speichereAngaben(t, IP, { vorname: "Jo", name: "Test", email: "jo@example.com" });
    const l = (await oeffneLink(t, IP))!;
    expect(l).toMatchObject({ offen: true, angaben: null, angabenAm: null, unterlagen: [], einheit: ["Wohnung in Berlin", "3 Zimmer"] });
    expect(JSON.stringify(l)).not.toMatch(/Mara|Jo|werktags/);
    const neu = await db.interessent.findMany({ include: { personen: true, verlauf: true }, orderBy: { erstelltAm: "asc" } });
    expect(neu).toMatchObject([
      { wohnungId: w1.id, stand: "ANFRAGE", notiz: null, wunschtermine: "werktags ab 17 Uhr", personen: [{ name: "Muster" }], verlauf: [{ nachStand: "ANFRAGE", nutzerId: null }] },
      { stand: "ANFRAGE", personen: [{ name: "Test" }] },
    ]);
    expect(await fehlerVon(ladeNachweisHoch(t, IP, "EINKOMMEN", [quelle(testPdf("x"))]))).toBeInstanceOf(EingabeFehler);
    const linkId = neu[0].offenerLinkId!;
    await db.interessentEingang.createMany({ data: Array.from({ length: MAX_OFFEN_JE_TAG - 2 }, () => ({ linkId })) });
    expect(await fehlerVon(speichereAngaben(t, IP, A))).toBeInstanceOf(ZuVieleAnfragenFehler);
    // insgesamt höchstens 100, auch über viele Tage
    await db.interessentEingang.updateMany({ data: { erstelltAm: new Date(Date.now() - 3 * 86_400_000) } });
    expect(await fehlerVon(speichereAngaben(t, IP, A))).toBeNull();
    await db.interessentEingang.createMany({ data: Array.from({ length: 100 }, () => ({ linkId, erstelltAm: new Date(Date.now() - 3 * 86_400_000) })) });
    expect(await fehlerVon(speichereAngaben(t, IP, A))).toBeInstanceOf(ZuVieleAnfragenFehler);
    // ein neuer offener Link ersetzt den alten
    await erzeugeOffenenLink(ed, w1.id, {});
    expect(await oeffneLink(t, IP)).toBeNull();
  });

  it("Nachweise: nur PDF und Bilder am Inhalt, Bilder neu kodiert, Aktives und Zu-Großes abgelehnt, begrenzt, nur eigene entfernbar", async () => {
    const ed = n.editor.sitzung;
    const { w1, w2 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const fremd = await neuerInteressent(ed, w2.id, "AUSGEWAEHLT");
    const t = await linkFuer(ed, id, "ENTSCHEIDUNG");
    const tFremd = await linkFuer(ed, fremd, "ENTSCHEIDUNG");
    const b = await linkFuer(ed, id, "ANMIETUNG");
    const vorher = await zaehle();
    const lese = vi.fn(async () => new Uint8Array(1));
    const aktiv = testPdf("x").toString("latin1").replace("/Type /Catalog", "/Type /Catalog /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >>");
    for (const [token, art, q] of [
      [b, "EINKOMMEN", quelle(testPdf("x"))], // andere Phase
      [t, "KOSTENUEBERNAHME", quelle(testPdf("x"))], // nicht erbeten
      [t, "AUSWEIS", quelle(testPdf("x"))],
      [t, "EINKOMMEN", { name: "x.pdf", groesse: MAX_UNTERLAGE_BYTES + 1, lese }],
      [t, "EINKOMMEN", quelle(new TextEncoder().encode("Klartext"), "x.pdf")],
      [t, "EINKOMMEN", quelle(new TextEncoder().encode("<script>alert(1)</script>"), "x.png")],
      [t, "EINKOMMEN", quelle(new TextEncoder().encode("MZ\u0000\u0001"), "x.jpg")],
      [t, "EINKOMMEN", quelle(Buffer.from(aktiv, "latin1"))],
      [t, "EINKOMMEN", quelle(riesenPng(), "x.png")],
      [t, "EINKOMMEN", quelle(new Uint8Array(0), "blob")],
    ] as const) expect(await fehlerVon(ladeNachweisHoch(token, IP, art, [q])), `${art} ${q.name}`).toBeInstanceOf(EingabeFehler);
    expect(lese).not.toHaveBeenCalled();
    expect(await zaehle()).toEqual(vorher);

    const foto = await sharp(testPng(60, 40)).jpeg().withExif({ IFD0: { Copyright: "GPS-GEHEIM", Model: "Kamera X" } }).toBuffer();
    expect(foto.includes("GPS-GEHEIM")).toBe(true);
    await ladeNachweisHoch(t, IP, "EINKOMMEN", [quelle(foto, "../../Mara Muster Gehalt.jpg")]);
    await ladeNachweisHoch(t, IP, "BONITAET", [quelle(testPdf("Auskunft"))]);
    await ladeNachweisHoch(tFremd, IP, "EINKOMMEN", [quelle(testPdf("Fremd"))]);
    const u = await db.interessentUnterlage.findMany({ where: { interessentId: id }, orderBy: { erstelltAm: "asc" } });
    expect(u.map((x) => [x.art, x.dateiname, x.mimeTyp])).toEqual([
      ["EINKOMMEN", "Einkommensnachweis-1.jpg", "image/jpeg"],
      ["BONITAET", "Bonitätsnachweis-1.pdf", "application/pdf"],
    ]);
    expect((await leseAbgelegteDatei(u[0].sha256)).includes("GPS-GEHEIM")).toBe(false);
    // Nicht als Dokument, keine Texterkennung, keine KI, keine Suche: weder Zeile noch Job
    const nachher = await zaehle();
    expect(nachher.slice(4)).toEqual(vorher.slice(4));

    const fremde = await db.interessentUnterlage.findFirstOrThrow({ where: { interessentId: fremd } });
    expect(await fehlerVon(entferneNachweis(t, IP, fremde.id))).toBeInstanceOf(RegelFehler);
    expect(await db.interessentUnterlage.count({ where: { id: fremde.id } })).toBe(1);
    await entferneNachweis(t, IP, u[0].id);
    expect(await dateiVorhanden(u[0].sha256)).toBe(false);
    const linkId = u[1].linkId;
    await db.interessentUnterlage.createMany({ data: Array.from({ length: MAX_UNTERLAGEN - 1 }, (_, i) => ({ interessentId: id, linkId, art: "EINKOMMEN" as const, dateiname: "x", mimeTyp: "application/pdf", groesse: 1, sha256: String(i).repeat(64) })) });
    expect(await fehlerVon(ladeNachweisHoch(t, IP, "EINKOMMEN", [quelle(testPdf("zu viel"))]))).toBeInstanceOf(RegelFehler);
  });

  it("zahlt eine öffentliche Stelle, wird nur deren Nachweis angenommen", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const t = await linkFuer(ed, await neuerInteressent(ed, w1.id, "AUSGEWAEHLT"), "ENTSCHEIDUNG", { oeffentlicheStelle: "ja" });
    expect((await oeffneLink(t, IP))!.unterlagenArten).toEqual(["KOSTENUEBERNAHME"]);
    expect(await fehlerVon(ladeNachweisHoch(t, IP, "EINKOMMEN", [quelle(testPdf("x"))]))).toBeInstanceOf(EingabeFehler);
    await ladeNachweisHoch(t, IP, "KOSTENUEBERNAHME", [quelle(testPdf("Bescheid"))]);
    expect(await db.interessentUnterlage.count()).toBe(1);
  });

  it("soll laut Interessent oder Selbstauskunft eine öffentliche Stelle zahlen, kommt deren Nachweis dazu – auch bei einem Link, den es schon gab", async () => {
    const ed = n.editor.sitzung;
    const { w1, w2 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const t = await linkFuer(ed, id, "ENTSCHEIDUNG");
    expect((await oeffneLink(t, IP))!.unterlagenArten).toEqual(["EINKOMMEN", "BONITAET"]);
    await db.interessent.update({ where: { id }, data: { amtZahlt: true } });
    expect((await oeffneLink(t, IP))!.unterlagenArten).toEqual(["KOSTENUEBERNAHME", "EINKOMMEN", "BONITAET"]);
    await ladeNachweisHoch(t, IP, "KOSTENUEBERNAHME", [quelle(testPdf("Bescheid"))]);
    await ladeNachweisHoch(t, IP, "EINKOMMEN", [quelle(testPdf("Lohn"))]);
    expect(await db.interessentUnterlage.count({ where: { interessentId: id, linkId: { not: null } } })).toBe(2);
    // Pflicht ist keiner: Die Angaben lassen sich ohne Nachweis speichern
    const zwei = await neuerInteressent(ed, w2.id, "AUSGEWAEHLT");
    const b = await linkFuer(ed, zwei, "ANMIETUNG");
    const c = await linkFuer(ed, zwei, "ENTSCHEIDUNG");
    await speichereAngaben(b, IP, { ...B, oeffentlicheStelle: "ja" });
    expect((await oeffneLink(b, IP))!.unterlagenArten).toEqual([]);
    expect((await oeffneLink(c, IP))!.unterlagenArten).toEqual(["KOSTENUEBERNAHME", "EINKOMMEN", "BONITAET"]);
    await speichereAngaben(c, IP, C);
    expect(await db.interessentUnterlage.count({ where: { interessentId: zwei } })).toBe(0);
  });

  it("weder Token noch Eingaben stehen im AuditLog; in der Datenbank steht nur der Hash", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    const c = await linkFuer(ed, id, "ENTSCHEIDUNG");
    const offen = tokenAus((await erzeugeOffenenLink(ed, w1.id, {})).pfad);
    await speichereAngaben(c, IP, C);
    await speichereAngaben(offen, IP, { ...A, vorname: "Zoe", name: "Zufall" });
    await ladeNachweisHoch(c, IP, "EINKOMMEN", [quelle(testPdf("Lohn"))]);
    const protokoll = JSON.stringify(await db.auditLog.findMany());
    for (const x of [c, offen, hashLinkToken(c), "Mara", "Zufall", "DE89", "1990", IP]) expect(protokoll).not.toContain(x);
    expect(await db.auditLog.findMany({ where: { aktion: { in: ["angaben-eingegangen", "nachweis-eingegangen"] } } })).toMatchObject([{ kanal: "SYSTEM", nutzerId: null }, { kanal: "SYSTEM", nutzerId: null }]);
    expect(JSON.stringify(await db.interessentLink.findMany())).not.toContain(c);
  });
});
