// Nebenkostenabrechnung ohne Kosten (Paket „wegweiser“) gegen DATABASE_URL_TEST: Schreiben und „versendet“ nur mit ausdrücklicher Bestätigung des
// gezeigten Ergebnisses; per API-Key nie, auch nicht mit den Feldern der Bestätigung und nicht über REST.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ohneKostenStand } from "@/lib/nebenkosten/ohne-kosten";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { abrechnungen } from "@/server/schnittstellen/abrechnungen";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { aendereAbrechnung, holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { erstelleNebenkostenabrechnung, setzeNebenkostenPosten } from "./nebenkosten";
import { erzeugeNebenkostenPdf } from "./nebenkosten-pdf";
import { holeAbrechnungsHinweise } from "./nebenkosten-stand";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error);
const glatt = (t: string) => t.replace(/\s/g, " ");

describe.skipIf(!hatTestDatenbank)("Nebenkostenabrechnung ohne Kosten (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ohnekosten-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(() => rm(ablage, { recursive: true, force: true }));

  const key = (): Akteur => ({ ...n.admin.sitzung, art: "key", scope: "WRITE", keyPraefix: "immo_test" }) as Akteur;
  async function abrechnung() {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name: "Haus Muster", strasse: "Musterweg 1", plz: "04109", ort: "Leipzig", weg: "nein" });
    const w = await legeWohnungAn(ad, objekt.id, { bezeichnung: "EG", wohnflaecheQm: "60" });
    const mv = await legeMietverhaeltnisAn(ad, w.id, { beginn: "2024-01-01", kaltmiete: "600", nebenkostenVorauszahlung: "160", mieter: [{ name: "Mia Muster" }] });
    const { id } = await erstelleNebenkostenabrechnung(ad, mv.id, { jahr: "2025" });
    return { id, w, mv, lade: () => holeAbrechnung(ad, id) };
  }

  it("Schreiben und „versendet“ verlangen die Bestätigung des gezeigten Ergebnisses; mit Kosten fragt nichts", async () => {
    const ad = n.admin.sitzung;
    const { id, lade } = await abrechnung();
    let a = await lade();
    expect(a).toMatchObject({ ergebnisCent: -192_000, vorauszahlungenCent: 192_000 });
    expect((await holeAbrechnungsHinweise(ad, id)).find((h) => h.kennung === "OHNE_KOSTEN")).toMatchObject({ ton: "warnung" });

    const f = await fehlerVon(erzeugeNebenkostenPdf(ad, id, {}));
    expect(f).toBeInstanceOf(EingabeFehler);
    expect((f as EingabeFehler).feldFehler.ohneKosten).toContain("ausdrücklich bestätigen");
    for (const status of ["VERSENDET", "ERLEDIGT"]) {
      expect(await fehlerVon(setzeAbrechnungsStatus(ad, id, a.version, { status }))).toBeInstanceOf(EingabeFehler);
      expect(await fehlerVon(setzeAbrechnungsStatus(ad, id, a.version, { status, ohneKosten: "nein", ohneKostenStand: ohneKostenStand([a]) }))).toBeInstanceOf(EingabeFehler);
    }
    // Der Haken gilt nur für das gezeigte Ergebnis.
    const alt = (await fehlerVon(setzeAbrechnungsStatus(ad, id, a.version, { status: "VERSENDET", ohneKosten: "ja", ohneKostenStand: `${id}:-1` }))) as EingabeFehler;
    expect(glatt(alt.feldFehler.ohneKosten)).toMatch(/inzwischen geändert.*Guthaben 1\.920,00 €/);
    expect(await db.dokument.count({ where: { abrechnungId: id } })).toBe(0);
    expect(await lade()).toMatchObject({ status: "ENTWURF", versendetAm: null, version: a.version });
    // „Erhalten“ ist kein Versand und fragt nicht.
    await setzeAbrechnungsStatus(ad, id, a.version, { status: "ERHALTEN" });

    a = await lade();
    const ja = { ohneKosten: "ja", ohneKostenStand: ohneKostenStand([a]) };
    await erzeugeNebenkostenPdf(ad, id, ja);
    a = await lade();
    await setzeAbrechnungsStatus(ad, id, a.version, { status: "VERSENDET", ...ja });
    a = await lade();
    expect(a.status).toBe("VERSENDET");
    // versendet → erledigt: schon bestätigt
    await setzeAbrechnungsStatus(ad, id, a.version, { status: "ERLEDIGT" });

    const zweite = await abrechnung();
    a = await zweite.lade();
    await setzeNebenkostenPosten(ad, zweite.id, a.version, { bezeichnung: "Grundsteuer", kostenart: "1", umlageschluessel: "DIREKT", gesamtbetrag: "365" });
    await erzeugeNebenkostenPdf(ad, zweite.id, {});
    await setzeAbrechnungsStatus(ad, zweite.id, (await zweite.lade()).version, { status: "VERSENDET" });
  });

  it("API-Key: nie, auch nicht mit Bestätigung, beim Anlegen oder über REST; ohne Ergebnis und mit Kosten geht es wie bisher", async () => {
    const { id, w, mv, lade } = await abrechnung();
    const a = await lade();
    const f = await fehlerVon(setzeAbrechnungsStatus(key(), id, a.version, { status: "VERSENDET", ohneKosten: "ja", ohneKostenStand: ohneKostenStand([a]) }));
    expect(f).toBeInstanceOf(RegelFehler);
    expect(f!.message).toContain("Web-Oberfläche");
    expect(await fehlerVon(abrechnungen.aendern!(key(), id, a.version, { status: "VERSENDET" }))).toBeInstanceOf(RegelFehler);
    // Das Feld gibt es außen nicht.
    expect(await fehlerVon(abrechnungen.aendern!(key(), id, a.version, { status: "VERSENDET", ohneKosten: true }))).toBeInstanceOf(EingabeFehler);
    expect((await lade()).status).toBe("ENTWURF");

    const neu = { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: mv.id, status: "VERSENDET" };
    expect(await fehlerVon(legeAbrechnungAn(key(), w.id, { ...neu, umlagefaehig: "0" }))).toBeInstanceOf(RegelFehler);
    expect(await db.abrechnung.count({ where: { jahr: 2024 } })).toBe(0);
    await legeAbrechnungAn(key(), w.id, { ...neu, umlagefaehig: "1800" });

    // Kosten nachgetragen: derselbe Weg geht wieder.
    await aendereAbrechnung(key(), id, a.version, { art: "NEBENKOSTEN", jahr: 2025, mietverhaeltnisId: mv.id, umlagefaehig: "1500" });
    await abrechnungen.aendern!(key(), id, (await lade()).version, { status: "VERSENDET" });
    expect((await lade()).status).toBe("VERSENDET");
  });
});
