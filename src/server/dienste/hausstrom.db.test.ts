// Datenbank-Tests des Pakets „hausstrom“: Schalter „Strom aus einer Anlage des Hauses“ von den Vertragsbedingungen bis zum Mietvertrag, eine
// Vorauszahlung am Mietverhältnis, Mietangebot, Hinweis an der Nebenkostenabrechnung. Alle Namen und Zahlen erfunden.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Angaben } from "@/lib/mietvertrag/angaben";
import { schalteStrom } from "@/lib/mietvertrag/strom";
import { vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { legeAbrechnungAn } from "./abrechnungen";
import { setzeBankverbindungAmOrt } from "./bankverbindung";
import { linkVorgaben } from "./interessenten-links";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { erzeugeMietangebot, erzeugeVertragsentwurf, ladeInteressentSchreiben } from "./interessenten-schreiben";
import { setzeInteressentStand } from "./interessenten";
import { interessentenBestand, neuerInteressent, version } from "./interessenten-test-hilfe";
import { uebernahmeVorgaben, uebernimmAlsMieter } from "./interessenten-uebernahme";
import { mitFrischenBegrenzungen } from "./mieter-test-hilfe";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { aendereMietvertragsentwurf, erzeugeMietvertrag, holeMietvertragsentwurf, legeMietvertragsentwurfAn } from "./mietvertraege";
import { holeNebenkostenStand } from "./nebenkosten-stand";
import { beginneNeuvermietung } from "./neuvermietungen";
import { hatTestDatenbank, mieterEingabe } from "./test-hilfe";
import { holeVertragsbedingungen, speichereVertragsbedingungen } from "./vertragsbedingungen";
import { haengeVertragsdokumentAn } from "./vertragsdokumente";

const ANGEBOT = { kaltmiete: "600", kalteNebenkosten: "120", heizkosten: "80", haushaltsstrom: "40", kaution: "1.800", freiAb: "2099-02-01" };
const normal = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

describe.skipIf(!hatTestDatenbank)("Strom aus einer Anlage des Hauses (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-hausstrom-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  const fertig = (a: Angaben) => {
    a.zustand.art = "RENOVIERT";
    a.mietsache.schluessel = [{ art: "Haustür", anzahl: "3" }];
  };
  async function bestand(angebot: Record<string, string> = ANGEBOT) {
    const ed = n.editor.sitzung;
    const b = await interessentenBestand(n.admin.sitzung);
    await setzeBankverbindungAmOrt(n.admin.sitzung, { wohnobjektId: b.objekt.id }, "0", { iban: "DE89370400440532013000", kontoinhaber: "Vera Vermieter" });
    const { id: nv } = await beginneNeuvermietung(ed, b.w1.id, angebot);
    return { ed, nv, ...b };
  }
  /** wie im Formular: Schalter über `schalteStrom` */
  async function schalte(ed: Akteur, nv: string, anlage = "Blockheizkraftwerk im Keller") {
    const b = await holeVertragsbedingungen(ed, nv);
    fertig(b.angaben);
    const angaben = schalteStrom(b.angaben, true, b.haushaltsstromCent);
    angaben.strom.anlage = anlage;
    return speichereVertragsbedingungen(ed, nv, b.version, angaben);
  }
  const pdf = async (ed: Akteur, id: string, schreiben: Promise<{ id: string }>) => normal((await lesePdf((await ladeInteressentSchreiben(ed, id, (await schreiben).id)).inhalt)).text);

  it("vom Angebot über Bedingungen, Mietangebot und Entwurf bis zum Mietvertrag; das Mietverhältnis führt eine Summe", async () => {
    const { ed, nv, w1 } = await bestand();
    expect(await holeVertragsbedingungen(ed, nv)).toMatchObject({ haushaltsstromCent: 4_000, angaben: { strom: { aktiv: false }, betriebskosten: { betrag: "120,00", heizBetrag: "80,00" } } });
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    expect(await pdf(ed, id, erzeugeMietangebot(ed, id, {}))).toContain("Haushaltsstrom im Monat");
    await schalte(ed, nv);
    // Der Betrag bleibt beim Angebot; beim nächsten Öffnen steckt er wieder genau einmal darin.
    expect((await db.neuvermietung.findUniqueOrThrow({ where: { id: nv } })).vertragsbedingungen).toMatchObject({ strom: { aktiv: true, anlage: "Blockheizkraftwerk im Keller" }, betriebskosten: { betrag: "" } });
    expect((await holeVertragsbedingungen(ed, nv)).angaben.betriebskosten).toMatchObject({ betrag: "160,00", heizBetrag: "80,00" });
    expect((await linkVorgaben(ed, w1.id)).stromGeregelt).toBe(true);

    const angebot = await pdf(ed, id, erzeugeMietangebot(ed, id, {}));
    for (const t of ["Kalte Nebenkosten im Monat (Vorauszahlung) 160,00 €", "Darin enthalten: Strom der Wohnung rund 40,00 € im Monat", "ohne Strom) 720,00 €", "Gesamtbetrag im Monat 840,00 €"]) expect(angebot).toContain(t);
    expect(angebot).not.toContain("Haushaltsstrom");
    // Keine Bestätigung nötig: Der Vertrag sagt es ja.
    const text = await pdf(ed, id, erzeugeVertragsentwurf(ed, id));
    for (const t of ["eine monatliche Vorauszahlung von 160,00 €", "aus einer Anlage des Hauses (Blockheizkraftwerk im Keller)", "Die Vorauszahlung auf die Betriebskosten enthält ihn", "Monatlich insgesamt 840,00 €"]) expect(text).toContain(t);

    await setzeInteressentStand(ed, id, await version(id), { stand: "AUSGEWAEHLT" });
    const v = await uebernahmeVorgaben(ed, id);
    expect(v.stromImVertrag).toBe(true);
    expect(vorauszahlungCent(v.angebot)).toBe(24_000);
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: "2099-03-01", kaltmiete: "600", nebenkostenVorauszahlung: "240", kaution: "1800", mieter: [{ name: "Mara Muster" }] });
    expect(await db.mietstufe.findFirstOrThrow({ where: { mietverhaeltnisId } })).toMatchObject({ nebenkostenVorauszahlungCent: 24_000 });
    const e = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(e).toMatchObject({ vorlageVersion: VORLAGE.version, angaben: { strom: { aktiv: true, anlage: "Blockheizkraftwerk im Keller" }, betriebskosten: { betrag: "160,00", heizBetrag: "80,00" } } });
    const { dokumentId } = await erzeugeMietvertrag(ed, e.id, e.version);
    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    expect(normal((await lesePdf(await leseAbgelegteDatei(dok.sha256))).text)).toContain("Monatlich insgesamt 840,00 €");
  });

  it("geänderte Vorauszahlung am Mietverhältnis: Es wird nichts dazugerechnet", async () => {
    const { ed, nv, w1 } = await bestand();
    await schalte(ed, nv);
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await setzeInteressentStand(ed, id, await version(id), { stand: "AUSGEWAEHLT" });
    const { mietverhaeltnisId } = await uebernimmAlsMieter(ed, id, await version(id), { beginn: "2099-03-01", kaltmiete: "600", nebenkostenVorauszahlung: "250", mieter: [{ name: "Mara Muster" }] });
    const e = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mietverhaeltnisId)).id);
    expect(e).toMatchObject({ haushaltsstrom: { cent: 4_000, abgezogen: false }, angaben: { strom: { aktiv: true }, betriebskosten: { betrag: "250,00" } } });
  });

  it("eine Solaranlage hält den Entwurf auf; Rechte wie bei den Bedingungen", async () => {
    const { ed, nv, w1 } = await bestand();
    await schalte(ed, nv, "Solaranlage auf dem Dach");
    const id = await neuerInteressent(ed, w1.id, "WILL_ANMIETEN");
    await expect(erzeugeVertragsentwurf(ed, id)).rejects.toThrow("Solaranlage");
    const { angaben, version: v } = await holeVertragsbedingungen(ed, nv);
    const key: Akteur = { art: "key", nutzer: ed.nutzer, scope: "WRITE", keyPraefix: "immo_x" };
    for (const wer of [n.viewer.sitzung, key]) await expect(speichereVertragsbedingungen(wer, nv, v, angaben)).rejects.toBeInstanceOf(VerbotenFehler);
  });

  it("Nebenkostenabrechnung: Hinweis „nicht geregelt“ nur bei bekanntem Vertrag ohne Schalter", async () => {
    const { ed, w2 } = await bestand();
    const mv = await legeMietverhaeltnisAn(ed, w2.id, { beginn: "2023-01-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: mieterEingabe });
    const a = await legeAbrechnungAn(ed, w2.id, {
      art: "NEBENKOSTEN", jahr: "2024", mietverhaeltnisId: mv.id, status: "ENTWURF", vorauszahlungen: "1200",
      posten: [{ bezeichnung: "Strom Wohnungszähler", betrag: "366", umlagefaehig: "ja", kostenart: "17" }, { bezeichnung: "Allgemeinstrom", betrag: "40", umlagefaehig: "ja", kostenart: "11" }],
    });
    const hinweise = async () => (await holeNebenkostenStand(ed, a.id)).hinweise.map((h) => h.text).filter((t) => t.includes("nicht geregelt"));
    // Kein Vertrag in der App: unbekannt, also kein Hinweis.
    expect(await hinweise()).toEqual([]);
    const vertrag = async (aktiv: boolean) => {
      const e = await holeMietvertragsentwurf(ed, (await legeMietvertragsentwurfAn(ed, mv.id)).id);
      fertig(e.angaben);
      e.angaben.strom = { aktiv, anlage: "" };
      await aendereMietvertragsentwurf(ed, e.id, e.version, { angaben: e.angaben });
      return erzeugeMietvertrag(ed, e.id, e.version + 1);
    };
    const { dokumentId } = await vertrag(false);
    expect(await hinweise()).toEqual([expect.stringMatching(/^Strom Wohnungszähler: .* im zuletzt erzeugten Mietvertrag/)]);
    await vertrag(true);
    expect(await hinweise()).toEqual([]);
    // Danach gilt ein Vertrag, der außerhalb der App entstand.
    await vertrag(false);
    expect(await hinweise()).toHaveLength(1);
    const datei = await leseAbgelegteDatei((await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } })).sha256);
    await haengeVertragsdokumentAn(ed, { art: "VERTRAG", mietverhaeltnisId: mv.id, unterschriebenAm: "2023-01-01", vermieterUnterschrieben: true, mieterUnterschrieben: true }, { inhalt: datei, name: "alt.pdf" });
    expect(await hinweise()).toEqual([]);
  });
});
