// Schritte der Neuvermietung (Paket „gefuehrt“) gegen DATABASE_URL_TEST: der Weg von der leeren Einheit bis zur Übergabe aus echten Daten, was Betrachter
// und Personen außerhalb des Bereichs bekommen, Belegung, und der Standwechsel in einem Zug mit denselben Prüfungen wie „Stand und Notiz“. Die Regeln selbst
// prüft src/lib/neuvermietung/weg.test.ts.

import { describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import type { WegSeite } from "@/lib/neuvermietung/weg";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { hebeStandAn } from "./interessenten";
import { interessentenBestand, linkFuer, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { legeMietvertragsentwurfAn } from "./mietvertraege";
import { holeNeuvermietungsWeg } from "./neuvermietung-weg";
import { beginneNeuvermietung, beginnVorgaben, brichNeuvermietungAb } from "./neuvermietungen";
import { legeSelbstnutzungAn } from "./selbstnutzungen";
import { bauePruefbestand, ernaAkteur } from "./sicht-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { legeUebergabeprotokollAn } from "./uebergabeprotokolle";
import { holeVertragsbedingungen, speichereVertragsbedingungen } from "./vertragsbedingungen";

const ANGEBOT = { kaltmiete: "650", kalteNebenkosten: "120", heizkosten: "80", kaution: "1950", freiAb: "2099-01-01" };

describe.skipIf(!hatTestDatenbank)("Schritte der Neuvermietung (Datenbank)", () => {
  const n = mitNutzern();
  const key = (a: Akteur): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
  const weg = async (a: Akteur, seite: WegSeite, id: string) => {
    const w = await holeNeuvermietungsWeg(a, seite, id);
    return w && Object.fromEntries(w.schritte.map((s) => [s.id, s.zustand]));
  };
  const schritt = async (a: Akteur, seite: WegSeite, id: string, s: string) => (await holeNeuvermietungsWeg(a, seite, id))!.schritte.find((x) => x.id === s)!;
  const nvVon = async (interessent: string) => (await db.interessent.findUniqueOrThrow({ where: { id: interessent } })).neuvermietungId!;

  it("von der leeren Einheit bis zur Übergabe: Der Stand kommt aus den Daten", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const { id: nv } = await beginneNeuvermietung(ed, w1.id, ANGEBOT);
    expect(await weg(ed, "neuvermietung", nv)).toMatchObject({ angebot: "erledigt", interessenten: "dran", uebernahme: "gesperrt" });
    const i = await neuerInteressent(ed, w1.id);
    expect(await weg(ed, "neuvermietung", nv)).toMatchObject({ interessenten: "erledigt", bedingungen: "dran", bescheid: "entfaellt" });

    // Fehlendes früh: Schlüssel, Zustand und Konto, mit derselben Prüfung wie beim Erzeugen
    const punkte = (await schritt(ed, "interessent", i, "bedingungen")).punkte.map((p) => p.text);
    expect(punkte).toEqual(expect.arrayContaining(["Zahl der Schlüssel an der Wohnung eintragen", "Zustand bei Übergabe", "IBAN für die Miete"]));
    const b = await holeVertragsbedingungen(ed, nv);
    const angaben = structuredClone(b.angaben);
    angaben.zustand.art = "RENOVIERT";
    angaben.zahlung = { ...angaben.zahlung, iban: "DE89370400440532013000", inhaber: "Vera Vermieter" };
    await speichereVertragsbedingungen(ed, nv, b.version, angaben);
    expect((await schritt(ed, "interessent", i, "bedingungen")).punkte).toEqual([{ text: "Zahl der Schlüssel an der Wohnung eintragen", href: expect.stringContaining(`/wohnungen/${w1.id}/bearbeiten`) }]);
    angaben.mietsache.schluessel = [{ art: "Haustür", anzahl: "2" }];
    await speichereVertragsbedingungen(ed, nv, b.version + 1, angaben);
    expect(await weg(ed, "interessent", i)).toMatchObject({ bedingungen: "erledigt", uebernahme: "dran" });

    await hebeStandAn(ed, i, await version(i), "AUSGEWAEHLT");
    const { mietverhaeltnisId: mv } = await uebernimmAlsMieter(ed, i, await version(i), { beginn: "2099-01-01", kaltmiete: "650", nebenkostenVorauszahlung: "200", kaution: "1950", mieter: [{ name: "Mara Muster" }] });
    for (const [seite, id] of [["neuvermietung", nv], ["interessent", i]] as const) expect(await weg(ed, seite, id), seite).toMatchObject({ uebernahme: "erledigt", mietvertrag: "dran", uebergabe: "offen" });
    expect(await weg(ed, "mietverhaeltnis", mv)).toEqual({ mietvertrag: "dran", uebergabe: "offen" });
    // Mit vollständigen Bedingungen fehlt dem Vertrag nichts mehr
    expect(await schritt(ed, "mietverhaeltnis", mv, "mietvertrag")).toMatchObject({ punkte: [], aktion: { art: "vertrag", mietverhaeltnisId: mv } });

    const { id: vertrag } = await legeMietvertragsentwurfAn(ed, mv);
    expect(await schritt(ed, "mietverhaeltnis", mv, "mietvertrag")).toMatchObject({ aktion: { text: "Prüfen und erzeugen", href: `/mietvertraege/${vertrag}` } });
    // Betrachter erfahren von Entwürfen nichts
    expect(await schritt(n.viewer.sitzung, "mietverhaeltnis", mv, "mietvertrag")).toMatchObject({ text: "Es gibt noch keinen Mietvertrag.", aktion: null, punkte: [] });
    await db.mietvertragsentwurf.update({ where: { id: vertrag }, data: { status: "ERZEUGT", erzeugtAm: new Date() } });
    expect(await schritt(ed, "mietverhaeltnis", mv, "mietvertrag")).toMatchObject({ aktion: { text: "Vertrag senden" } });

    const protokoll = await legeUebergabeprotokollAn(ed, mv, { art: "EINZUG" });
    expect((await schritt(ed, "mietverhaeltnis", mv, "uebergabe")).aktion).toMatchObject({ href: `/uebergaben/${protokoll.id}` });
    await db.uebergabeprotokoll.update({ where: { id: protokoll.id }, data: { status: "ABGESCHLOSSEN", abgeschlossenAm: new Date(), papierUnterschriftAm: heute(), papierUnterschriftHinweis: "Papier" } });
    await db.mietvertragsentwurf.update({ where: { id: vertrag }, data: { unterschriftErinnerungAus: true } });
    for (const [seite, id] of [["neuvermietung", nv], ["interessent", i], ["mietverhaeltnis", mv]] as const) expect(await holeNeuvermietungsWeg(ed, seite, id), seite).toBeNull();
  });

  it("Amt und Eingaben: nur Bearbeiter erfahren davon; Betrachter und Keys bekommen keine Aktionen", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const i = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await db.interessent.update({ where: { id: i }, data: { amtZahlt: true } });
    expect(await schritt(ed, "interessent", i, "bescheid")).toMatchObject({ zustand: "offen", aktion: { text: "Mietangebot erzeugen" } });
    await linkFuer(ed, i, "ANMIETUNG");
    expect((await schritt(ed, "interessent", i, "selbstauskunft")).aktion).toMatchObject({ text: "Links ansehen" });
    for (const a of [n.viewer.sitzung, key(ed)]) {
      const w = (await holeNeuvermietungsWeg(a, "interessent", i))!;
      expect(w.schritte.map((s) => s.id)).not.toContain("bescheid");
      expect(w.schritte.flatMap((s) => [s.aktion, ...s.punkte.map((p) => p.href)]).filter(Boolean)).toEqual([]);
    }
  });

  it("mehrere Interessenten: Nur wer allein am weitesten ist, steht im Weg der Neuvermietung", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    await neuerInteressent(ed, w1.id, "BESICHTIGT");
    const b = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN", { vorname: "Bea", name: "Beispiel" });
    const nv = await nvVon(b);
    expect((await schritt(ed, "neuvermietung", nv, "uebernahme")).aktion).toMatchObject({ art: "auswahl", interessentId: b });
    await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    expect((await schritt(ed, "neuvermietung", nv, "uebernahme")).aktion).toMatchObject({ text: "Person auswählen" });
    await brichNeuvermietungAb(ed, nv, (await db.neuvermietung.findUniqueOrThrow({ where: { id: nv } })).version);
    for (const [seite, id] of [["neuvermietung", nv], ["interessent", b]] as const) expect(await holeNeuvermietungsWeg(ed, seite, id)).toBeNull();
  });

  it("Selbstnutzung ohne Ende: Hinweis schon beim Beginnen, Übernahme gesperrt; mit Ende geht es weiter", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const s = await legeSelbstnutzungAn(ed, w1.id, { beginn: "2024-01-01" });
    expect((await beginnVorgaben(ed, w1.id)).belegung).toMatchObject({ art: "selbstnutzung", sperrt: true });
    const i = await neuerInteressent(ed, w1.id, "AUSGEWAEHLT");
    expect(await schritt(ed, "interessent", i, "uebernahme")).toMatchObject({ zustand: "gesperrt", text: expect.stringContaining("selbst genutzt") });
    expect((await uebernahmeVorgaben(ed, i)).belegung).toMatchObject({ sperrt: true });
    // Die Sperre ist nur die Anzeige dessen, was der Dienst ohnehin ablehnt
    await expect(uebernimmAlsMieter(ed, i, await version(i), { beginn: "2099-01-01", kaltmiete: "650", mieter: [{ name: "Mara Muster" }] })).rejects.toThrow(/überschneidet sich mit der Selbstnutzung/);
    await db.selbstnutzung.update({ where: { id: s.id }, data: { ende: plusTage(heute(), -1) } });
    expect((await schritt(ed, "interessent", i, "uebernahme")).zustand).not.toBe("gesperrt");
  });

  it("außerhalb des Bereichs und unbekannt: 404 von jeder Seite", async () => {
    const { fremd: f, ernaId } = await bauePruefbestand(n.admin.sitzung);
    const erna = () => ernaAkteur(ernaId);
    for (const [seite, id] of [["neuvermietung", f.neuvermietung.id], ["interessent", f.interessent.id], ["mietverhaeltnis", f.mv2.id]] as const) await expect(holeNeuvermietungsWeg(erna(), seite, id), seite).rejects.toThrow(NichtGefundenFehler);
    for (const seite of ["neuvermietung", "interessent"] as const) await expect(holeNeuvermietungsWeg(n.admin.sitzung, seite, "gibt-es-nicht")).rejects.toThrow(NichtGefundenFehler);
    // Ein von Hand angelegtes Mietverhältnis hat keinen Weg
    expect(await holeNeuvermietungsWeg(n.admin.sitzung, "mietverhaeltnis", f.mv2.id)).toBeNull();
  });

  it("Standwechsel in einem Zug: Verlauf und AuditLog wie bisher, nur nach vorn, Version und Rechte geprüft", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const i = await neuerInteressent(ed, w1.id);
    const v = Number(await version(i));
    await expect(hebeStandAn(n.viewer.sitzung, i, v, "WILL_ANMIETEN")).rejects.toThrow(VerbotenFehler);
    await expect(hebeStandAn(key(ed), i, v, "WILL_ANMIETEN")).rejects.toThrow(VerbotenFehler);
    await expect(hebeStandAn(ed, i, v + 1, "WILL_ANMIETEN")).rejects.toThrow(KonfliktFehler);
    for (const unzulaessig of ["VERTRAG", "ABGESAGT", ""]) await expect(hebeStandAn(ed, i, v, unzulaessig)).rejects.toThrow("Auf diesen Stand");
    expect(await version(i)).toBe(String(v));

    expect(await hebeStandAn(ed, i, v, "AUSGEWAEHLT")).toEqual({ version: v + 1, gewechselt: true });
    expect(await version(i)).toBe(String(v + 1));
    // Schon erreicht: nichts geschieht, auch kein Rückschritt
    expect(await hebeStandAn(ed, i, v + 1, "WILL_ANMIETEN")).toEqual({ version: v + 1, gewechselt: false });
    expect(await db.interessentVerlauf.findMany({ where: { interessentId: i, vonStand: { not: null } }, select: { vonStand: true, nachStand: true, nutzerId: true, ueberKey: true } })).toEqual([{ vonStand: "ANFRAGE", nachStand: "AUSGEWAEHLT", nutzerId: ed.nutzer.id, ueberKey: false }]);
    expect((await db.auditLog.findMany({ where: { objektArt: "Interessent", objektId: i, aktion: "status" }, select: { details: true } })).map((a) => a.details)).toEqual([{ von: "ANFRAGE", nach: "AUSGEWAEHLT" }]);

    await db.interessent.update({ where: { id: i }, data: { stand: "ABGESAGT" } });
    await expect(hebeStandAn(ed, i, v + 1, "WILL_ANMIETEN")).rejects.toThrow(RegelFehler);
    const b = await neuerInteressent(ed, w1.id);
    await db.neuvermietung.updateMany({ where: { id: await nvVon(b) }, data: { abgeschlossenAm: heute(), abschluss: "ABGEBROCHEN" } });
    await expect(hebeStandAn(ed, b, await version(b), "WILL_ANMIETEN")).rejects.toThrow("Die Neuvermietung zu diesem Interessenten ist abgeschlossen");
  });
});
