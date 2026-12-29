// Datenbank-Tests: Vermieter-Angaben und Mietvertragsentwürfe (gegen DATABASE_URL_TEST).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { angabenSchema, leseAngaben } from "@/lib/mietvertrag/angaben";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { loescheDokument } from "./dokumente";
import {
  aendereMietvertragsentwurf,
  erzeugeMietvertrag,
  holeMietvertragsentwurf,
  kopiereMietvertragsentwurf,
  legeMietvertragsentwurfAn,
  listeMietvertraege,
  verwerfeMietvertragsentwurf,
} from "./mietvertraege";
import { holeMietverhaeltnis, legeMietverhaeltnisAn, listeMietverhaeltnisse, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import {
  aendereVermieterangaben,
  legeVermieterangabenAn,
  listeVermieterangaben,
  loescheVermieterangaben,
  vermieterZustand,
} from "./vermieterangaben";
import { setzeBankverbindungAmOrt } from "./bankverbindung";
import { legeEigentuemerAn } from "./eigentuemer";
import { briefDaten } from "./schreiben-ablage";
import { setzeEigentumsanteile } from "./eigentum";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const editorKey = akteur("EDITOR", "key");
const VERMIETER = { name: "Max Mustermann", anschrift: "Am Markt 1, 10115 Berlin", iban: "DE89 3704 0044 0532 0130 00", kontoinhaber: "Max Mustermann" };

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 3", wohnflaecheQm: "65,5", zimmer: "2" });
  const mv = await legeMietverhaeltnisAn(admin, wohnung.id, {
    beginn: "2027-02-01",
    kaltmiete: "800",
    nebenkostenVorauszahlung: "150",
    kaution: "2400",
    mieter: [{ name: "Anna Müller" }, { name: "Jörg Weiß" }],
  });
  return { objekt, wohnung, mv };
}

/** Speichert die Angaben eines Entwurfs mit einer Änderung. */
async function speichere(id: string, version: number, aendern: (a: ReturnType<typeof leseAngaben>) => void) {
  const e = await holeMietvertragsentwurf(editor, id);
  const a = structuredClone(e.angaben);
  aendern(a);
  return aendereMietvertragsentwurf(editor, id, version, { angaben: JSON.stringify(a) });
}

const vollstaendig = (a: ReturnType<typeof leseAngaben>) => {
  a.mietsache.schluessel = [{ art: "Haustür", anzahl: "2" }];
  a.zustand.art = "UNRENOVIERT";
};

describe.skipIf(!hatTestDatenbank)("Vermieter-Angaben (Datenbank)", () => {
  mitLeererDatenbank();

  it("ADMIN legt die Angaben des Betreibers an; doppelte und abweichende je Wohnobjekt werden abgelehnt; IBAN wird geprüft", async () => {
    const { objekt } = await bestand();
    expect(await vermieterZustand(viewer)).toEqual({ standard: false });
    const v = await legeVermieterangabenAn(admin, VERMIETER);
    expect(v.iban).toBe("DE89370400440532013000");
    await expect(legeVermieterangabenAn(admin, VERMIETER)).rejects.toThrow(RegelFehler);
    // Paket „eigentuemer“: abweichende Angaben je Wohnobjekt gibt es nicht mehr (dafür Eigentümer).
    await expect(legeVermieterangabenAn(admin, { ...VERMIETER, name: "Objekt GmbH", wohnobjektId: objekt.id })).rejects.toThrow(/Eigentümer/);
    const falsch = await legeVermieterangabenAn(admin, { ...VERMIETER, iban: "DE00 3704 0044 0532 0130 00" }).catch((e) => e);
    expect(falsch).toBeInstanceOf(EingabeFehler);
    expect((falsch as EingabeFehler).feldFehler.iban).toMatch(/Prüfziffer/);
    expect(await vermieterZustand(editor)).toEqual({ standard: true });
    expect((await listeVermieterangaben(admin)).map((x) => x.name)).toEqual(["Max Mustermann"]);
    // Die IBAN steht nicht im AuditLog.
    const log = await db.auditLog.findMany({ where: { objektArt: "Vermieterangaben" } });
    expect(JSON.stringify(log)).not.toContain("DE89");
  });

  it("ändern mit baseVersion (Konflikt), löschen; EDITOR, VIEWER und Keys dürfen nichts ändern und die Bankverbindung nicht lesen", async () => {
    const v = await legeVermieterangabenAn(admin, VERMIETER);
    await aendereVermieterangaben(admin, v.id, 1, { ...VERMIETER, bank: "Bank" });
    await expect(aendereVermieterangaben(admin, v.id, 1, VERMIETER)).rejects.toThrow(KonfliktFehler);
    for (const a of [editor, viewer, adminKey]) {
      await expect(legeVermieterangabenAn(a, VERMIETER)).rejects.toThrow(VerbotenFehler);
      await expect(aendereVermieterangaben(a, v.id, 2, VERMIETER)).rejects.toThrow(VerbotenFehler);
      await expect(loescheVermieterangaben(a, v.id)).rejects.toThrow(VerbotenFehler);
      await expect(listeVermieterangaben(a)).rejects.toThrow(VerbotenFehler);
    }
    await loescheVermieterangaben(admin, v.id);
    await expect(loescheVermieterangaben(admin, v.id)).rejects.toThrow(NichtGefundenFehler);
  });
});

describe.skipIf(!hatTestDatenbank)("Mietvertragsentwürfe (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Personen bei Einzug: Zahl der Mieter, sonst „Personen im Haushalt“ des Mietverhältnisses (Paket „belegung“)", async () => {
    const { mv } = await bestand();
    const personen = async () => (await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id)).angaben.mietsache.personen;
    expect(await personen()).toBe("2");
    await db.mietverhaeltnis.update({ where: { id: mv.id }, data: { personen: 4 } });
    expect(await personen()).toBe("4");
  });

  it("Mieter mit demselben Zeitpunkt behalten überall ihre Reihenfolge (Paket „vertragrest“)", async () => {
    const { mv, wohnung } = await bestand();
    await db.mieter.deleteMany({ where: { mietverhaeltnisId: mv.id } });
    // Id und Reihenfolge in der Tabelle laufen gegeneinander; ohne die Id als zweites Merkmal stünde „Zweite“ vorn.
    for (const [id, name] of [["b-mieter", "Zweite Person"], ["a-mieter", "Erste Person"]]) await db.mieter.create({ data: { id, name, mietverhaeltnisId: mv.id, erstelltAm: new Date("2027-01-01T10:00:00Z") } });
    const soll = ["Erste Person", "Zweite Person"];
    const namen = (l: { name: string }[]) => l.map((m) => m.name);
    expect(namen((await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id)).angaben.mieter)).toEqual(soll);
    expect(namen((await holeMietverhaeltnis(editor, mv.id)).mieter)).toEqual(soll);
    expect(namen((await listeMietverhaeltnisse(editor, { wohnungId: wohnung.id }))[0].mieter)).toEqual(soll);
    expect(namen((await briefDaten(mv.id, new Date("2027-03-01"))).mieter)).toEqual(soll);
  });

  it("E-Mail und Telefon der Mieter: neu vorbelegt, alter Entwurf bleibt leer, die Kopie nimmt sie mit (Paket „mieterkontakt“)", async () => {
    const { mv } = await bestand();
    const alt = await legeMietvertragsentwurfAn(editor, mv.id);
    // Stand vor dem Paket: Mieter ohne die beiden Felder
    const roh = JSON.parse(JSON.stringify((await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id: alt.id } })).angaben));
    for (const m of roh.mieter) {
      delete m.email;
      delete m.telefon;
    }
    await db.mietvertragsentwurf.update({ where: { id: alt.id }, data: { angaben: roh } });
    await db.mieter.updateMany({ where: { mietverhaeltnisId: mv.id, name: "Anna Müller" }, data: { email: "anna@example.com", telefon: "0170 1234567" } });
    // sortiert: beide Mieter entstehen im selben Augenblick, ihre Reihenfolge ist danach nicht fest
    const kontakte = async (id: string) => (await holeMietvertragsentwurf(editor, id)).angaben.mieter.map((m) => [m.name, m.email, m.telefon]).sort();
    const leer = [["Anna Müller", "", ""], ["Jörg Weiß", "", ""]];
    expect(await kontakte(alt.id)).toEqual(leer);
    expect(await kontakte((await kopiereMietvertragsentwurf(editor, alt.id)).id)).toEqual(leer);

    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    expect(await kontakte(id)).toEqual([["Anna Müller", "anna@example.com", "0170 1234567"], ["Jörg Weiß", "", ""]]);
    const stelle = (await holeMietvertragsentwurf(editor, id)).angaben.mieter.findIndex((m) => m.name === "Jörg Weiß");
    const joerg = (a: ReturnType<typeof leseAngaben>) => a.mieter[stelle];
    await speichere(id, 1, (a) => (vollstaendig(a), (joerg(a).email = "joerg@example")));
    const fehler = await erzeugeMietvertrag(editor, id, 2).catch((e) => e);
    expect((fehler as EingabeFehler).feldFehler).toMatchObject({ [`mieter.${stelle}.email`]: expect.stringMatching(/gültige E-Mail/) });
    await speichere(id, 2, (a) => (joerg(a).email = "joerg@example.com"));
    expect((await kontakte((await kopiereMietvertragsentwurf(editor, id)).id))[1]).toEqual(["Jörg Weiß", "joerg@example.com", ""]);
  });

  it("legt einen Entwurf mit Vorbelegung an (Eigentümer der Einheit vor den Angaben des Betreibers)", async () => {
    const { objekt, mv } = await bestand();
    await legeVermieterangabenAn(admin, VERMIETER);
    let e = await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id);
    expect(e.vorlageVersion).toBe(VORLAGE.version);
    expect(e.vermieterVorhanden).toBe(true);
    expect(e.vermieterQuelle).toBe("betreiber");
    expect(e.angaben.vermieter.name).toBe("Max Mustermann");
    expect(e.angaben.weitereVermieter).toEqual([]);
    expect(e.angaben.zahlung.iban).toBe("DE89 3704 0044 0532 0130 00");
    expect(e.angaben.mieter.map((m) => m.name)).toEqual(["Anna Müller", "Jörg Weiß"]);
    expect(e.angaben.mietsache).toMatchObject({ bezeichnung: "WE 3", strasse: "Seeweg 1", wohnflaeche: "65,5", zimmer: "2" });
    expect(e.angaben.miete.grundmiete).toBe("800,00");
    expect(e.angaben.betriebskosten.betrag).toBe("150,00");
    expect(e.angaben.kaution.betrag).toBe("2.400,00");
    expect(e.angaben.mietzeit.beginn).toBe("2027-02-01");

    // Zwei Eigentümer zu je 50 %: beide Vermieter, Konto vom ersten mit IBAN, beide Konten zur Wahl.
    const ohneKonto = await legeEigentuemerAn(admin, { name: "Objekt GmbH", anschrift: "Hafen 2, 20457 Hamburg" });
    const mitKonto = await legeEigentuemerAn(admin, { name: "Zora Zahl", anschrift: "Ring 3, 80331 München", iban: "DE02 1203 0000 0000 2020 51", kontoinhaber: "Zora Zahl" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [
      { eigentuemerId: ohneKonto.id, anteil: "50" },
      { eigentuemerId: mitKonto.id, anteil: "50" },
    ]);
    e = await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id);
    expect(e.vermieterQuelle).toBe("eigentuemer");
    expect(e.angaben.vermieter.name).toBe("Objekt GmbH");
    expect(e.angaben.weitereVermieter).toEqual([{ name: "Zora Zahl", anschrift: "Ring 3, 80331 München" }]);
    expect(e.angaben.zahlung).toMatchObject({ iban: "DE02 1203 0000 0000 2020 51", inhaber: "Zora Zahl" });
    expect(e.konten.map((k) => k.name)).toEqual(["Zora Zahl"]);
    expect((await listeMietvertraege(viewer, mv.id)).length).toBe(2);
  });

  it("Mietvertrag mit zwei Vermietern: das PDF nennt beide, jeder unterschreibt", async () => {
    const { objekt, mv } = await bestand();
    const a = await legeEigentuemerAn(admin, { name: "Erna Erst", anschrift: "Weg 1, 10115 Berlin", iban: "DE89 3704 0044 0532 0130 00" });
    const b = await legeEigentuemerAn(admin, { name: "Bodo Zweit", anschrift: "Weg 2, 10115 Berlin" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [
      { eigentuemerId: a.id, anteil: "50" },
      { eigentuemerId: b.id, anteil: "50" },
    ]);
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    await speichere(id, 1, vollstaendig);
    const d = await erzeugeMietvertrag(editor, id, 2);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: d.dokumentId as string } });
    const { text } = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    expect(text).toContain("Erna Erst, Weg 1, 10115 Berlin");
    expect(text).toContain("Bodo Zweit, Weg 2, 10115 Berlin");
    expect(text).toContain("nachfolgend gemeinsam „Vermieter“");
    expect(text).toContain("Vermieter 2");
    if (process.env.MIETVERTRAG_PDF_ZIEL) {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(process.env.MIETVERTRAG_PDF_ZIEL, await leseAbgelegteDatei(dok.sha256));
    }
  });

  it("Paket „nacharbeit3“: Anschrift und Konto der Einheit im Vertrag (Einheit → Objekt → Vermieter); erzeugter Vertrag bleibt, älterer Entwurf bekommt Hinweise", async () => {
    const { objekt, wohnung, mv } = await bestand();
    await legeVermieterangabenAn(admin, VERMIETER);
    const erna = await legeEigentuemerAn(admin, { name: "Erna Erst", anschrift: "Weg 1, 10115 Berlin" });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: erna.id, anteil: "100" }]);
    const neuerEntwurf = async () => holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id);
    // Eigentümerin ohne IBAN: Das Konto des Betreibers springt nicht ein
    const leer = await neuerEntwurf();
    expect(leer.angaben.zahlung).toMatchObject({ iban: "", inhaber: "Erna Erst" });
    expect([leer.konten, leer.kontoVerborgen]).toEqual([[], false]);
    // Konto des Wohnobjekts ohne Kontoinhaber: Die App rät ihn nicht
    await setzeBankverbindungAmOrt(admin, { wohnobjektId: objekt.id }, "0", { iban: "DE89370400440532013000" });
    expect((await neuerEntwurf()).angaben.zahlung).toMatchObject({ iban: "DE89 3704 0044 0532 0130 00", inhaber: "" });
    // Konto und Anschrift der Einheit gehen vor
    await setzeBankverbindungAmOrt(admin, { wohnungId: wohnung.id }, "0", { iban: "DE02120300000000202051", kontoinhaber: "Mietkonto WE 3", bank: "Beispielbank" });
    await db.wohnung.update({ where: { id: wohnung.id }, data: { anschriftStrasse: "Seeweg 1a", anschriftZusatz: "App. 3" } });
    const e = await neuerEntwurf();
    expect(e.angaben.mietsache).toMatchObject({ strasse: "Seeweg 1a, App. 3", plz: "12345", ort: "Berlin" });
    expect(e.angaben.zahlung).toMatchObject({ iban: "DE02 1203 0000 0000 2020 51", inhaber: "Mietkonto WE 3", bank: "Beispielbank" });
    expect(e.konten).toMatchObject([{ name: "Einheit WE 3", gilt: true }]);
    // der ältere Entwurf behält seine Angaben, liefert aber die heutigen dazu
    const alt = await holeMietvertragsentwurf(editor, leer.id);
    expect([alt.angaben.mietsache.strasse, alt.mietsacheHeute.strasse, alt.konten[0].gilt]).toEqual(["Seeweg 1", "Seeweg 1a, App. 3", true]);

    await speichere(e.id, 1, vollstaendig);
    const { dokumentId } = await erzeugeMietvertrag(editor, e.id, 2);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    const { text } = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    expect(text).toContain("Seeweg 1a, App. 3, 12345 Berlin");
    expect(text).toContain("DE02 1203 0000 0000 2020 51");
    expect(text).toContain("Mietkonto WE 3");
    expect(text).not.toContain("DE89");
    // spätere Änderungen an der Einheit ändern den erzeugten Vertrag nicht
    await db.wohnung.update({ where: { id: wohnung.id }, data: { anschriftStrasse: null, anschriftZusatz: null } });
    expect((await holeMietvertragsentwurf(editor, e.id)).angaben.mietsache.strasse).toBe("Seeweg 1a, App. 3");

    // Paket „kuendigung“: Die Kopie nimmt Anschrift und Konto neu aus der Einheit, alles Übrige aus dem Original
    await setzeBankverbindungAmOrt(admin, { wohnungId: wohnung.id }, "1", {});
    const kopie = await holeMietvertragsentwurf(editor, (await kopiereMietvertragsentwurf(editor, e.id)).id);
    expect(kopie.angaben.mietsache).toEqual({ ...e.angaben.mietsache, schluessel: [{ art: "Haustür", anzahl: "2" }], strasse: "Seeweg 1" });
    expect(kopie.angaben.zahlung).toEqual({ iban: "DE89 3704 0044 0532 0130 00", inhaber: "", bank: "", lastschrift: false });
    expect(kopie.angaben.zustand.art).toBe("UNRENOVIERT");
    // gar kein Konto hinterlegt: das von Hand eingetragene bleibt
    await setzeBankverbindungAmOrt(admin, { wohnobjektId: objekt.id }, "1", {});
    const ohneKonto = await holeMietvertragsentwurf(editor, (await kopiereMietvertragsentwurf(editor, e.id)).id);
    expect(ohneKonto.angaben.zahlung.inhaber).toBe("Mietkonto WE 3");
    expect((await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } })).sha256).toBe(dok.sha256);
  });

  it("ändern mit baseVersion, Konflikt, ungültige Angaben", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    expect(await speichere(id, 1, (a) => (a.sondervereinbarungen = "Garten"))).toEqual({ id, version: 2 });
    expect((await holeMietvertragsentwurf(editor, id)).angaben.sondervereinbarungen).toBe("Garten");
    await expect(speichere(id, 1, () => {})).rejects.toThrow(KonfliktFehler);
    const zuLang = await aendereMietvertragsentwurf(editor, id, 2, { angaben: { sondervereinbarungen: "x".repeat(5001) } }).catch((e) => e);
    expect((zuLang as EingabeFehler).feldFehler.sondervereinbarungen).toMatch(/5000/);
    await expect(aendereMietvertragsentwurf(editor, id, 2, { angaben: "{kaputt" })).rejects.toThrow(EingabeFehler);
    await expect(aendereMietvertragsentwurf(editor, "unbekannt", 1, { angaben: "{}" })).rejects.toThrow(NichtGefundenFehler);
  });

  it("erzeugen: prüft vollständig, legt das PDF als Dokument am Mietverhältnis ab und sperrt den Entwurf", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    // ohne Vermieter-Angaben und ohne Zustand: Fehler je Feld
    const fehler = await erzeugeMietvertrag(editor, id, 1).catch((e) => e);
    expect(fehler).toBeInstanceOf(EingabeFehler);
    expect(Object.keys((fehler as EingabeFehler).feldFehler)).toEqual(expect.arrayContaining(["vermieter.name", "zustand.art", "zahlung.iban"]));
    await speichere(id, 1, (a) => {
      vollstaendig(a);
      a.vermieter = { name: "Max Mustermann", anschrift: "Am Markt 1, 10115 Berlin", vertreter: "", email: "", telefon: "" };
      a.zahlung = { iban: "DE89370400440532013000", inhaber: "Max Mustermann", bank: "", lastschrift: false };
      a.sondervereinbarungen = "<script>alert(1)</script>";
    });
    await expect(erzeugeMietvertrag(editor, id, 1)).rejects.toThrow(KonfliktFehler);
    const { dokumentId } = await erzeugeMietvertrag(editor, id, 2);

    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    expect(dok).toMatchObject({ kategorie: "MIETVERTRAG", mietverhaeltnisId: mv.id, mimeTyp: "application/pdf", fuerMieter: false });
    expect(dok.titel).toBe("Mietvertrag Anna Müller, Jörg Weiß – WE 3");
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    const { text, seiten } = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    expect(seiten.length).toBeGreaterThan(3);
    expect(text).toContain("Anna Müller");
    expect(text).toContain("<script>alert(1)</script>");
    expect(await db.job.count({ where: { nutzlast: { path: ["objekt"], equals: dokumentId } } })).toBe(1);

    const e = await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id } });
    expect(e).toMatchObject({ status: "ERZEUGT", dokumentId, version: 3, vorlageVersion: VORLAGE.version });
    expect(e.erzeugtAm).not.toBeNull();
    expect((await db.auditLog.findMany({ where: { objektId: id }, orderBy: { zeitpunkt: "asc" } })).map((x) => x.aktion)).toEqual(["anlegen", "aendern", "erzeugen"]);

    // unveränderlich
    await expect(speichere(id, 3, () => {})).rejects.toThrow(RegelFehler);
    await expect(erzeugeMietvertrag(editor, id, 3)).rejects.toThrow(RegelFehler);
    await expect(verwerfeMietvertragsentwurf(editor, id)).rejects.toThrow(RegelFehler);

    // kopieren ergibt einen neuen Entwurf mit denselben Angaben
    const kopie = await kopiereMietvertragsentwurf(editor, id);
    const k = await holeMietvertragsentwurf(editor, kopie.id);
    expect(k.status).toBe("ENTWURF");
    expect(k.angaben).toEqual(leseAngaben(e.angaben));
    expect(angabenSchema.parse(k.angaben).sondervereinbarungen).toBe("<script>alert(1)</script>");

    // Wird das Dokument gelöscht, bleibt der erzeugte Entwurf ohne Verweis.
    await loescheDokument(admin, dokumentId);
    expect((await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id } })).dokumentId).toBeNull();
  });

  it("verwerfen und Löschsperre des Mietverhältnisses", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    await expect(loescheMietverhaeltnis(admin, mv.id)).rejects.toThrow(/1 Mietvertragsentwurf/);
    expect(await verwerfeMietvertragsentwurf(editor, id)).toEqual({ mietverhaeltnisId: mv.id });
    await expect(holeMietvertragsentwurf(editor, id)).rejects.toThrow(NichtGefundenFehler);
    await loescheMietverhaeltnis(admin, mv.id);
  });

  it("Rechte: VIEWER liest nur die Liste, Keys und VIEWER schreiben nicht", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    for (const a of [viewer, editorKey, adminKey]) {
      await expect(legeMietvertragsentwurfAn(a, mv.id)).rejects.toThrow(VerbotenFehler);
      await expect(holeMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
      await expect(aendereMietvertragsentwurf(a, id, 1, { angaben: "{}" })).rejects.toThrow(VerbotenFehler);
      await expect(erzeugeMietvertrag(a, id, 1)).rejects.toThrow(VerbotenFehler);
      await expect(kopiereMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
      await expect(verwerfeMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
    }
    expect(await listeMietvertraege(viewer, mv.id)).toHaveLength(1);
    expect(await db.mietvertragsentwurf.count()).toBe(1);
  });
});
