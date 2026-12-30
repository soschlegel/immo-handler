// Datenbank-Tests: Das Mieter-Image mit seiner eingeschränkten Rolle (rechte.ts). Jede Funktion, die seine Seiten, Routen und Server
// Actions aufrufen, läuft hier einmal mit dieser Rolle und eigenem Geheimnis; ein fehlendes Recht („permission denied“) lässt den Test
// scheitern. Dazu die Gegenprobe: Was sie nicht lesen und nicht schreiben darf.

import { createECDH } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { VerbotenFehler, ZugriffsFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { loeseMieterEinladungEin, pruefeMieterEinladung } from "@/server/anmeldung/mieter-einladung";
import { meldeMieterAn } from "@/server/anmeldung/passwort-anmeldung";
import { erstelleSitzung } from "@/server/anmeldung/sitzung";
import { sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { bestaetigeSitzung, faktorFremd } from "@/server/anmeldung/zweiter-faktor";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { ladeMeineDateiAngaben } from "@/server/datei-ansicht-mieter";
import { db } from "@/server/db";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "@/server/dienste/abrechnungen";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { legeEigentuemerAn } from "@/server/dienste/eigentuemer";
import { linkFuer, neuerInteressent } from "@/server/dienste/interessenten-test-hilfe";
import { erzeugeInteressentLink, erzeugeOffenenLink } from "@/server/dienste/interessenten-links";
import * as interessenten from "@/server/dienste/interessentenportal";
import * as konto from "@/server/dienste/konto";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { EMAIL_A, mitFrischenBegrenzungen, PASSWORT_A, tokenAus, totpCodeFuer, zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { erzeugeMieterEinladung } from "@/server/dienste/mieter-zugang";
import * as portal from "@/server/dienste/mieterportal";
import { holeMeinMietkonto } from "@/server/dienste/mieterportal-mietkonto";
import * as mitteilungen from "@/server/dienste/mieterportal-mitteilungen";
import * as schaeden from "@/server/dienste/mieterportal-schaeden";
import * as uebergaben from "@/server/dienste/mieterportal-uebergaben";
import { aendereSchaden } from "@/server/dienste/schaeden";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { testPdf } from "@/server/dienste/test-pdf";
import { fuegeUebergabeFotoHinzu, setzeUnterschrift } from "@/server/dienste/uebergabe-dateien";
import { aendereUebergabeprotokoll, legeUebergabeprotokollAn } from "@/server/dienste/uebergabeprotokolle";
import { schliesseUebergabeAb } from "@/server/dienste/uebergabe-abschluss";
import { legeVermieterangabenAn } from "@/server/dienste/vermieterangaben";
import { legeZaehlerAn } from "@/server/dienste/zaehler";
import { fuehreMieterImageAngabenNach } from "@/server/mieter-image-angaben-nachfuehren";
import { datenbankErreichbar } from "@/server/gesundheit";
import { ansichtAkteur, ansichtLinkGilt, beendeAnsicht, loeseAnsichtEin } from "@/server/mieteransicht";
import { erzeugeMieterAnsicht } from "@/server/dienste/mieteransicht";
import { testPng } from "@/server/pdf/test-hilfe";
import { ladeRechtlichenKontext } from "@/server/rechtliches";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { gleicheMieterDateienAb } from "@/server/mieter-ablage/durchgang";
import { legeMieterOrdnerAn } from "@/server/mieter-ablage/ordner";
import { richteMieterRolleEin } from "./einrichten";
import { FUNKTIONEN, OHNE_ZUGRIFF, RECHTE } from "./rechte";
import { alsMieterImage, trenneMieterImage, verbindeMieterImage } from "./test-hilfe";

vi.mock("@/server/db", () => import("./test-hilfe"));
// Auth.js lädt in Vitest nicht; seine Datenbank-Zugriffe laufen unten über den Adapter.
vi.mock("@/server/auth", () => ({ aktiveAnbieter: () => [] }));

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const quelle = (inhalt: Uint8Array, name: string) => ({ name, groesse: inhalt.length, lese: async () => inhalt });
const pngUrl = `data:image/png;base64,${Buffer.from(testPng(60, 40)).toString("base64")}`;
const rolle = `${new URL(process.env.DATABASE_URL || "postgresql://x/x").pathname.slice(1)}_mieter`;
const PASSWORT = "nur-fuer-tests-ein-langes-passwort";
const GERAET = (() => {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { endpoint: "https://fcm.googleapis.com/fcm/send/handy", keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: Buffer.alloc(16, 9).toString("base64url") }, geraet: "Handy" };
})();

describe.skipIf(!hatTestDatenbank)("Mieter-Image mit eingeschränkter Datenbank-Rolle", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  let roh: Client;

  beforeAll(async () => {
    process.env.AUTH_SECRET ||= "test-auth-secret-mit-genug-zeichen-1234";
    ablage = await mkdtemp(join(tmpdir(), "immo-mieter-rolle-"));
    process.env.DATA_DIR = join(ablage, "app");
    process.env.MIETER_DATA_DIR = join(ablage, "mieter");
    await legeMieterOrdnerAn(process.env.MIETER_DATA_DIR);
    await richteMieterRolleEin(process.env.DATABASE_URL!, rolle, PASSWORT);
    // Zweimal: jeder Start des Workers setzt die Rechte neu.
    await richteMieterRolleEin(process.env.DATABASE_URL!, rolle, PASSWORT);
    verbindeMieterImage(rolle, PASSWORT);
    roh = new Client({ connectionString: Object.assign(new URL(process.env.DATABASE_URL!), { username: rolle, password: PASSWORT }).toString() });
    await roh.connect();
  });
  afterAll(async () => {
    await roh.end();
    await trenneMieterImage();
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    for (const t of Object.keys(RECHTE).filter((x) => RECHTE[x].zeilen)) {
      await c.query(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY`);
      await c.query(`DROP POLICY IF EXISTS mieter_image ON "${t}"`);
    }
    await c.query(`DROP OWNED BY "${rolle}"`);
    await c.query(`DROP ROLE "${rolle}"`);
    await c.end();
    delete process.env.MIETER_DATA_DIR;
    await rm(ablage, { recursive: true, force: true });
  });

  /** Ein Bestand, in dem jede Ansicht des Mieters etwas zu zeigen hat. */
  async function bestand() {
    const a = n.admin.sitzung;
    const b = await zweiMietverhaeltnisse(a);
    await legeEigentuemerAn(a, { name: "Vera Eigen", anschrift: "Eigenweg 1\n10115 Berlin", iban: "DE02120300000000202051", kontoinhaber: "Vera Eigen", telefon: "030 1" });
    const eigentuemer = await db.eigentuemer.findFirstOrThrow({ where: { name: "Vera Eigen" } });
    await db.eigentumsanteil.create({ data: { eigentuemerId: eigentuemer.id, wohnobjektId: b.objekt.id, anteilProzent: 100 } });
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { mietkontoFuerMieter: true } });
    const datei = { name: "vertrag.pdf", inhalt: testPdf("Vertrag") };
    const dokument = await legeDokumentAn(a, { titel: "Vertrag", kategorie: "SONSTIGES", fuerMieter: "ja", mietverhaeltnisId: b.mvA.id }, datei);
    const nk = await legeAbrechnungAn(a, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvA.id, posten: [{ bezeichnung: "Wasser", betrag: "300", umlagefaehig: "ja" }] });
    await setzeAbrechnungsStatus(a, nk.id, nk.version, { status: "VERSENDET" });
    await legeDokumentAn(a, { titel: "Abrechnung 2024", kategorie: "SONSTIGES", fuerMieter: "ja", abrechnungId: nk.id }, { name: "nk.pdf", inhalt: testPdf("NK") });
    await legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "Herr Hausmeister", wohnobjektId: b.objekt.id, fuerMieter: "ja" });
    await legeZaehlerAn(a, { wohnungId: b.wohnungA.id, art: "STROM", nummer: "S-1" });
    const p = await legeUebergabeprotokollAn(a, b.mvA.id, { art: "EINZUG", datum: "2024-01-01" });
    let { version } = await aendereUebergabeprotokoll(a, p.id, p.version, { keineZaehler: true });
    await fuegeUebergabeFotoHinzu(a, p.id, { name: "raum.png", inhalt: testPng(60, 40) }, { raumIndex: 0 });
    ({ version } = await db.uebergabeprotokoll.findUniqueOrThrow({ where: { id: p.id }, select: { version: true } }));
    ({ version } = await setzeUnterschrift(a, p.id, version, { rolle: "vermieter", name: "Vera Eigen", bild: pngUrl }));
    ({ version } = await setzeUnterschrift(a, p.id, version, { rolle: "mieter", name: "Anna Mieterin", bild: pngUrl }));
    await schliesseUebergabeAb(a, p.id, version);
    await fuehreMieterImageAngabenNach();
    return { ...b, dokument, nk, protokoll: p.id };
  }

  it("Mieterbereich: jede Seite, jede Datei, jede Aktion", async () => {
    const b = await bestand();
    const { pfad } = await erzeugeMieterEinladung(n.admin.sitzung, b.mieterA.id);
    const token = tokenAus(pfad);
    const anna = await alsMieterImage(async (): Promise<Akteur> => {
      expect(await pruefeMieterEinladung(token)).toMatchObject({ email: EMAIL_A, zuruecksetzen: false });
      expect((await loeseMieterEinladungEin(token, PASSWORT_A, PASSWORT_A)).status).toBe("ok");
      expect(await pruefeMieterEinladung(token)).toBeNull();
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: "falsch" }, "x")).ok).toBe(false);
      const e = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "x");
      if (!e.ok) throw new Error(e.meldung);
      const adapter = PrismaAdapter(db);
      expect((await adapter.getSessionAndUser!(e.sessionToken))?.user.email).toBe(EMAIL_A);
      await adapter.updateSession!({ sessionToken: e.sessionToken, expires: e.expires });
      const stand = await sitzungsStandFuerToken(e.sessionToken);
      if (stand.stand !== "ok") throw new Error(stand.stand);
      return stand.akteur;
    });
    // Der Dienst „mieter-dateien“: Das Mieter-Image sieht nur seine beiden Ordner.
    await gleicheMieterDateienAb(process.env.MIETER_DATA_DIR!);
    const mv = b.mvA.id;
    const schadenId = await alsMieterImage(async () => {
      expect(await datenbankErreichbar()).toBe(true);
      expect(await portal.listeMeineMietverhaeltnisse(anna)).toHaveLength(1);
      expect((await portal.holeMeinMietverhaeltnis(anna, mv)).mietkontoFuerMieter).toBe(true);
      const dokumente = await portal.listeMeineDokumente(anna, mv);
      expect(dokumente.map((d) => d.titel)).toEqual(expect.arrayContaining(["Vertrag", "Abrechnung 2024"]));
      expect((await portal.ladeMeineDokumentDatei(anna, b.dokument.id)).dateiname).toBe("vertrag.pdf");
      expect((await ladeMeineDateiAngaben(anna, "dokument", [b.dokument.id])).mimeTyp).toBe("application/pdf");
      expect(await portal.listeMeineAbrechnungen(anna, mv)).toHaveLength(1);
      expect((await portal.holeMeineAbrechnung(anna, mv, b.nk.id)).posten).toHaveLength(1);
      expect((await portal.listeMeineKontakte(anna, mv)).map((k) => k.name)).toEqual(["Herr Hausmeister"]);
      expect(await portal.holeMeineVermieter(anna, mv)).toEqual([{ name: "Vera Eigen", anschrift: "Eigenweg 1\n10115 Berlin", email: null, telefon: "030 1" }]);
      expect((await holeMeinMietkonto(anna, mv)).posten.length).toBeGreaterThan(0);
      expect(await uebergaben.listeMeineUebergaben(anna, mv)).toHaveLength(1);
      const protokoll = await uebergaben.holeMeineUebergabe(anna, mv, b.protokoll);
      const foto = protokoll.raeume.flatMap((r) => r.fotos)[0];
      expect((await uebergaben.ladeMeinUebergabeFoto(anna, b.protokoll, foto.id)).inhalt.length).toBeGreaterThan(0);
      expect((await uebergaben.ladeMeineUebergabeUnterschrift(anna, b.protokoll, "mieter")).mimeTyp).toBe("image/png");
      expect(await schaeden.darfSchadenMelden(anna, mv)).toBe(true);
      const { id } = await schaeden.meldeSchaden(anna, mv, { titel: "Rohrbruch", beschreibung: "Wasser läuft", raum: "Bad", dringlichkeit: "NOTFALL" }, [quelle(testPng(80, 40), "a.png")]);
      await schaeden.ergaenzeSchaden(anna, mv, id, { text: "Immer noch" }, [quelle(testPng(80, 50), "b.png")]);
      return id;
    });
    // Der Notfall hat einen Lauf eingeplant (Job), die Dateien liegen in der Ablage.
    expect(await db.job.count({ where: { typ: "erinnerungen" } })).toBe(1);
    const s = await db.schaden.findUniqueOrThrow({ where: { id: schadenId }, select: { version: true } });
    expect(await gleicheMieterDateienAb(process.env.MIETER_DATA_DIR!)).toMatchObject({ uebernommen: 2, abgelehnt: 0, neu: 2 });
    await aendereSchaden(n.admin.sitzung, schadenId, s.version, { verlauf: { mitteilung: "Handwerker kommt" } });
    await alsMieterImage(async () => {
      expect((await schaeden.mietverhaeltnisseMitNeuem(anna)).get(mv)).toHaveLength(1);
      expect((await schaeden.listeMeineSchaeden(anna, mv))[0].neu).toBe(true);
      const x = await schaeden.holeMeinenSchaden(anna, mv, schadenId);
      expect(x.fotos).toHaveLength(2);
      expect((await schaeden.ladeMeinSchadenFoto(anna, schadenId, x.fotos[0].id)).mimeTyp).toBe("image/jpeg");
      await schaeden.merkeSchadenGesehen(anna, mv, schadenId, x.neuBis!.toISOString());
      expect((await schaeden.holeMeinenSchaden(anna, mv, schadenId)).neuBis).toBeNull();

      const stand = await mitteilungen.holeMeineMitteilungen(anna);
      expect(stand).toMatchObject({ erlaubt: true, schluessel: expect.any(String) });
      const { id: geraet } = await mitteilungen.meldeMeinGeraetAn(anna, GERAET);
      expect((await mitteilungen.meldeMeinGeraetAn(anna, GERAET)).id).toBe(geraet);
      expect((await mitteilungen.holeMeineMitteilungen(anna)).geraete).toHaveLength(1);
      await mitteilungen.entferneMeinGeraet(anna, geraet);
    });
  });

  it("Konto: zweiter Faktor und Passwort mit dem eigenen Geheimnis", async () => {
    const b = await bestand();
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    await alsMieterImage(async () => {
      expect((await konto.ladeKontoStand(anna)).totpAktiv).toBe(false);
      await konto.starteTotpEinrichtung(anna);
      await konto.brichTotpEinrichtungAb(anna);
      await konto.starteTotpEinrichtung(anna);
      expect((await konto.ladeKontoStand(anna)).einrichtung).not.toBeNull();
      const s = await erstelleSitzung(db, anna.nutzer.id, 60_000);
      const codes = await konto.bestaetigeTotpEinrichtung(anna, await totpCodeFuer(anna.nutzer.id), s.sessionToken);
      const neu = await erstelleSitzung(db, anna.nutzer.id, 60_000);
      expect((await sitzungsStandFuerToken(neu.sessionToken)).stand).toBe("zweiter-faktor");
      expect(await faktorFremd(anna.nutzer.id)).toBe(false);
      expect((await bestaetigeSitzung(neu.sessionToken, "000000")).status).toBe("falsch");
      expect((await bestaetigeSitzung(neu.sessionToken, codes[0])).status).toBe("ok");
      expect((await konto.aenderePasswort(anna, { alt: PASSWORT_A, neu: "Ein ganz neues Passwort", wiederholung: "Ein ganz neues Passwort" }, neu.sessionToken)).beendeteSitzungen).toBe(1);
      await konto.schalteTotpAb(anna, codes[1]);
      // zu viele Versuche verwerfen die Sitzung
      await konto.starteTotpEinrichtung(anna);
      await konto.bestaetigeTotpEinrichtung(anna, await totpCodeFuer(anna.nutzer.id), null);
      const dritte = await erstelleSitzung(db, anna.nutzer.id, 60_000);
      for (let i = 0; i < 5; i++) await bestaetigeSitzung(dritte.sessionToken, "111111");
      expect((await bestaetigeSitzung(dritte.sessionToken, "111111")).status).toBe("verworfen");
      await PrismaAdapter(db).deleteSession!(neu.sessionToken);
    });
  });

  it("Links für Interessenten: offener Link, Selbstauskunft, PIN, Nachweise", async () => {
    const a = n.admin.sitzung;
    const b = await zweiMietverhaeltnisse(a);
    await legeVermieterangabenAn(a, { name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig", email: "vera@example.com", iban: "DE02120300000000202051", kontoinhaber: "Vera" });
    const offen = tokenAus((await erzeugeOffenenLink(a, b.wohnungB.id, { anschrift: "ja", kaltmiete: "650" })).pfad);
    const x = await neuerInteressent(a, b.wohnungB.id, "AUSGEWAEHLT");
    const anmietung = await linkFuer(a, x, "ANMIETUNG");
    const mitPin = await erzeugeInteressentLink(a, x, "ENTSCHEIDUNG", { mitPin: true });
    const pinToken = tokenAus(mitPin.pfad);
    await alsMieterImage(async () => {
      expect((await interessenten.oeffneLink(offen, "x"))?.offen).toBe(true);
      await interessenten.speichereAngaben(offen, "x", { vorname: "Olga", name: "Offen", email: "olga@example.com" });
      expect((await interessenten.oeffneLink(anmietung, "x"))?.phase).toBe("ANMIETUNG");
      await interessenten.speichereAngaben(anmietung, "x", { personen: [{ vorname: "Mara", name: "Muster", beruf: "Gärtnerin" }], erwachsene: "2", kinder: "1", schwelleErreicht: "ja", insolvenz: "nein", raeumungstitel: "nein" });
      expect(await fehlerVon(interessenten.oeffneLink(pinToken, "x"))).toBeInstanceOf(interessenten.PinNoetigFehler);
      expect(await fehlerVon(interessenten.pruefeLinkPin(pinToken, "x", mitPin.pin === "123456" ? "123457" : "123456"))).toBeInstanceOf(ZugriffsFehler);
      const f = await interessenten.pruefeLinkPin(pinToken, "x", mitPin.pin);
      expect(await interessenten.verlaengereFreigabe(pinToken, "x", f!.wert)).not.toBeNull();
      await interessenten.ladeNachweisHoch(pinToken, "x", "EINKOMMEN", [quelle(testPdf("Lohn"), "lohn.pdf")], f!.wert);
      const [u] = (await interessenten.oeffneLink(pinToken, "x", f!.wert))!.unterlagen;
      await interessenten.entferneNachweis(pinToken, "x", u.id, f!.wert);
    });
    expect(await db.interessentUnterlage.count()).toBe(0);
  });

  it("Rechtsseiten und Ansicht der Verwaltung", async () => {
    const b = await bestand();
    process.env.MIETER_URL = "https://mieter.example.org";
    const { url } = await erzeugeMieterAnsicht(n.admin.sitzung, b.mieterA.id);
    delete process.env.MIETER_URL;
    await alsMieterImage(async () => {
      expect(await ladeRechtlichenKontext()).toMatchObject({ gmail: null, ki: null });
      expect(await ansichtLinkGilt(tokenAus(url))).toBe(true);
      const a = await loeseAnsichtEin(tokenAus(url));
      const akteur = await ansichtAkteur(a!.sitzung);
      expect((await portal.holeMeinMietverhaeltnis(akteur!, b.mvA.id)).id).toBe(b.mvA.id);
      expect(await fehlerVon(schaeden.meldeSchaden(akteur!, b.mvA.id, {}))).toBeInstanceOf(VerbotenFehler);
      await beendeAnsicht(a!.sitzung);
      expect(await ansichtAkteur(a!.sitzung)).toBeNull();
    });
  });

  it("liest keine Zugänge, Geheimnisse, Bankdaten und Notizen der Verwaltung, sieht keine Konten und Sitzungen der Verwaltung", async () => {
    const b = await bestand();
    const { nutzer } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const verweigert = async (sql: string, werte: unknown[] = []) => expect(((await fehlerVon(roh.query(sql, werte))) as { code?: string } | null)?.code, sql).toBe("42501");
    for (const t of OHNE_ZUGRIFF) await verweigert(`SELECT 1 FROM "${t}"`);
    for (const [t, r] of Object.entries(RECHTE)) for (const s of r.gesperrt ?? []) await verweigert(`SELECT "${s}" FROM "${t}"`);
    // Ausdrücklich, falls jemand die Liste ändert
    for (const [s, t] of [["refreshTokenVerschluesselt", "GmailVerbindung"], ["smtpPasswortVerschluesselt", "Versandweg"], ["apiKeyVerschluesselt", "KiEndpunkt"], ["daten", "Systemzustand"], ["hash", "ApiKey"], ["sha256", "Unterschriftsbild"], ["steuerIdVerschluesselt", "Eigentuemer"], ["iban", "Eigentuemer"], ["iban", "Vermieterangaben"], ["iban", "Interessent"], ["access_token", "Account"], ["details", "AuditLog"], ["abo", "PushAbo"], ["notiz", "Mietverhaeltnis"], ["text", "Dokument"]]) {
      await verweigert(`SELECT "${s}" FROM "${t}"`);
    }
    await verweigert(`SELECT * FROM "Eigentuemer"`);

    // Zeilen: nur Konten, Sitzungen und Geräte von Mietern, nur Freigegebenes
    await db.session.create({ data: { sessionToken: "sitzung-der-verwaltung", userId: n.admin.id, expires: plusTage(heute(), 5) } });
    await db.dokument.create({ data: { titel: "Intern", kategorie: "SONSTIGES", dateiname: "x.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "a".repeat(64), mietverhaeltnisId: b.mvA.id } });
    const { rows } = await roh.query(`SELECT (SELECT array_agg(id) FROM "User") AS konten, (SELECT count(*)::int FROM "Session" WHERE "sessionToken" = 'sitzung-der-verwaltung') AS sitzungen, (SELECT count(*)::int FROM "Dokument" WHERE titel = 'Intern') AS intern`);
    expect(rows[0]).toEqual({ konten: [nutzer.id], sitzungen: 0, intern: 0 });

    // Schreiben: kein Verwalter, keine Sitzung für einen, keine Rolle ändern, keine Aufträge außer den eigenen, nichts löschen
    await verweigert(`UPDATE "User" SET rolle = 'ADMIN' WHERE id = $1`, [nutzer.id]);
    await verweigert(`INSERT INTO "User" (id, email, rolle, "updatedAt") VALUES ('x', 'x@example.com', 'ADMIN', now())`);
    await verweigert(`INSERT INTO "Session" ("sessionToken", "userId", expires, "createdAt", "updatedAt") VALUES ('x', $1, now(), now(), now())`, [n.admin.id]);
    await verweigert(`INSERT INTO "Job" (id, typ, nutzlast, "geaendertAm") VALUES ('x', 'ki-auswertung', '{}', now())`);
    await verweigert(`INSERT INTO "AuditLog" (id, "nutzerId", kanal, aktion, "objektArt", "objektId") VALUES ('x', $1, 'WEB', 'anlegen', 'Hausverwaltung', 'y')`, [n.editor.id]);
    // Uploads nur als „im Eingang“: Sonst zeigte eine erfundene Zeile auf eine Datei der Verwaltung, und die käme in die Freigabe.
    const { id: schadenId } = await db.schaden.create({ data: { titel: "x", beschreibung: "x", gemeldetAm: heute(), gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: b.mvA.id, wohnungId: b.wohnungA.id } });
    const foto = `INSERT INTO "SchadenFoto" (id, "schadenId", "vomMieter", dateiname, "mimeTyp", groesse, sha256, reihenfolge, "imEingang") VALUES ($1, $2, $3, 'x', 'x', 1, 'x', 1, $4)`;
    await verweigert(foto, ["f1", schadenId, true, false]);
    await verweigert(foto, ["f2", schadenId, false, true]);
    await verweigert(`INSERT INTO "SchadenFoto" (id, "schadenId", "vomMieter", dateiname, "mimeTyp", groesse, sha256, reihenfolge) VALUES ('f3', $1, true, 'x', 'x', 1, 'x', 1)`, [schadenId]);
    expect((await roh.query(foto, ["f4", schadenId, true, true])).rowCount).toBe(1);
    await verweigert(`UPDATE "SchadenFoto" SET "imEingang" = false`);
    await verweigert(`UPDATE "SchadenFoto" SET sha256 = 'y'`);
    await verweigert(`UPDATE "InteressentUnterlage" SET "imEingang" = false`);
    for (const t of ["User", "Dokument", "Schaden", "Mieter", "AuditLog", "SchadenFoto"]) await verweigert(`DELETE FROM "${t}"`);
    await verweigert(`CREATE TABLE fremd (id int)`);
    expect((await roh.query(`UPDATE "User" SET fehlversuche = 9 WHERE id = $1`, [n.admin.id])).rowCount).toBe(0);
    expect((await roh.query(`DELETE FROM "Session" WHERE "userId" = $1`, [n.admin.id])).rowCount).toBe(0);
    // Die Verwaltung sieht weiter alles: Zeilenregeln gelten nicht für den Eigentümer der Tabellen.
    expect(await db.user.count()).toBe(4);
    expect(await db.dokument.count({ where: { fuerMieter: false } })).toBeGreaterThan(0);
  });

  it("Anmeldeversuche: zählt mit der Verwaltung gemeinsam, nur aufwärts und nie für Konten der Verwaltung", async () => {
    const adresse = anmeldeBegrenzung.anmeldungJeAdresse;
    for (let i = 0; i < 5; i++) expect((await adresse.pruefe("x@example.com")).erlaubt).toBe(true);
    await alsMieterImage(async () => {
      for (let i = 0; i < 5; i++) expect((await adresse.pruefe("x@example.com")).erlaubt).toBe(true);
      expect((await adresse.pruefe("x@example.com")).erlaubt).toBe(false);
      await expect(anmeldeBegrenzung.zweiterFaktorVerwaltung.jeNutzer.pruefe(n.admin.id)).rejects.toThrow();
    });
    expect((await adresse.pruefe("x@example.com")).erlaubt).toBe(false);
    expect((await anmeldeBegrenzung.zweiterFaktorVerwaltung.jeNutzer.pruefe(n.admin.id)).erlaubt).toBe(true);

    const code = async (sql: string) => ((await fehlerVon(roh.query(sql))) as { code?: string } | null)?.code;
    for (const sql of [
      `SELECT anzahl FROM "Anmeldeversuch"`,
      `UPDATE "Anmeldeversuch" SET anzahl = 0`,
      `DELETE FROM "Anmeldeversuch"`,
      `INSERT INTO "Anmeldeversuch" VALUES ('mieter-x', 'x', now(), 0)`,
      `SELECT * FROM zaehle_anmeldeversuch('verwaltung-faktor-nutzer', '${"a".repeat(64)}')`,
    ]) expect(await code(sql), sql).toBe("42501");
    // Funktionen mit den Rechten des Eigentümers umgehen jede Zeilenregel: Es gibt für die Rolle nur die genannten.
    const { rows } = await roh.query(`SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS f FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND has_function_privilege(p.oid, 'EXECUTE')`);
    expect(rows.map((r: { f: string }) => r.f.replace(/p_\w+ /g, "")).sort()).toEqual([...FUNKTIONEN].sort());
  });

  it("Platz im Eingang: erfährt nur die Summen, nicht die Größen einzelner Dateien; über der Grenze Meldung und Vermerk", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const melde = () => alsMieterImage(() => schaeden.meldeSchaden(akteur, b.mvA.id, { titel: "Rohrbruch", beschreibung: "Nass", raum: "Bad", dringlichkeit: "NORMAL" }, [quelle(testPng(80, 40), "a.png")]));
    const { id } = await melde();
    await db.schadenFoto.updateMany({ where: { schadenId: id }, data: { groesse: 100 * 1024 * 1024 } });
    expect((await roh.query(`SELECT * FROM mieter_eingang_bytes('mietverhaeltnis', $1)`, [b.mvA.id])).rows).toEqual([{ gesamt: "104857600", absender: "104857600" }]);
    expect((await roh.query(`SELECT * FROM mieter_eingang_bytes('mietverhaeltnis', $1)`, [b.mvB.id])).rows).toEqual([{ gesamt: "104857600", absender: "0" }]);
    expect(((await fehlerVon(roh.query(`SELECT groesse FROM "SchadenFoto"`))) as { code: string }).code).toBe("42501");
    expect(String(await fehlerVon(melde()))).toMatch(/Speicher für neue Dateien ist gerade voll/);
    expect(await db.auditLog.count({ where: { aktion: "eingang-absender-voll" } })).toBe(1);
  });

  it("eine neue Tabelle bekommt nichts von selbst; das Einrichten nimmt zu viel Vergebenes zurück und rührt fremde Rollen nicht an", async () => {
    await db.$executeRawUnsafe(`CREATE TABLE "NeueTabelle" (id text)`);
    try {
      expect(((await fehlerVon(roh.query(`SELECT id FROM "NeueTabelle"`))) as { code: string }).code).toBe("42501");
      await db.$executeRawUnsafe(`GRANT SELECT ON "KiEndpunkt" TO "${rolle}"`);
      await db.$executeRawUnsafe(`GRANT SELECT (iban) ON "Eigentuemer" TO "${rolle}"`);
      expect((await roh.query(`SELECT iban FROM "Eigentuemer"`)).rowCount).toBe(0);
      await richteMieterRolleEin(process.env.DATABASE_URL!, rolle, PASSWORT);
      for (const sql of [`SELECT id FROM "KiEndpunkt"`, `SELECT iban FROM "Eigentuemer"`]) expect(((await fehlerVon(roh.query(sql))) as { code: string }).code, sql).toBe("42501");
    } finally {
      await db.$executeRawUnsafe(`DROP TABLE "NeueTabelle"`);
    }
    const eigener = new URL(process.env.DATABASE_URL!).username;
    expect(String(await fehlerVon(richteMieterRolleEin(process.env.DATABASE_URL!, eigener, PASSWORT)))).toMatch(/gehört nicht dem Mieter-Image/);
    expect(String(await fehlerVon(richteMieterRolleEin(process.env.DATABASE_URL!, "Böse; DROP", PASSWORT)))).toMatch(/nur Kleinbuchstaben/);
    expect(String(await fehlerVon(richteMieterRolleEin(process.env.DATABASE_URL!, rolle, "kurz")))).toMatch(/zu kurz/);
  });

  it("Einladung zur Adresse eines Verwalters, das er nicht sehen kann: neutrale Antwort, kein zweites Konto", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, b.mieterA.id)).pfad);
    await db.user.create({ data: { email: EMAIL_A, rolle: "EDITOR" } });
    expect(await alsMieterImage(() => loeseMieterEinladungEin(token, PASSWORT_A, PASSWORT_A))).toEqual({ status: "ungueltig" });
    expect(await db.mieterZugang.count()).toBe(0);
  });
});
