// Datenbank-Tests der Suche (gegen DATABASE_URL_TEST): Volltext in PDF-Text und E-Mails, Stammdaten,
// deutsche Wortformen, Filter, Rechte, Sonderzeichen, Index-Nutzung.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MARKE_ENDE, MARKE_START } from "@/lib/suche";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { DOKUMENT_VEKTOR, EMAIL_VEKTOR } from "@/server/suche/volltext";
import { legeAbrechnungAn } from "./abrechnungen";
import { legeApiKeyAn } from "./api-keys";
import { setzeAufgabenStatus, legeAufgabeAn } from "./aufgaben";
import { legeBuchungAn } from "./buchungen";
import { legeDokumentAn } from "./dokumente";
import { legeHausverwaltungAn } from "./hausverwaltungen";
import { legeInteressentAn, setzeInteressentStand } from "./interessenten";
import { legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { ladeEin } from "./nutzer";
import { legeVertragAn } from "./vertraege";
import { suche, type SuchErgebnis } from "./suche";
import { testPdf } from "./test-pdf";
import { admin, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { holeZugang, setzeZugang } from "./zugang";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { Prisma } from "@/generated/prisma/client";

async function alleJobs() {
  for (let i = 0; i < 30; i++) if ((await bearbeiteNaechstenJob()) === "leer") break;
}

const ids = (e: SuchErgebnis, quelle: string) => e.gruppen.find((g) => g.quelle === quelle)?.treffer.map((t) => t.id) ?? [];

async function bestand() {
  const hv = await legeHausverwaltungAn(editor, { name: "Hausverwaltung Sonnenschein" });
  const objekt = await legeWohnobjektAn(editor, { name: "Lindenhof", strasse: "Lindenstraße 5", plz: "10115", ort: "Berlin", hausverwaltungId: hv.id });
  const anderes = await legeWohnobjektAn(editor, { name: "Am Mühlbach", strasse: "Mühlweg 2", plz: "80331", ort: "München" });
  const we1 = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1", lage: "Erdgeschoss links" });
  const we2 = await legeWohnungAn(editor, anderes.id, { bezeichnung: "WE 7", lage: "Dachgeschoss" });
  const mv1 = await legeMietverhaeltnisAn(editor, we1.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: [{ name: "Jürgen Größmann", email: "juergen@example.com" }] });
  const kontakt = await legeKontaktAn(editor, { wohnobjektId: objekt.id, rolle: "HAUSMEISTER", name: "Klaus Schäfer", firma: "Schäfer Haustechnik" });
  const pdf = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: objekt.id, titel: "Wartungsvertrag" }, { name: "wartung.pdf", inhalt: testPdf("Wartung durch Zitronenfalter Liftservice") });
  const heiz = await legeDokumentAn(editor, { kategorie: "ABRECHNUNG", mietverhaeltnisId: mv1.id, titel: "Heizkosten" }, { name: "heiz.txt", inhalt: Buffer.from("Die Wärmezähler wurden im Januar abgelesen. Verbrauch der Häuser.") });
  const fremd = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: we2.id, titel: "Kaufvertrag" }, { name: "kauf.txt", inhalt: Buffer.from("Der Wärmezähler im Dachgeschoss ist neu.") });
  await alleJobs();
  const mail = (i: number, daten: Record<string, unknown>) =>
    db.email.create({ data: { gmailId: `g${i}`, threadId: "t", von: "HV <hv@x.de>", vonAdresse: "hv@x.de", an: "a@b.de", betreff: `Mail ${i}`, datum: new Date(Date.UTC(2026, 0, i)), text: "", ...daten } as never });
  const e1 = await mail(1, { betreff: "Ablesung", text: "Das Haus wird am Montag abgelesen.", wohnobjektId: objekt.id });
  const e2 = await mail(2, { betreff: "Böse", text: `Hallo <script>alert(1)</script> ${MARKE_START}gefälscht${MARKE_ENDE} Gartenpflege <b>fett</b>`, wohnungId: we2.id });
  const abr = await legeAbrechnungAn(editor, we1.id, { art: "HAUSGELD", jahr: "2025", posten: [{ bezeichnung: "Aufzugswartung", betrag: "320", umlagefaehig: "ja" }] });
  const bu = await legeBuchungAn(editor, { wohnungId: we1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "245", datum: "2025-06-12", beschreibung: "Reparatur Dachrinne" });
  return { hv, objekt, anderes, we1, we2, mv1, kontakt, pdf, heiz, fremd, e1, e2, abr, bu };
}

describe.skipIf(!hatTestDatenbank)("Suche (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-suche-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("findet ein Wort, das nur im ausgelesenen PDF-Text steht, mit hervorgehobenem Auszug", async () => {
    const b = await bestand();
    const e = await suche(viewer, { q: "Zitronenfalter" });
    expect(e.gruppen.map((g) => g.quelle)).toEqual(["dokumente"]);
    const t = e.gruppen[0].treffer[0];
    expect(t).toMatchObject({ id: b.pdf.id, titel: "Wartungsvertrag", link: `/dokumente/${b.pdf.id}`, ort: { art: "wohnobjekt", bezeichnung: "Lindenhof" } });
    expect(t.auszug).toContainEqual({ text: "Zitronenfalter", treffer: true });
  });

  it("deutsche Wortformen und Umlaute in Dokumenten und E-Mails", async () => {
    const b = await bestand();
    expect(ids(await suche(viewer, { q: "Wärmezählers" }), "dokumente").sort()).toEqual([b.heiz.id, b.fremd.id].sort());
    expect(ids(await suche(viewer, { q: "Häusern" }), "emails")).toEqual([b.e1.id]);
    expect(ids(await suche(viewer, { q: "Häusern" }), "dokumente")).toEqual([b.heiz.id]);
    expect(ids(await suche(viewer, { q: "ablesen" }), "emails")).toEqual([b.e1.id]);
  });

  it("Stammdaten, Abrechnungen und Buchungen; Präfix des letzten Worts", async () => {
    const b = await bestand();
    expect(ids(await suche(viewer, { q: "Größm" }), "mieter")).toHaveLength(1);
    expect((await suche(viewer, { q: "jürgen größ" })).gruppen.find((g) => g.quelle === "mieter")?.treffer[0]).toMatchObject({
      titel: "Jürgen Größmann",
      link: `/mietverhaeltnisse/${b.mv1.id}`,
    });
    expect(ids(await suche(viewer, { q: "Schäfer Haustech" }), "kontakte")).toEqual([b.kontakt.id]);
    expect(ids(await suche(viewer, { q: "Lindenstr" }), "wohnobjekte")).toEqual([b.objekt.id]);
    expect(ids(await suche(viewer, { q: "Dachgesch" }), "wohnungen")).toEqual([b.we2.id]);
    expect(ids(await suche(viewer, { q: "Sonnensch" }), "hausverwaltungen")).toEqual([b.hv.id]);
    expect(ids(await suche(viewer, { q: "Aufzugswartung" }), "abrechnungen")).toEqual([b.abr.id]);
    expect(ids(await suche(viewer, { q: "hausgeld 2025" }), "abrechnungen")).toEqual([b.abr.id]);
    expect(ids(await suche(viewer, { q: "Dachrinne" }), "buchungen")).toEqual([b.bu.id]);
  });

  it("Aufgaben und Verträge: Titel, Beschreibung, Teilwort, Ort-Filter, erledigte nach offenen", async () => {
    const b = await bestand();
    const offen = await legeAufgabeAn(editor, { wohnungId: b.we1.id, mietverhaeltnisId: b.mv1.id, titel: "Rauchmelder tauschen", beschreibung: "Batterien im Flur prüfen", kategorie: "Sicherheit", faelligAm: "2027-01-15" });
    const erledigt = await legeAufgabeAn(editor, { wohnobjektId: b.objekt.id, titel: "Rauchmelder Treppenhaus", beschreibung: "Rauchmelder im Keller" });
    await setzeAufgabenStatus(editor, erledigt.id, 1, { status: "ERLEDIGT" });
    const fremd = await legeAufgabeAn(editor, { wohnungId: b.we2.id, titel: "Dachfenster abdichten" });
    const vertrag = await legeVertragAn(editor, { wohnobjektId: b.objekt.id, kategorie: "VERSICHERUNG", name: "Wohngebäudeversicherung", anbieter: "Allianz", vertragsnummer: "GV-4711", notiz: "Elementarschäden eingeschlossen" });
    const uebergreifend = await legeVertragAn(editor, { kategorie: "SONSTIGE", name: "Rechtsschutz", notiz: "Vermieterrechtsschutz" });

    // Titel, Beschreibung, Teilwort; erledigte zuletzt, obwohl das Wort dort zweimal steht
    const rm = await suche(viewer, { q: "Rauchmelder" });
    expect(ids(rm, "aufgaben")).toEqual([offen.id, erledigt.id]);
    const t = rm.gruppen.find((g) => g.quelle === "aufgaben")!.treffer;
    expect(t[0]).toMatchObject({ untertitel: "Offen · fällig 15.01.2027 · Sicherheit", link: `/aufgaben?ort=wohnung%3A${b.we1.id}`, ort: { art: "mietverhaeltnis" } });
    expect(t[1]).toMatchObject({ untertitel: "Erledigt", link: `/aufgaben?status=ERLEDIGT&ort=wohnobjekt%3A${b.objekt.id}`, ort: { art: "wohnobjekt", bezeichnung: "Lindenhof" } });
    expect(ids(await suche(viewer, { q: "Batterien" }), "aufgaben")).toEqual([offen.id]);
    expect(ids(await suche(viewer, { q: "Dachfens" }), "aufgaben")).toEqual([fremd.id]);
    expect(ids(await suche(viewer, { q: "Sicherh" }), "aufgaben")).toEqual([offen.id]);

    expect(ids(await suche(viewer, { q: "Wohngebäudevers" }), "vertraege")).toEqual([vertrag.id]);
    expect(ids(await suche(viewer, { q: "Allianz" }), "vertraege")).toEqual([vertrag.id]);
    expect(ids(await suche(viewer, { q: "GV-4711" }), "vertraege")).toEqual([vertrag.id]);
    const notiz = await suche(viewer, { q: "Elementarschäden" });
    expect(notiz.gruppen.find((g) => g.quelle === "vertraege")?.treffer[0]).toMatchObject({
      id: vertrag.id,
      untertitel: "Versicherung · Allianz",
      link: `/vertraege?kategorie=VERSICHERUNG&ort=wohnobjekt%3A${b.objekt.id}`,
      ort: { art: "wohnobjekt", bezeichnung: "Lindenhof" },
    });
    expect(notiz.gruppen.find((g) => g.quelle === "vertraege")?.treffer[0].auszug).toContainEqual({ text: "Elementarschäden", treffer: true });
    expect((await suche(viewer, { q: "Rechtsschutz" })).gruppen.find((g) => g.quelle === "vertraege")?.treffer[0]).toMatchObject({
      id: uebergreifend.id,
      ort: null,
      link: "/vertraege?kategorie=SONSTIGE&ort=ohne",
    });

    // Ort-Filter hierarchisch: Wohnobjekt umfasst Wohnung und Mietverhältnis
    expect(ids(await suche(viewer, { q: "Rauchmelder", ort: { art: "wohnobjekt", id: b.objekt.id } }), "aufgaben")).toEqual([offen.id, erledigt.id]);
    expect(ids(await suche(viewer, { q: "Rauchmelder", ort: { art: "wohnung", id: b.we1.id } }), "aufgaben")).toEqual([offen.id]);
    expect(ids(await suche(viewer, { q: "Rauchmelder", ort: { art: "mietverhaeltnis", id: b.mv1.id } }), "aufgaben")).toEqual([offen.id]);
    expect(ids(await suche(viewer, { q: "Rauchmelder", ort: { art: "wohnobjekt", id: b.anderes.id } }), "aufgaben")).toEqual([]);
    expect(ids(await suche(viewer, { q: "Allianz", ort: { art: "wohnobjekt", id: b.objekt.id } }), "vertraege")).toEqual([vertrag.id]);
    expect(ids(await suche(viewer, { q: "Allianz", ort: { art: "wohnung", id: b.we1.id } }), "vertraege")).toEqual([]);
    expect(ids(await suche(viewer, { q: "Rechtsschutz", ort: { art: "wohnobjekt", id: b.objekt.id } }), "vertraege")).toEqual([]);

    // Quellen-Filter; erledigte auch dann zuletzt, wenn nur eine Zeile angefordert ist
    expect((await suche(viewer, { q: "Rauchmelder", quelle: "aufgaben" })).gruppen.map((g) => g.quelle)).toEqual(["aufgaben"]);
    const eins = await suche(viewer, { q: "Rauchmelder", quelle: "aufgaben", anzahl: 1 });
    expect(eins.gruppen[0]).toMatchObject({ mehr: true, treffer: [{ id: offen.id }] });
    expect((await suche(viewer, { q: "Allianz", quelle: "vertraege" })).gruppen.map((g) => g.quelle)).toEqual(["vertraege"]);
    await expect(suche(akteur("MIETER"), { q: "Rauchmelder", quelle: "aufgaben" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(suche(akteur("MIETER"), { q: "Allianz", quelle: "vertraege" })).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Interessenten: Name, E-Mail, Telefon; offene zuerst; gelöschte Angaben und fremde Einheiten nicht", async () => {
    const b = await bestand();
    const lege = async (wohnungId: string, vorname: string, telefon: string) => (await legeInteressentAn(editor, wohnungId, { personen: [{ vorname, name: "Zwiebelturm", telefon, email: `${vorname.toLowerCase()}@example.com` }], notiz: "Geheimnotiz" })).id;
    const abgesagt = await lege(b.we1.id, "Ada", "0341 111222");
    await setzeInteressentStand(editor, abgesagt, 1, { stand: "ABGESAGT" });
    const offen = await lege(b.we1.id, "Bodo", "0341 333444");
    const fremd = await lege(b.we2.id, "Cleo", "0341 555666");
    const geloescht = await lege(b.we1.id, "Dora", "0341 777888");
    await db.interessent.update({ where: { id: geloescht }, data: { pruefdatenGeloeschtAm: new Date() } });

    const e = await suche(viewer, { q: "Zwiebelturm", ort: { art: "wohnobjekt", id: b.objekt.id } });
    expect(ids(e, "interessenten")).toEqual([offen, abgesagt]);
    expect(e.gruppen[0].treffer[0]).toMatchObject({ titel: "Bodo Zwiebelturm", untertitel: "Anfrage · bodo@example.com · 0341 333444", link: `/interessenten/${offen}`, ort: { art: "wohnung", id: b.we1.id } });
    for (const q of ["cleo@example", "0341 555666", "0341555666", "Cleo Zwieb"]) expect(ids(await suche(viewer, { q }), "interessenten")).toEqual([fremd]);
    expect(ids(await suche(viewer, { q: "Dora" }), "interessenten")).toEqual([]);
    expect(ids(await suche(viewer, { q: "Geheimnotiz" }), "interessenten")).toEqual([]);

    await ladeEin(admin, { email: "eng@example.com", rolle: "EDITOR", eingeschraenkt: "ja" });
    await setzeZugang(admin, "eng@example.com", (await holeZugang(admin, "eng@example.com")).version, { eingeschraenkt: "ja", eigentuemerIds: [], freigaben: [{ wohnobjektId: b.objekt.id, recht: "LESEN" }] });
    const u = await db.user.create({ data: { email: "eng@example.com", rolle: "EDITOR" } });
    const eng = { art: "sitzung" as const, nutzer: { id: u.id, email: u.email, name: null, rolle: "EDITOR" as const, eingeschraenkt: true } };
    expect(ids(await suche(eng, { q: "Zwiebelturm" }), "interessenten")).toEqual([offen, abgesagt]);
  });

  it("Filter nach Quelle und Ort (Wohnobjekt umfasst Wohnungen und Mietverhältnisse)", async () => {
    const b = await bestand();
    const alle = await suche(viewer, { q: "Wärmezähler" });
    expect(ids(alle, "dokumente")).toHaveLength(2);
    expect(ids(await suche(viewer, { q: "Wärmezähler", ort: { art: "wohnobjekt", id: b.objekt.id } }), "dokumente")).toEqual([b.heiz.id]);
    expect(ids(await suche(viewer, { q: "Wärmezähler", ort: { art: "wohnung", id: b.we1.id } }), "dokumente")).toEqual([b.heiz.id]);
    expect(ids(await suche(viewer, { q: "Wärmezähler", ort: { art: "mietverhaeltnis", id: b.mv1.id } }), "dokumente")).toEqual([b.heiz.id]);
    expect(ids(await suche(viewer, { q: "Wärmezähler", ort: { art: "wohnung", id: b.we2.id } }), "dokumente")).toEqual([b.fremd.id]);
    const nurMails = await suche(viewer, { q: "Haus", quelle: "emails" });
    expect(nurMails.gruppen.map((g) => g.quelle)).toEqual(["emails"]);
    await expect(suche(viewer, { q: "Haus", quelle: "nutzer" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(suche(viewer, { q: "Haus", ort: { art: "wohnung", id: "gibtsnicht" } })).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("Anzahl je Gruppe mit „mehr“", async () => {
    const b = await bestand();
    for (let i = 0; i < 3; i++) {
      await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: b.we1.id, titel: `Zähler ${i}` }, { name: `z${i}.txt`, inhalt: Buffer.from(`Wärmezähler Nummer ${i}`) });
    }
    await alleJobs();
    const e = await suche(viewer, { q: "Wärmezähler", anzahl: 2 });
    expect(e.gruppen[0]).toMatchObject({ quelle: "dokumente", mehr: true });
    expect(e.gruppen[0].treffer).toHaveLength(2);
    await expect(suche(viewer, { q: "x1", anzahl: 51 })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Auszug: fremdes HTML bleibt Text, gespeicherte Markierungszeichen täuschen keine Hervorhebung vor", async () => {
    const b = await bestand();
    const e = await suche(viewer, { q: "Gartenpflege" });
    const t = e.gruppen.find((g) => g.quelle === "emails")!.treffer[0];
    expect(t.id).toBe(b.e2.id);
    expect(t.auszug!.filter((a) => a.treffer).map((a) => a.text)).toEqual(["Gartenpflege"]);
    expect(t.auszug!.map((a) => a.text).join("")).toContain("gefälscht");
  });

  it("Sonderzeichen, SQL und sehr lange Eingaben lösen keine Fehler aus", async () => {
    await bestand();
    for (const q of [`'; DROP TABLE "Dokument"; --`, `"(&|!:*<->`, "\\%_", "!!", "a:* & b", "ä ö ü ß", `""`]) {
      await expect(suche(viewer, { q })).resolves.toBeDefined();
    }
    expect(await db.dokument.count()).toBe(3);
    await expect(suche(viewer, { q: "x".repeat(201) })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(suche(viewer, { q: "a" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(suche(viewer, { q: "   " })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Rechte: Mieter und Rollen ohne Leserecht werden abgelehnt; Keys, Hashes und Nutzer werden nicht durchsucht", async () => {
    await bestand();
    await expect(suche(akteur("MIETER"), { q: "Haus" })).rejects.toBeInstanceOf(VerbotenFehler);
    const u = await db.user.create({ data: { email: "geheimnutzer@example.com", name: "Geheimnutzer", rolle: "ADMIN" } });
    const { key } = await legeApiKeyAn({ art: "sitzung", nutzer: { id: u.id, email: u.email, name: u.name, rolle: "ADMIN", eingeschraenkt: false } }, { name: "Geheimschluessel", scope: "READ" });
    for (const q of ["Geheimnutzer", "Geheimschluessel", key.slice(0, 13), "geheimnutzer@example.com"]) {
      expect((await suche(viewer, { q })).gruppen).toEqual([]);
    }
    await db.apiKey.deleteMany();
    await db.user.deleteMany({ where: { id: u.id } });
  });

  it("die Abfragen nutzen die GIN-Indizes der Migration", async () => {
    const plaene = await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL enable_seqscan = off");
      const d = await tx.$queryRaw<{ "QUERY PLAN": string }[]>(Prisma.sql`EXPLAIN SELECT d.id FROM "Dokument" d WHERE ${DOKUMENT_VEKTOR} @@ websearch_to_tsquery('german'::regconfig, 'haus')`);
      const e = await tx.$queryRaw<{ "QUERY PLAN": string }[]>(Prisma.sql`EXPLAIN SELECT e.id FROM "Email" e WHERE ${EMAIL_VEKTOR} @@ websearch_to_tsquery('german'::regconfig, 'haus')`);
      return [d, e].map((p) => p.map((z) => z["QUERY PLAN"]).join("\n"));
    });
    expect(plaene[0]).toContain("Dokument_volltext_idx");
    expect(plaene[1]).toContain("Email_volltext_idx");
  });
});
