// Datenbank-Test (Paket „startseite“): „Als Nächstes“ und „Was steht an“ über alle Quellen, ohne Doppel, je Person nur ihr Bereich, Kontoumsätze nur
// eigene und nur für Bearbeiter, Erledigen mit Rückweg samt Hinweis.

import { describe, expect, it } from "vitest";
import type { UeberschussDaten } from "@/lib/auswertungen/typen";
import { datumZuEingabe, heute as heuteBerechnen, plusTage } from "@/lib/datum";
import { leseEinstellungen } from "@/lib/erinnerungen/einstellungen";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { mitNutzern, type TestNutzer } from "@/server/schnittstellen/test-hilfe";
import { ladeAlsNaechstes, ladeWasStehtAn } from "./als-naechstes";
import { ladeAuswertung, ladeUeberschussDiesesJahr } from "./auswertungen";
import { legeBuchungAn } from "./buchungen";
import { aendereAufgabe, legeAufgabeAn, listeAufgaben, setzeAufgabenStatus } from "./aufgaben";
import { markiereErinnerungenGelesen, markiereErinnerungGelesen, markiereUngelesen, zaehleMeineErinnerungen } from "./erinnerungen";
import { interessentenBestand } from "./interessenten-test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";

const heute = heuteBerechnen();
const tag = (abstand: number) => datumZuEingabe(plusTage(heute, abstand));

describe.skipIf(!hatTestDatenbank)("Als Nächstes (Datenbank)", () => {
  const n = mitNutzern();

  const umsaetze = async (nutzer: TestNutzer, anzahl: number) => {
    const { id } = await db.kontoimport.create({ data: { nutzerId: nutzer.id, dateiname: "auszug.csv", dateiSha256: "0", zeilen: anzahl } });
    for (let i = 0; i < anzahl; i++) await db.kontoumsatz.create({ data: { importId: id, nutzerId: nutzer.id, fingerabdruck: `${id}-${i}`, datum: heute, betragCent: 100, status: i === 0 && anzahl > 2 ? "GEBUCHT" : "OFFEN" } });
  };
  const lauf = () => fuehreErinnerungslaufAus({ ohneVersand: true });
  const titel = async (nutzer: TestNutzer) => (await ladeAlsNaechstes(nutzer.sitzung)).zeilen.map((z) => z.titel);

  it("leer ohne Punkte; ohne Termin steht nichts da, außer es ist dringend", async () => {
    const ad = n.admin.sitzung;
    const { w1 } = await interessentenBestand(ad);
    expect(await ladeAlsNaechstes(ad)).toMatchObject({ zeilen: [], gesamt: 0 });
    await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "irgendwann" });
    await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "in zwei Wochen", faelligAm: tag(14) });
    expect((await ladeAlsNaechstes(ad)).gesamt).toBe(0);
    await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "dringend ohne Termin", prioritaet: "DRINGEND" });
    expect(await titel(n.admin)).toEqual(["dringend ohne Termin"]);
  });

  it("eine Reihenfolge über Rückstand, Aufgaben und Kontoumsätze; Knopf führt zum Eintrag; Betrachter ohne Erledigen und Sammelpunkte", async () => {
    const ad = n.admin.sitzung;
    const { w1, objekt } = await interessentenBestand(ad);
    const mv = await legeMietverhaeltnisAn(ad, w1.id, { beginn: tag(-100), kaltmiete: "600", mieter: [{ name: "Mara Muster" }] });
    const bald = await legeAufgabeAn(ad, { wohnobjektId: objekt.id, titel: "bald", faelligAm: tag(3) });
    const alt = await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "überfällig", faelligAm: tag(-3) });
    await umsaetze(n.admin, 4);
    await umsaetze(n.editor, 1);
    await db.email.create({ data: { gmailId: "g1", threadId: "t1", von: "a@example.com", an: "b@example.com", betreff: "Werbung", datum: new Date(), text: "x" } as never });

    const a = await ladeAlsNaechstes(ad);
    expect(a.zeilen.map((z) => [z.titel, z.knopf])).toEqual([
      ["Mietrückstand: Mara Muster", "Mietkonto"],
      ["überfällig", "Aufgabe öffnen"],
      ["bald", "Aufgabe öffnen"],
      ["3 Umsätze zu prüfen", "Umsätze prüfen"],
    ]);
    // E-Mails ohne Ort zählen dort nicht mit, stehen aber unter „Was steht an“ › „Außerdem offen“
    expect(a.gesamt).toBe(4);
    expect((await ladeWasStehtAn(ad)).ausserdem.map((z) => z.titel).slice(-2)).toEqual(["3 Umsätze zu prüfen", "1 E-Mail ohne Ort"]);
    expect(a.zeilen[0].ziel).toBe(`/mietverhaeltnisse/${mv.id}?reiter=geld#mietkonto`);
    expect(a.zeilen[1]).toMatchObject({ ziel: `/wohnungen/${w1.id}?reiter=vorgaenge#aufgabe-${alt.id}`, aufgabe: { id: alt.id, version: 1, status: "OFFEN" } });
    expect(a.zeilen[2].ziel).toContain(`/wohnobjekte/${objekt.id}`);
    expect(a.zeilen[2].ziel).toContain(`#aufgabe-${bald.id}`);
    expect(a.zeilen[3].ziel).toBe("/kontoabgleich");
    expect([...a.gezeigt.get("aufgabe")!].sort()).toEqual([alt.id, bald.id].sort());
    // Umsätze gehören der Person, die sie eingelesen hat
    expect(await titel(n.editor)).toContain("1 Umsatz zu prüfen");
    const v = await ladeAlsNaechstes(n.viewer.sitzung);
    expect(v.zeilen.map((z) => z.titel)).toEqual(["Mietrückstand: Mara Muster", "überfällig", "bald"]);
    expect(v.zeilen.every((z) => z.aufgabe === null)).toBe(true);
    // Ansicht „Eigenheim“ lässt Quellen weg, ein abgeschalteter Anlass ebenso
    expect((await ladeAlsNaechstes(ad, { ohne: (q) => q === "rueckstand" })).zeilen[0].titel).toBe("überfällig");
    const e = leseEinstellungen(null);
    await db.user.update({ where: { id: n.admin.id }, data: { erinnerungsEinstellungen: { ...e, anlaesse: { ...e.anlaesse, aufgaben: false } } } });
    expect(await titel(n.admin)).toEqual(["Mietrückstand: Mara Muster", "3 Umsätze zu prüfen"]);
  });

  it("gebündelt: die dringendste Aufgabe bleibt mit „Erledigt“ stehen, die nächste rückt nach", async () => {
    const ad = n.admin.sitzung;
    const { w1, w2 } = await interessentenBestand(ad);
    for (const [i, w] of [w1, w2, w1, w2].entries()) await legeAufgabeAn(ad, { wohnungId: w.id, titel: `A${i}`, faelligAm: tag(-10 + i) });
    for (const w of [w1, w2]) await legeMietverhaeltnisAn(ad, w.id, { beginn: tag(-100), kaltmiete: "600", mieter: [{ name: `Mieter ${w.id}` }] });
    await umsaetze(n.admin, 1);
    await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "bald", faelligAm: tag(2) });
    const a = await ladeAlsNaechstes(ad);
    expect(a.gesamt).toBe(8);
    expect(a.zeilen).toHaveLength(5);
    // Kontoumsätze haben hier noch Platz; sonst nennt `umsaetze` ihre Zahl
    expect(a.umsaetze + a.zeilen.filter((z) => z.quelle === "kontoumsaetze").length).toBe(1);
    expect(a.zeilen[2]).toMatchObject({ titel: "A0", knopf: "Aufgaben öffnen", ziel: "/aufgaben", aufgabe: { titel: "A0" } });
    expect(a.zeilen[2].text).toContain("dazu 3 weitere fällige Aufgaben");
    expect(a.gezeigt.get("aufgabe")!.size).toBe(5);
    const x = a.zeilen[2].aufgabe!;
    await setzeAufgabenStatus(ad, x.id, x.version, { status: "ERLEDIGT" });
    expect((await ladeAlsNaechstes(ad)).zeilen[2].titel).toBe("A1");
  });

  it("ohne Doppel: steht „Kaution abrechnen“ als Frist da, fehlt die Aufgabe der App – auch im Filter der Karte darunter", async () => {
    const ad = n.admin.sitzung;
    const { w1 } = await interessentenBestand(ad);
    const mv = await legeMietverhaeltnisAn(ad, w1.id, { beginn: tag(-400), ende: tag(-20), kaltmiete: "600", kaution: "1000", kontoAb: tag(-1), mieter: [{ name: "Mara Muster" }] });
    await db.kautionsbewegung.create({ data: { mietverhaeltnisId: mv.id, datum: plusTage(heute, -390), art: "EINZAHLUNG", betragCent: 100_000 } });
    await db.aufgabe.create({ data: { titel: "Kaution der App", wohnungId: w1.id, mietverhaeltnisId: mv.id, faelligAm: plusTage(heute, 2), auszugSchritt: "KAUTION" } });
    const a = await ladeAlsNaechstes(ad);
    const alle = a.zeilen.map((z) => z.quelle);
    expect(alle).toContain("kaution-abrechnen");
    expect(a.zeilen.map((z) => z.titel)).not.toContain("Kaution der App");
    expect((await listeAufgaben(ad, { status: "offen", ohneAnlaesse: a.ohneAnlaesse })).gesamt).toBe(0);
    await lauf();
    const w = await ladeWasStehtAn(ad);
    expect(w.hinweise.map((h) => h.anlass)).toContain("kaution-abrechnen");
    expect(w.ausserdem.map((z) => z.titel)).not.toContain("Kaution der App");
  });

  it("Erledigen nimmt Hinweis und Zahl an der Glocke für alle sofort weg, der Rückweg bringt sie zurück", async () => {
    const ad = n.admin.sitzung;
    const { w1 } = await interessentenBestand(ad);
    const a = await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "Rinne reinigen", faelligAm: tag(-1) });
    await legeAufgabeAn(ad, { wohnungId: w1.id, titel: "morgen", faelligAm: tag(1) });
    await lauf();
    const vorher = await ladeWasStehtAn(ad);
    expect(vorher.hinweise.find((h) => h.anlass === "aufgabe")).toMatchObject({ titel: "Rinne reinigen", aufgabe: { id: a.id, version: 1 }, ziel: expect.stringContaining(`#aufgabe-${a.id}`) });
    expect(vorher.ausserdem.map((z) => z.titel)).toEqual(["morgen"]);
    expect((await ladeWasStehtAn(n.viewer.sitzung)).hinweise.find((h) => h.anlass === "aufgabe")?.aufgabe).toBeNull();
    const glocke = await zaehleMeineErinnerungen(ad);

    await expect(setzeAufgabenStatus(n.viewer.sitzung, a.id, 1, { status: "ERLEDIGT" })).rejects.toThrow();
    await setzeAufgabenStatus(n.editor.sitzung, a.id, 1, { status: "ERLEDIGT" });
    for (const p of [n.admin, n.viewer]) expect((await ladeWasStehtAn(p.sitzung)).hinweise.some((h) => h.anlass === "aufgabe")).toBe(false);
    expect(await zaehleMeineErinnerungen(ad)).toBe(glocke - 1);
    // veraltete Version wird abgelehnt
    await expect(setzeAufgabenStatus(ad, a.id, 1, { status: "OFFEN" })).rejects.toThrow();
    await setzeAufgabenStatus(ad, a.id, 2, { status: "OFFEN" });
    expect((await ladeWasStehtAn(ad)).hinweise.some((h) => h.anlass === "aufgabe")).toBe(true);
    expect(await zaehleMeineErinnerungen(ad)).toBe(glocke);
    await lauf();
    expect((await ladeWasStehtAn(ad)).hinweise.some((h) => h.anlass === "aufgabe")).toBe(true);

    // Beim Bearbeiten ebenso; wieder geöffnet mit neuem, späterem Termin kommt der alte Hinweis nicht zurück.
    await aendereAufgabe(ad, a.id, 3, { titel: "Rinne reinigen", faelligAm: tag(-1), status: "ERLEDIGT" });
    expect((await ladeWasStehtAn(ad)).hinweise.some((h) => h.anlass === "aufgabe")).toBe(false);
    await aendereAufgabe(ad, a.id, 4, { titel: "Rinne reinigen", faelligAm: tag(5), status: "OFFEN" });
    expect((await ladeWasStehtAn(ad)).hinweise.some((h) => h.anlass === "aufgabe")).toBe(false);
  });

  it("nur E-Mails ohne Ort: „Als Nächstes“ ist leer", async () => {
    await db.email.create({ data: { gmailId: "g2", threadId: "t2", von: "a@example.com", an: "b@example.com", betreff: "Werbung", datum: new Date(), text: "x" } as never });
    expect(await ladeAlsNaechstes(n.admin.sitzung)).toMatchObject({ zeilen: [], gesamt: 0 });
    expect((await ladeWasStehtAn(n.admin.sitzung)).ausserdem.map((z) => z.titel)).toEqual(["1 E-Mail ohne Ort"]);
  });

  it("„Was steht an“ fasst Gleichartiges zusammen; „Als gelesen“ gilt allen darin und nur den eigenen, mit Rückweg", async () => {
    const ad = n.admin.sitzung;
    const { w1 } = await interessentenBestand(ad);
    for (const [i, abstand] of [-9, -8, -7, 0].entries()) await legeAufgabeAn(ad, { wohnungId: w1.id, titel: `A${i}`, faelligAm: tag(abstand) });
    await lauf();
    const w = await ladeWasStehtAn(ad);
    const alle = w.gruppen.flatMap((g) => g.zeilen);
    const buendel = alle.find((z) => z.art === "buendel");
    if (buendel?.art !== "buendel") throw new Error("Bündel erwartet");
    expect(buendel).toMatchObject({ titel: "3 fällige Aufgaben", anlass: "aufgabe" });
    expect(buendel.hinweise.map((h) => h.titel)).toEqual(["A0", "A1", "A2"]);
    expect(buendel.hinweise.every((h) => h.aufgabe !== null)).toBe(true);
    // Heute fällig ist eine andere Stufe und Gruppe
    expect(alle.some((z) => z.art === "einzeln" && z.hinweis.titel === "A3")).toBe(true);
    expect(w.gruppen.reduce((s, g) => s + g.anzahl, 0)).toBe(w.hinweise.length);
    // Die Glocke zählt weiter einzeln
    const glocke = await zaehleMeineErinnerungen(ad);
    expect(glocke).toBe(w.hinweise.length);

    const ids = buendel.hinweise.map((h) => h.id);
    expect(await markiereErinnerungenGelesen(n.editor.sitzung, ids)).toEqual([]);
    await markiereErinnerungGelesen(ad, ids[0]);
    const geaendert = await markiereErinnerungenGelesen(ad, [...ids, "gibt-es-nicht"]);
    expect(geaendert.sort()).toEqual(ids.slice(1).sort());
    expect(await zaehleMeineErinnerungen(ad)).toBe(glocke - 3);
    expect(await markiereUngelesen(ad, geaendert)).toBe(2);
    expect(await zaehleMeineErinnerungen(ad)).toBe(glocke - 1);
    // Anker gleich dem der live gerechneten Punkte
    expect(new Set(w.hinweise.map((h) => h.anker)).size).toBe(w.hinweise.length);
    expect(buendel.hinweise[0].anker).toContain(buendel.hinweise[0].aufgabe!.id);
  });

  it("Kachel „Überschuss dieses Jahr“: eingeschränkte Person nur mit ihren Orten, gleich ihrer Auswertung", async () => {
    const ad = n.admin.sitzung;
    const b = await bauePruefbestand(ad);
    const jahr = heute.getUTCFullYear();
    for (const [wohnobjektId, betrag] of [[b.eigen.o1.id, "111,00"], [b.fremd.o2.id, "999,00"]]) await legeBuchungAn(ad, { wohnobjektId, art: "EINNAHME", kategorie: "SONSTIGE", betrag, datum: `${jahr}-01-01` });
    for (const a of [b.erna, ad]) {
      const u = (await ladeAuswertung(a, { thema: "ueberschuss", von: jahr, bis: jahr, ort: null, eigentuemerId: null })).daten as UeberschussDaten;
      expect((await ladeUeberschussDiesesJahr(a)).ueberschussCent).toBe(u.gesamt.ueberschussCent);
    }
    expect((await ladeUeberschussDiesesJahr(ad)).einnahmenCent - (await ladeUeberschussDiesesJahr(b.erna)).einnahmenCent).toBeGreaterThanOrEqual(99_900);
  });

  it("eingeschränkte Person: nur ihre Orte, „Erledigt“ nur mit Recht am Ort", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const eigene = await legeAufgabeAn(n.admin.sitzung, { wohnobjektId: b.eigen.o1.id, titel: "Eigene", faelligAm: tag(-2) });
    await legeAufgabeAn(n.admin.sitzung, { wohnobjektId: b.fremd.o2.id, titel: "Fremde", faelligAm: tag(-2) });
    const titelVon = (l: { titel: string }[]) => l.map((z) => z.titel);
    const e = await ladeAlsNaechstes(b.erna);
    const alle = await ladeAlsNaechstes(n.admin.sitzung);
    expect(e.gesamt).toBeLessThan(alle.gesamt);
    expect(e.zeilen.find((z) => z.aufgabe?.id === eigene.id)).toBeTruthy();
    expect(titelVon(e.zeilen)).not.toContain("Fremde");
    const viewer = { ...b.erna, nutzer: { ...b.erna.nutzer, rolle: "VIEWER" as const } };
    expect((await ladeAlsNaechstes(viewer)).zeilen.every((z) => z.aufgabe === null)).toBe(true);
  });
});
