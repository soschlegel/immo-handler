// Datenbank-Tests zur Mieter-Adresse (Paket „mieteradresse“): Links zeigen dorthin, die Verwaltung nimmt Mieter und Interessenten nicht mehr
// an, der Übergang beim zweiten Faktor, versiegelte Abonnements und die Ansicht der Verwaltung (nur lesen). Ohne MIETER_URL bleibt alles beim
// Alten – das belegen die übrigen Tests, die sie nie setzen. Die eingeschränkte Datenbank-Rolle: mieter-rolle/mieter-rolle.db.test.ts.

import { createECDH } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { erzeugeLinkAktion } from "@/app/(app)/interessenten/aktionen";
import { erzeugeAnsichtAktion, erzeugeEinladungAktion } from "@/app/(app)/mietverhaeltnisse/zugang-aktionen";
import * as kontoAktionen from "@/app/(auth)/konto-aktionen";
import * as meinKontoAktionen from "@/app/mein/konto/aktionen";
import * as meldeAktionen from "@/app/mein/[mv]/schaeden/aktionen";
import { NichtAngemeldetFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { MELDUNG_NUR_ANSICHT } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { pruefeMieterEinladung } from "@/server/anmeldung/mieter-einladung";
import { MELDUNG_ANMELDUNG, meldeMieterAn } from "@/server/anmeldung/passwort-anmeldung";
import { sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { bestaetigeSitzung, faktorFremd } from "@/server/anmeldung/zweiter-faktor";
import { db } from "@/server/db";
import { fuehreMieterImageAngabenNach } from "@/server/mieter-image-angaben-nachfuehren";
import { sendeAnGeraete, setzePushVersand, vapidSubjekt } from "@/server/erinnerungen/push";
import { ansichtAkteur, ansichtLinkGilt, beendeAnsicht, loeseAnsichtEin } from "@/server/mieteransicht";
import { dateiAufraeumen } from "@/server/jobs/arten/datei";
import { dateiVorhanden, legeDateiAb } from "@/server/speicher";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { raeumeDateiAuf } from "./dokument-ablage";
import { interessentenBestand, linkFuer, neuerInteressent } from "./interessenten-test-hilfe";
import { LinkUngueltigFehler, oeffneLink, speichereAngaben } from "./interessentenportal";
import { ladeKontoStand, schalteTotpAb } from "./konto";
import { EMAIL_A, EMAIL_B, mitFrischenBegrenzungen, PASSWORT_A, richteZweitenFaktorEin, tokenAus, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import { erzeugeMieterEinladung, raeumeEinladungenAuf } from "./mieter-zugang";
import { erzeugeMieterAnsicht } from "./mieteransicht";
import { holeMeinMietverhaeltnis, listeMeineMietverhaeltnisse } from "./mieterportal";
import { holeMeineMitteilungen, meldeMeinGeraetAn } from "./mieterportal-mitteilungen";
import { darfSchadenMelden } from "./mieterportal-schaeden";
import { hatTestDatenbank } from "./test-hilfe";

const sitzung = vi.hoisted(() => ({ akteur: null as Akteur | null }));
vi.mock("@/server/access/akteur", () => {
  const lade = async () => {
    if (!sitzung.akteur) throw new NichtAngemeldetFehler();
    return sitzung.akteur;
  };
  return { verlangeAkteur: lade, verlangeSitzungsAkteur: lade };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

const VERWALTUNG = "https://verwaltung.example.org";
const MIETER = "https://mieter.example.org";
const EIGENES = "eigenes-geheimnis-des-mieter-images-nur-fuer-tests";
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const formular = (werte: Record<string, string>) => Object.entries(werte).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());
const START = { status: "start" } as const;

/** Wie im Mieter-Image: eigenes Geheimnis, keine Variablen der Verwaltung. */
async function imMieterImage<T>(arbeit: () => Promise<T>): Promise<T> {
  vi.stubEnv("MIETER_IMAGE", "ja");
  vi.stubEnv("AUTH_SECRET", EIGENES);
  vi.stubEnv("GEHEIMNIS_SCHLUESSEL", "");
  vi.stubEnv("MIETER_URL", "");
  vi.stubEnv("AUTH_URL", MIETER);
  try {
    return await arbeit();
  } finally {
    inVerwaltung();
  }
}
function inVerwaltung(mieterUrl = MIETER) {
  vi.stubEnv("MIETER_IMAGE", "nein");
  vi.stubEnv("AUTH_SECRET", "geheimnis-der-verwaltung-nur-fuer-tests-1234");
  vi.stubEnv("GEHEIMNIS_SCHLUESSEL", "eigener-schluessel-der-verwaltung-fuer-tests");
  vi.stubEnv("AUTH_URL", VERWALTUNG);
  vi.stubEnv("MIETER_URL", mieterUrl);
}

describe.skipIf(!hatTestDatenbank)("Mieter-Adresse (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-mieteradresse-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(() => rm(ablage, { recursive: true, force: true }));
  beforeEach(() => inVerwaltung(""));
  afterEach(async () => {
    vi.unstubAllEnvs();
    setzePushVersand(null);
    sitzung.akteur = null;
    await db.pushAbo.deleteMany();
    await db.systemzustand.deleteMany({ where: { schluessel: { in: ["erinnerungen", "push-vapid", "push-siegel"] } } });
    await db.mieterImageAngaben.deleteMany();
  });

  it("Links an Mieter und Interessenten: ohne Einstellung wie bisher, mit ihr nur noch die Mieter-Adresse, nie die der Verwaltung", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(n.admin.sitzung, w1.id, "AUSGEWAEHLT");
    sitzung.akteur = n.admin.sitzung;
    const wege = () => [
      erzeugeEinladungAktion(START, formular({ mieterId: b.mieterA.id })),
      erzeugeLinkAktion(START, formular({ wohnungId: w1.id, anschrift: "ja" })),
      erzeugeLinkAktion(START, formular({ id, phase: "ENTSCHEIDUNG", mitPin: "ja" })),
    ];
    // Ohne Mieter-Adresse setzt der Browser wie bisher seine eigene Adresse davor.
    for (const w of wege()) expect(await w).toMatchObject({ status: "link", basis: null, pfad: expect.stringMatching(/^\/(einladung|angaben)\/[\w-]{43}$/) });
    expect(await erzeugeAnsichtAktion(START, formular({ mieterId: b.mieterA.id }))).toMatchObject({ status: "fehler" });
    inVerwaltung();
    for (const w of wege()) {
      const r = await w;
      expect(r).toMatchObject({ status: "link", basis: MIETER });
      expect(JSON.stringify(r)).not.toContain("verwaltung.example.org");
    }
    const ansicht = await erzeugeAnsichtAktion(START, formular({ mieterId: b.mieterA.id }));
    expect(ansicht).toMatchObject({ status: "ansicht", url: expect.stringMatching(/^https:\/\/mieter\.example\.org\/ansicht\/[\w-]{43}$/) });
    // Kontakt in der Anmeldung beim Push-Dienst
    expect([vapidSubjekt(true), vapidSubjekt()]).toEqual([MIETER, VERWALTUNG]);
  });

  it("mit Mieter-Adresse lehnt die Verwaltung Anmeldung, Sitzung, Einladung und Interessenten-Links ab; unter der neuen gelten dieselben Links weiter", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const vorher = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "x");
    if (!vorher.ok) throw new Error("Anmeldung ohne Mieter-Adresse muss gehen");
    expect((await sitzungsStandFuerToken(vorher.sessionToken)).stand).toBe("ok");
    const einladung = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, b.mieterB.id)).pfad);
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const link = await linkFuer(n.admin.sitzung, await neuerInteressent(n.admin.sitzung, w1.id), "BESICHTIGUNG");
    expect(await oeffneLink(link, "x")).not.toBeNull();

    inVerwaltung();
    expect(await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "x")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
    expect(await meldeMieterAn({ email: "niemand@example.com", passwort: "x" }, "x")).toEqual({ ok: false, meldung: MELDUNG_ANMELDUNG });
    expect((await sitzungsStandFuerToken(vorher.sessionToken)).stand).toBe("keine");
    expect(await pruefeMieterEinladung(einladung)).toBeNull();
    expect(await oeffneLink(link, "x")).toBeNull();
    expect(await fehlerVon(speichereAngaben(link, "x", { vorname: "M", name: "M", telefon: "1" }))).toBeInstanceOf(LinkUngueltigFehler);
    // Die Ablehnung sperrt das Konto nicht (kein Fehlversuch).
    expect((await db.user.findUniqueOrThrow({ where: { id: anna.nutzer.id } })).fehlversuche).toBe(0);

    await imMieterImage(async () => {
      expect(await pruefeMieterEinladung(einladung)).toMatchObject({ email: EMAIL_B });
      expect(await oeffneLink(link, "x")).not.toBeNull();
      expect((await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "x")).ok).toBe(true);
    });
  });

  it("zweiter Faktor aus der Verwaltung: bleibt verlangt; App-Codes gelten nicht, Wiederherstellungscodes schon; Zurücksetzen durch die Verwaltung", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const { codes } = await richteZweitenFaktorEin(anna);
    const { totpCodeFuer } = await import("./mieter-test-hilfe");
    const appCode = await totpCodeFuer(anna.nutzer.id, 1);
    inVerwaltung();
    const anmelden = async () => {
      const e = await meldeMieterAn({ email: EMAIL_A, passwort: PASSWORT_A }, "x");
      if (!e.ok) throw new Error(e.meldung);
      return e;
    };
    await imMieterImage(async () => {
      const e = await anmelden();
      expect(e.zweiterFaktor).toBe(true);
      expect((await sitzungsStandFuerToken(e.sessionToken)).stand).toBe("zweiter-faktor");
      expect(await faktorFremd(anna.nutzer.id)).toBe(true);
      expect((await bestaetigeSitzung(e.sessionToken, appCode)).status).toBe("falsch");
      expect((await sitzungsStandFuerToken(e.sessionToken)).stand).toBe("zweiter-faktor");
      expect((await bestaetigeSitzung(e.sessionToken, codes[0])).status).toBe("ok");
      expect(await ladeKontoStand(anna)).toMatchObject({ totpAktiv: true, totpFremd: true });
      await schalteTotpAb(anna, codes[1]);
      await richteZweitenFaktorEin(anna);
      expect(await ladeKontoStand(anna)).toMatchObject({ totpAktiv: true, totpFremd: false });
    });
    // Ohne Wiederherstellungscode: die Verwaltung entfernt ihn zusammen mit dem Passwort, ohne ihn lesen zu müssen.
    expect(await faktorFremd(anna.nutzer.id)).toBe(true);
    await erzeugeMieterEinladung(n.admin.sitzung, b.mieterA.id, { zweitenFaktorEntfernen: true });
    await imMieterImage(async () => expect((await anmelden()).zweiterFaktor).toBe(false));
  });

  it("Mitteilungen: Das Mieter-Image versiegelt das Abo und kann es nicht lesen; der Worker sendet; Geräte unter der alten Adresse fallen weg", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const geraet = (name: string) => {
      const ecdh = createECDH("prime256v1");
      ecdh.generateKeys();
      return { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: Buffer.alloc(16, 9).toString("base64url") }, geraet: name };
    };
    await meldeMeinGeraetAn(anna, geraet("alt"));
    // Ohne Angaben der Verwaltung bietet das Mieter-Image keine Mitteilungen an.
    await imMieterImage(async () => expect(await holeMeineMitteilungen(anna)).toMatchObject({ erlaubt: false, schluessel: null }));
    expect(await fuehreMieterImageAngabenNach()).toBe(true);
    expect(await fuehreMieterImageAngabenNach()).toBe(false);
    const angaben = await db.mieterImageAngaben.findFirstOrThrow();
    expect(JSON.stringify(angaben)).not.toMatch(/v1\.|privat/);
    await imMieterImage(async () => {
      expect(await holeMeineMitteilungen(anna)).toMatchObject({ erlaubt: true, schluessel: angaben.vapidOeffentlich });
      await meldeMeinGeraetAn(anna, geraet("neu"));
    });
    const neu = await db.pushAbo.findFirstOrThrow({ where: { geraet: "neu" } });
    expect(neu.abo).toMatch(/^s1\./);
    const { leseAbo } = await import("@/server/erinnerungen/push-stand");
    // Mit dem Geheimnis des Mieter-Images lässt sich der private Schlüssel nicht öffnen, selbst wenn es ihn lesen könnte.
    await imMieterImage(async () => expect(await leseAbo(neu.abo)).toBeNull());
    expect(await leseAbo(neu.abo)).toMatchObject({ endpoint: "https://fcm.googleapis.com/fcm/send/neu" });

    const ziele: string[] = [];
    setzePushVersand({
      aufloeser: async () => [{ address: "142.250.0.1", family: 4 }],
      transport: async (z: { pfad: string }) => (ziele.push(z.pfad), { status: 201, kopf: {}, headers: {}, rumpf: Buffer.alloc(0) }),
    } as unknown as Parameters<typeof setzePushVersand>[0]);
    inVerwaltung();
    const r = await sendeAnGeraete(anna.nutzer.id, { titel: "x", text: "x", ziel: "/mein" }, { fuerMieter: true });
    expect(r).toMatchObject({ ok: 1, entfernt: 1 });
    expect(ziele).toEqual(["/fcm/send/neu"]);
    expect((await db.pushAbo.findMany({ select: { geraet: true } })).map((g) => g.geraet)).toEqual(["neu"]);
  });

  it("Ansicht der Verwaltung: einmal, 15 Minuten, genau dieses Mietverhältnis, kein Konto, nur im Mieter-Image; beides im AuditLog", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    // Derselbe Mensch hat Zugänge zu beiden Wohnungen; die Ansicht zeigt trotzdem nur die gewählte.
    await db.mieter.update({ where: { id: b.mieterB.id }, data: { email: EMAIL_A } });
    await zugangFuer(n.admin.sitzung, b.mieterA.id);
    await zugangFuer(n.admin.sitzung, b.mieterB.id);
    inVerwaltung();
    for (const a of [n.viewer.sitzung, { ...n.admin.sitzung, art: "key", scope: "WRITE", keyPraefix: "immo_x" } as Akteur]) expect(await fehlerVon(erzeugeMieterAnsicht(a, b.mieterA.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(erzeugeMieterAnsicht(n.admin.sitzung, "x"))).toBeInstanceOf(NichtGefundenFehler);
    const { url } = await erzeugeMieterAnsicht(n.editor.sitzung, b.mieterA.id);
    const token = tokenAus(url);
    expect(JSON.stringify([await db.mieterAnsicht.findMany(), await db.auditLog.findMany()])).not.toContain(token);
    // In der Verwaltung selbst ist der Link wertlos.
    expect([await ansichtLinkGilt(token), await loeseAnsichtEin(token)]).toEqual([false, null]);

    const jetzt = new Date();
    const spaeter = (minuten: number) => new Date(jetzt.getTime() + minuten * 60_000);
    const a = await imMieterImage(async () => {
      expect(await ansichtLinkGilt(token, spaeter(16))).toBe(false);
      expect(await loeseAnsichtEin(token, spaeter(16))).toBeNull();
      const [erste, zweite] = await Promise.all([loeseAnsichtEin(token, jetzt), loeseAnsichtEin(token, jetzt)]);
      expect([erste, zweite].filter(Boolean)).toHaveLength(1);
      expect(await loeseAnsichtEin(token, jetzt)).toBeNull();
      return (erste ?? zweite)!;
    });
    expect(a.mietverhaeltnisId).toBe(b.mvA.id);
    expect(await ansichtAkteur(a.sitzung, jetzt)).toBeNull();
    await imMieterImage(async () => {
      const akteur = (await ansichtAkteur(a.sitzung, spaeter(14)))!;
      expect((await listeMeineMietverhaeltnisse(akteur)).map((m) => m.id)).toEqual([b.mvA.id]);
      expect(await fehlerVon(holeMeinMietverhaeltnis(akteur, b.mvB.id))).toBeInstanceOf(NichtGefundenFehler);
      expect(await darfSchadenMelden(akteur, b.mvA.id)).toBe(false);
      expect(await ansichtAkteur(a.sitzung, spaeter(15))).toBeNull();
      // weder als Sitzung noch mit dem Token des Links
      expect((await sitzungsStandFuerToken(a.sitzung)).stand).toBe("keine");
      expect(await ansichtAkteur(token, jetzt)).toBeNull();
      await beendeAnsicht(a.sitzung, spaeter(1));
      expect(await ansichtAkteur(a.sitzung, spaeter(2))).toBeNull();
    });
    expect(await db.auditLog.findMany({ where: { aktion: { startsWith: "ansicht-" } }, select: { aktion: true, nutzerId: true, objektId: true }, orderBy: { zeitpunkt: "asc" } })).toEqual([
      { aktion: "ansicht-erzeugen", nutzerId: n.editor.id, objektId: b.mieterA.id },
      { aktion: "ansicht-einloesen", nutzerId: n.editor.id, objektId: b.mieterA.id },
    ]);
  });

  it("Ansicht der Verwaltung: jede Server Action des Mieterbereichs und des Kontos lehnt ab und schreibt nichts", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    inVerwaltung();
    const { url } = await erzeugeMieterAnsicht(n.admin.sitzung, b.mieterA.id);
    const zaehle = async () => [await db.schaden.count(), await db.schadenVerlauf.count(), await db.schadenGesehen.count(), await db.pushAbo.count(), await db.user.count(), await db.auditLog.count(), await db.job.count()];
    await imMieterImage(async () => {
      sitzung.akteur = await ansichtAkteur((await loeseAnsichtEin(tokenAus(url)))!.sitzung);
      const vorher = await zaehle();
      const daten = formular({ mietverhaeltnisId: b.mvA.id, id: "x", titel: "T", beschreibung: "B", dringlichkeit: "NORMAL", text: "x", code: "123456", alt: "a", neu: "ein langes neues Passwort", wiederholung: "ein langes neues Passwort" });
      // Alle exportierten Funktionen dieser Dateien, auch künftige: Die Form der Argumente ist hier gleich, abgelehnt wird vorher.
      const aktionen = [kontoAktionen, meinKontoAktionen, meldeAktionen].flatMap((m) => Object.entries(m) as [string, (...a: unknown[]) => Promise<unknown>][]);
      expect(aktionen.length).toBeGreaterThanOrEqual(10);
      for (const [name, aktion] of aktionen) {
        const r = await aktion(START, daten, new Date().toISOString());
        // `merkeSchadenGesehenAktion` meldet nichts zurück; dass sie nichts schreibt, zeigt die Zählung.
        if (name !== "merkeSchadenGesehenAktion") expect(r, name).toMatchObject({ status: "fehler", meldung: MELDUNG_NUR_ANSICHT });
      }
      expect(await zaehle()).toEqual(vorher);
    });
  });

  it("Links einer Person mit eingeschränkter Sicht: Das Mieter-Image nimmt sie nicht mehr an, wenn das Konto seitdem Zugänge dazubekam; der Worker räumt auf", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const token = tokenAus((await erzeugeMieterEinladung(n.admin.sitzung, b.mieterA.id)).pfad);
    const setze = (daten: { eingeschraenktErstellt: boolean | null; bekannteZugaenge?: string[] }) => db.mieterEinladung.updateMany({ where: { mieterId: b.mieterA.id }, data: daten });
    const gilt = () => imMieterImage(async () => (await pruefeMieterEinladung(token)) !== null);
    await setze({ eingeschraenktErstellt: true });
    expect(await gilt()).toBe(true);
    // Dieselbe Adresse bekommt einen Zugang an einer anderen Wohnung.
    await db.mieter.update({ where: { id: b.mieterB.id }, data: { email: EMAIL_A } });
    inVerwaltung("");
    await zugangFuer(n.admin.sitzung, b.mieterB.id);
    const fremd = await db.mieterZugang.findFirstOrThrow({ where: { mieterId: b.mieterB.id } });
    expect(await gilt()).toBe(false);
    await setze({ eingeschraenktErstellt: null }); // unbekannt zählt wie eingeschränkt
    expect(await gilt()).toBe(false);
    await setze({ eingeschraenktErstellt: true, bekannteZugaenge: [fremd.id] });
    expect(await gilt()).toBe(true);
    await setze({ eingeschraenktErstellt: false, bekannteZugaenge: [] });
    expect(await gilt()).toBe(true);

    // Die Adresse wird Verwalter: Das Mieter-Image sieht das nicht, der Worker löscht den Link – nur mit Mieter-Adresse.
    await db.einladung.create({ data: { email: EMAIL_A, rolle: "EDITOR" } });
    inVerwaltung("");
    expect(await raeumeEinladungenAuf()).toBe(0);
    inVerwaltung();
    expect(await raeumeEinladungenAuf()).toBe(1);
    expect(await gilt()).toBe(false);
  });

  it("Dateien löscht das Mieter-Image nie selbst: Es merkt sie vor, der Worker prüft alle Verweise", async () => {
    const hash = await legeDateiAb(Buffer.from("nur ein Test"));
    await imMieterImage(async () => expect(await raeumeDateiAuf(hash)).toBe(false));
    expect(await dateiVorhanden(hash)).toBe(true);
    const job = await db.job.findFirstOrThrow({ where: { typ: "datei-aufraeumen" } });
    await dateiAufraeumen.ausfuehren(job);
    expect(await dateiVorhanden(hash)).toBe(false);
    await expect(dateiAufraeumen.ausfuehren({ ...job, nutzlast: { objekt: "../../etc/passwd" } })).rejects.toThrow("Ungültiger Hash");
  });
});
