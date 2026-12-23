// Paket „sperre2“ (Datenbank): eine versendete bzw. erledigte Nebenkostenabrechnung und ihre Hauskosten sind auf jedem
// Weg fest (ändern, löschen, übernehmen, neu rechnen, KI-Vorschlag); frei bleiben Notiz, Status, Versand; zurück auf
// Entwurf entsperrt. Verteilung nur mit Bestätigung, Hinweis beim Löschen, Gleichzeitigkeit von Versand und Löschen.

import { describe, expect, it } from "vitest";
import { heute } from "@/lib/datum";
import { KonfliktFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { uebernimmGrundsteuer } from "./abrechnung-grundsteuer";
import { setzeAbrechnungsNotiz } from "./abrechnung-fest";
import { uebernimmKiVorschlag } from "./abrechnung-ki";
import { setzeAbrechnungsVersand } from "./abrechnung-versand";
import { aendereAbrechnung, legeAbrechnungAn, loescheAbrechnung, setzeAbrechnungsStatus } from "./abrechnungen";
import { herkunftHinweiseFuer, sperreAbrechnungenZuBuchungen, vermerkeHerkunftsverlust } from "./buchung-sperre";
import { aendereBuchung, legeBuchungAn, loescheBuchung, setzeVerteilungsRest } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { aendereHauskosten, erzeugeAbrechnungenAusHauskosten, holeHauskosten, holeHauskostenStand, legeHauskostenAn, loescheHauskosten, uebernimmHauskostenBuchungen } from "./hauskosten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { holeMietkonto } from "./mietkonto";
import { aktualisiereNebenkosten, entferneNebenkostenPosten, setzeNebenkostenPosten, setzeNebenkostenVorauszahlungen, uebernimmKosten } from "./nebenkosten";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const V = heute().getUTCFullYear() - 1;
const version = async (id: string) => (await db.abrechnung.findUniqueOrThrow({ where: { id } })).version;
const setze = async (id: string, status: string) => setzeAbrechnungsStatus(editor, id, await version(id), { status });
const WEG = /Die Abrechnung ist versendet\. Zum Ändern zuerst „Status ändern“ auf Entwurf/;

/** Abrechnung mit zwei Posten (einer aus einer Buchung) im Entwurf. */
async function bestand(a: Akteur = editor) {
  const b = await finanzBestand(a);
  const bu = await legeBuchungAn(a, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "120,00", datum: `${V}-03-03`, beschreibung: "Gebäudeversicherung" });
  const nk = await legeAbrechnungAn(a, b.wohnungA.id, {
    art: "NEBENKOSTEN",
    jahr: V,
    mietverhaeltnisId: b.mvA.id,
    notiz: "alt",
    co2Kosten: "40",
    co2AnteilProzent: "12,5",
    posten: [
      { bezeichnung: "Versicherung", betrag: "120", umlagefaehig: "ja", kostenart: 13, anteilZaehler: 1.5, anteilNenner: 3 },
      { bezeichnung: "Hausmeister", betrag: "80", umlagefaehig: "ja", steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "50" },
    ],
  });
  const posten = await db.abrechnungsposten.findMany({ where: { abrechnungId: nk.id }, orderBy: { reihenfolge: "asc" } });
  await db.abrechnungsposten.update({ where: { id: posten[0].id }, data: { buchungId: bu.id } });
  /** unveränderte Eingabe von „Abrechnung ändern“ (wie das Formular) */
  const gleich = {
    art: "NEBENKOSTEN",
    jahr: String(V),
    mietverhaeltnisId: b.mvA.id,
    notiz: "alt",
    gesamt: "200",
    umlagefaehig: "200",
    nichtUmlagefaehig: "0",
    vorauszahlungen: nk.vorauszahlungenCent === null ? "" : String(nk.vorauszahlungenCent / 100),
    ergebnis: nk.ergebnisCent === null ? "" : (nk.ergebnisCent / 100).toFixed(2).replace(".", ","),
    co2Kosten: "40",
    co2AnteilProzent: "12,5",
    co2Anteil: "5",
    posten: posten.map((p) => ({ id: p.id, bezeichnung: p.bezeichnung, betrag: String(p.betragCent / 100), umlagefaehig: "ja" })) as Record<string, unknown>[],
  };
  return { ...b, bu, nk, posten, gleich };
}

describe.skipIf(!hatTestDatenbank)("Paket „sperre2“: versendete Abrechnung ist fest (Datenbank)", () => {
  mitLeererDatenbank();

  it("„Abrechnung ändern“: jede feste Angabe abgelehnt (Feld, Grund, Weg), nur die Notiz geht; erledigt ebenso", async () => {
    const x = await bestand();
    await setze(x.nk.id, "VERSENDET");
    const aendern = async (teil: Record<string, unknown>) => aendereAbrechnung(editor, x.nk.id, await version(x.nk.id), { ...x.gleich, ...teil });
    const faelle: [Record<string, unknown>, RegExp][] = [
      [{ posten: x.gleich.posten.slice(0, 1) }, /^Nicht mehr änderbar: Posten\. Die Abrechnung ist versendet/],
      [{ posten: x.gleich.posten.map((p, i) => (i === 0 ? { ...p, betrag: "121" } : p)) }, /Posten\./],
      [{ posten: [...x.gleich.posten].reverse() }, /Posten\./],
      [{ posten: [...x.gleich.posten, { bezeichnung: "Neu", betrag: "1" }] }, /Posten\./],
      [{ posten: x.gleich.posten.map((p) => ({ ...p, steuerermaessigung: "" })) }, /Posten\./],
      [{ gesamt: "201" }, /Gesamtkosten\./],
      [{ ergebnis: "" }, /Ergebnis\./],
      [{ vorauszahlungen: "1" }, /Vorauszahlungen\./],
      [{ zeitraumBis: `${V}-06-30` }, /Ende des Zeitraums\./],
      [{ co2Anteil: "6", co2AnteilProzent: "15" }, /CO2-Anteil des Vermieters \(Prozent\), CO2-Anteil des Vermieters\./],
      [{ personen: "3", vorauszahlungGrundlage: "SOLL" }, /Grundlage der Vorauszahlungen, Personenzahl\./],
      [{ art: "HAUSGELD", mietverhaeltnisId: "" }, /Art, Mietverhältnis\./],
    ];
    const vorher = await db.abrechnung.findUniqueOrThrow({ where: { id: x.nk.id }, include: { posten: true } });
    for (const [teil, muster] of faelle) {
      const e = await aendern(teil).catch((f: unknown) => f);
      expect(e, JSON.stringify(teil)).toBeInstanceOf(RegelFehler);
      expect((e as RegelFehler).message).toMatch(muster);
      expect((e as RegelFehler).message).toMatch(WEG);
    }
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id: x.nk.id }, include: { posten: true } })).toEqual(vorher);

    // Notiz: über „Abrechnung ändern“ mit unveränderten Angaben und über die eigene Funktion
    const neu = await aendern({ notiz: "neu" });
    expect(neu).toMatchObject({ notiz: "neu", gesamtCent: 20_000, status: "VERSENDET" });
    expect((await setzeAbrechnungsNotiz(editor, x.nk.id, neu.version, { notiz: "noch neuer" })).notiz).toBe("noch neuer");
    expect(await setzeAbrechnungsNotiz(editor, x.nk.id, neu.version, { notiz: "x" }).catch((f: unknown) => f)).toBeInstanceOf(KonfliktFehler);
    expect((await db.abrechnungsposten.findMany({ where: { abrechnungId: x.nk.id }, orderBy: { reihenfolge: "asc" } })).map((p) => p.version)).toEqual(vorher.posten.map((p) => p.version));

    await setze(x.nk.id, "ERLEDIGT");
    await expect(aendern({ notiz: "noch neuer", gesamt: "201" })).rejects.toThrow(/Die Abrechnung ist erledigt/);
  });

  it("alle übrigen Wege abgelehnt: geführter Weg, Grundsteuer, KI-Vorschlag, Löschen; Versand und Fälligkeit frei", async () => {
    const x = await bestand();
    await db.grundsteuer.create({ data: { wohnungId: x.wohnungA.id, jahr: V, betragCent: 30_000 } });
    const dok = await db.dokument.create({
      data: { titel: "Heizkosten", kategorie: "ABRECHNUNG", dateiname: "h.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "1".repeat(64), abrechnungId: x.nk.id, kiStatus: "FERTIG", kiErgebnis: {} },
    });
    await setze(x.nk.id, "VERSENDET");
    const v = await version(x.nk.id);
    const wege: [string, () => Promise<unknown>][] = [
      ["Kosten übernehmen", () => uebernimmKosten(editor, x.nk.id, v, { buchungen: [{ id: x.bu.id, an: "on" }] })],
      ["neu berechnen", () => aktualisiereNebenkosten(editor, x.nk.id, v)],
      ["Posten setzen", () => setzeNebenkostenPosten(editor, x.nk.id, v, { bezeichnung: "X", kostenart: "13", umlageschluessel: "DIREKT", gesamtbetrag: "1" })],
      ["Posten entfernen", () => entferneNebenkostenPosten(editor, x.nk.id, v, x.posten[0].id)],
      ["Vorauszahlungen", () => setzeNebenkostenVorauszahlungen(editor, x.nk.id, v, { grundlage: "SOLL" })],
      ["Grundsteuer", () => uebernimmGrundsteuer(editor, x.nk.id, v)],
      ["KI-Vorschlag", () => uebernimmKiVorschlag(editor, x.nk.id, v, { dokumentId: dok.id, postenErsetzen: "ja" })],
    ];
    for (const [name, weg] of wege) {
      const e = await weg().catch((f: unknown) => f);
      expect(e, name).toBeInstanceOf(RegelFehler);
      expect((e as RegelFehler).message, name).toMatch(WEG);
    }
    await expect(loescheAbrechnung(admin, x.nk.id)).rejects.toThrow(/Die Abrechnung ist versendet\. Zum Löschen zuerst/);
    expect(await version(x.nk.id)).toBe(v);
    await setzeAbrechnungsVersand(editor, x.nk.id, v, { versendetAm: `${V + 1}-02-01`, ergebnisFaelligAm: `${V + 1}-02-20` });
  });

  it("zurück auf Entwurf: Versandtag und Fälligkeit entfallen, Ergebnis nicht mehr im Mietkonto, alles wieder änderbar; erneut versendet mit neuem Tag", async () => {
    const x = await bestand();
    await db.mietverhaeltnis.update({ where: { id: x.mvA.id }, data: { kontoAb: new Date(`${V}-01-01T00:00:00Z`) } });
    await setze(x.nk.id, "VERSENDET");
    await setzeAbrechnungsVersand(editor, x.nk.id, await version(x.nk.id), { versendetAm: `${V + 1}-01-05`, ergebnisFaelligAm: `${V + 1}-01-20` });
    const imKonto = async () => (await holeMietkonto(viewer, x.mvA.id)).konto!.posten.filter((p) => p.art === "ABRECHNUNG").length;
    expect(await imKonto()).toBe(1);
    expect(await setze(x.nk.id, "ENTWURF")).toMatchObject({ versendetAm: null, ergebnisFaelligAm: null });
    expect(await imKonto()).toBe(0);
    await aendereAbrechnung(editor, x.nk.id, await version(x.nk.id), { ...x.gleich, gesamt: "", umlagefaehig: "", nichtUmlagefaehig: "", ergebnis: "", posten: x.gleich.posten.slice(0, 1) });
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id: x.nk.id } })).toMatchObject({ gesamtCent: 12_000 });
    const wieder = await setze(x.nk.id, "VERSENDET");
    expect(wieder.versendetAm?.getTime()).toBe(heute().getTime());
    expect(wieder.ergebnisFaelligAm).toBeNull();
    expect(await imKonto()).toBe(1);
    await setze(x.nk.id, "ENTWURF");
    await loescheAbrechnung(admin, x.nk.id);
    expect(await db.abrechnung.count()).toBe(0);
  });

  it("Hausgeld: auch „erledigt“ änderbar; löschen nicht, solange eine versendete Nebenkostenabrechnung darauf aufbaut", async () => {
    const b = await finanzBestand(editor);
    const hg = await legeAbrechnungAn(editor, b.wohnungA.id, { art: "HAUSGELD", jahr: V, status: "ERLEDIGT", posten: [{ bezeichnung: "A", betrag: "10" }] });
    await aendereAbrechnung(editor, hg.id, 1, { art: "HAUSGELD", jahr: V, posten: [{ bezeichnung: "B", betrag: "20" }] });
    const nk = await legeAbrechnungAn(editor, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: V, mietverhaeltnisId: b.mvA.id, grundlageId: hg.id });
    await setze(nk.id, "VERSENDET");
    await expect(loescheAbrechnung(admin, hg.id)).rejects.toThrow(`Diese Hausgeld-Abrechnung ist die Grundlage für die versendete Nebenkostenabrechnung ${V} für Erika Muster.`);
    await setze(nk.id, "ENTWURF");
    await loescheAbrechnung(admin, hg.id);
    expect(await db.abrechnung.findUniqueOrThrow({ where: { id: nk.id } })).toMatchObject({ grundlageId: null });
  });

  it("Hauskosten: Posten, Zeitraum, Übernahme und Löschen abgelehnt, Notiz frei; im Entwurf wieder frei; „erzeugen“ geht weiter", async () => {
    const objekt = await legeWohnobjektAn(editor, { name: "Mehrhaus", strasse: "Weg 3", plz: "12345", ort: "Berlin", weg: "nein" });
    const eg = await legeWohnungAn(editor, objekt.id, { bezeichnung: "EG", wohnflaecheQm: "80" });
    const og = await legeWohnungAn(editor, objekt.id, { bezeichnung: "OG", wohnflaecheQm: "80" });
    const m1 = await legeMietverhaeltnisAn(editor, eg.id, { beginn: "2020-01-01", kaltmiete: "800", mieter: [{ name: "Eva Erd" }] });
    await legeMietverhaeltnisAn(editor, og.id, { beginn: "2020-01-01", kaltmiete: "800", mieter: [{ name: "Otto Ober" }] });
    const bu = await legeBuchungAn(editor, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "480", datum: `${V}-02-01`, beschreibung: "Versicherung" });
    const weitere = await legeBuchungAn(editor, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "60", datum: `${V}-04-01`, beschreibung: "Müllabfuhr" });
    const h = await legeHauskostenAn(editor, objekt.id, {
      jahr: String(V),
      posten: [
        { kostenart: "13", bezeichnung: "Versicherung", betrag: "480", umlageschluessel: "WOHNFLAECHE", buchungId: bu.id },
        { kostenart: "4", bezeichnung: "Heizung", betrag: "300", umlageschluessel: "DIREKT", einzelbetraege: { [eg.id]: "100", [og.id]: "200" } },
      ],
    });
    const hv = async () => (await db.hauskosten.findUniqueOrThrow({ where: { id: h.id } })).version;
    const eingabe = async (teil: Record<string, unknown> = {}) => ({
      jahr: String(V),
      posten: (await holeHauskosten(editor, h.id)).posten.map((p) => ({ ...p, betrag: p.betragCent, einzelbetraege: p.einzelbetraege as Record<string, number> | null, lohnanteil: p.lohnanteilCent })),
      ...teil,
    });
    await erzeugeAbrechnungenAusHauskosten(editor, h.id);
    expect((await holeHauskostenStand(viewer, h.id)).sperre).toBeNull();
    const a1 = await db.abrechnung.findFirstOrThrow({ where: { mietverhaeltnisId: m1.id } });
    await setze(a1.id, "VERSENDET");

    const GRUND = `Die Hauskosten ${V} stehen fest: Auf ihnen beruht die versendete Nebenkostenabrechnung ${V} für Eva Erd.`;
    expect((await holeHauskostenStand(viewer, h.id)).sperre).toMatchObject({ meldung: expect.stringContaining(GRUND), abrechnungen: [{ href: `/abrechnungen/${a1.id}` }] });
    const e = await eingabe();
    await expect(aendereHauskosten(editor, h.id, await hv(), { ...e, posten: e.posten.slice(0, 1) })).rejects.toThrow(`Nicht mehr änderbar: Posten. ${GRUND}`);
    await expect(aendereHauskosten(editor, h.id, await hv(), { ...e, posten: e.posten.map((p) => ({ ...p, bezeichnung: `${p.bezeichnung}!` })) })).rejects.toThrow(/Posten\./);
    await expect(aendereHauskosten(editor, h.id, await hv(), { ...e, zeitraumBis: `${V}-11-30` })).rejects.toThrow(/Zeitraum\./);
    await expect(uebernimmHauskostenBuchungen(editor, h.id, await hv(), { buchungen: [{ id: weitere.id, an: "on" }] })).rejects.toThrow(GRUND);
    await expect(loescheHauskosten(admin, h.id)).rejects.toThrow(GRUND);
    expect(await db.hauskostenposten.count()).toBe(2);
    expect((await aendereHauskosten(editor, h.id, await hv(), { ...e, notiz: "Beleg fehlt" })).notiz).toBe("Beleg fehlt");
    // Abrechnungen erzeugen bleibt möglich (Entwürfe), die versendete bleibt unverändert
    expect(await erzeugeAbrechnungenAusHauskosten(editor, h.id)).toMatchObject({ angelegt: 0, weichtAb: [] });

    await setze(a1.id, "ENTWURF");
    await uebernimmHauskostenBuchungen(editor, h.id, await hv(), { buchungen: [{ id: weitere.id, an: "on" }] });
    await loescheHauskosten(admin, h.id);
    expect(await db.hauskosten.count()).toBe(0);
  });

  it("Umweg geschlossen: Buchung bleibt gebunden, bis die Abrechnung auf Entwurf steht; dann nennt die Rückfrage den Posten", async () => {
    const x = await bestand();
    await setze(x.nk.id, "VERSENDET");
    await expect(aendereAbrechnung(editor, x.nk.id, await version(x.nk.id), { ...x.gleich, posten: x.gleich.posten.slice(1) })).rejects.toBeInstanceOf(RegelFehler);
    await expect(loescheBuchung(editor, x.bu.id)).rejects.toThrow(/versendeten Nebenkostenabrechnung/);
    expect(await herkunftHinweiseFuer(editor, [x.bu.id])).toEqual({});
    await setze(x.nk.id, "ENTWURF");
    expect(await herkunftHinweiseFuer(editor, [x.bu.id])).toEqual({
      [x.bu.id]: `Daraus stammt der Posten „Versicherung“ der Nebenkostenabrechnung ${V} (Entwurf); er bleibt mit seinem Betrag stehen und verliert die Herkunft.`,
    });
    const vorher = await version(x.nk.id);
    await loescheBuchung(editor, x.bu.id);
    expect(await db.abrechnungsposten.findUniqueOrThrow({ where: { id: x.posten[0].id } })).toMatchObject({ betragCent: 12_000, buchungId: null });
    // wer die Abrechnung noch mit dem Stand davor versendet, bekommt den Hinweis „inzwischen geändert“
    await expect(setzeAbrechnungsStatus(editor, x.nk.id, vorher, { status: "VERSENDET" })).rejects.toBeInstanceOf(KonfliktFehler);
    expect(await herkunftHinweiseFuer(editor, [])).toEqual({});
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre2“: Gleichzeitigkeit von Versand und Löschen (Datenbank)", () => {
  mitLeererDatenbank();
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("Versand zuerst: das Löschen wartet und wird abgelehnt", async () => {
    const x = await bestand();
    let loeschen: Promise<unknown> = Promise.resolve();
    await db.$transaction(async (tx) => {
      await tx.abrechnung.update({ where: { id: x.nk.id }, data: { status: "VERSENDET", version: { increment: 1 } } });
      let fertig = false;
      loeschen = loescheBuchung(editor, x.bu.id).catch((e: unknown) => e).finally(() => (fertig = true));
      await pause(300);
      expect(fertig).toBe(false);
    });
    expect(await loeschen).toBeInstanceOf(RegelFehler);
    expect(await db.buchung.count({ where: { id: x.bu.id } })).toBe(1);
  });

  it("Löschen zuerst: der Versand wartet und bekommt den Hinweis statt eines stillen Versands", async () => {
    const x = await bestand();
    const v = await version(x.nk.id);
    let versand: Promise<unknown> = Promise.resolve();
    await db.$transaction(async (tx) => {
      const ids = await sperreAbrechnungenZuBuchungen(tx, [x.bu.id]);
      expect(ids).toEqual([x.nk.id]);
      let fertig = false;
      versand = setzeAbrechnungsStatus(editor, x.nk.id, v, { status: "VERSENDET" }).catch((e: unknown) => e).finally(() => (fertig = true));
      await pause(300);
      expect(fertig).toBe(false);
      await tx.buchung.delete({ where: { id: x.bu.id } });
      await vermerkeHerkunftsverlust(tx, ids);
    });
    expect(await versand).toBeInstanceOf(KonfliktFehler);
    expect((await db.abrechnung.findUniqueOrThrow({ where: { id: x.nk.id } })).status).toBe("ENTWURF");
  });

  it("gezahlte Vorauszahlung: gesperrt wird die Abrechnung mit Grundlage „gezahlt“ im Zeitraum, sonst keine", async () => {
    const b = await finanzBestand(editor);
    const zahlung = (datum: string) => legeBuchungAn(editor, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "100", datum });
    const drin = await zahlung(`${V}-05-03`);
    const spaeter = await zahlung(`${V + 1}-01-03`);
    const nk = await legeAbrechnungAn(editor, b.wohnungA.id, { art: "NEBENKOSTEN", jahr: V, mietverhaeltnisId: b.mvA.id, vorauszahlungGrundlage: "GEZAHLT" });
    await db.$transaction(async (tx) => {
      expect(await sperreAbrechnungenZuBuchungen(tx, [drin.id])).toEqual([nk.id]);
      expect(await sperreAbrechnungenZuBuchungen(tx, [spaeter.id])).toEqual([]);
    });
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre2“: Verteilung nur mit Bestätigung ändern (Datenbank)", () => {
  mitLeererDatenbank();
  const felder = (jahr: number) => ({ art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "3000", datum: `${jahr}-05-10`, beschreibung: "Dach" });

  it("Zahlung im Vorjahr: aufheben, Jahre ändern und Rest ansetzen bzw. zurücknehmen nur mit Haken; andere Felder ohne", async () => {
    const b = await finanzBestand(editor);
    const bu = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, ...felder(V), verteilungJahre: "3" });
    const frage = `Die Verteilung läuft seit ${V}. Ist ${V} schon erklärt? Dann ändert`;
    await expect(aendereBuchung(editor, bu.id, 1, { ...felder(V), verteilungJahre: "" })).rejects.toThrow(`Bitte ausdrücklich bestätigen: ${frage} das Aufheben die Zahlen der Folgejahre.`);
    await expect(aendereBuchung(editor, bu.id, 1, { ...felder(V), verteilungJahre: "4", verteilungBestaetigt: "nein" })).rejects.toThrow(`${frage} das die Zahlen der Folgejahre.`);
    await expect(setzeVerteilungsRest(editor, bu.id, 1, V + 1)).rejects.toThrow(frage);
    const text = await aendereBuchung(editor, bu.id, 1, { ...felder(V), verteilungJahre: "3", beschreibung: "Dach neu" });
    expect(text).toMatchObject({ beschreibung: "Dach neu", verteilungJahre: 3 });
    await setzeVerteilungsRest(editor, bu.id, 2, V + 1, true);
    await expect(setzeVerteilungsRest(editor, bu.id, 3, null)).rejects.toThrow(frage);
    const aufgehoben = await aendereBuchung(editor, bu.id, 3, { ...felder(V), verteilungJahre: "", verteilungBestaetigt: "ja" });
    expect(aufgehoben).toMatchObject({ verteilungJahre: null, restAnsetzenJahr: null });
    const audit = await db.auditLog.findMany({ where: { objektId: bu.id, aktion: "aendern" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => (a.details as { verteilungBestaetigt?: boolean }).verteilungBestaetigt ?? false)).toEqual([false, true, true]);
    // erstmaliges Verteilen einer alten Zahlung: ohne Rückfrage
    await aendereBuchung(editor, bu.id, 4, { ...felder(V), verteilungJahre: "2" });
  });

  it("Zahlung im laufenden Jahr: ohne Rückfrage", async () => {
    const b = await finanzBestand(editor);
    const bu = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, ...felder(V + 1), verteilungJahre: "3" });
    await setzeVerteilungsRest(editor, bu.id, 1, V + 2);
    expect(await aendereBuchung(editor, bu.id, 2, { ...felder(V + 1), verteilungJahre: "" })).toMatchObject({ verteilungJahre: null });
  });
});
