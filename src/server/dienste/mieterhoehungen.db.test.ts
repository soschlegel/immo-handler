// Paket „mieterhoehung“ (Datenbank): Art der Mietanpassung, Verlangen und Indexerklärung als PDF, Versand, Zustimmung, Übernahme,
// Staffeln mit Mietkonto, Dämpfung, Erinnerungen, Rechte. Legt die Beispiel-PDFs unter .agent-bilder/mieterhoehung ab.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, heute, plusJahre, plusTage } from "@/lib/datum";
import { fristenNachZugang } from "@/lib/mieterhoehung/regeln";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { mietanpassungAnlass } from "@/server/erinnerungen/anlaesse/mietanpassung";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { holeMietanpassung, legeStaffelnAn, setzeDaempfung, setzeMietanpassung } from "./mietanpassung";
import {
  erstelleIndexerklaerung,
  erstelleVerlangen,
  holeMieterhoehung,
  listeMieterhoehungen,
  nimmErhoehungErgebnisZurueck,
  pruefeMieterhoehung,
  setzeErhoehungErgebnis,
  uebernimmMieterhoehung,
  vermerkeErhoehungVersand,
} from "./mieterhoehungen";
import { legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { legeMietstufeAn, listeMietstufen, loescheMietstufe } from "./mietstufen";
import { legeEigentuemerAn } from "./eigentuemer";
import { hatTestDatenbank } from "./test-hilfe";
import { setzeVergleichsmiete } from "./vergleichsmiete";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const ein = datumZuEingabe;
const glatt = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Mieterhöhung (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-mieterhoehung-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function pdf(dokumentId: string, name?: string) {
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    const datei = await leseAbgelegteDatei(dok.sha256);
    if (name) {
      const ordner = join(process.cwd(), ".agent-bilder", "mieterhoehung");
      await mkdir(ordner, { recursive: true });
      await writeFile(join(ordner, name), datei);
    }
    return { dok, ...(await lesePdf(datei)) };
  }

  /** Einheit mit 80 m², Vergleichsmiete 9–13 € (Mittel 11 €), Mietverhältnis seit 2019 mit 800 € kalt + 190 € Vorauszahlung. */
  async function haus(p: { beginn?: string; kappung15?: boolean; art?: string } = {}) {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name: "Lindenhof", strasse: "Lindenallee 12", plz: "22041", ort: "Hamburg" });
    await setzeVergleichsmiete(ad, { wohnobjektId: objekt.id }, objekt.version, {
      vergleichsmieteVon: "9",
      vergleichsmieteBis: "13",
      vergleichsmieteMittel: "11",
      vergleichsmieteQuelle: "Mietspiegel Musterstadt 2026, Feld B 4",
      vergleichsmieteStand: "2026-04-01",
      vergleichsmieteBegruendung: "MIETSPIEGEL",
      kappungsgrenze15: p.kappung15 ? "ja" : "nein",
      kappungsgrenzeQuelle: p.kappung15 ? "der Kappungsgrenzenverordnung Musterland" : "",
    });
    const wohnung = await legeWohnungAn(ad, objekt.id, { bezeichnung: "WE 3", wohnflaecheQm: "80", art: p.art });
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: p.beginn ?? "2019-01-01", kaltmiete: "800", nebenkostenVorauszahlung: "190", mieter: [{ name: "Erika Muster", anrede: "FRAU" }] });
    return { ad, ed: n.editor.sitzung, objekt, wohnung, mv };
  }
  const eigentuemer = async (namen: string[], wohnobjektId: string) => {
    for (const name of namen) {
      const e = await legeEigentuemerAn(n.admin.sitzung, { name, personenart: "PERSON", anschrift: "Ahornweg 3\n20095 Hamburg", email: "vermieter@example.com" });
      await db.eigentumsanteil.create({ data: { eigentuemerId: e.id, wohnobjektId, anteilProzent: 100 / namen.length } });
    }
  };

  it("Verlangen: prüfen, PDF, Versand mit Zugang, Zustimmung legt die Stufe an; vorher bleibt die Miete", async () => {
    const { ed, mv, objekt } = await haus();
    await eigentuemer(["Vera Beispiel"], objekt.id);
    const h = heute();
    const p = await pruefeMieterhoehung(n.viewer.sitzung, mv.id, { neueMiete: "900" });
    expect(p).toMatchObject({ verfahren: "VERGLEICHSMIETE", ergebnis: { bisherCent: 80_000, hoechstCent: 88_000, massgeblich: "vergleichsmiete" }, einwaende: [{ feld: "neueMiete" }] });
    expect(await db.mieterhoehung.count()).toBe(0);

    expect(((await fehlerVon(erstelleVerlangen(ed, mv.id, { neueMiete: "880,01", begruendung: "MIETSPIEGEL" }))) as EingabeFehler).feldFehler.neueMiete).toContain("880,00");
    const v = await erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL", einordnung: "Baujahr 1994, mittlere Wohnlage" });
    const datei = await pdf(v.dokumentId, "verlangen-mietspiegel-ich.pdf");
    expect(datei.dok).toMatchObject({ mietverhaeltnisId: mv.id, kategorie: "KORRESPONDENZ", fuerMieter: false });
    const t = glatt(datei.text);
    for (const x of ["Mieterhöhungsverlangen", "Sehr geehrte Frau Muster,", "880,00 €", "11,00 €", "Zustimmung zur Mieterhöhung", "Ort, Datum"]) expect(t).toContain(x);
    expect(t).not.toMatch(/\b(wir|uns)\b|Mustertext/i);

    let m = await holeMieterhoehung(ed, v.id);
    expect(m).toMatchObject({ art: "VERGLEICHSMIETE", bisherCent: 80_000, neuCent: 88_000, ergebnis: null, zugangAngenommen: plusTage(h, 3), ...fristenNachZugang(plusTage(h, 3)) });
    const uebernahme = { zustimmungAm: ein(h), gueltigAb: ein(m.wirksamAb), kaltmiete: "860", stufeAnlegen: "ja" };
    expect(await fehlerVon(uebernimmMieterhoehung(ed, v.id, m.version, uebernahme))).toBeInstanceOf(RegelFehler);

    // Zugang einen Monat später als angenommen: Fristen folgen, mit Hinweis
    const zugang = plusTage(h, 40);
    const versand = await vermerkeErhoehungVersand(ed, v.id, m.version, { versendetAm: ein(h), versandWeg: "POST", zugangAm: ein(zugang) });
    expect(versand.mieterhoehung).toMatchObject({ zugangAm: zugang, ...fristenNachZugang(zugang) });
    expect(versand.hinweise.join()).toContain("Nach dem Zugang gilt die neue Miete ab");
    m = versand.mieterhoehung;
    expect(await listeMietstufen(ed, mv.id)).toHaveLength(1);

    expect(await fehlerVon(uebernimmMieterhoehung(ed, v.id, m.version - 1, uebernahme))).toBeInstanceOf(KonfliktFehler);
    expect(((await fehlerVon(uebernimmMieterhoehung(ed, v.id, m.version, { ...uebernahme, zustimmungAm: "" }))) as EingabeFehler).feldFehler.zustimmungAm).toBeTruthy();
    const r = await uebernimmMieterhoehung(ed, v.id, m.version, { ...uebernahme, gueltigAb: ein(m.wirksamAb) });
    expect(r.mieterhoehung).toMatchObject({ ergebnis: "ZUGESTIMMT", ergebnisAm: h, mietstufeId: expect.any(String) });
    const stufen = await listeMietstufen(ed, mv.id);
    expect(stufen[1]).toMatchObject({ gueltigAb: m.wirksamAb, kaltmieteCent: 86_000, nebenkostenVorauszahlungCent: 19_000, grund: "VERGLEICHSMIETE" });
    // heute gilt weiter die alte Miete
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id } })).kaltmieteCent).toBe(80_000);
    expect(await fehlerVon(uebernimmMieterhoehung(ed, v.id, m.version + 1, uebernahme))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(nimmErhoehungErgebnisZurueck(ed, v.id, m.version + 1))).toBeInstanceOf(RegelFehler);
    // Ist die Stufe gelöscht, lässt sich das Ergebnis zurücknehmen.
    await loescheMietstufe(ed, stufen[1].id);
    expect(await nimmErhoehungErgebnisZurueck(ed, v.id, m.version + 1)).toMatchObject({ ergebnis: null, ergebnisAm: null, mietstufeId: null });
    expect(await fehlerVon(loescheMietverhaeltnis(n.admin.sitzung, mv.id))).toBeInstanceOf(RegelFehler);
    const aktionen = (await db.auditLog.findMany({ where: { objektArt: "Mieterhoehung", objektId: v.id }, orderBy: { zeitpunkt: "asc" } })).map((a) => a.aktion);
    expect(aktionen).toEqual(expect.arrayContaining(["anlegen", "exportieren", "versendet", "zustimmung", "ergebnis-zuruecknehmen"]));
  });

  it("Verlangen mit drei Vergleichswohnungen (Wir-Form), ohne eingetragene Vergleichsmiete; Anschriften nur im PDF", async () => {
    const { ad, ed, mv, objekt } = await haus();
    await eigentuemer(["Vera Beispiel", "Max Beispiel"], objekt.id);
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: objekt.id } });
    await setzeVergleichsmiete(ad, { wohnobjektId: o.id }, o.version, { vergleichsmieteVon: "", vergleichsmieteBis: "", vergleichsmieteMittel: "", vergleichsmieteQuelle: "" });
    expect(await fehlerVon(erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" }))).toBeInstanceOf(RegelFehler);
    const wohnung = (i: number) => ({ anschrift: `Rosenweg ${i}, 2. OG links, 22041 Hamburg`, flaeche: "78,5", mieteJeQm: "11,20" });
    const eingabe = { neueMiete: "880", begruendung: "VERGLEICHSWOHNUNGEN", vergleichswohnungen: [wohnung(4), wohnung(6), { ...wohnung(8), flaeche: "" }] };
    expect(Object.keys(((await fehlerVon(erstelleVerlangen(ed, mv.id, eingabe))) as EingabeFehler).feldFehler)).toEqual(["vergleichswohnungen.2.flaeche"]);
    const v = await erstelleVerlangen(ed, mv.id, { ...eingabe, vergleichswohnungen: [wohnung(4), wohnung(6), wohnung(8)] });
    const t = glatt((await pdf(v.dokumentId, "verlangen-vergleichswohnungen-wir.pdf")).text);
    expect(t).toContain("Rosenweg 8, 2. OG links, 22041 Hamburg: 78,50 m², 11,20 € je m²");
    expect(t).not.toMatch(/\b(ich bitte|mir)\b/i);
    expect(JSON.stringify((await holeMieterhoehung(ed, v.id)).grundlage)).not.toContain("Rosenweg");
    expect(JSON.stringify(await db.auditLog.findMany({ where: { objektId: v.id } }))).not.toContain("Rosenweg");
  });

  it("zu früh, fehlende Fläche, falsches Datum, Stellplatz, Index- und Staffelmiete: kein Verlangen", async () => {
    const jung = await haus({ beginn: ein(plusTage(heute(), -100)) });
    const e = (await fehlerVon(erstelleVerlangen(jung.ed, jung.mv.id, { neueMiete: "850", begruendung: "MIETSPIEGEL" }))) as EingabeFehler;
    expect(e.feldFehler.zugang).toContain("§ 558 Abs. 1 BGB");
    const { ed, mv, wohnung } = await haus();
    expect(((await fehlerVon(erstelleVerlangen(ed, mv.id, { neueMiete: "850", begruendung: "MIETSPIEGEL", datum: "2026-12-10", zugang: "2026-12-09" }))) as EingabeFehler).feldFehler.zugang).toBeTruthy();
    await db.wohnung.update({ where: { id: wohnung.id }, data: { wohnflaecheQm: null } });
    expect(String(await fehlerVon(erstelleVerlangen(ed, mv.id, { neueMiete: "850", begruendung: "MIETSPIEGEL" })))).toContain("Wohnfläche");
    await setzeMietanpassung(ed, mv.id, 0, { art: "STAFFELMIETE" });
    expect(String(await fehlerVon(erstelleVerlangen(ed, mv.id, { neueMiete: "850", begruendung: "MIETSPIEGEL" })))).toContain("§ 557a");
    expect(await pruefeMieterhoehung(ed, mv.id, {})).toMatchObject({ verfahren: "KEINES", ergebnis: null });
    const platz = await haus({ art: "STELLPLATZ" });
    expect((await holeMietanpassung(ed, platz.mv.id)).ausschluss558).toContain("Wohnraum");
    expect(await db.mieterhoehung.count()).toBe(0);
  });

  it("Ablehnung und Rückzug ändern die Miete nicht", async () => {
    const { ed, mv } = await haus();
    const a = await erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" });
    expect(await fehlerVon(setzeErhoehungErgebnis(ed, a.id, 1, { ergebnis: "ABGELEHNT", datum: ein(heute()) }))).toBeInstanceOf(RegelFehler);
    await vermerkeErhoehungVersand(ed, a.id, 1, { versendetAm: ein(heute()), versandWeg: "PERSOENLICH" });
    expect(await setzeErhoehungErgebnis(ed, a.id, 2, { ergebnis: "ABGELEHNT", datum: ein(heute()) })).toMatchObject({ ergebnis: "ABGELEHNT" });
    const b = await erstelleVerlangen(ed, mv.id, { neueMiete: "870", begruendung: "MIETSPIEGEL" });
    await setzeErhoehungErgebnis(ed, b.id, 1, { ergebnis: "ZURUECKGEZOGEN", datum: ein(heute()) });
    expect(await fehlerVon(vermerkeErhoehungVersand(ed, b.id, 2, { versendetAm: ein(heute()), versandWeg: "POST" }))).toBeInstanceOf(RegelFehler);
    expect(await listeMietstufen(ed, mv.id)).toHaveLength(1);
  });

  const STAND = { art: "INDEXMIETE", indexMonat: "11.2025", indexWert: "100,0", indexBasisjahr: "2020" };
  const NEU = { indexMonat: "11.2026", indexWert: "108,0", indexBasisjahr: "2020" };

  it("Indexmiete: ungedämpft, Übernahme schreibt Miete und Indexstand fort, Zurücknehmen stellt ihn wieder her", async () => {
    const { ed, mv, objekt } = await haus({ kappung15: true });
    await eigentuemer(["Vera Beispiel", "Max Beispiel"], objekt.id);
    expect(((await fehlerVon(setzeMietanpassung(ed, mv.id, 0, { ...STAND, indexWert: "" }))) as EingabeFehler).feldFehler.indexWert).toContain("zusammen");
    await setzeMietanpassung(ed, mv.id, 0, STAND);
    expect(await fehlerVon(setzeMietanpassung(ed, mv.id, 0, STAND))).toBeInstanceOf(KonfliktFehler);
    expect(((await fehlerVon(erstelleIndexerklaerung(ed, mv.id, { ...NEU, indexBasisjahr: "2025" }))) as EingabeFehler).feldFehler.indexBasisjahr).toContain("rechnet nicht um");

    const v = await erstelleIndexerklaerung(ed, mv.id, NEU);
    expect(v.neuCent).toBe(86_400);
    const t = glatt((await pdf(v.dokumentId, "indexerklaerung-ungedaempft-wir.pdf")).text);
    for (const x of ["November 2026", "2020 = 100", "864,00 €", "64,00 €", "wir passen"]) expect(t).toContain(x);
    expect(await fehlerVon(uebernimmMieterhoehung(ed, v.id, 1, { gueltigAb: "2027-03-01", kaltmiete: "864" }))).toBeInstanceOf(RegelFehler);
    const { mieterhoehung: m } = await vermerkeErhoehungVersand(ed, v.id, 1, { versendetAm: ein(heute()), versandWeg: "EMAIL" });
    expect(m).toMatchObject({ fristBis: null, zugangAm: null });
    const r = await uebernimmMieterhoehung(ed, v.id, m.version, { gueltigAb: ein(m.wirksamAb), kaltmiete: "864" });
    expect(r.mieterhoehung.ergebnis).toBe("UEBERNOMMEN");
    expect((await listeMietstufen(ed, mv.id))[1]).toMatchObject({ kaltmieteCent: 86_400, grund: "INDEX", nebenkostenVorauszahlungCent: 19_000 });
    expect((await holeMietanpassung(ed, mv.id)).index).toEqual({ monat: new Date("2026-11-01"), wertZehntel: 1_080, basisjahr: 2020 });

    await loescheMietstufe(ed, r.mieterhoehung.mietstufeId!);
    await nimmErhoehungErgebnisZurueck(ed, v.id, r.mieterhoehung.version);
    expect((await holeMietanpassung(ed, mv.id)).index?.wertZehntel).toBe(1_000);
  });

  it("Dämpfung: erst mit Datum in den Einstellungen und nur im Gebiet; über zwölf Monate je Jahr mit den Zwischenständen", async () => {
    const { ad, ed, mv, objekt } = await haus({ kappung15: true });
    await eigentuemer(["Vera Beispiel"], objekt.id);
    await setzeMietanpassung(ed, mv.id, 0, STAND);
    expect(await fehlerVon(setzeDaempfung(ed, { daempfungAb: "2026-12-24" }))).toBeInstanceOf(VerbotenFehler);
    const pruefe = async (p = {}) => (await pruefeMieterhoehung(ed, mv.id, { ...NEU, ...p })) as { ergebnis: { neuCent: number; daempfung: string }; hinweise: string[] };
    expect((await pruefe()).ergebnis).toMatchObject({ neuCent: 86_400, daempfung: "aus" });
    expect((await pruefe()).hinweise[0]).toContain("noch nicht verkündet");
    await setzeDaempfung(ad, { daempfungAb: ein(plusTage(heute(), 4)) });
    expect((await pruefe()).ergebnis.daempfung).toBe("vor-stichtag");
    await setzeDaempfung(ad, { daempfungAb: ein(plusTage(heute(), 3)) });
    expect((await pruefe()).ergebnis).toMatchObject({ neuCent: 84_400, daempfung: "angewendet" });
    const v = await erstelleIndexerklaerung(ed, mv.id, NEU);
    expect(glatt((await pdf(v.dokumentId, "indexerklaerung-gedaempft-ich.pdf")).text)).toContain("844,00 €");

    const lang = { ...NEU, indexMonat: "12.2026" };
    expect(((await fehlerVon(erstelleIndexerklaerung(ed, mv.id, lang))) as EingabeFehler).feldFehler.indexZwischenwerte).toContain("November 2026");
    // Prüfen (auch REST/MCP): ohne Zwischenstand keine Miete, mit ihm dieselbe wie im Schreiben
    const ohne = await pruefe({ indexMonat: "12.2026" });
    expect(ohne).toMatchObject({ ergebnis: { neuCent: null, ungedaempftCent: 86_400 }, fehlendeIndexstaende: ["2026-11"] });
    expect(ohne.hinweise.join(" ")).toContain("Es fehlen: November 2026.");
    const mit = await pruefe({ indexMonat: "12.2026", indexZwischenwerte: [{ monat: "2026-11", wert: "108,0" }] });
    expect(mit).toMatchObject({ ergebnis: { neuCent: 84_400, daempfung: "angewendet" }, fehlendeIndexstaende: [] });
    expect(mit.hinweise.join(" ")).toContain("Annahme der App");
    // 100,0 → 108,0 im vollen Jahr (5,5 %), danach unverändert
    const je = await erstelleIndexerklaerung(ed, mv.id, { ...lang, indexZwischenwerte: [{ monat: "2026-11-01", wert: "108,0" }] });
    expect(je.neuCent).toBe(84_400);
    expect(glatt((await pdf(je.dokumentId, "indexerklaerung-je-jahr-ich.pdf")).text)).toContain("Je Jahr einzeln gerechnet");
    expect((await db.mieterhoehung.findUniqueOrThrow({ where: { id: je.id } })).grundlage).toMatchObject({ zwischenwerte: [{ monat: "2026-11-01", wertZehntel: 1_080 }] });
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: objekt.id } });
    await setzeVergleichsmiete(ad, { wohnobjektId: o.id }, o.version, { kappungsgrenze15: "nein" });
    expect((await pruefe()).ergebnis).toMatchObject({ neuCent: 86_400, daempfung: "kein-gebiet" });
    await setzeDaempfung(ad, { daempfungAb: "" });
    expect((await holeMietanpassung(ed, mv.id)).daempfungAb).toBeNull();
  });

  it("Staffeln: künftige Stufen, alle oder keine, Warnung blockiert nicht, Vorauszahlung zieht mit, Mietkonto erst ab Datum", async () => {
    const h = heute();
    const erster = (monate: number) => new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + monate, 1));
    const { ed, mv } = await haus({ beginn: ein(erster(-3)) });
    await setzeMietanpassung(ed, mv.id, 0, { art: "STAFFELMIETE" });
    const e = (await fehlerVon(legeStaffelnAn(ed, mv.id, { staffeln: [{ gueltigAb: ein(erster(9)), kaltmiete: "820" }, { gueltigAb: ein(erster(9)), kaltmiete: "840" }] }))) as EingabeFehler;
    expect(Object.keys(e.feldFehler)).toEqual(["staffeln.1.gueltigAb"]);
    expect(await listeMietstufen(ed, mv.id)).toHaveLength(1);
    const r = await legeStaffelnAn(ed, mv.id, { staffeln: [{ gueltigAb: ein(erster(20)), kaltmiete: "840" }, { gueltigAb: "", kaltmiete: "" }, { gueltigAb: ein(erster(9)), kaltmiete: "820" }] });
    expect(r).toMatchObject({ angelegt: 2, warnungen: [expect.stringContaining("§ 557a Abs. 2 BGB")] });
    expect((await holeMietanpassung(ed, mv.id)).naechsteStaffeln.map((s) => s.kaltmieteCent)).toEqual([82_000, 84_000]);

    // Neue Vorauszahlung vor den Staffeln gilt auch in ihnen weiter.
    await legeMietstufeAn(ed, mv.id, { gueltigAb: ein(erster(1)), kaltmiete: "800", nebenkostenVorauszahlung: "210", grund: "BETRIEBSKOSTEN" });
    expect((await listeMietstufen(ed, mv.id)).map((x) => x.nebenkostenVorauszahlungCent)).toEqual([19_000, 21_000, 21_000, 21_000]);

    const konto = async (stichtag: Date) => (await ladeMietkonten([mv.id], { stichtag })).get(mv.id)!;
    expect(new Set((await konto(plusTage(erster(9), -1))).posten.map((x) => x.kaltmieteCent))).toEqual(new Set([80_000]));
    expect((await konto(erster(9))).posten.at(-1)).toMatchObject({ kaltmieteCent: 82_000, nebenkostenCent: 21_000 });
    expect(stufeAm(await listeMietstufen(ed, mv.id), h)?.kaltmieteCent).toBe(80_000);
  });

  it("Erinnerungen: Zustimmungsfrist, Indexübernahme und nächste Staffel mit Vorlauf", async () => {
    const h = heute();
    const { ed, mv } = await haus();
    const finde = async (tag: Date) => (await mietanpassungAnlass.finde({ sicht: await ladeSicht(ed), heute: tag, lauf: {} } as Parameters<typeof mietanpassungAnlass.finde>[0])).funde.map((f) => [f.anlass, f.daten]);
    const v = await erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" });
    expect(await finde(plusTage(v.fristBis!, 1))).toEqual([]);
    await vermerkeErhoehungVersand(ed, v.id, 1, { versendetAm: ein(h), versandWeg: "POST" });
    expect(await finde(plusTage(v.fristBis!, -15))).toEqual([]);
    expect(await finde(plusTage(v.fristBis!, -14))).toEqual([["mieterhoehung-frist", { abgelaufen: 0 }]]);
    expect(await finde(plusTage(v.fristBis!, 1))).toEqual([["mieterhoehung-frist", { abgelaufen: 1 }]]);
    await setzeErhoehungErgebnis(ed, v.id, 2, { ergebnis: "ZURUECKGEZOGEN", datum: ein(h) });
    expect(await finde(plusTage(v.fristBis!, 1))).toEqual([]);

    const ab = plusJahre(h, 1);
    await legeStaffelnAn(ed, mv.id, { staffeln: [{ gueltigAb: ein(ab), kaltmiete: "820" }] });
    expect(await finde(plusTage(ab, -31))).toEqual([]);
    expect(await finde(plusTage(ab, -30))).toEqual([["staffel", { neuCent: 82_000 }]]);
    expect(await finde(ab)).toEqual([]);
    await setzeMietanpassung(ed, mv.id, 0, STAND);
    const i = await erstelleIndexerklaerung(ed, mv.id, NEU);
    await vermerkeErhoehungVersand(ed, i.id, 1, { versendetAm: ein(h), versandWeg: "POST" });
    expect(await finde(plusTage(i.wirksamAb, -14))).toEqual([["index-uebernehmen", { neuCent: 86_400 }]]);
  });

  it("nur Menschen in der Web-Sitzung ab Bearbeiter ändern; Lesen und Prüfen geht auch per Key", async () => {
    const { ed, mv } = await haus();
    const key: Akteur = { ...ed, art: "key", scope: "WRITE", keyPraefix: "immo_test" } as Akteur;
    const v = await erstelleVerlangen(ed, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" });
    for (const a of [key, n.viewer.sitzung]) {
      for (const versuch of [
        erstelleVerlangen(a, mv.id, { neueMiete: "880", begruendung: "MIETSPIEGEL" }),
        erstelleIndexerklaerung(a, mv.id, NEU),
        setzeMietanpassung(a, mv.id, 0, STAND),
        legeStaffelnAn(a, mv.id, { staffeln: [{ gueltigAb: "2030-01-01", kaltmiete: "900" }] }),
        vermerkeErhoehungVersand(a, v.id, 1, { versendetAm: ein(heute()), versandWeg: "POST" }),
        uebernimmMieterhoehung(a, v.id, 1, { zustimmungAm: ein(heute()), gueltigAb: "2030-01-01", kaltmiete: "880" }),
        setzeErhoehungErgebnis(a, v.id, 1, { ergebnis: "ZURUECKGEZOGEN", datum: ein(heute()) }),
        nimmErhoehungErgebnisZurueck(a, v.id, 1),
      ])
        expect(await fehlerVon(versuch)).toBeInstanceOf(VerbotenFehler);
      expect(await listeMieterhoehungen(a, mv.id)).toHaveLength(1);
      expect((await pruefeMieterhoehung(a, mv.id, {})).verfahren).toBe("VERGLEICHSMIETE");
    }
  });
});
