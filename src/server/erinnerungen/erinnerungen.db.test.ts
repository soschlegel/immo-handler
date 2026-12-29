// Datenbank-Test der Erinnerungen (Paket „erinnerungen“): je Anlass nur Hinweise zu Objekten im Bereich der Person
// (eingeschränkte Person ausdrücklich je Anlass), nie zu Kaufkandidaten; Abgleich (genau einmal, nachführen,
// zurückziehen, „ausgeglichen“), Wochenübersicht, Dienste der eigenen Person und Versand an einen nachgestellten
// Push-Dienst (Ruhezeit, Bündeln, neutrale Texte, abgelaufene Abonnements). Nichts geht ins Netz.

import { createDecipheriv, createECDH, hkdfSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANLAESSE, ANLASS_SCHALTER } from "@/lib/erinnerungen/anlaesse";
import { berlinZeit } from "@/lib/erinnerungen/regeln";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import type { Transport } from "@/server/abruf/transport";
import { db } from "@/server/db";
import * as aufgaben from "@/server/dienste/aufgaben";
import * as buchungen from "@/server/dienste/buchungen";
import * as erinnerungen from "@/server/dienste/erinnerungen";
import * as geraete from "@/server/dienste/erinnerungen-geraete";
import { zugangFuer, zweiMietverhaeltnisse } from "@/server/dienste/mieter-test-hilfe";
import { ergaenzeSchaden, meldeSchaden } from "@/server/dienste/mieterportal-schaeden";
import { aendereSchaden } from "@/server/dienste/schaeden";
import * as vertraege from "@/server/dienste/vertraege";
import { bauePruefbestand, ernaAkteur, fremdesIn, MARKE } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { erinnerungen as erinnerungenJob, JOB_ERINNERUNGEN, planeErinnerungen } from "@/server/jobs/arten/erinnerungen";
import { registriereJobArt } from "@/server/jobs/registry";
import { holeNaechstenJob } from "@/server/jobs/warteschlange";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { raeumeErinnerungenAuf } from "./aufraeumen";
import { fuehreErinnerungslaufAus } from "./lauf";
import { setzePushVersand } from "./push";

// Dienstag, 22.12.2026, 11:00 deutscher Zeit
const JETZT = new Date("2026-12-22T10:00:00Z");
const tag = (s: string) => new Date(`${s}T00:00:00Z`);

/** Nachgestellter Push-Dienst: merkt sich die Anfragen, antwortet mit `status`. */
function nachgestellterDienst(status = 201) {
  const anfragen: { pfad: string; host: string; rumpf: Buffer; kopf: Record<string, string> }[] = [];
  const transport: Transport = async (ziel, o) => {
    anfragen.push({ pfad: ziel.pfad, host: ziel.host, rumpf: o.rumpf!, kopf: o.kopf });
    return { status, kopf: {}, inhalt: Buffer.alloc(0) };
  };
  setzePushVersand({ transport, aufloeser: async () => [{ address: "142.250.185.10", family: 4 }] });
  return anfragen;
}

/** Ein Browser-Abonnement mit echtem Schlüssel (zum Entschlüsseln im Test). */
function browserAbo(name: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = Buffer.alloc(16, 9);
  return {
    eingabe: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url") }, geraet: name },
    lies(rumpf: Buffer) {
      const salz = rumpf.subarray(0, 16);
      const as = rumpf.subarray(21, 86);
      const ikm = Buffer.from(hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32));
      const cek = Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
      const nonce = Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: nonce\0"), 12));
      const d = createDecipheriv("aes-128-gcm", cek, nonce);
      const daten = rumpf.subarray(86);
      d.setAuthTag(daten.subarray(daten.length - 16));
      const klar = Buffer.concat([d.update(daten.subarray(0, daten.length - 16)), d.final()]);
      return JSON.parse(klar.subarray(0, klar.length - 1).toString()) as { titel: string; text: string; ziel: string };
    },
  };
}

async function hinweise(nutzerId: string, nurAktiv = true) {
  return db.erinnerung.findMany({ where: { nutzerId, ...(nurAktiv ? { erledigtAm: null } : {}) }, orderBy: { schluessel: "asc" } });
}

describe.skipIf(!hatTestDatenbank)("Erinnerungen (Datenbank)", () => {
  const n = mitNutzern();
  afterEach(async () => {
    vi.useRealTimers();
    setzePushVersand(null);
    await db.systemzustand.deleteMany({ where: { schluessel: "erinnerungen" } });
  });

  /** Prüfbestand der Sicht-Tests plus je Anlass ein eigener und ein fremder Fall. */
  async function aufbau() {
    const b = await bauePruefbestand(n.admin.sitzung);
    const admin = n.admin.sitzung;
    const e = b.eigen;
    const f = b.fremd;
    const eigeneAufgabe = await aufgaben.legeAufgabeAn(admin, { wohnungId: e.w1.id, titel: "Eigene Aufgabe", faelligAm: "2026-12-20" });
    await db.aufgabe.update({ where: { id: f.au.id }, data: { faelligAm: tag("2026-12-20") } });
    const eigenerVertrag = await vertraege.legeVertragAn(admin, { wohnobjektId: e.o1.id, kategorie: "VERSICHERUNG", name: "Eigene Versicherung", ende: "2027-01-31", kuendigungsfristMonate: "1" });
    await db.vertrag.update({ where: { id: f.ve.id }, data: { ende: tag("2027-01-31"), kuendigungsfristMonate: 1 } });
    const eigenesDarlehen = await db.darlehen.create({ data: { wohnungId: e.w1.id, bank: "Eigene Bank", betragCent: 100000, zinsbindungBis: tag("2027-06-30") } });
    await db.darlehen.update({ where: { id: f.dl.id }, data: { zinsbindungBis: tag("2027-06-30") } });
    const eigenerAusweis = await db.energieausweis.create({ data: { wohnobjektId: e.o1.id, art: "BEDARF", gueltigBis: tag("2027-02-01") } });
    await db.energieausweis.update({ where: { id: f.ea.id }, data: { gueltigBis: tag("2027-02-01") } });
    // befristet, mit Vorauszahlung 2025, ohne Zahlungen (also im Rückstand), ohne Nebenkostenabrechnung 2025
    for (const mv of [e.mv1, f.mv2]) {
      await db.mietverhaeltnis.update({ where: { id: mv.id }, data: { ende: tag("2027-02-28") } });
      await db.mietstufe.updateMany({ where: { mietverhaeltnisId: mv.id }, data: { nebenkostenVorauszahlungCent: 10000 } });
    }
    // Kaufkandidat mit fälliger Aufgabe: nie ein Hinweis
    const kandAufgabe = await aufgaben.legeAufgabeAn(admin, { wohnobjektId: f.kand.id, titel: `Kandidat ${MARKE}`, faelligAm: "2026-12-01" });
    return { b, eigeneAufgabe, eigenerVertrag, eigenesDarlehen, eigenerAusweis, kandAufgabe };
  }

  it("je Anlass: die eingeschränkte Person bekommt nur Hinweise zu eigenen Objekten, ADMIN alle; nie Kaufkandidaten", async () => {
    const a = await aufbau();
    const { b } = a;
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true });
    const erna = await hinweise(b.ernaId);
    const admin = await hinweise(n.admin.id);
    const eigen: Record<string, string> = {
      aufgabe: a.eigeneAufgabe.id,
      vertrag: a.eigenerVertrag.id,
      zinsbindung: a.eigenesDarlehen.id,
      energieausweis: a.eigenerAusweis.id,
      befristung: b.eigen.mv1.id,
      rueckstand: b.eigen.mv1.id,
      nebenkosten: b.eigen.mv1.id,
    };
    const fremd: Record<string, string> = {
      aufgabe: b.fremd.au.id,
      vertrag: b.fremd.ve.id,
      zinsbindung: b.fremd.dl.id,
      energieausweis: b.fremd.ea.id,
      befristung: b.fremd.mv2.id,
      rueckstand: b.fremd.mv2.id,
      nebenkosten: b.fremd.mv2.id,
    };
    for (const anlass of Object.keys(eigen)) {
      const ernaIds = erna.filter((h) => h.anlass === anlass).map((h) => h.bezugId);
      const adminIds = admin.filter((h) => h.anlass === anlass).map((h) => h.bezugId);
      expect(ernaIds, `${anlass}: Erna`).toEqual([eigen[anlass]]);
      expect(adminIds.sort(), `${anlass}: Admin`).toEqual([eigen[anlass], fremd[anlass]].sort());
    }
    expect(admin.some((h) => h.bezugId === a.kandAufgabe.id)).toBe(false);
    // Schlüssel und Stichtage
    expect(erna.find((h) => h.anlass === "nebenkosten")!.schluessel).toBe(`nebenkosten:${b.eigen.mv1.id}:2025:30`);
    expect(erna.find((h) => h.anlass === "vertrag")!.datum).toEqual(tag("2026-12-31"));
    // Anzeige: Texte nur aus dem Bereich, nichts Fremdes
    const liste = await erinnerungen.listeMeineErinnerungen(ernaAkteur(b.ernaId));
    expect(liste.map((x) => x.anlass).sort()).toEqual(Object.keys(eigen).sort());
    expect(fremdesIn(liste, b.fremdeIds)).toEqual([]);
    expect(liste.find((x) => x.anlass === "aufgabe")).toMatchObject({ titel: "Eigene Aufgabe", gruppe: "ueberfaellig", ziel: `/wohnungen/${b.eigen.w1.id}?reiter=ueberblick#aufgaben` });
    expect(liste.find((x) => x.anlass === "rueckstand")!.titel).toBe("Mietrückstand: Erik Eigenmieter");
    expect(await erinnerungen.zaehleMeineErinnerungen(ernaAkteur(b.ernaId))).toBe(7);
    // Fremder Hinweis über die eigene Person: 404
    const fremderHinweis = admin.find((h) => h.bezugId === b.fremd.au.id)!;
    await expect(erinnerungen.holeMeineErinnerung(ernaAkteur(b.ernaId), fremderHinweis.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(erinnerungen.markiereErinnerungGelesen(ernaAkteur(b.ernaId), fremderHinweis.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect((await db.erinnerung.findUniqueOrThrow({ where: { id: fremderHinweis.id } })).gelesenAm).toBeNull();
    // Paket „einstieg“: „Gelesen“ liefert die geänderten Ids, „Rückgängig machen“ setzt genau sie zurück; fremde,
    // unbekannte und schon ungelesene Ids werden still übergangen; Keys dürfen es nicht.
    const erna1 = ernaAkteur(b.ernaId);
    const eigenerHinweis = erna.find((h) => h.anlass === "aufgabe")!;
    expect(await erinnerungen.markiereErinnerungGelesen(erna1, eigenerHinweis.id)).toEqual([eigenerHinweis.id]);
    expect(await erinnerungen.markiereErinnerungGelesen(erna1, eigenerHinweis.id)).toEqual([]);
    expect(await erinnerungen.zaehleMeineErinnerungen(erna1)).toBe(6);
    await erinnerungen.markiereErinnerungGelesen(n.admin.sitzung, fremderHinweis.id);
    expect(await erinnerungen.markiereUngelesen(erna1, [eigenerHinweis.id, fremderHinweis.id, "gibt-es-nicht"])).toBe(1);
    expect(await erinnerungen.zaehleMeineErinnerungen(erna1)).toBe(7);
    expect((await db.erinnerung.findUniqueOrThrow({ where: { id: fremderHinweis.id } })).gelesenAm).not.toBeNull();
    const alleIds = await erinnerungen.markiereAlleGelesen(erna1);
    expect(alleIds.sort()).toEqual(erna.map((h) => h.id).sort());
    expect(await erinnerungen.markiereAlleGelesen(erna1)).toEqual([]);
    expect(await erinnerungen.zaehleMeineErinnerungen(erna1)).toBe(0);
    await expect(erinnerungen.markiereUngelesen(ernaAkteur(b.ernaId, "key"), alleIds)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await erinnerungen.markiereUngelesen(erna1, alleIds)).toBe(7);
    expect(await erinnerungen.zaehleMeineErinnerungen(erna1)).toBe(7);
    await db.erinnerung.update({ where: { id: fremderHinweis.id }, data: { gelesenAm: null } });
    // Mieter bekommen nichts (keine Personen des Laufs)
    expect(ANLAESSE).toContain("woche");
  });

  it("Abgleich: genau einmal, Kette führt nach, erledigt zieht zurück, ausgeglichen einmal", async () => {
    const a = await aufbau();
    const { b } = a;
    const admin = n.admin.sitzung;
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    const vorher = await hinweise(n.admin.id);
    // zweiter Lauf: nichts Neues
    expect((await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id })).neu).toBe(0);
    // Aufgabe erledigt → zurückgezogen; wieder geöffnet → kein neuer Hinweis für denselben Schlüssel
    await aufgaben.setzeAufgabenStatus(admin, a.eigeneAufgabe.id, 1, { status: "ERLEDIGT" });
    const r = await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    // Paket „startseite“: Der Statuswechsel hat den Hinweis schon selbst zurückgezogen, für den Lauf bleibt nichts.
    expect(r.zurueckgezogen).toBe(0);
    expect((await hinweise(n.admin.id)).some((h) => h.bezugId === a.eigeneAufgabe.id)).toBe(false);
    // Teilzahlung: Rückstand besteht weiter (Beginn verschiebt sich) → derselbe Hinweis, nachgeführt
    const konto = (await ladeMietkonten([b.eigen.mv1.id], { stichtag: tag("2026-12-22") })).get(b.eigen.mv1.id)!;
    const rueck = vorher.find((h) => h.anlass === "rueckstand" && h.bezugId === b.eigen.mv1.id)!;
    await buchungen.legeBuchungAn(admin, { wohnungId: b.eigen.w1.id, mietverhaeltnisId: b.eigen.mv1.id, art: "EINNAHME", kategorie: "MIETE", betrag: "800", datum: "2026-12-01" });
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    const nachTeil = (await hinweise(n.admin.id)).filter((h) => h.anlass === "rueckstand" && h.bezugId === b.eigen.mv1.id);
    expect(nachTeil.map((h) => h.id)).toEqual([rueck.id]);
    expect(nachTeil[0].datum.getTime()).toBeGreaterThan(rueck.datum.getTime());
    // Rest bezahlt → zurückgezogen und einmal „ausgeglichen“
    await buchungen.legeBuchungAn(admin, {
      wohnungId: b.eigen.w1.id,
      mietverhaeltnisId: b.eigen.mv1.id,
      art: "EINNAHME",
      kategorie: "MIETE",
      betrag: String(Math.ceil(-konto.saldoCent / 100)),
      datum: "2026-12-02",
    });
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    const danach = await hinweise(n.admin.id);
    expect(danach.some((h) => h.anlass === "rueckstand" && h.bezugId === b.eigen.mv1.id)).toBe(false);
    expect(danach.filter((h) => h.anlass === "ausgeglichen").map((h) => h.bezugId)).toEqual([b.eigen.mv1.id]);
    // Anlass abgeschaltet → still zurückgezogen (kein „ausgeglichen“ für den fremden Rückstand)
    await erinnerungen.speichereErinnerungsEinstellungen(admin, { rueckstaende: "nein", vertragVorlaufTage: "30", ruheVon: "21", ruheBis: "7", mitteilungen: "ja", einzelheiten: "nein" });
    await fuehreErinnerungslaufAus({ jetzt: JETZT, ohneVersand: true, nurNutzerId: n.admin.id });
    const aus = await hinweise(n.admin.id);
    expect(aus.some((h) => h.anlass === "rueckstand")).toBe(false);
    expect(aus.filter((h) => h.anlass === "ausgeglichen")).toHaveLength(1);
  });

  it("Wochenübersicht montags ab 7 Uhr, einmal je Woche; Aufräumen nach 90 Tagen", async () => {
    // Feste Uhr auch für `Date`: `gelesenAm` muss zum simulierten Montag passen, sonst hängt das Aufräumen vom Tag des Testlaufs ab.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T05:30:00Z") });
    await aufbau();
    const laufUm = (jetzt: Date) => {
      vi.setSystemTime(jetzt);
      return fuehreErinnerungslaufAus({ jetzt, ohneVersand: true, nurNutzerId: n.admin.id });
    };
    const montag = new Date("2026-12-21T06:30:00Z"); // 07:30 in Berlin
    await laufUm(new Date("2026-12-21T05:30:00Z"));
    expect((await hinweise(n.admin.id)).some((h) => h.anlass === "woche")).toBe(false);
    await laufUm(montag);
    await laufUm(new Date("2026-12-21T12:00:00Z"));
    const woche = (await hinweise(n.admin.id)).filter((h) => h.anlass === "woche");
    expect(woche.map((h) => h.schluessel)).toEqual(["woche:2026-W52"]);
    expect(woche[0].daten).toMatchObject({ rueckstaende: 2 });
    const text = (await erinnerungen.listeMeineErinnerungen(n.admin.sitzung)).find((x) => x.anlass === "woche")!;
    expect(text).toMatchObject({ gruppe: "neu", titel: "Wochenübersicht" });
    // gelesen: verschwindet aus der Liste, nach 90 Tagen gelöscht; aktive gelesene Hinweise bleiben
    await erinnerungen.markiereAlleGelesen(n.admin.sitzung);
    expect((await erinnerungen.listeMeineErinnerungen(n.admin.sitzung)).some((x) => x.anlass === "woche")).toBe(false);
    expect(await erinnerungen.zaehleMeineErinnerungen(n.admin.sitzung)).toBe(0);
    const aktiv = (await hinweise(n.admin.id)).length;
    expect(await raeumeErinnerungenAuf(new Date("2027-04-01T00:00:00Z"))).toBe(1);
    expect((await hinweise(n.admin.id)).length).toBe(aktiv - 1);
  });

  it("Mitteilungen: neutral, gebündelt nach der Ruhezeit, einmal; 410 entfernt das Gerät; Schalter der Installation", async () => {
    await aufbau();
    const anfragen = nachgestellterDienst();
    const handy = browserAbo("handy");
    await geraete.meldeGeraetAn(n.admin.sitzung, handy.eingabe);
    // 22:30 Uhr: Ruhezeit, nichts geht hinaus
    const nachts = new Date("2026-12-22T21:30:00Z");
    expect((await fuehreErinnerungslaufAus({ jetzt: nachts, nurNutzerId: n.admin.id })).gesendet).toBe(0);
    expect(anfragen).toHaveLength(0);
    // 07:15 Uhr: alle neuen Hinweise in einer Mitteilung, ohne Namen und Beträge
    const morgens = new Date("2026-12-23T06:15:00Z");
    expect((await fuehreErinnerungslaufAus({ jetzt: morgens, nurNutzerId: n.admin.id })).gesendet).toBe(1);
    expect(anfragen).toHaveLength(1);
    expect(anfragen[0]).toMatchObject({ host: "fcm.googleapis.com", pfad: "/fcm/send/handy" });
    expect(anfragen[0].kopf["content-encoding"]).toBe("aes128gcm");
    const m = handy.lies(anfragen[0].rumpf);
    expect(m.titel).toMatch(/^Immobilienverwaltung: \d+ neue Hinweise$/);
    expect(m.text).toContain("Mietverhältnisse sind im Rückstand");
    expect(m.ziel).toBe("/was-steht-an");
    expect(JSON.stringify(m)).not.toMatch(/Erik|Zacharias|FREMDMARKE|€|Eigene Aufgabe/);
    // nächster Lauf: nichts doppelt
    await fuehreErinnerungslaufAus({ jetzt: new Date("2026-12-23T06:30:00Z"), nurNutzerId: n.admin.id });
    expect(anfragen).toHaveLength(1);
    // Probemitteilung; dann meldet der Dienst „abgelaufen“ → Gerät entfernt
    expect((await geraete.sendeProbemitteilung(n.admin.sitzung)).ok).toBe(1);
    nachgestellterDienst(410);
    expect((await geraete.sendeProbemitteilung(n.admin.sitzung)).entfernt).toBe(1);
    expect(await db.pushAbo.count()).toBe(0);
    // Schalter der Installation aus: kein Anmelden, kein Versand
    await geraete.setzeMitteilungenErlaubt(n.admin.sitzung, false);
    await expect(geraete.meldeGeraetAn(n.admin.sitzung, handy.eingabe)).rejects.toBeInstanceOf(RegelFehler);
    expect((await geraete.holeMitteilungsZustand(n.admin.sitzung)).schluessel).toBeNull();
  });

  it("Notfall eines Mieters durchbricht die Ruhezeit: sofort, einmal, neutral; anderes wartet; Anlass aus = nichts", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const anfragen = nachgestellterDienst();
    const [admin, editor] = [browserAbo("admin"), browserAbo("editor")];
    await geraete.meldeGeraetAn(n.admin.sitzung, admin.eingabe);
    await geraete.meldeGeraetAn(n.editor.sitzung, editor.eingabe);
    // Ruhezeit um die aktuelle Stunde herum, damit der Test zu jeder Uhrzeit in ihr läuft; Editor ohne den Anlass
    const stunde = berlinZeit(new Date()).stunde;
    const ruhe = { ...Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, "ja"])), vertragVorlaufTage: "30", ruheVon: String(stunde), ruheBis: String((stunde + 2) % 24), mitteilungen: "ja", einzelheiten: "nein" };
    await erinnerungen.speichereErinnerungsEinstellungen(n.admin.sitzung, ruhe);
    await erinnerungen.speichereErinnerungsEinstellungen(n.editor.sitzung, { ...ruhe, schadensmeldung: "nein" });
    const lauf = async () => {
      registriereJobArt(JOB_ERINNERUNGEN, erinnerungenJob);
      while ((await bearbeiteNaechstenJob()) !== "leer");
    };
    const melde = (dringlichkeit: string) => meldeSchaden(anna, b.mvA.id, { titel: "FREITEXT", beschreibung: "FREITEXT", raum: "FREITEXT", dringlichkeit });

    // normale Meldung: kein Sofortlauf, und der Takt sendet in der Ruhezeit nichts
    const { id: normal } = await melde("BALD");
    expect(await db.job.count()).toBe(0);
    await planeErinnerungen();
    await lauf();
    expect(anfragen).toHaveLength(0);
    // Setzt die Verwaltung sie auf Notfall, bleibt es bei der Ruhezeit
    const s = await db.schaden.findUniqueOrThrow({ where: { id: normal } });
    await aendereSchaden(n.admin.sitzung, normal, 1, { stammdaten: { titel: s.titel, beschreibung: s.beschreibung, raum: s.raum, gemeldetVon: s.gemeldetVon, mietverhaeltnisId: s.mietverhaeltnisId, kategorie: s.kategorie, dringlichkeit: "NOTFALL" } });
    await fuehreErinnerungslaufAus();
    expect(anfragen).toHaveLength(0);

    // Notfall: eingeplant vor allen wartenden Jobs, obwohl der Takt eben lief
    await db.job.create({ data: { typ: "anderer", nutzlast: { objekt: "x" } } });
    const { id } = await melde("NOTFALL");
    expect((await holeNaechstenJob(0))?.nutzlast).toEqual({ objekt: id });
    await db.job.deleteMany({ where: { typ: "anderer" } });
    await new Promise((r) => setTimeout(r, 20)); // Sperre (0 ms) ist abgelaufen
    await lauf();
    expect(anfragen.map((a) => a.pfad)).toEqual(["/fcm/send/admin"]);
    expect(anfragen[0].kopf.urgency).toBe("high");
    expect(admin.lies(anfragen[0].rumpf)).toEqual({ titel: "Immobilienverwaltung", text: "Im Mieterbereich wurde ein Notfall gemeldet", ziel: `/schaeden/${id}` });
    // spätere Läufe senden ihn nicht noch einmal, auch nicht, wenn die Verwaltung ihn anders einordnet
    await db.schaden.update({ where: { id }, data: { dringlichkeit: "NORMAL" } });
    await fuehreErinnerungslaufAus();
    expect(anfragen).toHaveLength(1);
    // nach der Ruhezeit kommt nur das Wartende
    await erinnerungen.speichereErinnerungsEinstellungen(n.admin.sitzung, { ...ruhe, ruheVon: "0", ruheBis: "0" });
    await fuehreErinnerungslaufAus({ nurNutzerId: n.admin.id });
    expect(anfragen).toHaveLength(2);
    const danach = admin.lies(anfragen[1].rumpf).text;
    expect(danach).toContain("Im Mieterbereich wurde ein Schaden gemeldet");
    expect(danach).not.toContain("ein Notfall gemeldet");
    expect(anfragen[1].kopf.urgency).toBe("normal");
  });

  it("offener Notfall: täglich erneut (ungelesen und Mitteilung), nie in der Ruhezeit, bis jemand reagiert; eine Ergänzung verdrängt ihn nicht", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const anfragen = nachgestellterDienst();
    const admin = browserAbo("admin");
    await geraete.meldeGeraetAn(n.admin.sitzung, admin.eingabe);
    // Feste Uhr: gemeldet am Dienstag, 22.12.2026 um 22:00 (Ruhezeit 21–7). Jeder Lauf stellt auch `Date`, damit Zeitstempel in der Datenbank
    // (erzeugtAm, Verlauf) wie im Betrieb zum Lauf passen und nicht vom Tag abhängen, an dem der Test läuft.
    const um = (tagUtc: string, zeitUtc: string) => new Date(`2026-12-${tagUtc}T${zeitUtc}:00Z`);
    vi.useFakeTimers({ toFake: ["Date"], now: um("22", "21:00") });
    // ohne Wochenübersicht: Sie käme am Montag, 28.12., zu Recht als eigene Mitteilung und hat mit dem Notfall nichts zu tun
    await erinnerungen.speichereErinnerungsEinstellungen(n.admin.sitzung, { ...Object.fromEntries(ANLASS_SCHALTER.map((x) => [x, "ja"])), woche: "nein", vertragVorlaufTage: "30", ruheVon: "21", ruheBis: "7", mitteilungen: "ja", einzelheiten: "nein" });
    const { id } = await meldeSchaden(anna, b.mvA.id, { titel: "FREITEXT", beschreibung: "FREITEXT", dringlichkeit: "NOTFALL" });
    const laufUm = (jetzt: Date, o: object = {}) => {
      vi.setSystemTime(jetzt);
      return fuehreErinnerungslaufAus({ jetzt, nurNutzerId: n.admin.id, ...o });
    };
    const lauf = async (jetzt: Date, o: object = {}) => {
      const vorher = anfragen.length;
      await laufUm(jetzt, o);
      return anfragen.slice(vorher).map((a) => admin.lies(a.rumpf).text);
    };
    const schaden = async () => (await erinnerungen.listeMeineErinnerungen(n.admin.sitzung)).filter((h) => h.anlass.startsWith("schaden")).map((h) => [h.anlass, h.gelesen]);
    expect(await lauf(um("22", "21:00"))).toEqual(["Im Mieterbereich wurde ein Notfall gemeldet"]);
    await erinnerungen.markiereAlleGelesen(n.admin.sitzung);
    // nachts und kurz vor 7 nichts, auch nicht über „Jetzt prüfen“; um 7:00 einmal, mit „ist offen“ und ohne „dringend“
    expect(await lauf(um("22", "23:30"))).toEqual([]);
    expect(await lauf(um("23", "05:45"))).toEqual([]);
    await laufUm(um("23", "06:05"), { ohneVersand: true });
    expect(await schaden()).toEqual([["schaden-notfallmeldung", true]]);
    expect(await lauf(um("23", "06:10"))).toEqual(["Ein Notfall ist offen"]);
    expect(anfragen.at(-1)!.kopf.urgency).toBe("normal");
    expect(await schaden()).toEqual([["schaden-notfallmeldung", false]]);
    expect(await lauf(um("23", "06:25"))).toEqual([]);
    expect(await lauf(um("23", "18:00"))).toEqual([]);

    // „In Prüfung“ und eine Ergänzung des Mieters: derselbe Hinweis bleibt, am selben Tag keine zweite Mitteilung zum Notfall
    await aendereSchaden(n.admin.sitzung, id, 1, { verlauf: { status: "IN_PRUEFUNG" } });
    expect(await lauf(um("23", "18:15"))).toEqual([]);
    await ergaenzeSchaden(anna, b.mvA.id, id, { text: "FREITEXT" });
    await lauf(um("23", "18:30"));
    expect((await schaden()).map(([a]) => a).sort()).toEqual(["schaden-ergaenzung", "schaden-notfall"]);
    expect(await db.erinnerung.count({ where: { nutzerId: n.admin.id, anlass: { startsWith: "schaden-notfall" } } })).toBe(1);
    expect((await lauf(um("24", "06:10"))).join()).toContain("Ein Notfall ist offen");
    // Scheitert der Versand vorübergehend, wird es nicht nachts nachgeholt
    nachgestellterDienst(503);
    await laufUm(um("25", "06:10"));
    const spaeter = nachgestellterDienst();
    await laufUm(um("25", "21:00"));
    expect(spaeter).toHaveLength(0);

    // Beauftragt: keine Erinnerung mehr, der offene Notfall steht weiter unter „Was steht an“
    await laufUm(um("26", "06:10"));
    expect(spaeter).toHaveLength(1);
    await aendereSchaden(n.admin.sitzung, id, 2, { verlauf: { status: "BEAUFTRAGT" } });
    for (const t of ["27", "28"]) await laufUm(um(t, "06:10"));
    expect(spaeter).toHaveLength(1);
    expect((await schaden()).map(([a]) => a)).toContain("schaden-notfall");
    // Erledigt: weg; wieder geöffnet: Der Hinweis kommt zurück und erinnert wieder; herabgesetzt: endgültig weg
    await aendereSchaden(n.admin.sitzung, id, 3, { verlauf: { status: "ERLEDIGT" } });
    await laufUm(um("29", "06:10"));
    expect((await schaden()).map(([a]) => a)).not.toContain("schaden-notfall");
    await aendereSchaden(n.admin.sitzung, id, 4, { verlauf: { status: "IN_PRUEFUNG" } });
    await laufUm(um("30", "06:10"));
    expect((await schaden()).map(([a]) => a)).toContain("schaden-notfall");
    expect(spaeter).toHaveLength(2);
    await db.schaden.update({ where: { id }, data: { dringlichkeit: "BALD" } });
    await laufUm(um("31", "06:10"));
    expect((await schaden()).map(([a]) => a)).not.toContain("schaden-notfall");
    expect(spaeter).toHaveLength(2);
  });

  it("Notfall: Scheitert das Einplanen, ist die Meldung trotzdem gespeichert", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const { akteur: anna } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const konsole = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.$executeRawUnsafe(`ALTER TABLE "Job" RENAME TO "JobWeg"`);
    try {
      const { id } = await meldeSchaden(anna, b.mvA.id, { titel: "X", beschreibung: "X", dringlichkeit: "NOTFALL" });
      expect(await db.schaden.count({ where: { id, notfallGemeldet: true } })).toBe(1);
      expect(konsole).toHaveBeenCalledWith(expect.stringContaining("nicht eingeplant"), expect.anything());
    } finally {
      await db.$executeRawUnsafe(`ALTER TABLE "JobWeg" RENAME TO "Job"`);
      konsole.mockRestore();
    }
  });

  it("mit Einzelheiten: Titel und Text im (verschlüsselten) Inhalt, nur für die eingeschaltete Person", async () => {
    await aufbau();
    await erinnerungen.speichereErinnerungsEinstellungen(n.admin.sitzung, {
      aufgaben: "ja",
      vertraege: "nein",
      rueckstaende: "nein",
      zinsbindung: "nein",
      energieausweis: "nein",
      befristung: "nein",
      nebenkosten: "nein",
      woche: "nein",
      vertragVorlaufTage: "30",
      ruheVon: "0",
      ruheBis: "0",
      mitteilungen: "ja",
      einzelheiten: "ja",
    });
    const anfragen = nachgestellterDienst();
    const handy = browserAbo("einzeln");
    await geraete.meldeGeraetAn(n.admin.sitzung, handy.eingabe);
    await fuehreErinnerungslaufAus({ jetzt: JETZT, nurNutzerId: n.admin.id });
    const m = handy.lies(anfragen[0].rumpf);
    expect(m.titel).toMatch(/Immobilienverwaltung: 2 neue Hinweise/);
    expect(m.text).toContain("Eigene Aufgabe");
  });

  it("Geräte: nur zugelassene Push-Dienste, nur eigene, nur Web-Sitzung; Einstellungen geprüft", async () => {
    nachgestellterDienst();
    const ich = n.editor.sitzung;
    const fremd = browserAbo("fremd");
    await expect(geraete.meldeGeraetAn(ich, { ...fremd.eingabe, endpoint: "https://example.org/push/1" })).rejects.toThrow(/Push-Dienst/);
    await expect(geraete.meldeGeraetAn(ich, { ...fremd.eingabe, keys: { p256dh: "AAAA", auth: "AAAA" } })).rejects.toThrow();
    const key: Akteur = { art: "key", nutzer: ich.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    await expect(geraete.meldeGeraetAn(key, fremd.eingabe)).rejects.toBeInstanceOf(VerbotenFehler);
    const { id } = await geraete.meldeGeraetAn(n.admin.sitzung, fremd.eingabe);
    await expect(geraete.entferneGeraet(ich, id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect((await geraete.holeMitteilungsZustand(ich)).geraete).toEqual([]);
    expect((await geraete.holeMitteilungsZustand(n.admin.sitzung)).geraete).toMatchObject([{ id, name: "fremd", dienst: "Google", kennung: expect.stringMatching(/^[0-9a-f]{16}$/) }]);
    // derselbe Browser meldet sich unter einer anderen Person an: der Eintrag wechselt, nicht doppelt
    await geraete.meldeGeraetAn(ich, fremd.eingabe);
    expect(await db.pushAbo.count()).toBe(1);
    expect((await geraete.holeMitteilungsZustand(ich)).geraete).toHaveLength(1);
    // Endpunkt und Schlüssel stehen nur verschlüsselt in der Datenbank und nie im AuditLog
    const zeile = await db.pushAbo.findFirstOrThrow();
    expect(zeile.abo).not.toContain("fcm.googleapis.com");
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain(fremd.eingabe.keys.p256dh);
    await expect(erinnerungen.speichereErinnerungsEinstellungen(ich, { vertragVorlaufTage: "200", ruheVon: "25", ruheBis: "7" })).rejects.toThrow();
    await expect(erinnerungen.speichereErinnerungsEinstellungen(key, {})).rejects.toBeInstanceOf(VerbotenFehler);
    // Probemitteilung begrenzt
    for (let i = 0; i < 5; i++) await geraete.sendeProbemitteilung(ich);
    await expect(geraete.sendeProbemitteilung(ich)).rejects.toThrow(/zehn Minuten/);
  });
});
