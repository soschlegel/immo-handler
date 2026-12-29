// Datenbank-Tests: Liste „Alle Dokumente“, Vorschlag beim Zuordnen, „An der Wohnung zugeordnet“ (Paket „dokumente“).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { dokumentJahr } from "@/lib/belege/jahr";
import type { Ort } from "@/lib/dokument-ort";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { DOKUMENTE_PRO_SEITE, dokumentJahre, listeAlleDokumente, type UebersichtFilter } from "./dokument-uebersicht";
import { listeDokumente } from "./dokumente";
import { ortsVorschlaegeFuerEmail } from "./email-vorschlag";
import { ordneEmailZu } from "./emails";
import { listeAnDerWohnung } from "./mietverhaeltnis-wohnung";
import { bauePruefbestand, ernaAkteur } from "./sicht-test-hilfe";
import { editor, hatTestDatenbank, viewer } from "./test-hilfe";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
let nr = 0;
const dok = (daten: Partial<Prisma.DokumentUncheckedCreateInput>) => {
  const n = ++nr;
  return db.dokument.create({ data: { titel: `Dokument ${n}`, kategorie: "SONSTIGES", dateiname: `d-${n}.pdf`, mimeTyp: "application/pdf", groesse: 1, sha256: String(n).padStart(64, "a"), ...daten } });
};
const mail = (daten: Partial<Prisma.EmailUncheckedCreateInput>) => {
  const n = ++nr;
  return db.email.create({ data: { gmailId: `dok-${n}`, threadId: "t", von: "x@example.com", vonAdresse: "x@example.com", an: "ich@example.com", betreff: `Mail ${n}`, datum: new Date("2025-05-01T10:00:00Z"), text: "", ...daten } });
};

/** Alle Seiten der Liste. */
async function alle(a: Akteur, f: UebersichtFilter = {}) {
  const zeilen = [];
  for (let seite = 1; ; seite++) {
    const l = await listeAlleDokumente(a, { ...f, seite });
    zeilen.push(...l.eintraege);
    if (seite >= l.seiten) return zeilen;
  }
}
const ids = (zeilen: { id: string }[]) => zeilen.map((x) => x.id).sort();

/** Alles, was die Person an den einzelnen Orten sieht, Ort für Ort über die vorhandene Liste. */
async function anDenOrten(a: Akteur) {
  const orte: Ort[] = [
    ...(await db.wohnobjekt.findMany({ select: { id: true } })).map((x) => ({ art: "wohnobjekt" as const, id: x.id })),
    ...(await db.wohnung.findMany({ select: { id: true } })).map((x) => ({ art: "wohnung" as const, id: x.id })),
    ...(await db.mietverhaeltnis.findMany({ select: { id: true } })).map((x) => ({ art: "mietverhaeltnis" as const, id: x.id })),
    ...(await db.abrechnung.findMany({ select: { id: true } })).map((x) => ({ art: "abrechnung" as const, id: x.id })),
  ];
  const listen = await Promise.all(orte.map((o) => listeDokumente(a, o).catch(() => [])));
  return listen.flat();
}

describe.skipIf(!hatTestDatenbank)("Alle Dokumente (Datenbank)", () => {
  const n = mitNutzern();
  const bestand = () => bauePruefbestand(n.admin.sitzung);
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-alle-dok-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(() => rm(ablage, { recursive: true, force: true }));

  it("zeigt genau, was die Person an den Orten sieht – eingeschränkt und uneingeschränkt, geschützte wie dort", async () => {
    const b = await bestand();
    const { o1, w1, w3a, mv1 } = b.eigen;
    await dok({ wohnobjektId: o1.id });
    await dok({ wohnungId: w3a.id });
    const geschuetzt = await dok({ mietverhaeltnisId: mv1.id, geschuetzt: true, titel: "Selbstauskunft" });
    const fremdGeschuetzt = await dok({ mietverhaeltnisId: b.fremd.mv2.id, geschuetzt: true });

    const erna = () => ernaAkteur(b.erna.nutzer.id);
    const liste = await alle(erna(), { auchKandidaten: true });
    expect(liste.length).toBeGreaterThanOrEqual(4);
    expect(ids(liste)).toEqual(ids(await anDenOrten(erna())));
    expect(liste.find((x) => x.id === geschuetzt.id)).toMatchObject({ geschuetzt: true, bearbeitbar: true });
    expect(liste.some((x) => x.id === fremdGeschuetzt.id)).toBe(false);

    const ganz = await alle(viewer, { auchKandidaten: true });
    expect(ids(ganz)).toEqual(ids(await anDenOrten(viewer)));
    // Nur lesen: weder ändern noch die Datei eines geschützten Dokuments
    expect(ganz.every((x) => !x.bearbeitbar)).toBe(true);
    expect((await alle(editor)).every((x) => x.bearbeitbar)).toBe(true);
    // Die Summe verrät nichts über Fremdes.
    expect(await listeAlleDokumente(erna(), { suche: "FREMDMARKE", auchKandidaten: true })).toMatchObject({ gesamt: 0, vorhanden: liste.length });
  });

  it("nur lesbare Freigabe: sichtbar, aber nicht bearbeitbar", async () => {
    const b = await bestand();
    const einladung = await db.einladung.findFirstOrThrow({ where: { email: b.erna.nutzer.email } });
    await db.objektFreigabe.create({ data: { einladungId: einladung.id, wohnobjektId: b.fremd.o2.id, recht: "LESEN" } });
    const liste = await alle(ernaAkteur(b.erna.nutzer.id));
    expect(liste.find((x) => x.id === b.fremd.dokW2.id)).toMatchObject({ bearbeitbar: false });
    expect(liste.find((x) => x.id === b.eigen.dok1.id)).toMatchObject({ bearbeitbar: true });
  });

  it("Anhang eigener, nicht zugeordneter Post sieht nur, wessen Postfach es ist", async () => {
    const b = await bestand();
    const eigene = await mail({ abgerufenVonId: b.erna.nutzer.id });
    const fremde = await mail({ abgerufenVonId: "jemand" });
    const [a1, a2] = [await dok({ emailId: eigene.id }), await dok({ emailId: fremde.id })];
    const sichtbar = ids(await alle(ernaAkteur(b.erna.nutzer.id)));
    expect(sichtbar).toContain(a1.id);
    expect(sichtbar).not.toContain(a2.id);
  });

  it("Kaufkandidaten nur mit Schalter oder wenn der Ort gewählt ist", async () => {
    const b = await bestand();
    const { kandExpose, kand } = b.fremd;
    expect(ids(await alle(viewer))).not.toContain(kandExpose.id);
    expect(ids(await alle(viewer, { auchKandidaten: true }))).toContain(kandExpose.id);
    expect(ids(await alle(viewer, { ort: { art: "wohnobjekt", id: kand.id } }))).toContain(kandExpose.id);
  });

  it("filtert nach Ort mit Untergeordneten, Art, Freigabe, Datum und Titel oder Dateiname", async () => {
    const b = await bestand();
    await db.dokument.deleteMany({ where: { vertragsunterschrift: null } });
    const { o1, w1, mv1 } = b.eigen;
    const a = await dok({ wohnobjektId: o1.id, titel: "Teilungserklärung", kategorie: "KAUFVERTRAG", datum: d("2020-05-01") });
    const c = await dok({ wohnungId: w1.id, titel: "Rechnung 100%", dateiname: "scan_1.pdf", kategorie: "RECHNUNG", datum: d("2025-05-01") });
    const e = await dok({ mietverhaeltnisId: mv1.id, titel: "Hausordnung", fuerMieter: true });
    const f = async (x: UebersichtFilter) => ids(await alle(viewer, x));
    expect(await f({ ort: { art: "wohnobjekt", id: o1.id } })).toEqual(ids([a, c, e]));
    expect(await f({ ort: { art: "wohnung", id: w1.id } })).toEqual(ids([c, e]));
    expect(await f({ ort: { art: "mietverhaeltnis", id: mv1.id } })).toEqual([e.id]);
    expect(await f({ kategorie: "RECHNUNG" })).toEqual([c.id]);
    expect(await f({ fuerMieter: true })).toEqual([e.id]);
    expect(await f({ ort: { art: "wohnobjekt", id: o1.id }, ohneBelegdatum: true })).toEqual([e.id]);
    expect(await f({ suche: "TEILUNGS" })).toEqual([a.id]);
    // % und _ sind Zeichen, keine Platzhalter
    expect(await f({ suche: "0%" })).toEqual([c.id]);
    expect(await f({ suche: "n_1" })).toEqual([c.id]);
    expect(await f({ suche: "s_a" })).toEqual([]);
  });

  it("Jahr: in der Datenbank dasselbe wie `dokumentJahr` (Sicht „angefallen“), jedes Dokument in genau einem Jahr", async () => {
    const b = await bestand();
    const { w1 } = b.eigen;
    const buchung = (dokumentId: string, datum: string) => db.buchung.create({ data: { wohnungId: w1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betragCent: 1, datum: d(datum), steuerrelevant: false, dokumentId } });
    await dok({ wohnungId: w1.id, datum: d("2024-12-31") });
    await dok({ abrechnungId: b.fremd.hausgeld.id, datum: d("2025-06-01") });
    const mitBuchung = await dok({ wohnungId: w1.id, erstelltAm: new Date("2026-06-01T10:00:00Z") });
    await buchung(mitBuchung.id, "2025-03-01");
    await buchung(mitBuchung.id, "2024-11-01");
    const mitDatum = await dok({ wohnungId: w1.id, datum: d("2025-12-30") });
    await buchung(mitDatum.id, "2026-01-05");
    await dok({ wohnungId: w1.id, erstelltAm: new Date("2024-12-31T23:30:00Z") });
    await dok({ wohnungId: w1.id, erstelltAm: new Date("2024-12-31T22:30:00Z") });
    const roh = await db.dokument.findMany({ select: { id: true, datum: true, erstelltAm: true, abrechnung: { select: { jahr: true } }, buchungen: { select: { datum: true } } } });
    const jahre = await dokumentJahre(viewer);
    expect(jahre).toEqual([...jahre].sort((x, y) => y - x));
    let summe = 0;
    for (const jahr of jahre) {
      const soll = roh.filter((x) => dokumentJahr({ datum: x.datum, erstelltAm: x.erstelltAm, abrechnungJahr: x.abrechnung?.jahr, buchungsDaten: x.buchungen.map((y) => y.datum) }, "angefallen").jahre.includes(jahr));
      expect(ids(await alle(viewer, { jahr, auchKandidaten: true })), String(jahr)).toEqual(ids(soll));
      summe += soll.length;
    }
    expect(summe).toBe(roh.length);
  });

  it("blättert ohne Lücke und Doppelte, neueste zuerst oder nach Titel; zu hohe Seite ist die letzte", async () => {
    const b = await bestand();
    await db.dokument.deleteMany({ where: { vertragsunterschrift: null } });
    const anzahl = DOKUMENTE_PRO_SEITE * 2 + 3;
    // gleiches Datum: Die Reihenfolge entscheidet die Id
    for (let i = 0; i < anzahl; i++) await dok({ wohnungId: b.eigen.w1.id, titel: `Titel ${String(anzahl - i).padStart(3, "0")}`, datum: d(i % 2 ? "2025-01-01" : "2025-02-01") });
    const erste = await listeAlleDokumente(viewer, { ort: { art: "wohnung", id: b.eigen.w1.id } });
    expect(erste).toMatchObject({ gesamt: anzahl, seiten: 3, seite: 1 });
    const zeilen = await alle(viewer, { ort: { art: "wohnung", id: b.eigen.w1.id } });
    expect(new Set(ids(zeilen)).size).toBe(anzahl);
    const daten = zeilen.map((x) => x.datum!.getTime());
    expect(daten).toEqual([...daten].sort((x, y) => y - x));
    const titel = (await alle(viewer, { ort: { art: "wohnung", id: b.eigen.w1.id }, sortierung: "titel" })).map((x) => x.titel);
    expect(titel).toEqual([...titel].sort());
    expect((await listeAlleDokumente(viewer, { ort: { art: "wohnung", id: b.eigen.w1.id }, seite: 99 })).seite).toBe(3);
  });

  it("schlägt den Ort aus dem Absender vor und ordnet nichts zu; eingeschränkt nur eigene Orte", async () => {
    const b = await bestand();
    const vomMieter = await mail({ von: "Erik <erik@eigen.test>", vonAdresse: "erik@eigen.test", abgerufenVonId: b.erna.nutzer.id });
    const vorschlag = [{ ort: { art: "mietverhaeltnis", id: b.eigen.mv1.id }, grund: "Absender ist als Mieter hinterlegt" }];
    expect(await ortsVorschlaegeFuerEmail(editor, vomMieter.id)).toEqual(vorschlag);
    const erna = ernaAkteur(b.erna.nutzer.id);
    expect(await ortsVorschlaegeFuerEmail(erna, vomMieter.id)).toEqual(vorschlag);
    expect(await db.email.findUniqueOrThrow({ where: { id: vomMieter.id } })).toMatchObject({ mietverhaeltnisId: null, version: 1 });

    const vomFremden = await mail({ vonAdresse: "zacharias@fremd.test", abgerufenVonId: b.erna.nutzer.id });
    expect(await ortsVorschlaegeFuerEmail(editor, vomFremden.id)).toMatchObject([{ ort: { id: b.fremd.mv2.id } }]);
    expect(await ortsVorschlaegeFuerEmail(ernaAkteur(b.erna.nutzer.id), vomFremden.id)).toEqual([]);

    // Der Vorschlag ist ein gültiges Ziel von „Zuordnen“.
    await ordneEmailZu(erna, vomMieter.id, 1, { ort: `mietverhaeltnis:${b.eigen.mv1.id}` });
    expect((await db.email.findUniqueOrThrow({ where: { id: vomMieter.id } })).mietverhaeltnisId).toBe(b.eigen.mv1.id);
  });

  it("An der Wohnung zugeordnet: nur aus der Mietzeit, Undatiertes dabei, eigene Einträge nicht", async () => {
    const b = await bestand();
    const { w1, mv1 } = b.eigen;
    await db.dokument.deleteMany({ where: { wohnungId: w1.id } });
    // Mietzeit mitten in den Jahren: 15.03.2024 bis 30.09.2025
    await db.mietverhaeltnis.update({ where: { id: mv1.id }, data: { beginn: d("2024-03-15"), ende: d("2025-09-30") } });
    const drin = [await dok({ wohnungId: w1.id, datum: d("2024-03-15") }), await dok({ wohnungId: w1.id, datum: d("2025-09-30") }), await dok({ wohnungId: w1.id })];
    await dok({ wohnungId: w1.id, datum: d("2024-03-14") });
    await dok({ wohnungId: w1.id, datum: d("2025-10-01") });
    await dok({ wohnungId: w1.id, kategorie: "FOTO" });
    await dok({ mietverhaeltnisId: mv1.id, datum: d("2024-05-01") });
    // Grenzen in deutscher Zeit: Winter eine, Sommer zwei Stunden vor UTC
    const mails = [await mail({ wohnungId: w1.id, datum: new Date("2024-03-14T23:00:00Z") }), await mail({ wohnungId: w1.id, datum: new Date("2025-09-30T21:59:00Z") })];
    await mail({ wohnungId: w1.id, datum: new Date("2024-03-14T22:59:00Z") });
    await mail({ wohnungId: w1.id, datum: new Date("2025-09-30T22:00:00Z") });
    await mail({ mietverhaeltnisId: mv1.id });
    const r = await listeAnDerWohnung(ernaAkteur(b.erna.nutzer.id), mv1.id);
    expect(ids(r.dokumente)).toEqual(ids(drin));
    expect(ids(r.emails)).toEqual(ids(mails));
    expect(r.gesamt).toBe(5);
  });
});
