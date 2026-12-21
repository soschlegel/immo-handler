// Datenbank-Test (Paket „kaufrechner“): Kandidat in einem Zug, Statuswechsel, Szenarien (Hauptszenario, Kopie,
// Zusammenführen der Eingaben, Ergebnis), „in den Bestand übernehmen“ (nichts doppelt, nur Mensch über die
// Web-Sitzung, eingeschränkte Sicht).

import { describe, expect, it } from "vitest";
import { RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeKandidatAn, listeKaufkandidaten, ladeVergleich, setzeKandidatStatus } from "./kaufkandidaten";
import { uebernimmInBestand } from "./kaufkandidaten-uebernahme";
import { bauePruefbestand, ernaAkteur } from "./sicht-test-hilfe";
import { aendereSzenario, holeSzenario, kopiereSzenario, legeSzenarioAn, listeSzenarien, loescheSzenario } from "./szenarien";
import { hatTestDatenbank } from "./test-hilfe";
import { aendereWohnobjekt, listeWohnobjekte } from "./wohnobjekte";

const alsKey = (a: { nutzer: Akteur["nutzer"] }): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

const KANDIDAT = {
  name: "ETW Gartenstraße",
  strasse: "Gartenstraße 5",
  plz: "80331",
  ort: "München",
  baujahr: "1995",
  bundesland: "BY",
  art: "WOHNUNG",
  wohnflaecheQm: "60",
  zimmer: "2",
  kaufpreis: "300.000",
  makler: "3,57",
  hausgeld: "150",
  kaltmiete: "1.000",
  anzeigeUrl: "https://www.example.com/expose/1",
  notiz: "über Makler",
  status: "KAUFINTERESSE",
};

describe.skipIf(!hatTestDatenbank)("Kaufrechner (Datenbank)", () => {
  const n = mitNutzern();

  it("Kandidat in einem Zug: Objekt, Einheit, Hauptszenario „Angebot“ mit Nebenkosten als Eigenkapital", async () => {
    const k = await legeKandidatAn(n.editor.sitzung, KANDIDAT);
    expect(k.wohnobjekt).toMatchObject({ status: "KAUFINTERESSE", bundesland: "BY", angebotspreisCent: 30_000_000, anzeigeUrl: "https://www.example.com/expose/1" });
    expect(k.wohnung).toMatchObject({ art: "WOHNUNG", bezeichnung: "Wohnung" });
    const s = await holeSzenario(n.viewer.sitzung, k.szenario.id);
    expect(s.szenario).toMatchObject({ name: "Angebot", hauptszenario: true, nutzung: "VERMIETUNG" });
    // Nebenkosten: GrESt BY 3,5 % = 10.500 €, Notar 2 % = 6.000 €, Makler 3,57 % = 10.710 € → 27.210 €
    expect(s.ergebnis.kosten.nebenkosten.summeCent).toBe(2_721_000);
    expect(s.szenario.eingaben.finanzierung.eigenkapitalCent).toBe(2_721_000);
    expect(s.szenario.eingaben.finanzierung.darlehen[0].betragCent).toBe(30_000_000);
    expect(s.ergebnis.kosten.differenzCent).toBe(0);
    expect(s.ergebnis.vermietung?.bruttoRenditeBp).toBe(400);
    expect(s.ergebnis.umkehr?.noetigeMieteNachSteuern.status).toBe("ok");
    // nicht im Bestand, aber in der Kandidatenliste mit Kennzahlen
    expect((await listeWohnobjekte(n.viewer.sitzung)).map((w) => w.id)).not.toContain(k.wohnobjekt.id);
    const liste = await listeKaufkandidaten(n.viewer.sitzung);
    expect(liste.map((x) => x.id)).toEqual([k.wohnobjekt.id]);
    expect(liste[0].ergebnis?.vermietung?.kaufpreisfaktorHundertstel).toBe(2500);
    expect(await ladeVergleich(n.viewer.sitzung)).toHaveLength(1);
    expect(await fehlerVon(legeKandidatAn(n.editor.sitzung, { ...KANDIDAT, anzeigeUrl: "http://example.com" }))).toMatchObject({ feldFehler: { anzeigeUrl: expect.any(String) } });
  });

  it("Status: Klick-Wechsel mit Notiz; nach und aus BESTAND nur über die Übernahme", async () => {
    const k = await legeKandidatAn(n.editor.sitzung, KANDIDAT);
    const v = await setzeKandidatStatus(n.editor.sitzung, k.wohnobjekt.id, 1, { status: "VERWORFEN", notiz: "zu teuer" });
    expect(v.status).toBe("VERWORFEN");
    expect(v.notiz).toMatch(/über Makler\n\n\d{2}\.\d{2}\.\d{4}: zu teuer/);
    expect(await fehlerVon(setzeKandidatStatus(n.editor.sitzung, k.wohnobjekt.id, 2, { status: "BESTAND" }))).toMatchObject({ feldFehler: { status: expect.any(String) } });
    const w = { name: "X", strasse: "X", plz: "12345", ort: "X" };
    expect(await fehlerVon(aendereWohnobjekt(n.editor.sitzung, k.wohnobjekt.id, 2, { ...w, status: "BESTAND" }))).toBeInstanceOf(RegelFehler);
    const bestand = await db.wohnobjekt.create({ data: { name: "Bestand", strasse: "X", plz: "12345", ort: "X" } });
    expect(await fehlerVon(aendereWohnobjekt(n.editor.sitzung, bestand.id, 1, { ...w, status: "ZU_PRUEFEN" }))).toBeInstanceOf(RegelFehler);
  });

  it("Szenarien: erstes wird Hauptszenario, Wechsel, Kopie, Eingaben je Block zusammengeführt, Löschen", async () => {
    const o = await db.wohnobjekt.create({ data: { name: "Bestand", strasse: "X", plz: "12345", ort: "X", bundesland: "NW" } });
    const a = await legeSzenarioAn(n.editor.sitzung, { wohnobjektId: o.id, name: "A", eingaben: { kauf: { kaufpreisCent: 10_000_000 } } });
    expect(a.hauptszenario).toBe(true);
    const b = await legeSzenarioAn(n.editor.sitzung, { wohnobjektId: o.id, name: "B", hauptszenario: true });
    expect((await holeSzenario(n.viewer.sitzung, a.id)).szenario.hauptszenario).toBe(false);
    const geaendert = await aendereSzenario(n.editor.sitzung, a.id, 1, { eingaben: { kauf: { maklerBp: 357 } } });
    expect(geaendert.eingaben.kauf).toMatchObject({ kaufpreisCent: 10_000_000, maklerBp: 357 });
    expect(await fehlerVon(aendereSzenario(n.editor.sitzung, b.id, 1, { hauptszenario: false }))).toMatchObject({ feldFehler: { hauptszenario: expect.any(String) } });
    expect(await fehlerVon(aendereSzenario(n.editor.sitzung, a.id, 2, { eingaben: { kauf: { unbekannt: 1 } } }))).toMatchObject({ status: 400 });
    const kopie = await kopiereSzenario(n.editor.sitzung, a.id);
    expect(kopie).toMatchObject({ name: "Kopie von A", hauptszenario: false });
    expect((await listeSzenarien(n.viewer.sitzung, { wohnobjektId: o.id })).gesamt).toBe(3);
    // per Schreib-Key anlegen und ändern, löschen nur über die Web-Sitzung
    expect(await fehlerVon(loescheSzenario(alsKey(n.editor.sitzung), kopie.id))).toBeInstanceOf(VerbotenFehler);
    await loescheSzenario(n.editor.sitzung, b.id);
    expect((await holeSzenario(n.viewer.sitzung, a.id)).szenario.hauptszenario).toBe(true);
  });

  it("In den Bestand übernehmen: Kaufdaten, gewählte Darlehen, nichts doppelt; nur ADMIN über die Web-Sitzung", async () => {
    const k = await legeKandidatAn(n.editor.sitzung, KANDIDAT);
    const s = await holeSzenario(n.viewer.sitzung, k.szenario.id);
    await aendereSzenario(n.editor.sitzung, k.szenario.id, 1, {
      eingaben: { finanzierung: { darlehen: [...s.szenario.eingaben.finanzierung.darlehen, { name: "KfW", betragCent: 0 }] } },
    });
    const eingabe = { szenarioId: k.szenario.id, kaufdatum: "2027-03-01", darlehen: ["0", "1"] };
    for (const a of [n.editor.sitzung, alsKey(n.admin.sitzung), alsKey(n.editor.sitzung)]) {
      expect(await fehlerVon(uebernimmInBestand(a, k.wohnobjekt.id, 1, eingabe))).toBeInstanceOf(VerbotenFehler);
    }
    const r = await uebernimmInBestand(n.admin.sitzung, k.wohnobjekt.id, 1, eingabe);
    expect(r).toMatchObject({ einheiten: 1, darlehen: 1 }); // KfW mit 0 € wird nicht angelegt
    const einheit = await db.wohnung.findUniqueOrThrow({ where: { id: k.wohnung.id } });
    expect(einheit.kaufpreisCent).toBe(30_000_000);
    expect(einheit.kaufdatum?.toISOString().slice(0, 10)).toBe("2027-03-01");
    const dl = await db.darlehen.findMany({ where: { wohnobjektId: k.wohnobjekt.id } });
    expect(dl).toHaveLength(1);
    expect(dl[0]).toMatchObject({ betragCent: 30_000_000, rateCent: s.ergebnis.finanzierung.darlehen[0].rateCent });
    expect(dl[0].zinsbindungBis?.toISOString().slice(0, 10)).toBe("2037-03-01");
    expect((await listeWohnobjekte(n.viewer.sitzung)).map((w) => w.id)).toContain(k.wohnobjekt.id);
    // zweiter Versuch: nichts doppelt
    expect(await fehlerVon(uebernimmInBestand(n.admin.sitzung, k.wohnobjekt.id, 2, eingabe))).toBeInstanceOf(RegelFehler);
    expect(await db.darlehen.count({ where: { wohnobjektId: k.wohnobjekt.id } })).toBe(1);
    expect(await db.auditLog.count({ where: { aktion: "in-bestand", objektId: k.wohnobjekt.id } })).toBe(1);
  });

  it("Eingeschränkte Sicht: Kandidat gehört dem eigenen Eigentümer, Übernahme in der Web-Sitzung, nie per Key", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const k = await legeKandidatAn(b.erna, { ...KANDIDAT, name: "Ernas Kandidat" });
    expect(await db.eigentumsanteil.findMany({ where: { wohnobjektId: k.wohnobjekt.id }, select: { eigentuemerId: true } })).toEqual([{ eigentuemerId: b.eigen.E.id }]);
    const ernaKey = ernaAkteur(b.ernaId, "key");
    expect(await fehlerVon(uebernimmInBestand(ernaKey, k.wohnobjekt.id, 1, { szenarioId: k.szenario.id, kaufdatum: "2027-01-01" }))).toBeInstanceOf(VerbotenFehler);
    const r = await uebernimmInBestand(ernaAkteur(b.ernaId), k.wohnobjekt.id, 1, { szenarioId: k.szenario.id, kaufdatum: "2027-01-01", darlehen: "0" });
    expect(r.darlehen).toBe(1);
  });
});
