// Paket „aufteilen“ (Datenbank): eine gemeinsame Grundsteuer-Lastschrift auf zwei Einheiten aufteilen (je Zeile eine
// Buchung, alle am Umsatz), merken, die nächsten Raten sofort gebucht nur unter den Bedingungen, zweiter Import ohne
// Doppelbuchung, Zurücknehmen löscht alle, „schon gebucht?“ je Zeile mit Verknüpfen, Bearbeiten der Aufteilung, Rechte.

import { describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { legeBuchungAn } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { holeKontoimport, importiereKontoauszug } from "./kontoabgleich";
import { aendereKontoAufteilung, ladeAufteilGrundlagen, pruefeKontoAufteilung, teileKontoumsatzAuf } from "./kontoabgleich-aufteilen";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege } from "./kontoabgleich-pruefliste";
import { nimmKontoumsatzZurueck } from "./kontoabgleich-zuruecknehmen";
import { listeKontoZuordnungen, loescheKontoZuordnung } from "./kontoabgleich-zuordnungen";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { aendereWohnung } from "./wohnungen";

const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
const GEMEINDE = "DE02370502990000684712";
const datei = (...z: string[]) => new TextEncoder().encode([KOPF, ...z].join("\n") + "\n");
const rate = (datum: string, betrag: string, zweck = "501000000099/Grundsteuer Rate 2026") => `${datum};Gemeinde Musterdorf;${zweck};-${betrag};${GEMEINDE}`;
async function importiere(a = editor, ...z: string[]) {
  const e = await importiereKontoauszug(a, { dateiname: "k.csv", inhalt: datei(...z) });
  if (e.art !== "ok") throw new Error(e.art);
  return e;
}
async function grundsteuerJe(wohnungId: string, jahr = 2026) {
  const b = await db.buchung.findMany({ where: { wohnungId, kategorie: "GRUNDSTEUER", datum: { gte: new Date(`${jahr}-01-01`), lte: new Date(`${jahr}-12-31`) } } });
  return b.reduce((s, x) => s + x.betragCent, 0);
}

/** Zwei Einheiten mit erfasster Grundsteuer 2026 (72,95 € und 72,97 €). */
async function bestand() {
  const b = await finanzBestand(editor);
  await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "72,95" });
  await legeGrundsteuerAn(editor, { wohnungId: b.wohnungB.id, jahr: "2026", betrag: "72,97" });
  return b;
}

/** Erste Rate von Hand aufteilen und merken (Regel nach Grundsteuer, Schlüssel = Kassenzeichen). */
async function ersteRateAufteilen(b: Awaited<ReturnType<typeof bestand>>, merken = true) {
  await importiere(editor, rate("15.02.2026", "36,47"));
  const [u] = await listeKontoVorschlaege(editor);
  // Paket „konto3“: die gemeinsame Lastschrift wird schon beim ersten Mal erkannt (nur Vorschlag)
  expect(u.vorschlag).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { erkannt: true } });
  expect(u.ziele.zeilen?.map((x) => x.betragCent)).toEqual([1823, 1824]);
  const r = await teileKontoumsatzAuf(editor, u.id, {
    kategorie: "GRUNDSTEUER",
    merken,
    schluessel: "501000000099",
    zeilen: [
      { wohnungId: b.wohnungA.id, betrag: "18,23" },
      { wohnungId: b.wohnungB.id, betrag: "18,24" },
    ],
  });
  return { u, r };
}

describe.skipIf(!hatTestDatenbank)("Paket „aufteilen“ (Datenbank)", () => {
  mitLeererDatenbank();

  it("aufteilen bucht je Zeile eine Buchung, alle am Umsatz; merken; die nächsten Raten sofort, je Einheit genau der Jahresbetrag; zweiter Import bucht nichts; Zurücknehmen löscht alle", async () => {
    const b = await bestand();
    const { u, r } = await ersteRateAufteilen(b);
    expect(r).toMatchObject({ neu: 2, verknuepft: 0, gemerkt: true });
    const um = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } });
    expect(um).toMatchObject({ status: "GEBUCHT", verwendungszweck: null, ibanHash: null });
    expect(um.buchungIds).toHaveLength(2);
    const buchungen = await db.buchung.findMany({ where: { id: { in: um.buchungIds } }, orderBy: { betragCent: "asc" } });
    expect(buchungen.map((x) => [x.wohnungId, x.kategorie, x.betragCent, x.art])).toEqual([
      [b.wohnungA.id, "GRUNDSTEUER", 1823, "AUSGABE"],
      [b.wohnungB.id, "GRUNDSTEUER", 1824, "AUSGABE"],
    ]);
    expect(buchungen[0].beschreibung).toBe("Grundsteuer 2026 (Kontoabgleich, aufgeteilt)");
    expect(await db.auditLog.count({ where: { aktion: "aufteilen", objektId: u.id } })).toBe(1);
    const z = await db.kontoZuordnung.findFirstOrThrow({ where: { art: "AUFGETEILT" }, include: { teile: { orderBy: { reihenfolge: "asc" } } } });
    expect(z).toMatchObject({ regel: "GRUNDSTEUER", kategorie: "GRUNDSTEUER", schluessel: "501000000099", wohnungId: b.wohnungA.id, ibanMaske: "DE…4712" });
    expect(z.teile.map((t) => t.wohnungId)).toEqual([b.wohnungA.id, b.wohnungB.id]);

    // Raten 2–4 in einer Datei: sofort gebucht (offene Rate, Jahresbetrag erfasst, nichts schon gebucht)
    const raten = [rate("15.05.2026", "36,47"), rate("15.08.2026", "36,47"), rate("15.11.2026", "36,51")];
    const e = await importiere(editor, ...raten);
    expect(e.zahlen).toMatchObject({ gebucht: 3, pruefung: 0 });
    expect(await grundsteuerJe(b.wohnungA.id)).toBe(7295);
    expect(await grundsteuerJe(b.wohnungB.id)).toBe(7297);
    const auto = (await holeKontoimport(editor, e.importId)).automatisch;
    expect(auto.map((a) => a.vorschlag?.art)).toEqual(["AUFTEILUNG", "AUFTEILUNG", "AUFTEILUNG"]);
    expect(auto[2].ziele.zeilen?.map((x) => x.betragCent)).toEqual([1825, 1826]);

    // zweiter Import derselben Datei: nichts doppelt
    const vorher = await db.buchung.count();
    expect((await importiere(editor, ...raten)).zahlen).toMatchObject({ bekannt: 3, gebucht: 0 });
    expect(await db.buchung.count()).toBe(vorher);

    // Zurücknehmen der letzten Rate löscht beide Buchungen; der Umsatz liegt wieder mit Aufteilung in der Prüfliste
    await nimmKontoumsatzZurueck(editor, auto[2].id);
    expect(await db.buchung.count()).toBe(vorher - 2);
    const [offen] = await listeKontoVorschlaege(editor);
    expect(offen.vorschlag).toMatchObject({ art: "AUFTEILUNG", sicher: false });
    expect(offen.ziele.zeilen?.map((x) => x.betragCent)).toEqual([1825, 1826]);
    // Buchen geht nur über „aufteilen“
    await expect(bestaetigeKontoVorschlag(editor, offen.id, {})).rejects.toBeInstanceOf(RegelFehler);
  });

  it("sofort nur unter den Bedingungen: Jahresbetrag fehlt, Rate passt nicht, Zeile schon gebucht, Regel nicht nach Grundsteuer → Vorschlag", async () => {
    const b = await bestand();
    await ersteRateAufteilen(b);
    // 2027: nur für A erfasst → kein Vorschlag für die Beträge
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2027", betrag: "80" });
    // B hat im Mai schon eine Handbuchung
    await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "18,24", datum: "2026-05-14" });
    const e = await importiere(
      editor,
      rate("15.02.2027", "40,00", "501000000099/Grundsteuer Rate 2027"),
      rate("15.05.2026", "36,47"),
      rate("15.08.2026", "50,00"),
    );
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 3 });
    expect((await holeKontoimport(editor, e.importId)).befunde.monat).toBe(1);
    const liste = await listeKontoVorschlaege(editor);
    expect(liste.every((x) => x.vorschlag.art === "AUFTEILUNG" && !x.vorschlag.sicher)).toBe(true);
    const [mai, aug, feb27] = liste;
    expect(mai.vorschlag.befund).toBe("monat");
    expect(mai.ziele.zeilen?.map((x) => x.befund ?? null)).toEqual([null, "monat"]);
    expect(aug.vorschlag.aufteilung?.hinweise).toContain("raten_weichen_ab");
    expect(aug.ziele.zeilen?.reduce((s, x) => s + (x.betragCent ?? 0), 0)).toBe(5000);
    expect(feb27.vorschlag.aufteilung).toMatchObject({ zeilen: null, hinweise: ["jahresbetrag_fehlt"] });
    expect(feb27.ziele.zeilen?.map((x) => x.betragCent)).toEqual([null, null]);

    // Regel „gleichmäßig“: immer nur Vorschlag
    const zid = (await db.kontoZuordnung.findFirstOrThrow({ where: { art: "AUFGETEILT" } })).id;
    await aendereKontoAufteilung(editor, zid, { kategorie: "GRUNDSTEUER", regel: "GLEICH", schluessel: "501000000099" });
    const e2 = await importiere(editor, rate("16.11.2026", "36,51"));
    expect(e2.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    const nov = (await listeKontoVorschlaege(editor)).find((x) => x.datum.getTime() === new Date("2026-11-16").getTime())!;
    expect(nov.vorschlag.aufteilung?.zeilen?.map((x) => x.betragCent)).toEqual([1826, 1825]);
  });

  it("schon gebucht je Zeile: ohne Entscheidung nichts gebucht; eine Zeile verknüpft, die andere neu", async () => {
    const b = await bestand();
    const hand = await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "18,24", datum: "2026-02-01", beschreibung: "Grundsteuer Q1 von Hand" });
    await importiere(editor, rate("15.02.2026", "36,47"));
    const [u] = await listeKontoVorschlaege(editor);
    const zeilen = [
      { wohnungId: b.wohnungA.id, betrag: "18,23" },
      { wohnungId: b.wohnungB.id, betrag: "18,24" },
    ];
    const p = await pruefeKontoAufteilung(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen });
    expect(p.zeilen.map((z) => z.befund)).toEqual([null, "monat"]);
    expect(p.zeilen[1].vorhandene.map((v) => v.id)).toEqual([hand.id]);
    const vorher = await db.buchung.count();
    await expect(teileKontoumsatzAuf(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen })).rejects.toThrow(/Zeile 2/);
    expect(await db.buchung.count()).toBe(vorher);
    await expect(teileKontoumsatzAuf(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen: [{ ...zeilen[0], entscheidung: "verknuepfen" }, zeilen[1]] })).rejects.toBeInstanceOf(RegelFehler);
    const r = await teileKontoumsatzAuf(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen: [zeilen[0], { ...zeilen[1], entscheidung: "verknuepfen" }] });
    expect(r).toMatchObject({ neu: 1, verknuepft: 1 });
    expect(await db.buchung.count()).toBe(vorher + 1);
    const um = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } });
    expect(um.status).toBe("GEBUCHT");
    expect(um.buchungIds).toContain(hand.id);
    expect(await grundsteuerJe(b.wohnungB.id)).toBe(1824);
  });

  it("trotzdem buchen nur ausdrücklich; Eingaben: Summe, eine Zeile, Ort doppelt, Miete und Darlehen nicht aufteilbar, Kaution nie", async () => {
    const b = await bestand();
    await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "72,97", datum: "2026-01-10", beschreibung: "Grundsteuer Jahresbetrag" });
    await importiere(editor, rate("15.02.2026", "36,47"), `05.02.2026;Lena Probst;Kaution WE 3;192,00;`);
    const [kaution, u] = await listeKontoVorschlaege(editor);
    const ok = [
      { wohnungId: b.wohnungA.id, betrag: "18,23" },
      { wohnungId: b.wohnungB.id, betrag: "18,24" },
    ];
    for (const eingabe of [
      { kategorie: "GRUNDSTEUER", zeilen: [ok[0], { ...ok[1], betrag: "18,25" }] },
      { kategorie: "GRUNDSTEUER", zeilen: [{ ...ok[0], betrag: "36,47" }] },
      { kategorie: "GRUNDSTEUER", zeilen: [ok[0], { ...ok[0], betrag: "18,24" }] },
      { kategorie: "MIETE", zeilen: ok },
      { kategorie: "TILGUNG", zeilen: ok },
      { kategorie: "GRUNDSTEUER", zeilen: [ok[0], { betrag: "18,24" }] },
    ]) {
      await expect(teileKontoumsatzAuf(editor, u.id, eingabe)).rejects.toBeInstanceOf(EingabeFehler);
    }
    await expect(teileKontoumsatzAuf(editor, kaution.id, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "92" }, { wohnungId: b.wohnungB.id, betrag: "100" }] })).rejects.toBeInstanceOf(RegelFehler);
    // Jahresbetrag an B erfasst → Zeile 2 nur mit „trotzdem“
    expect((await pruefeKontoAufteilung(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen: ok })).zeilen[1].befund).toBe("jahresbetrag");
    const r = await teileKontoumsatzAuf(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen: [ok[0], { ...ok[1], entscheidung: "trotzdem" }] });
    expect(r).toMatchObject({ neu: 2, verknuepft: 0 });
    const audit = await db.auditLog.findFirstOrThrow({ where: { aktion: "aufteilen" } });
    expect(audit.details).toMatchObject({ trotzdem: [2] });
  });

  it("Aufteilung auch auf das Wohnobjekt; Zuordnungs-Liste zeigt die Teile; Bearbeiten (feste Anteile), Löschen; nach Wohnfläche", async () => {
    const b = await bestand();
    await importiere(editor, `03.03.2026;Versicherung AG;Police 4711 Gebaeude;-300,00;DE02200505501015871393`);
    const [u] = await listeKontoVorschlaege(editor);
    await teileKontoumsatzAuf(editor, u.id, {
      kategorie: "VERSICHERUNG",
      merken: true,
      zeilen: [
        { wohnobjektId: b.objekt.id, betrag: "100" },
        { wohnungId: b.wohnungA.id, betrag: "200" },
      ],
    });
    const [z] = await listeKontoZuordnungen(editor);
    expect(z).toMatchObject({ art: "AUFGETEILT", regel: "FEST", kategorie: "VERSICHERUNG", ibanMaske: "DE…1393" });
    expect(z.teile.map((t) => [t.ort?.text, t.promille])).toEqual([
      ["Haus am See", 333],
      ["Haus am See · WE 1", 667],
    ]);
    // nächste Zahlung: Vorschlag mit festen Anteilen, nie sofort
    let e = await importiere(editor, `03.03.2027;Versicherung AG;Police 4711 Gebaeude;-330,00;DE02200505501015871393`);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    let [v] = await listeKontoVorschlaege(editor);
    expect(v.vorschlag.aufteilung?.zeilen?.map((x) => x.betragCent)).toEqual([10989, 22011]);
    // Bearbeiten: Wohnfläche geht nicht mit einem Wohnobjekt; feste Anteile müssen 1000 ergeben
    await expect(aendereKontoAufteilung(editor, z.id, { kategorie: "VERSICHERUNG", regel: "WOHNFLAECHE" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(aendereKontoAufteilung(editor, z.id, { kategorie: "VERSICHERUNG", regel: "FEST", promille: ["500", "400"] })).rejects.toBeInstanceOf(EingabeFehler);
    await aendereKontoAufteilung(editor, z.id, { kategorie: "VERSICHERUNG", regel: "FEST", promille: ["500", "500"] });
    [v] = await listeKontoVorschlaege(editor);
    expect(v.vorschlag.aufteilung?.zeilen?.map((x) => x.betragCent)).toEqual([16500, 16500]);
    await expect(aendereKontoAufteilung(viewer, z.id, { kategorie: "VERSICHERUNG", regel: "GLEICH" })).rejects.toBeInstanceOf(VerbotenFehler);
    await loescheKontoZuordnung(editor, z.id);
    expect(await db.kontoZuordnungTeil.count()).toBe(0);

    // nach Wohnfläche (A 60 m², B fehlt → von Hand; dann 40 m²)
    await aendereWohnung(editor, b.wohnungA.id, 1, { wohnflaecheQm: "60" });
    e = await importiere(editor, `01.04.2026;Hausmeister GmbH;Rechnung 77;-100,00;DE02120300000000202051`);
    const offen = (await listeKontoVorschlaege(editor)).find((x) => x.betragCent === -10000)!;
    await teileKontoumsatzAuf(editor, offen.id, { kategorie: "INSTANDHALTUNG", merken: true, regel: "WOHNFLAECHE", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "50" }, { wohnungId: b.wohnungB.id, betrag: "50" }] });
    await importiere(editor, `01.05.2026;Hausmeister GmbH;Rechnung 78;-100,00;DE02120300000000202051`);
    const mai = (await listeKontoVorschlaege(editor)).find((x) => x.betragCent === -10000)!;
    expect(mai.vorschlag.aufteilung).toMatchObject({ zeilen: null, hinweise: ["wohnflaeche_fehlt"] });
    // Grundlagen für den Dialog: Orte mit Fläche und Grundsteuer
    const orte = await ladeAufteilGrundlagen(editor, [2026]);
    expect(orte.find((o) => o.wert === `wohnung:${b.wohnungA.id}`)).toMatchObject({ flaecheHundertstel: 6000, grundsteuer: { 2026: { jahresCent: 7295 } }, gebucht: [] });
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „aufteilen“: Rechte (Datenbank)", () => {
  const n = mitNutzern();

  it("Rechte: Leser nicht; eingeschränkte Person nur an eigenen Einheiten (fremde Einheit → nichts gebucht)", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    await expect(teileKontoumsatzAuf(viewer, "x", {})).rejects.toBeInstanceOf(VerbotenFehler);
    const e = await importiereKontoauszug(b.erna, { dateiname: "k.csv", inhalt: datei(rate("15.02.2026", "36,47")) });
    expect(e.art).toBe("ok");
    const [u] = await listeKontoVorschlaege(b.erna);
    const vorher = { buchungen: await db.buchung.count(), audit: await db.auditLog.count() };
    const fremd = { kategorie: "GRUNDSTEUER", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "18,23" }, { wohnungId: b.fremd.w2.id, betrag: "18,24" }] };
    const fehler = await teileKontoumsatzAuf(b.erna, u.id, fremd).catch((x) => x);
    expect(fehler).toBeInstanceOf(ZugriffsFehler);
    expect(String(fehler.message)).not.toContain("FREMDMARKE");
    await expect(pruefeKontoAufteilung(b.erna, u.id, fremd)).rejects.toBeInstanceOf(ZugriffsFehler);
    expect(await db.buchung.count()).toBe(vorher.buchungen);
    expect(await db.auditLog.count()).toBe(vorher.audit);
    // eigene Einheiten: erlaubt
    const r = await teileKontoumsatzAuf(b.erna, u.id, { kategorie: "GRUNDSTEUER", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "18,23" }, { wohnungId: b.eigen.w3a.id, betrag: "18,24" }] });
    expect(r.neu).toBe(2);
    // Grundlagen: nur Orte mit Änderungsrecht
    const orte = (await ladeAufteilGrundlagen(b.erna, [2026])).map((o) => o.wert);
    expect(orte).toContain(`wohnung:${b.eigen.w1.id}`);
    expect(orte).not.toContain(`wohnung:${b.fremd.w2.id}`);
    expect(orte).not.toContain(`wohnobjekt:${b.eigen.o3.id}`);
  });
});
