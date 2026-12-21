// Datenbank-Test (Paket „sicher“, Befund 1): Adressen, die eine Person mit eingeschränkter Sicht an Mieter, Kontakt
// oder Hausverwaltung setzt, ziehen keine Post aus fremden Postfächern in ihren Bereich, bis ein Administrator sie
// bestätigt. Ihre eigene Verbindung nutzt sie sofort. Ohne eingeschränkte Personen bleibt alles wie bisher.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import { sichtFuerNutzer } from "@/server/access/sicht";
import { db } from "@/server/db";
import { bestaetigeEmailAdresse, listeUnbestaetigteEmails } from "@/server/dienste/email-bestaetigung";
import { listeEmails } from "@/server/dienste/emails";
import * as hausverwaltungen from "@/server/dienste/hausverwaltungen";
import * as kontakte from "@/server/dienste/kontakte";
import * as mietverhaeltnisse from "@/server/dienste/mietverhaeltnisse";
import { bauePruefbestand, ernaAkteur } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import * as wohnobjekte from "@/server/dienste/wohnobjekte";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { fuehreAbrufAus } from "./abruf";
import { suchAdressen } from "./adressen";
import type { ScheinNachricht } from "./test-google";
import { mitScheinGoogle, verbinde } from "./test-verbinden";

const nachricht = (id: string, von: string): ScheinNachricht => ({
  id,
  von,
  an: "Ich <ich@gmail.test>",
  betreff: `Betreff ${id}`,
  datum: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
  text: `Text ${id}`,
});

describe.skipIf(!hatTestDatenbank)("Bestätigung von E-Mail-Adressen (Datenbank, Schein-Server)", () => {
  const n = mitNutzern();
  const g = mitScheinGoogle();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-adressen-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  /** Erna setzt fremde Adressen an Mieter, Kontakt und eigene Hausverwaltung ihres Bereichs. */
  async function ernaSetztAdressen() {
    const b = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(b.ernaId);
    const mieter = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: b.eigen.mv1.id } });
    await mietverhaeltnisse.aendereMietverhaeltnis(erna(), b.eigen.mv1.id, 1, {
      beginn: "2024-01-01",
      kaltmiete: "700",
      mieter: [{ id: mieter.id, name: "Erik Eigenmieter", email: "chef@bank.test" }],
    });
    const kontakt = await kontakte.legeKontaktAn(erna(), { rolle: "BUERGE", name: "Bürge", email: "steuer@kanzlei.test", mietverhaeltnisId: b.eigen.mv1.id });
    const hv = await hausverwaltungen.legeHausverwaltungAn(erna(), { name: "Meine HV", email: "notar@amt.test" });
    const o1 = await db.wohnobjekt.findUniqueOrThrow({ where: { id: b.eigen.o1.id } });
    await wohnobjekte.aendereWohnobjekt(erna(), o1.id, o1.version, { name: o1.name, strasse: o1.strasse, plz: o1.plz, ort: o1.ort, hausverwaltungId: hv.id });
    g.s.zustand.nachrichten.push(
      nachricht("bank", "Bank <chef@bank.test>"),
      nachricht("kanzlei", "steuer@kanzlei.test"),
      nachricht("amt", "notar@amt.test"),
      nachricht("zach", "zacharias@fremd.test"),
    );
    return { b, erna, mieter, kontakt, hv };
  }

  it("Admin-Postfach sucht und ordnet nicht nach unbestätigten Adressen; nach Bestätigung wirken sie", async () => {
    const { b, erna, mieter, kontakt, hv } = await ernaSetztAdressen();
    expect(await db.mieter.findUniqueOrThrow({ where: { id: mieter.id } })).toMatchObject({ emailUnbestaetigtVon: b.ernaId });
    expect(kontakt.emailUnbestaetigtVon).toBe(b.ernaId);
    expect(hv.emailUnbestaetigtVon).toBe(b.ernaId);

    const { verbindung } = await verbinde(g.s, n.admin.sitzung);
    const r = await fuehreAbrufAus(verbindung.id);
    expect(r.art).toBe("fertig");
    const gesucht = g.s.zustand.suchen.join(" ");
    for (const a of ["chef@bank.test", "steuer@kanzlei.test", "notar@amt.test"]) expect(gesucht).not.toContain(a);
    // Bestätigte Adresse (vom Administrator gesetzt) wie bisher
    expect(gesucht).toContain("zacharias@fremd.test");
    expect(g.s.zustand.abgerufen).toEqual(["zach"]);
    expect((await listeEmails(erna(), {})).eintraege.map((e) => e.gmailId)).toEqual([]);
    // Die Liste „Gesucht wird nach …“ des Administrators nennt sie nicht
    expect((await suchAdressen([], null)).map((a) => a.adresse)).not.toContain("chef@bank.test");

    // Liste zum Bestätigen (nur ADMIN)
    const offen = await listeUnbestaetigteEmails(n.admin.sitzung);
    expect(offen.map((o) => [o.art, o.email]).sort()).toEqual([
      ["hausverwaltung", "notar@amt.test"],
      ["kontakt", "steuer@kanzlei.test"],
      ["mieter", "chef@bank.test"],
    ]);
    expect(offen.every((o) => o.gesetztVon === "Erna")).toBe(true);
    await expect(listeUnbestaetigteEmails(erna())).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(bestaetigeEmailAdresse(erna(), "mieter", mieter.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(bestaetigeEmailAdresse(n.editor.sitzung, "mieter", mieter.id)).rejects.toBeInstanceOf(VerbotenFehler);

    // Nach Bestätigung des Mieters holt das Admin-Postfach dessen Post und legt sie an sein Mietverhältnis.
    await bestaetigeEmailAdresse(n.admin.sitzung, "mieter", mieter.id);
    expect(await db.auditLog.count({ where: { aktion: "email-bestaetigen", objektId: mieter.id } })).toBe(1);
    await fuehreAbrufAus(verbindung.id);
    expect((await db.email.findUniqueOrThrow({ where: { gmailId: "bank" } })).mietverhaeltnisId).toBe(b.eigen.mv1.id);
    expect(await db.email.count({ where: { gmailId: { in: ["kanzlei", "amt"] } } })).toBe(0);
  });

  it("eigene Verbindung der Person nutzt ihre unbestätigten Adressen sofort; die anderer nicht", async () => {
    const { b, erna, kontakt } = await ernaSetztAdressen();
    // Adresse einer anderen eingeschränkten Person an einem Ort in Ernas Bereich: für Erna nicht wirksam
    await db.kontakt.create({ data: { rolle: "BETREUER", name: "Andere", email: "andere@x.test", mietverhaeltnisId: b.eigen.mv1.id, emailUnbestaetigtVon: "jemand-anders" } });
    const sicht = await sichtFuerNutzer(b.ernaId);
    const adressen = (await suchAdressen([], sicht)).map((a) => a.adresse);
    expect(adressen).toEqual(expect.arrayContaining(["chef@bank.test", "steuer@kanzlei.test", "notar@amt.test"]));
    expect(adressen).not.toContain("andere@x.test");

    g.s.zustand.adresse = "erna@gmail.test";
    const { verbindung } = await verbinde(g.s, erna());
    await fuehreAbrufAus(verbindung.id);
    const kanzlei = await db.email.findUniqueOrThrow({ where: { gmailId: "kanzlei" } });
    expect(kanzlei).toMatchObject({ mietverhaeltnisId: b.eigen.mv1.id, kontaktId: kontakt.id, abgerufenVonId: b.ernaId });
    expect((await db.email.findUniqueOrThrow({ where: { gmailId: "amt" } })).wohnobjektId).toBe(b.eigen.o1.id);
  });

  it("Ändern: neue Adresse durch die eingeschränkte Person wieder unbestätigt; anderes Feld lässt den Zustand; Admin bestätigt durch Setzen", async () => {
    const { b, erna, kontakt } = await ernaSetztAdressen();
    await bestaetigeEmailAdresse(n.admin.sitzung, "kontakt", kontakt.id);
    // Name ändern: bleibt bestätigt
    let k = await kontakte.aendereKontakt(erna(), kontakt.id, 1, { rolle: "BUERGE", name: "Bürge neu", email: "steuer@kanzlei.test" });
    expect(k.emailUnbestaetigtVon).toBeNull();
    // Adresse ändern: wieder unbestätigt
    k = await kontakte.aendereKontakt(erna(), kontakt.id, k.version, { rolle: "BUERGE", name: "Bürge neu", email: "anders@kanzlei.test" });
    expect(k.emailUnbestaetigtVon).toBe(b.ernaId);
    // Bestätigter Kontakt eines Administrators: von Erna umgeschrieben → unbestätigt
    const adminKontakt = await kontakte.legeKontaktAn(n.admin.sitzung, { rolle: "HAUSMEISTER", name: "HM", email: "hm@eigen.test", wohnobjektId: b.eigen.o1.id });
    expect(adminKontakt.emailUnbestaetigtVon).toBeNull();
    const umgeschrieben = await kontakte.aendereKontakt(erna(), adminKontakt.id, 1, { rolle: "HAUSMEISTER", name: "HM", email: "chef@bank.test" });
    expect(umgeschrieben.emailUnbestaetigtVon).toBe(b.ernaId);
    // Ein Administrator setzt die Adresse selbst: gilt als bestätigt
    const vomAdmin = await kontakte.aendereKontakt(n.admin.sitzung, adminKontakt.id, umgeschrieben.version, { rolle: "HAUSMEISTER", name: "HM", email: "hm2@eigen.test" });
    expect(vomAdmin.emailUnbestaetigtVon).toBeNull();
    // Hausverwaltung: Adresse geändert durch Erna → unbestätigt
    const hv = await db.hausverwaltung.findFirstOrThrow({ where: { name: "Meine HV" } });
    await bestaetigeEmailAdresse(n.admin.sitzung, "hausverwaltung", hv.id);
    const hv2 = await hausverwaltungen.aendereHausverwaltung(erna(), hv.id, hv.version, { name: "Meine HV", email: "neu@amt.test" });
    expect(hv2.emailUnbestaetigtVon).toBe(b.ernaId);
  });

  it("ohne eingeschränkte Personen: alle Adressen bestätigt, Abruf wie bisher", async () => {
    const hv = await hausverwaltungen.legeHausverwaltungAn(n.editor.sitzung, { name: "HV", email: "info@hv.test" });
    expect(hv.emailUnbestaetigtVon).toBeNull();
    expect(await listeUnbestaetigteEmails(n.admin.sitzung)).toEqual([]);
    expect((await suchAdressen([], null)).map((a) => a.adresse)).toEqual(["info@hv.test"]);
  });
});
