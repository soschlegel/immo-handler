// Paket „kaufrechner“: Kaufkandidaten und verworfene Objekte samt Einheit, Mietverhältnis, Buchung, Darlehen,
// Grundsteuer, Dokument und Kontakt tauchen in keiner Auswertung auf (Baustein `src/server/access/bestand.ts`):
// Übersicht, Listen in der Vorgabe, Finanzen-Summen, Steuer-Report, Jahresmappe, Gmail-Adresssuche und Auswahllisten
// (dort nur mit „auch Kandidaten“). Die Suche findet sie, gekennzeichnet.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { db } from "@/server/db";
import type { Blatt } from "./blatt";
import { holeBestandSummen } from "./bestand-wirkung";
import { listeUnterlagenlisten } from "./unterlagen";
import { suchAdressen } from "@/server/gmail/adressen";
import { listeOffeneAbrechnungen } from "./abrechnungen";
import { aufgabenAuswahl } from "./aufgaben";
import { THEMEN } from "@/lib/auswertungen/wahl";
import { auswertungsOrte, ladeAuswertung } from "./auswertungen";
import { belegBereiche, belegJahre, ladeJahresmappe } from "./belege";
import { legeBuchungAn, listeBuchungen } from "./buchungen";
import { legeDarlehenAn, listeDarlehen } from "./darlehen";
import { legeAbschreibungAn, listeAbschreibungen } from "./abschreibungen";
import { listeOrte } from "./dokumente";
import { finanzAuswahl } from "./finanz-auswahl";
import { legeGrundsteuerAn, listeGrundsteuer } from "./grundsteuer";
import { listeAdressbuch } from "./adressbuch";
import { legeKontaktAn } from "./kontakte";
import { legeMietverhaeltnisAn, listeMietverhaeltnisse } from "./mietverhaeltnisse";
import { holeMietkonto, listeMietrueckstaende, mietkontenKurz } from "./mietkonto";
import { nebenkostenFristen } from "./nebenkosten-fristen";
import { ladeSteuerReport } from "./steuer-report";
import { suche } from "./suche";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { ladeKennzahlen } from "./uebersicht";
import { holeEinrichtung } from "./einrichtung";
import { aendereWohnobjekt, legeWohnobjektAn, listeWohnobjekte } from "./wohnobjekte";
import { legeWohnungAn, listeWohnungen, listeWohnungenMitMietern } from "./wohnungen";

async function legeObjektMitAllemAn(name: string, status?: string) {
  const objekt = await legeWohnobjektAn(editor, { name, strasse: "Weg 1", plz: "12345", ort: "Berlin", ...(status ? { status } : {}) });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: `${name} WE 1`, wohnflaecheQm: "50" });
  const mv = await legeMietverhaeltnisAn(editor, wohnung.id, {
    beginn: "2024-01-01",
    kaltmiete: "700",
    nebenkostenVorauszahlung: "100",
    mieter: [{ name: `Mieter ${name}`, email: `mieter.${name.toLowerCase()}@example.com` }],
  });
  const buchung = await legeBuchungAn(editor, { wohnungId: wohnung.id, art: "EINNAHME", kategorie: "MIETE", betrag: "700", datum: "2025-03-01", beschreibung: `Miete ${name}` });
  await legeDarlehenAn(editor, { ort: `wohnobjekt:${objekt.id}`, bank: `Bank ${name}`, betrag: "100.000" });
  await legeGrundsteuerAn(editor, { wohnungId: wohnung.id, jahr: "2025", betrag: "300" });
  // Paket „steuer“: Abschreibung und Wirtschaftsplan
  await legeAbschreibungAn(editor, { wohnungId: wohnung.id, bezeichnung: `Kauf ${name}`, bemessung: "100000", satz: "2", beginn: "2024-01-01" });
  await db.ruecklagenplan.create({ data: { wohnungId: wohnung.id, jahr: 2025, zufuehrungCent: 100 } });
  await legeKontaktAn(editor, { rolle: "SONSTIGE", name: `Makler ${name}`, email: `makler.${name.toLowerCase()}@example.com`, wohnobjektId: objekt.id });
  const dokument = await db.dokument.create({
    data: { titel: `Exposé ${name}`, kategorie: "RECHNUNG", datum: new Date(Date.UTC(2025, 2, 1)), dateiname: "e.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: `${name}`.padEnd(64, "0"), wohnungId: wohnung.id },
  });
  await db.abrechnung.create({
    data: { art: "HAUSGELD", jahr: 2025, zeitraumVon: new Date(Date.UTC(2025, 0, 1)), zeitraumBis: new Date(Date.UTC(2025, 11, 31)), wohnungId: wohnung.id, status: "ERHALTEN" },
  });
  return { objekt, wohnung, mv, buchung, dokument };
}

const json = (x: unknown) => JSON.stringify(x);

describe.skipIf(!hatTestDatenbank)("Kaufkandidaten bleiben aus den Auswertungen (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kandidaten-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Kandidat und verworfenes Objekt zählen nirgends mit; Filter und Umschalter zeigen sie", async () => {
    const bestand = await legeObjektMitAllemAn("Lindenhof");
    const kandidat = await legeObjektMitAllemAn("Kandidat", "KAUFINTERESSE");
    const verworfen = await legeObjektMitAllemAn("Verworfen", "ZU_PRUEFEN");
    await aendereWohnobjekt(editor, verworfen.objekt.id, 1, { ...verworfen.objekt, plz: "12345", status: "VERWORFEN" });
    const fremd = [kandidat, verworfen];
    const ohneFremde = (text: string) => fremd.every((f) => !text.includes(f.objekt.id) && !text.includes(f.wohnung.id) && !text.includes(f.buchung.id) && !text.includes(f.dokument.id));

    // Übersicht
    expect(await ladeKennzahlen(viewer)).toMatchObject({ wohnobjekte: 1, wohnungen: 1, vermietet: 1, kaltmieteCent: 70_000 });
    const offen = await listeOffeneAbrechnungen(viewer);
    expect(offen.gesamt).toBe(1);
    // Paket „einstieg“: Liste „Was noch fehlt“ und erster Tag nur mit dem Bestand
    const einrichtung = await holeEinrichtung(viewer);
    expect(ohneFremde(json(einrichtung))).toBe(true);
    expect(json(einrichtung)).toContain(bestand.mv.id);

    // Listen in der Vorgabe; Filter
    expect((await listeWohnobjekte(viewer)).map((w) => w.id)).toEqual([bestand.objekt.id]);
    expect((await listeWohnobjekte(viewer, "kandidaten")).map((w) => w.id)).toEqual([kandidat.objekt.id]);
    expect((await listeWohnobjekte(viewer, "verworfen")).map((w) => w.id)).toEqual([verworfen.objekt.id]);
    expect(await listeWohnobjekte(viewer, "alle")).toHaveLength(3);
    expect((await listeWohnungenMitMietern(viewer)).map((w) => w.id)).toEqual([bestand.wohnung.id]);
    expect((await listeWohnungen(viewer)).map((w) => w.id)).toEqual([bestand.wohnung.id]);
    expect((await listeWohnungen(viewer, { wohnobjektId: kandidat.objekt.id })).map((w) => w.id)).toEqual([kandidat.wohnung.id]);
    expect((await listeMietverhaeltnisse(viewer)).map((m) => m.id)).toEqual([bestand.mv.id]);
    expect((await listeMietverhaeltnisse(viewer, { status: "kandidaten" })).map((m) => m.id)).toEqual([kandidat.mv.id]);

    // Finanzen: Summen, Darlehen, Grundsteuer (am Ort des Kandidaten weiter sichtbar)
    const buchungen = await listeBuchungen(viewer);
    expect(buchungen.eintraege.map((b) => b.id)).toEqual([bestand.buchung.id]);
    expect(json(buchungen)).toContain("70000");
    expect(ohneFremde(json(buchungen))).toBe(true);
    expect((await listeBuchungen(viewer, { ort: { art: "wohnung", id: kandidat.wohnung.id } })).eintraege).toHaveLength(1);
    expect((await listeDarlehen(viewer)).map((d) => d.bank)).toEqual(["Bank Lindenhof"]);
    expect((await listeGrundsteuer(viewer)).map((g) => g.wohnungId)).toEqual([bestand.wohnung.id]);
    // Seitenweise (REST/MCP, Paket „pflege3“): gezählt mit derselben Bedingung, Kandidaten zählen nicht mit.
    for (const [name, lade] of [
      ["Wohnungen", (bl: Blatt) => listeWohnungen(viewer, {}, bl)],
      ["Mietverhältnisse", (bl: Blatt) => listeMietverhaeltnisse(viewer, {}, bl)],
      ["Darlehen", (bl: Blatt) => listeDarlehen(viewer, {}, bl)],
      ["Grundsteuer", (bl: Blatt) => listeGrundsteuer(viewer, {}, bl)],
      ["Abschreibungen", (bl: Blatt) => listeAbschreibungen(viewer, {}, bl)],
    ] as const) {
      const blatt: Blatt = { offset: 0, anzahl: 1 };
      const seite = await lade(blatt);
      expect([name, blatt.gesamt, seite.length]).toEqual([name, 1, 1]);
      expect(ohneFremde(json(seite))).toBe(true);
    }

    // Steuer-Report und Jahresmappe
    const report = json(await ladeSteuerReport(admin, 2025));
    expect(report).toContain(bestand.wohnung.id);
    // Paket „steuer“: die AfA des Bestands ist drin, die des Kandidaten nicht
    expect(report).toContain("AfA Kauf Lindenhof");
    expect(ohneFremde(report)).toBe(true);
    // Paket „auswertungen“
    for (const thema of THEMEN) {
      const auswertung = json(await ladeAuswertung(viewer, { thema, von: 2024, bis: 2025, ort: null, eigentuemerId: null }));
      expect(auswertung, thema).toContain(thema === "ausgaben" ? "kategorien" : "Lindenhof");
      expect(ohneFremde(auswertung), thema).toBe(true);
    }
    expect((await auswertungsOrte(viewer)).map((o) => o.id)).toEqual([bestand.objekt.id]);
    const mappe = json(await ladeJahresmappe(viewer, { jahr: 2025, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null }));
    expect(mappe).toContain(bestand.buchung.id);
    expect(ohneFremde(mappe)).toBe(true);
    expect((await belegBereiche(viewer)).map((o) => o.id)).toEqual([bestand.objekt.id]);
    expect(await belegJahre(viewer, { art: "gesamt" }, "steuerlich")).toEqual([2025]);

    // Paket „kontakte“: Adressbuch in der Vorgabe nur Bestand, mit `kandidaten` alle
    const buch = await listeAdressbuch(viewer);
    expect(buch.eintraege.map((e) => e.anzeige).sort()).toEqual(["Makler Lindenhof", "Mieter Lindenhof"]);
    expect((await listeAdressbuch(viewer, { kandidaten: true })).gesamt).toBe(6);

    // Gmail-Adresssuche: Makler und Mieter am Kandidaten holen keine Post
    const adressen = (await suchAdressen([], null)).map((a) => a.adresse);
    expect(adressen).toEqual(expect.arrayContaining(["makler.lindenhof@example.com", "mieter.lindenhof@example.com"]));
    expect(adressen.filter((a) => a.includes("kandidat") || a.includes("verworfen"))).toEqual([]);

    // Auswahllisten: Vorgabe Bestand, mit Umschalter auch Kandidaten (verworfene nie)
    const orte = await listeOrte(viewer);
    expect(orte.objekte.map((o) => o.id)).toEqual([bestand.objekt.id]);
    expect(orte.wohnungen.map((o) => o.id)).toEqual([bestand.wohnung.id]);
    expect(orte.mvs.map((o) => o.id)).toEqual([bestand.mv.id]);
    const orteAuch = await listeOrte(viewer, { auchKandidaten: true });
    expect(orteAuch.objekte.map((o) => o.id).sort()).toEqual([bestand.objekt.id, kandidat.objekt.id].sort());
    const finanz = await finanzAuswahl(viewer);
    expect(finanz.objekte.map((o) => o.id)).toEqual([bestand.objekt.id]);
    expect((await finanzAuswahl(viewer, undefined, { auchKandidaten: true })).wohnungen.map((w) => w.id)).toContain(kandidat.wohnung.id);
    const aufgaben = await aufgabenAuswahl(viewer);
    expect(aufgaben.objekte.map((o) => o.id)).toEqual([bestand.objekt.id]);
    expect(aufgaben.kontakte.map((k) => k.name)).toEqual(["Makler Lindenhof"]);
    expect((await aufgabenAuswahl(viewer, { art: "wohnobjekt", id: kandidat.objekt.id })).objekte.map((o) => o.id)).toEqual([kandidat.objekt.id]);

    // Paket „kauf3“: Bestand im Kaufrechner („Mit diesem Kauf“) ohne Kandidaten; Unterlagenliste nur Kandidaten
    expect(await holeBestandSummen(viewer)).toMatchObject({ kaltmieteMonatCent: 70_000, restschuldCent: 10_000_000, einheiten: 1, darlehen: 1 });
    expect((await listeUnterlagenlisten(viewer)).eintraege.map((e) => e.id)).toEqual([kandidat.objekt.id]);

    // Paket „mietkonto“: Kaufkandidaten haben kein Mietkonto und keine Mietrückstände
    expect((await listeMietrueckstaende(viewer)).map((r) => r.id)).toEqual([bestand.mv.id]);
    expect([...(await mietkontenKurz(viewer, [bestand.mv.id, kandidat.mv.id, verworfen.mv.id])).keys()]).toEqual([bestand.mv.id]);
    expect((await holeMietkonto(viewer, kandidat.mv.id)).konto).toBeNull();
    // Paket „nebenkosten“: Fristen nur für den Bestand
    expect((await nebenkostenFristen(viewer, new Date(Date.UTC(2026, 5, 1)))).map((f) => f.mietverhaeltnisId)).toEqual([bestand.mv.id]);

    // Die Suche findet Kandidaten, gekennzeichnet
    const treffer = (await suche(viewer, { q: "Kandidat" })).gruppen.find((g) => g.quelle === "wohnobjekte")?.treffer ?? [];
    expect(treffer.map((t) => t.id)).toEqual([kandidat.objekt.id]);
    expect(treffer[0].untertitel).toContain("Kaufkandidat: Kaufinteresse");
  });
});
