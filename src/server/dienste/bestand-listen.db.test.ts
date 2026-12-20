// Datenbank-Test der Übersichtslisten (Paket „Listen“): Wohnungen mit aktuellem und künftigem Mieter,
// Mietverhältnisse objektübergreifend mit Wohnung und Wohnobjekt. Lesen ab VIEWER.

import { describe, expect, it } from "vitest";
import { formatiereDatum, heute, plusTage } from "@/lib/datum";
import { leseMieterParameter, mietverhaeltnisseFuerListe } from "@/lib/mieter-liste";
import { leseWohnungsParameter, wohnungenFuerListe, wohnungsSummen } from "@/lib/wohnungs-liste";
import { VerbotenFehler } from "@/server/access/fehler";
import { listeMietverhaeltnisse, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn, listeWohnungenMitMietern } from "./wohnungen";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const mieter = (...namen: string[]) => namen.map((name) => ({ name }));

describe.skipIf(!hatTestDatenbank)("Übersichtslisten Wohnungen und Mieter (Datenbank)", () => {
  mitLeererDatenbank();

  async function bestand() {
    const stichtag = heute();
    const linden = await legeWohnobjektAn(editor, { name: "Lindenhof", strasse: "Lindenweg 1", plz: "12345", ort: "Berlin" });
    const aelter = await legeWohnobjektAn(editor, { name: "Am Älterbach", strasse: "Bachstr. 2", plz: "12345", ort: "Berlin" });
    const w1 = await legeWohnungAn(editor, linden.id, { bezeichnung: "W1", lage: "EG links", wohnflaecheQm: "61,5" });
    const w2 = await legeWohnungAn(editor, linden.id, { bezeichnung: "W2", wohnflaecheQm: "80" });
    const w3 = await legeWohnungAn(editor, aelter.id, { bezeichnung: "OG" });
    const frueher = await legeMietverhaeltnisAn(editor, w1.id, { beginn: "2018-01-01", ende: "2021-12-31", kaltmiete: "500", mieter: mieter("Ülrike Bäcker") });
    const laufend = await legeMietverhaeltnisAn(editor, w1.id, { beginn: "2022-01-01", kaltmiete: "650", mieter: mieter("Jürgen Özdemir", "Anna Özdemir") });
    const kuenftig = await legeMietverhaeltnisAn(editor, w2.id, { beginn: iso(plusTage(stichtag, 40)), kaltmiete: "700", mieter: mieter("Zora Abel") });
    return { linden, aelter, w1, w2, w3, frueher, laufend, kuenftig, stichtag };
  }

  it("Wohnungen: aktueller Mieter, künftiger Beginn, leer; Fläche als Zahl; ab VIEWER", async () => {
    const b = await bestand();
    const liste = await listeWohnungenMitMietern(viewer);
    expect(liste.map((w) => `${w.wohnobjekt.name}/${w.bezeichnung}`)).toEqual(["Am Älterbach/OG", "Lindenhof/W1", "Lindenhof/W2"]);
    const [og, w1, w2] = liste;
    expect(w1).toMatchObject({ lage: "EG links", wohnflaecheQm: 61.5, aktuell: { id: b.laufend.id, mieter: ["Jürgen Özdemir", "Anna Özdemir"] }, naechstes: null });
    expect(w2).toMatchObject({ wohnflaecheQm: 80, aktuell: null, naechstes: { id: b.kuenftig.id, mieter: ["Zora Abel"] } });
    expect(formatiereDatum(w2.naechstes!.beginn)).toBe(formatiereDatum(plusTage(b.stichtag, 40)));
    expect(og).toMatchObject({ wohnflaecheQm: null, aktuell: null, naechstes: null });
    expect(wohnungsSummen(liste)).toEqual({ anzahl: 3, vermietet: 1, selbst: 0, leer: 2, flaecheQm: 141.5, ohneFlaeche: 1 });
    expect(wohnungenFuerListe(liste, leseWohnungsParameter({ belegung: "leer", objekt: b.linden.id })).map((w) => w.id)).toEqual([b.w2.id]);
  });

  it("Mieter: alle Mietverhältnisse mit Wohnung und Wohnobjekt, Status zum Stichtag", async () => {
    const b = await bestand();
    const liste = await listeMietverhaeltnisse(viewer);
    const alle = mietverhaeltnisseFuerListe(liste, leseMieterParameter({ status: "alle", sort: "beginn" }), b.stichtag);
    expect(alle.map((mv) => [mv.id, mv.status, mv.wohnung.wohnobjekt.name])).toEqual([
      [b.frueher.id, "frueher", "Lindenhof"],
      [b.laufend.id, "aktuell", "Lindenhof"],
      [b.kuenftig.id, "kuenftig", "Lindenhof"],
    ]);
    expect(mietverhaeltnisseFuerListe(liste, leseMieterParameter({}), b.stichtag).map((mv) => mv.id)).toEqual([b.laufend.id]);
  });

  it("Mieter-Rolle wird abgelehnt (siehe auch mieter-rechte.db.test.ts)", async () => {
    const mieterAkteur = { ...viewer, nutzer: { ...viewer.nutzer, rolle: "MIETER" as const } };
    expect(await listeWohnungenMitMietern(mieterAkteur).catch((e) => e)).toBeInstanceOf(VerbotenFehler);
  });
});
