// Datenbank-Tests der Vorschläge und Schnellziele (Paket „suche“): Ziele zuerst, Verweise nur auf Vorhandenes, direkte Sprünge der
// Funktionen, Rollen, Ansicht und eingeschränkte Sicht. Dazu die Rangfolge der vollen Suche.

import { describe, expect, it } from "vitest";
import type { Akteur } from "@/server/access/regeln";
import { VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { legeDokumentAn } from "./dokumente";
import { legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { ladeEin } from "./nutzer";
import { funktionenFuer, schlageVor, schnellzieleFuer } from "./schnellsuche";
import { suche } from "./suche";
import { admin, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { holeZugang, setzeZugang } from "./zugang";

async function bestand() {
  const haus = await legeWohnobjektAn(editor, { name: "Lindenhof", strasse: "Lindenstraße 5", plz: "10115", ort: "Berlin" });
  const anderes = await legeWohnobjektAn(editor, { name: "Mühlbach", strasse: "Mühlweg 2", plz: "80331", ort: "München" });
  const we1 = await legeWohnungAn(editor, haus.id, { bezeichnung: "WE 1", lage: "Erdgeschoss" });
  const we12 = await legeWohnungAn(editor, haus.id, { bezeichnung: "WE 12" });
  const fremd = await legeWohnungAn(editor, anderes.id, { bezeichnung: "WE 7" });
  const mv = await legeMietverhaeltnisAn(editor, we1.id, { beginn: "2024-01-01", kaltmiete: "800", mieter: [{ name: "Elif Demir" }, { name: "Can Demir" }] });
  const mvFremd = await legeMietverhaeltnisAn(editor, fremd.id, { beginn: "2024-01-01", kaltmiete: "700", mieter: [{ name: "Paul Demir" }] });
  await legeKontaktAn(editor, { wohnobjektId: haus.id, rolle: "HAUSMEISTER", name: "Schlüssel-Notdienst Kern" });
  return { haus, anderes, we1, we12, fremd, mv, mvFremd };
}

const texte = (l: { text: string }[]) => l.map((x) => x.text);

describe.skipIf(!hatTestDatenbank)("Schnellsuche (Datenbank)", () => {
  mitLeererDatenbank();

  it("„WE 1“, „we1“ und „Lindenhof WE 1“ nennen zuerst die Wohnung, mit Verweisen auf das, was es gibt", async () => {
    const b = await bestand();
    for (const q of ["WE 1", "we1", "Lindenhof WE 1"]) {
      const v = await schlageVor(viewer, q);
      expect(v.ziele[0], q).toMatchObject({ quelle: "wohnungen", titel: "WE 1", link: `/wohnungen/${b.we1.id}` });
      expect(texte(v.ziele[0].schnellziele)).toEqual(["Mieter", "Mietkonto", "Dokumente"]);
      expect(v.funktionenZuerst).toBe(false);
    }
    await db.mietvertragsentwurf.create({ data: { mietverhaeltnisId: b.mv.id, angaben: {}, vorlageVersion: "test" } });
    const mitVertrag = (await schlageVor(viewer, "WE 1")).ziele[0].schnellziele;
    expect(mitVertrag).toContainEqual({ text: "Mietvertrag", href: `/mietverhaeltnisse/${b.mv.id}?reiter=vertrag#mietvertrag` });
    // leere Wohnung: weder Mieter noch Mietkonto
    expect(texte((await schlageVor(viewer, "WE 12")).ziele[0].schnellziele)).toEqual(["Dokumente"]);
  });

  it("ein Nachname nennt die Person, je Mietverhältnis einmal, vor Dokumenten; volle Suche ebenso", async () => {
    const b = await bestand();
    await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnungId: b.we1.id, titel: "Mahnung Demir WE 1" }, { name: "demir.txt", inhalt: Buffer.from("Demir Demir WE 1") });
    const v = await schlageVor(viewer, "Demir");
    expect(v.ziele.map((z) => z.link).sort()).toEqual([`/mietverhaeltnisse/${b.mv.id}`, `/mietverhaeltnisse/${b.mvFremd.id}`].sort());
    expect(texte(v.ziele[0].schnellziele)).toEqual(["Mietkonto", "Dokumente", "Wohnung"]);

    const voll = await suche(viewer, { q: "Demir" });
    expect(voll.gruppen.map((g) => g.quelle)).toEqual(["mieter", "dokumente"]);
    const we = await suche(viewer, { q: "WE 1" });
    expect(we.gruppen.map((g) => g.quelle).slice(0, 2)).toEqual(["wohnungen", "dokumente"]);
    expect(we.gruppen[0].treffer.map((t) => t.titel)).toEqual(["WE 1", "WE 12"]);
    expect((await suche(viewer, { q: "Lindenhof" })).gruppen[0]).toMatchObject({ quelle: "wohnobjekte" });
  });

  it("Kaufkandidaten stehen nach dem Bestand und haben kein Mietkonto", async () => {
    const b = await bestand();
    await db.wohnobjekt.update({ where: { id: b.anderes.id }, data: { status: "ZU_PRUEFEN" } });
    await db.wohnung.update({ where: { id: b.fremd.id }, data: { bezeichnung: "WE 1" } });
    const v = await schlageVor(viewer, "WE 1");
    expect(v.ziele.slice(0, 2).map((z) => z.link)).toEqual([`/wohnungen/${b.we1.id}`, `/wohnungen/${b.fremd.id}`]);
    expect(texte(v.ziele[1].schnellziele)).toEqual(["Mieter", "Dokumente"]);
  });

  it("Funktion zuerst; mit genannter Wohnung oder Person führt sie direkt dorthin", async () => {
    const b = await bestand();
    const v = await schlageVor(editor, "Schlüssel");
    expect(v.funktionenZuerst).toBe(true);
    expect(v.funktionen[0]).toMatchObject({ id: "schluessel", wo: "an der Einheit, Überblick", link: "/wohnungen", weitere: false });
    expect(v.funktionen[0].orte).toHaveLength(3);

    const direkt = (await schlageVor(editor, "Schlüssel WE 1")).funktionen[0];
    expect(direkt.orte).toEqual([{ text: "WE 1 · Lindenhof", href: `/wohnungen/${b.we1.id}/bearbeiten#schluessel` }]);

    const konto = (await funktionenFuer(editor, "Mietkonto Elif")).funktionen[0];
    expect(konto.orte).toEqual([{ text: "WE 1 · Elif Demir, Can Demir", href: `/mietverhaeltnisse/${b.mv.id}?reiter=geld#mietkonto` }]);
    // ohne genannten Ort nur bewohnte Einheiten
    expect((await funktionenFuer(editor, "Mietzahlung erfassen ")).funktionen[0].orte).toHaveLength(2);
    // nur mit laufender Neuvermietung
    expect((await funktionenFuer(editor, "Vertragsbedingungen")).funktionen[0]).toMatchObject({ id: "vertragsbedingungen", orte: [] });
  });

  it("Rollen und Ansicht: Betrachter bekommt keine Funktionen zum Ändern, „Eigenheim“ kein Mietkonto; Mieter werden abgelehnt", async () => {
    const b = await bestand();
    expect((await schlageVor(viewer, "Schlüssel eintragen")).funktionen.map((f) => f.id)).not.toContain("schluessel");
    const eigenheim: Akteur = { ...viewer, nutzer: { ...viewer.nutzer, ansicht: "EIGENHEIM" } } as Akteur;
    expect(texte((await schlageVor(eigenheim, "WE 1")).ziele[0].schnellziele)).toEqual(["Dokumente"]);
    for (const f of [() => schlageVor(akteur("MIETER"), "WE 1"), () => funktionenFuer(akteur("MIETER"), "Hilfe"), () => schnellzieleFuer(akteur("MIETER"), [{ quelle: "wohnungen", id: b.we1.id, ort: null }])]) {
      await expect(f()).rejects.toBeInstanceOf(VerbotenFehler);
    }
  });

  it("eingeschränkte Sicht: nur eigene Orte; ohne Schreibrecht am Ort kein Sprung zum Ändern", async () => {
    const b = await bestand();
    await ladeEin(admin, { email: "eng@example.com", rolle: "EDITOR", eingeschraenkt: "ja" });
    const u = await db.user.create({ data: { email: "eng@example.com", rolle: "EDITOR" } });
    // Akteure nie über Anfragen hinweg aufheben: Der Bereich ist am Objekt zwischengespeichert
    const eng = (): Akteur => ({ art: "sitzung", nutzer: { id: u.id, email: u.email, name: null, rolle: "EDITOR", eingeschraenkt: true } });
    const freigabe = async (recht: "LESEN" | "BEARBEITEN") =>
      setzeZugang(admin, "eng@example.com", (await holeZugang(admin, "eng@example.com")).version, { eingeschraenkt: "ja", eigentuemerIds: [], freigaben: [{ wohnobjektId: b.haus.id, recht }] });

    await freigabe("LESEN");
    expect((await schlageVor(eng(), "Demir")).ziele.map((z) => z.link)).toEqual([`/mietverhaeltnisse/${b.mv.id}`]);
    expect((await schlageVor(eng(), "WE 7")).ziele).toEqual([]);
    expect((await funktionenFuer(eng(), "Schlüssel")).funktionen[0]).toMatchObject({ id: "schluessel", orte: [] });
    expect((await funktionenFuer(eng(), "Mietkonto Demir")).funktionen[0].orte).toHaveLength(1);
    const fremd = [
      { quelle: "wohnungen", id: b.fremd.id, ort: null },
      { quelle: "mieter", id: "x", ort: { art: "mietverhaeltnis", id: b.mvFremd.id } },
    ];
    expect([...(await schnellzieleFuer(eng(), fremd))]).toEqual([]);

    await freigabe("BEARBEITEN");
    expect(texte((await funktionenFuer(eng(), "Schlüssel")).funktionen[0].orte)).toEqual(["WE 1 · Lindenhof", "WE 12 · Lindenhof"]);
  });

  it("zu kurze, lange und sonderbare Eingaben ergeben nichts, keinen Fehler; nichts wird protokolliert", async () => {
    await bestand();
    const vorher = await db.auditLog.count();
    for (const q of ["", "a", "x".repeat(201), null, 7]) expect(await schlageVor(viewer, q)).toEqual({ ziele: [], funktionen: [], funktionenZuerst: false });
    for (const q of [`'; DROP TABLE "Wohnung"; --`, "\\%_", '"(&|!:*', "Schlüssel \\ % _ ' \""]) await expect(schlageVor(editor, q)).resolves.toBeDefined();
    expect(await db.auditLog.count()).toBe(vorher);
  });
});
