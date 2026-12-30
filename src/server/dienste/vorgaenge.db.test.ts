// Datenbank-Tests: Vorgang an E-Mails und Dokumenten (Paket „vorgang“) – passt zum Ort, höchstens einer, Rechte, Lösen beim Löschen, Vorschlag.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { Ort } from "@/lib/dokument-ort";
import { passtZumOrt, VORGANG_ARTEN, vorgangSchluessel, type Vorgang } from "@/lib/vorgang/vorgang";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { anPassendemOrt, ladeVorgaengeAmOrt, ladeVorgang, lageVonOrt } from "@/server/vorgang/laden";
import { legeAufgabeAn, loescheAufgabe } from "./aufgaben";
import { sucheAuswahlDokumente } from "./dokument-auswahl";
import { listeAlleDokumente } from "./dokument-uebersicht";
import { aendereDokument, holeDokument, legeDokumentAn } from "./dokumente";
import { legeRegelAn } from "./email-regeln";
import { holeEmail, listeEmails, ordneEmailZu } from "./emails";
import { interessentenBestand, neuerInteressent } from "./interessenten-test-hilfe";
import { loescheInteressent } from "./interessenten-loeschen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { legeKuendigungAn, loescheKuendigung } from "./kuendigungen";
import { legeSchadenAn, loescheSchaden } from "./schaeden";
import { legeSchadenAufgabeAn, legeSchadenDokumentAn, verknuepfeSchadenDokument } from "./schaeden-bezuege";
import { bauePruefbestand, ernaAkteur, MARKE } from "./sicht-test-hilfe";
import { suche } from "./suche";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { legeVorgangsDokumentAn, listeVorgangsPost, loeseVonVorgang, ordneVorgangZu, vorgangsAuswahl, waehlbareVorgangsMails, zaehleVorgangsPost } from "./vorgaenge";

// Angemeldete Nutzer aus der Datenbank: Der Verlauf eines Schadens verweist auf sie.
let admin: Akteur;
let editor: Akteur;
let viewer: Akteur;
let nr = 0;
const mail = (daten: Partial<Prisma.EmailUncheckedCreateInput> = {}) => {
  const n = ++nr;
  return db.email.create({ data: { gmailId: `vg-${n}`, threadId: `faden-${n}`, von: "Rita Rohr <rohr@example.org>", vonAdresse: "rohr@example.org", an: "ich@example.org", betreff: `Mail ${n}`, datum: new Date(Date.UTC(2026, 0, 1, 0, n)), text: "Text", ...daten } });
};
const dok = (daten: Partial<Prisma.DokumentUncheckedCreateInput>) => {
  const n = ++nr;
  return db.dokument.create({ data: { titel: `Dokument ${n}`, kategorie: "KORRESPONDENZ", dateiname: `d-${n}.pdf`, mimeTyp: "application/pdf", groesse: 1, sha256: String(n).padStart(64, "b"), ...daten } });
};
const datei = (name = "angebot.txt") => ({ name, inhalt: new TextEncoder().encode(`Inhalt ${++nr}`) });
const wert = (v: Vorgang) => vorgangSchluessel(v);
const schaden = (id: string): Vorgang => ({ art: "schaden", id });
const aufgabe = (id: string): Vorgang => ({ art: "aufgabe", id });

async function bestand() {
  const { objekt, w1, w2 } = await interessentenBestand(admin);
  const alt = await legeMietverhaeltnisAn(editor, w1.id, { beginn: "2018-01-01", ende: "2023-12-31", kaltmiete: "500", mieter: [{ name: "Alma Alt" }] });
  const mv = await legeMietverhaeltnisAn(editor, w1.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: mieterEingabe });
  const neuerSchaden = async (o: Record<string, unknown> = {}) => legeSchadenAn(editor, { wohnungId: w1.id, titel: "Heizung im Bad tropft", gemeldetAm: "2026-01-02", ...o });
  const s1 = await neuerSchaden();
  return { objekt, w1, w2, alt, mv, s1, neuerSchaden };
}

describe.skipIf(!hatTestDatenbank)("Vorgang an E-Mails und Dokumenten (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  beforeEach(() => {
    [admin, editor, viewer] = [n.admin.sitzung, n.editor.sitzung, n.viewer.sitzung];
  });
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vorgang-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("E-Mail: Ort und Vorgang zusammen, Anhänge gehen mit, Schaden gilt als bewegt, AuditLog ohne Titel", async () => {
    const b = await bestand();
    const e = await mail();
    const anhang = await dok({ emailId: e.id });
    await db.schaden.update({ where: { id: b.s1.id }, data: { bewegtAm: new Date("2020-01-01") } });
    await ordneEmailZu(editor, e.id, e.version, { ort: `mietverhaeltnis:${b.mv.id}`, vorgang: wert(schaden(b.s1.id)) });
    expect(await holeEmail(viewer, e.id)).toMatchObject({ zuVorgang: { art: "schaden", id: b.s1.id, titel: "Heizung im Bad tropft" }, zuordnungVonHand: true });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: anhang.id } })).toMatchObject({ mietverhaeltnisId: b.mv.id, schadenId: b.s1.id, schadenRolle: "SONSTIGES" });
    expect((await db.schaden.findUniqueOrThrow({ where: { id: b.s1.id } })).bewegtAm.getFullYear()).toBeGreaterThan(2020);
    const audit = await db.auditLog.findFirstOrThrow({ where: { objektArt: "Email", objektId: e.id } });
    expect(audit.details).toMatchObject({ vorgangVon: null, vorgangNach: wert(schaden(b.s1.id)) });
    expect(JSON.stringify(audit.details)).not.toContain("Heizung");
    // Lösen nimmt den Vorgang auch vom Anhang; der Ort bleibt.
    const stand = await db.email.findUniqueOrThrow({ where: { id: e.id } });
    await ordneEmailZu(editor, e.id, stand.version, { ort: `mietverhaeltnis:${b.mv.id}`, vorgang: "" });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: anhang.id } })).toMatchObject({ mietverhaeltnisId: b.mv.id, schadenId: null, schadenRolle: null });
  });

  it("der Vorgang muss zum Ort passen und den gibt es nur mit Ort; ohne Angabe bleibt er", async () => {
    const b = await bestand();
    const fremd = await legeAufgabeAn(editor, { wohnungId: b.w2.id, titel: "Andere Einheit" });
    const amObjekt = await legeAufgabeAn(editor, { wohnobjektId: b.objekt.id, titel: "Am Objekt" });
    const e = await mail({ wohnungId: b.w1.id });
    const ort = `wohnung:${b.w1.id}`;
    const feld = async (p: Promise<unknown>) => (await p.then(() => ({ feldFehler: {} }), (f: EingabeFehler) => f)).feldFehler;
    expect(await feld(ordneEmailZu(editor, e.id, 1, { ort, vorgang: wert(aufgabe(fremd.id)) }))).toHaveProperty("vorgang");
    expect(await feld(ordneEmailZu(editor, e.id, 1, { ort, vorgang: "aufgabe:gibtsnicht" }))).toHaveProperty("vorgang");
    expect(await feld(ordneEmailZu(editor, e.id, 1, { ort, vorgang: "mieter:x" }))).toHaveProperty("vorgang");
    expect(await feld(ordneEmailZu(editor, e.id, 1, { ort: "", vorgang: wert(aufgabe(amObjekt.id)) }))).toHaveProperty("vorgang");
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).version).toBe(1);
    // darüber passt
    await ordneEmailZu(editor, e.id, 1, { ort, vorgang: wert(aufgabe(amObjekt.id)) });
    // Umhängen ohne Angabe: am Mietverhältnis und in der anderen Einheit desselben Objekts passt er weiter …
    await ordneEmailZu(editor, e.id, 2, { ort: `wohnung:${b.w2.id}` });
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).aufgabeId).toBe(amObjekt.id);
    // … ohne Ort fällt er weg.
    await ordneEmailZu(editor, e.id, 3, { ort: "" });
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).aufgabeId).toBeNull();
  });

  it("Ort ändern löst einen unpassenden Vorgang, auch am Anhang; eine ausdrückliche unpassende Angabe ist ein Fehler", async () => {
    const b = await bestand();
    const e = await mail({ wohnungId: b.w1.id, schadenId: b.s1.id });
    const anhang = await dok({ emailId: e.id, wohnungId: b.w1.id, schadenId: b.s1.id, schadenRolle: "ANGEBOT" });
    await expect(ordneEmailZu(editor, e.id, 1, { ort: `wohnung:${b.w2.id}`, vorgang: wert(schaden(b.s1.id)) })).rejects.toBeInstanceOf(EingabeFehler);
    await ordneEmailZu(editor, e.id, 1, { ort: `wohnung:${b.w2.id}` });
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ wohnungId: b.w2.id, schadenId: null });
    expect(await db.dokument.findUniqueOrThrow({ where: { id: anhang.id } })).toMatchObject({ wohnungId: b.w2.id, schadenId: null, schadenRolle: null });
    // Dokument: dasselbe über „Bearbeiten“; am selben Haus behält es Vorgang und Rolle.
    const d = await dok({ wohnungId: b.w1.id, schadenId: b.s1.id, schadenRolle: "ANGEBOT" });
    const angaben = { titel: d.titel, kategorie: d.kategorie };
    expect(await aendereDokument(editor, d.id, 1, { ...angaben, ort: `mietverhaeltnis:${b.mv.id}` })).toMatchObject({ schadenId: b.s1.id, schadenRolle: "ANGEBOT" });
    expect(await aendereDokument(editor, d.id, 2, { ...angaben, ort: `wohnung:${b.w2.id}` })).toMatchObject({ schadenId: null, schadenRolle: null });
  });

  it("höchstens einer: im Dienst, am Vorgang und in der Datenbank", async () => {
    const b = await bestand();
    const a = await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Angebot prüfen" });
    const d = await dok({ wohnungId: b.w1.id });
    await ordneVorgangZu(editor, wert(aufgabe(a.id)), "dokument", d.id);
    await expect(ordneVorgangZu(editor, wert(schaden(b.s1.id)), "dokument", d.id)).rejects.toBeInstanceOf(RegelFehler);
    await expect(verknuepfeSchadenDokument(editor, b.s1.id, d.id, {})).rejects.toThrow(/anderen Vorgang/);
    expect((await sucheAuswahlDokumente(editor, `schaden:${b.s1.id}`)).eintraege.map((x) => x.id)).not.toContain(d.id);
    // Wechsel über „Bearbeiten“ ersetzt, statt zu ergänzen.
    expect(await aendereDokument(editor, d.id, 2, { titel: d.titel, kategorie: d.kategorie, vorgang: wert(schaden(b.s1.id)) })).toMatchObject({ schadenId: b.s1.id, aufgabeId: null });
    await expect(db.dokument.update({ where: { id: d.id }, data: { aufgabeId: a.id } })).rejects.toThrow();
    const e = await mail({ schadenId: b.s1.id });
    await expect(db.email.update({ where: { id: e.id }, data: { aufgabeId: a.id } })).rejects.toThrow();
  });

  it("geschützte Dokumente bekommen keinen Vorgang", async () => {
    const b = await bestand();
    const d = await dok({ mietverhaeltnisId: b.mv.id, geschuetzt: true });
    await expect(ordneVorgangZu(editor, wert(schaden(b.s1.id)), "dokument", d.id)).rejects.toThrow(/geschützt/);
    await expect(aendereDokument(editor, d.id, 1, { titel: "x", kategorie: "SONSTIGES", vorgang: wert(schaden(b.s1.id)) })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(db.dokument.update({ where: { id: d.id }, data: { aufgabeId: (await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "A" })).id } })).rejects.toThrow();
    // Ohne Angabe lässt es sich weiter bearbeiten.
    await aendereDokument(editor, d.id, 1, { titel: "Neu", kategorie: "SONSTIGES", vorgang: "" });
  });

  it("„Aufgabe aus dieser E-Mail“ verknüpft von selbst – nur mit passendem Ort und ohne anderen Vorgang", async () => {
    const b = await bestand();
    const e = await mail({ wohnungId: b.w1.id });
    const anhang = await dok({ emailId: e.id, wohnungId: b.w1.id });
    const a = await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Rückruf", emailId: e.id });
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ aufgabeId: a.id, zuordnungVonHand: true });
    expect((await listeVorgangsPost(viewer, aufgabe(a.id))).map((x) => [x.art, x.id, x.vermerk])).toEqual(expect.arrayContaining([["email", e.id, "Anlass"], ["dokument", anhang.id, null]]));
    // Eine zweite Aufgabe nimmt die E-Mail nicht weg; an ihr steht sie als Anlass.
    const zweite = await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Noch eine", emailId: e.id });
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).aufgabeId).toBe(a.id);
    expect((await listeVorgangsPost(viewer, aufgabe(zweite.id))).map((x) => x.id)).toEqual([e.id]);
    // Ohne Ort: nur Anlass
    const ohne = await mail();
    const c = await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Ohne Ort", emailId: ohne.id });
    expect((await db.email.findUniqueOrThrow({ where: { id: ohne.id } })).aufgabeId).toBeNull();
    expect(await zaehleVorgangsPost(viewer, aufgabe(c.id))).toEqual({ emails: 1, dokumente: 0 });
    // Lösen nimmt beides: Vorgang und Anlass
    await loeseVonVorgang(editor, wert(aufgabe(a.id)), "email", e.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ aufgabeId: null, wohnungId: b.w1.id });
    expect(await listeVorgangsPost(viewer, aufgabe(a.id))).toEqual([]);
    // Eine Regel für den Absender ändert eine so verknüpfte E-Mail nicht mehr.
    const d = await mail({ wohnungId: b.w1.id });
    await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Dritte", emailId: d.id });
    await legeRegelAn(editor, { muster: "rohr@example.org", ziel: `wohnung:${b.w2.id}`, mitZuordnen: "ja" });
    expect((await db.email.findUniqueOrThrow({ where: { id: d.id } })).wohnungId).toBe(b.w1.id);
  });

  it("Dokument am Vorgang hochladen: Ort und Vorgang, nie für Mieter; auch gleich beim Anlegen am Ort", async () => {
    const b = await bestand();
    const k = await legeKuendigungAn(editor, b.mv.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-01-05" });
    const { id } = await legeVorgangsDokumentAn(editor, `kuendigung:${k.id}`, { kategorie: "KORRESPONDENZ", fuerMieter: "ja" }, datei());
    expect(await db.dokument.findUniqueOrThrow({ where: { id } })).toMatchObject({ mietverhaeltnisId: b.mv.id, kuendigungId: k.id, fuerMieter: false });
    const i = await neuerInteressent(editor, b.w2.id);
    const { id: beiI } = await legeVorgangsDokumentAn(editor, `interessent:${i}`, { kategorie: "KORRESPONDENZ" }, datei());
    expect(await db.dokument.findUniqueOrThrow({ where: { id: beiI } })).toMatchObject({ wohnungId: b.w2.id, interessentId: i });
    const direkt = await legeDokumentAn(editor, { kategorie: "RECHNUNG", wohnungId: b.w1.id, vorgang: wert(schaden(b.s1.id)) }, datei());
    expect(direkt).toMatchObject({ schadenId: b.s1.id, schadenRolle: "SONSTIGES" });
    await expect(legeDokumentAn(editor, { kategorie: "RECHNUNG", wohnungId: b.w2.id, vorgang: wert(schaden(b.s1.id)) }, datei())).rejects.toBeInstanceOf(EingabeFehler);
    // „Hochladen“ am Schaden behält seine Rolle.
    const { id: amSchaden } = await legeSchadenDokumentAn(editor, b.s1.id, { rolle: "ANGEBOT" }, datei());
    expect((await listeVorgangsPost(viewer, schaden(b.s1.id))).find((x) => x.id === amSchaden)?.schadenRolle).toBe("ANGEBOT");
  });

  it("Löschen eines Vorgangs nimmt nur die Zuordnung", async () => {
    const b = await bestand();
    const a = await legeAufgabeAn(editor, { wohnungId: b.w1.id, titel: "Weg damit" });
    const i = await neuerInteressent(editor, b.w1.id);
    const k = await legeKuendigungAn(editor, b.mv.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-01-05" });
    const vorgaenge: [Vorgang, () => Promise<unknown>][] = [
      [schaden(b.s1.id), () => loescheSchaden(editor, b.s1.id)],
      [aufgabe(a.id), () => loescheAufgabe(editor, a.id)],
      [{ art: "interessent", id: i }, () => loescheInteressent(editor, i)],
      [{ art: "kuendigung", id: k.id }, () => loescheKuendigung(editor, k.id)],
    ];
    for (const [v, loesche] of vorgaenge) {
      const e = await mail({ wohnungId: b.w1.id });
      const d = await dok({ wohnungId: b.w1.id });
      await ordneVorgangZu(editor, wert(v), "email", e.id);
      await ordneVorgangZu(editor, wert(v), "dokument", d.id);
      expect(await zaehleVorgangsPost(viewer, v)).toEqual({ emails: 1, dokumente: 1 });
      await loesche();
      const leer = { wohnungId: b.w1.id, schadenId: null, aufgabeId: null, interessentId: null, kuendigungId: null };
      expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject(leer);
      expect(await db.dokument.findUniqueOrThrow({ where: { id: d.id } })).toMatchObject(leer);
    }
  });

  it("Kündigung: Schreiben stehen dabei, lassen sich aber hier nicht lösen; nur Vorgänge des passenden Mietverhältnisses", async () => {
    const b = await bestand();
    const brief = await dok({ mietverhaeltnisId: b.mv.id });
    const k = await legeKuendigungAn(editor, b.mv.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-01-05", dokumentId: brief.id });
    const v: Vorgang = { art: "kuendigung", id: k.id };
    expect(await listeVorgangsPost(editor, v)).toMatchObject([{ id: brief.id, vermerk: "Kündigungsschreiben", loesbar: false }]);
    await expect(loeseVonVorgang(editor, wert(v), "dokument", brief.id)).rejects.toBeInstanceOf(RegelFehler);
    const alteMail = await mail({ mietverhaeltnisId: b.alt.id });
    await expect(ordneVorgangZu(editor, wert(v), "email", alteMail.id)).rejects.toBeInstanceOf(EingabeFehler);
    expect((await vorgangsAuswahl(editor, { ort: `mietverhaeltnis:${b.alt.id}` })).optionen.map((o) => o.art)).not.toContain("kuendigung");
    expect((await vorgangsAuswahl(editor, { ort: `wohnung:${b.w1.id}` })).optionen.map((o) => o.wert)).toContain(wert(v));
  });

  it("Abrechnung ist der Ort: E-Mail kommt dorthin und zurück ans Mietverhältnis", async () => {
    const b = await bestand();
    const ab = await db.abrechnung.create({ data: { art: "NEBENKOSTEN", jahr: 2025, zeitraumVon: new Date("2025-01-01"), zeitraumBis: new Date("2025-12-31"), wohnungId: b.w1.id, mietverhaeltnisId: b.mv.id } });
    const bezug = { art: "abrechnung", id: ab.id } as const;
    const e = await mail({ mietverhaeltnisId: b.mv.id, schadenId: b.s1.id });
    const fremde = await mail({ wohnungId: b.w2.id });
    expect((await waehlbareVorgangsMails(editor, bezug)).mails.map((m) => m.id)).toEqual([e.id]);
    await ordneVorgangZu(editor, wert(bezug as never), "email", e.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ abrechnungId: ab.id, mietverhaeltnisId: null, schadenId: b.s1.id });
    await expect(ordneVorgangZu(editor, `abrechnung:${ab.id}`, "email", fremde.id)).rejects.toBeInstanceOf(RegelFehler);
    await loeseVonVorgang(editor, `abrechnung:${ab.id}`, "email", e.id);
    expect(await db.email.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({ abrechnungId: null, mietverhaeltnisId: b.mv.id });
    await expect(ordneEmailZu(editor, e.id, 3, { ort: `wohnung:${b.w1.id}`, vorgang: `abrechnung:${ab.id}` })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Auswahl: offene zuerst nach Änderung, erledigte auf Wunsch, Kündigung vor dem Mietende; der bisherige bleibt", async () => {
    const b = await bestand();
    const erledigt = await b.neuerSchaden({ titel: "Längst erledigt" });
    await db.schaden.update({ where: { id: erledigt.id }, data: { status: "ERLEDIGT", abgeschlossenAm: new Date("2026-01-03") } });
    const amObjekt = await b.neuerSchaden({ titel: "Dach undicht", wohnungId: undefined, wohnobjektId: b.objekt.id });
    await b.neuerSchaden({ titel: "Andere Einheit", wohnungId: b.w2.id });
    const ort = `mietverhaeltnis:${b.mv.id}`;
    const werte = async (o: object) => (await vorgangsAuswahl(editor, { ort, ...o })).optionen.filter((x) => x.art === "schaden").map((x) => x.wert);
    expect(await werte({})).toEqual([wert(schaden(amObjekt.id)), wert(schaden(b.s1.id))]);
    expect(await werte({ auchErledigte: true })).toContain(wert(schaden(erledigt.id)));
    const e = await mail({ mietverhaeltnisId: b.mv.id, schadenId: erledigt.id });
    const a = await vorgangsAuswahl(editor, { ort, eintrag: { art: "email", id: e.id } });
    expect(a.bisher).toMatchObject({ wert: wert(schaden(erledigt.id)), passt: true });
    expect(a.optionen.map((x) => x.wert)).toContain(wert(schaden(erledigt.id)));
    expect((await vorgangsAuswahl(editor, { ort: `wohnung:${b.w2.id}`, eintrag: { art: "email", id: e.id } })).bisher).toMatchObject({ passt: false });
    expect((await vorgangsAuswahl(editor, { ort: "", eintrag: { art: "email", id: e.id } })).bisher).toMatchObject({ passt: false });
    await expect(vorgangsAuswahl(viewer, { ort })).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Vorschlag: einziger offener Schaden, Gespräch, Antwort auf eine Mail der App, Schadennummer; zugeordnet wird dabei nichts", async () => {
    const b = await bestand();
    const vorschlaege = async (id: string, ort = `wohnung:${b.w1.id}`) => (await vorgangsAuswahl(editor, { ort, eintrag: { art: "email", id } })).vorschlaege;
    const e = await mail({ wohnungId: b.w1.id });
    expect(await vorschlaege(e.id)).toEqual([{ wert: wert(schaden(b.s1.id)), grund: "Einziger offener Schaden an diesem Ort" }]);
    const zwei = await b.neuerSchaden({ titel: "Fenster klemmt" });
    expect(await vorschlaege(e.id)).toEqual([]);
    await db.schaden.update({ where: { id: zwei.id }, data: { schadennummer: "RS-2026-77" } });
    const mitNummer = await mail({ betreff: "AW: Schaden RS-2026-77" });
    expect(await vorschlaege(mitNummer.id)).toMatchObject([{ wert: wert(schaden(zwei.id)) }]);
    const erste = await mail({ threadId: "gespraech", wohnungId: b.w1.id, schadenId: b.s1.id });
    const antwort = await mail({ threadId: "gespraech" });
    expect((await vorschlaege(antwort.id))[0]).toMatchObject({ wert: wert(schaden(b.s1.id)), grund: expect.stringContaining("Gespräch") });
    // An einem anderen Ort gibt es ihn nicht.
    expect((await vorschlaege(antwort.id, `wohnung:${b.w2.id}`)).map((v) => v.wert)).not.toContain(wert(schaden(b.s1.id)));
    await db.ausgehendeMail.create({ data: { art: "AUFTRAG", an: ["rohr@example.org"], betreff: "Auftrag", text: "", schadenId: zwei.id, messageId: "<auftrag@example.org>", status: "GESENDET", versuchAm: new Date(), gesendetAm: new Date(), weg: "SMTP" } });
    const aufAuftrag = await mail({ referenzen: "<anderes@example.org> <auftrag@example.org>" });
    expect((await vorschlaege(aufAuftrag.id))[0]).toMatchObject({ wert: wert(schaden(zwei.id)), grund: expect.stringContaining("Antwort") });
    const anhang = await dok({ emailId: erste.id, wohnungId: b.w1.id });
    expect((await vorgangsAuswahl(editor, { ort: `wohnung:${b.w1.id}`, eintrag: { art: "dokument", id: anhang.id } })).vorschlaege[0]).toMatchObject({ wert: wert(schaden(b.s1.id)) });
    for (const id of [e.id, antwort.id, mitNummer.id]) expect((await db.email.findUniqueOrThrow({ where: { id } })).schadenId).toBeNull();
  });

  it("die Bedingungen der Datenbank und `passtZumOrt` sagen für jeden Ort und Vorgang dasselbe", async () => {
    const b = await bestand();
    const anderes = await interessentenBestand2();
    await legeAufgabeAn(editor, { wohnobjektId: b.objekt.id, titel: "Objekt" });
    await legeAufgabeAn(editor, { wohnungId: b.w2.id, titel: "WE 2" });
    await legeKuendigungAn(editor, b.mv.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2026-01-05" });
    await neuerInteressent(editor, b.w1.id);
    const orte: Ort[] = [
      { art: "wohnobjekt", id: b.objekt.id },
      { art: "wohnung", id: b.w1.id },
      { art: "wohnung", id: b.w2.id },
      { art: "mietverhaeltnis", id: b.mv.id },
      { art: "mietverhaeltnis", id: b.alt.id },
      { art: "wohnobjekt", id: anderes },
    ];
    const s = await ladeSicht(admin);
    const lagen = await Promise.all(orte.map(async (o) => ({ o, lage: (await lageVonOrt(db, o))! })));
    const eintraege = await Promise.all(lagen.map(async (x) => ({ ...x, id: (await dok({ [`${x.o.art}Id`]: x.o.id })).id })));
    const alle = (await Promise.all(lagen.map((l) => ladeVorgaengeAmOrt(db, s, l.lage, "lesen", { auchErledigte: true, anzahl: 100 })))).flatMap((x) => x.liste);
    expect(new Set(alle.map((v) => v.art))).toEqual(new Set(VORGANG_ARTEN));
    for (const l of lagen) {
      const angeboten = new Set((await ladeVorgaengeAmOrt(db, s, l.lage, "lesen", { auchErledigte: true, anzahl: 100 })).liste.map(vorgangSchluessel));
      for (const v of alle) expect([l.o, vorgangSchluessel(v), angeboten.has(vorgangSchluessel(v))]).toEqual([l.o, vorgangSchluessel(v), passtZumOrt(l.lage, v.lage)]);
    }
    for (const v of alle) {
      const passende = new Set((await db.dokument.findMany({ where: anPassendemOrt(v.lage), select: { id: true } })).map((d) => d.id));
      for (const e of eintraege) expect([e.o, v.art, passende.has(e.id)]).toEqual([e.o, v.art, passtZumOrt(e.lage, v.lage)]);
    }
  });

  it("Listen filtern nach Vorgang und nennen ihn; die Suche auch", async () => {
    const b = await bestand();
    const e = await mail({ wohnungId: b.w1.id, schadenId: b.s1.id, betreff: "Kesselflicker kommt", text: "Kesselflicker" });
    await mail({ wohnungId: b.w1.id });
    const d = await dok({ wohnungId: b.w1.id, schadenId: b.s1.id });
    await dok({ wohnungId: b.w1.id });
    expect((await listeEmails(viewer, { mitVorgang: true })).eintraege).toMatchObject([{ id: e.id, zuVorgang: { id: b.s1.id } }]);
    expect((await listeEmails(viewer, { mitVorgang: false })).gesamt).toBe(1);
    expect((await listeEmails(viewer, { bezug: schaden(b.s1.id) })).gesamt).toBe(1);
    expect((await listeAlleDokumente(viewer, { mitVorgang: true })).eintraege).toMatchObject([{ id: d.id, zuVorgang: { titel: "Heizung im Bad tropft" } }]);
    expect((await listeAlleDokumente(viewer, { mitVorgang: false })).gesamt).toBe(1);
    const treffer = (await suche(viewer, { q: "Kesselflicker", quelle: "emails" })).gruppen[0].treffer[0];
    expect(treffer.untertitel).toContain("Schaden: Heizung im Bad tropft");
  });

  it("Rechte: Der Vorgang zeigt einer eingeschränkten Person nichts zusätzlich und nennt Verborgenes nicht", async () => {
    const f = await bauePruefbestand(admin);
    const erna = () => ernaAkteur(f.ernaId);
    // Eigener Schaden in der eigenen Einheit des fremden Objekts; Einträge am fremden Objekt sieht Erna nicht – auch nicht über den Vorgang.
    const w3a = await db.wohnung.findFirstOrThrow({ where: { bezeichnung: "Eigene Einheit" } });
    const eigener = await legeSchadenAn(admin, { wohnungId: w3a.id, titel: "Eigener Schaden", gemeldetAm: "2026-01-02" });
    const fremdesDok = await dok({ wohnobjektId: w3a.wohnobjektId, titel: `Dach ${MARKE}`, schadenId: eigener.id });
    const fremdeMail = await mail({ wohnobjektId: w3a.wohnobjektId, betreff: `Dach ${MARKE}`, schadenId: eigener.id });
    const eigenes = await dok({ wohnungId: w3a.id, titel: "Eigenes", schadenId: eigener.id });
    expect((await listeVorgangsPost(admin, schaden(eigener.id))).length).toBe(3);
    expect((await listeVorgangsPost(erna(), schaden(eigener.id))).map((x) => x.id)).toEqual([eigenes.id]);
    expect(await zaehleVorgangsPost(erna(), schaden(eigener.id))).toEqual({ emails: 0, dokumente: 1 });
    await expect(loeseVonVorgang(erna(), wert(schaden(eigener.id)), "dokument", fremdesDok.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(loeseVonVorgang(erna(), wert(schaden(eigener.id)), "email", fremdeMail.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    // Aufgabe am fremden Objekt, Dokument in der eigenen Einheit: Der Vorgang bleibt ungenannt und lässt sich nicht verdrängen.
    const a = await legeAufgabeAn(admin, { wohnobjektId: w3a.wohnobjektId, titel: `Aufgabe ${MARKE}` });
    const meins = await dok({ wohnungId: w3a.id, titel: "Meins", aufgabeId: a.id });
    expect((await holeDokument(erna(), meins.id)).zuVorgang).toBeNull();
    expect((await holeDokument(admin, meins.id)).zuVorgang).toMatchObject({ id: a.id });
    const wahl = await vorgangsAuswahl(erna(), { ort: `wohnung:${w3a.id}`, eintrag: { art: "dokument", id: meins.id } });
    expect(wahl).toMatchObject({ bisher: null, verborgen: { passt: true } });
    expect(JSON.stringify(wahl)).not.toContain(MARKE);
    const angaben = { titel: "Meins", kategorie: "SONSTIGES" };
    await expect(aendereDokument(erna(), meins.id, 1, { ...angaben, vorgang: "" })).rejects.toBeInstanceOf(RegelFehler);
    expect((await aendereDokument(erna(), meins.id, 1, angaben)).aufgabeId).toBe(a.id);
    // Fremde Vorgänge gibt es für sie nicht.
    await expect(aendereDokument(erna(), eigenes.id, 1, { ...angaben, vorgang: wert(aufgabe(a.id)) })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(listeVorgangsPost(erna(), aufgabe(a.id))).rejects.toBeInstanceOf(NichtGefundenFehler);
    expect(await ladeVorgang(db, await ladeSicht(erna()), aufgabe(a.id))).toBeNull();
  });

  it("Schaden-Aufgabe: Die Post des Schadens bleibt am Schaden", async () => {
    const b = await bestand();
    const e = await mail({ wohnungId: b.w1.id, schadenId: b.s1.id });
    const a = await legeSchadenAufgabeAn(editor, b.s1.id, { titel: "Nachfassen", emailId: e.id });
    expect((await db.email.findUniqueOrThrow({ where: { id: e.id } })).schadenId).toBe(b.s1.id);
    expect((await listeVorgangsPost(viewer, aufgabe(a.id))).map((x) => x.vermerk)).toEqual(["Anlass"]);
  });
});

async function interessentenBestand2(): Promise<string> {
  return (await db.wohnobjekt.create({ data: { name: "Anderes Haus", strasse: "Weg 9", plz: "12345", ort: "Berlin" } })).id;
}
