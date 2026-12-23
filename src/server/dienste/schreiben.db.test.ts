// Paket „schreiben“ (Datenbank): Mahnung erst nach der Frist der Erinnerung, Anschrift nach Auszug in allen Schreiben
// (gepflegt über Dienst, REST-Art und MCP), kein Vorschlag für beendete Mietverhältnisse, Kautionsabrechnung vor dem
// Auszug nur mit Bestätigung.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { mietverhaeltnisse } from "@/server/schnittstellen/stammdaten";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import { leseAbgelegteDatei } from "@/server/speicher";
import { legeAbrechnungAn } from "./abrechnungen";
import { rechneKautionAb } from "./kaution-abrechnung";
import { legeKautionsbewegungAn } from "./kaution";
import { erstelleMahnschreiben, holeMahnStand, listeMahnschreiben } from "./mahnwesen";
import { erfasseMietzahlung } from "./mietkonto-schreiben";
import { aendereMietverhaeltnis, holeMietverhaeltnis, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { erstelleNebenkostenabrechnung, holeNebenkostenStand, uebernimmNeueVorauszahlung } from "./nebenkosten";
import { erzeugeNebenkostenPdf } from "./nebenkosten-pdf";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const ein = (d: Date) => datumZuEingabe(d);

async function pdfText(dokumentId: string, name?: string) {
  const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
  const datei = await leseAbgelegteDatei(dok.sha256);
  if (name) {
    const ordner = join(process.cwd(), ".agent-bilder", "schreiben");
    await mkdir(ordner, { recursive: true });
    await writeFile(join(ordner, name), datei);
  }
  return (await lesePdf(datei)).text.replace(/\s+/g, " ");
}

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}

describe.skipIf(!hatTestDatenbank)("Schreiben stimmig (Datenbank)", () => {
  const n = mitNutzern();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-schreiben-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function anlage(name: string) {
    const ad = n.admin.sitzung;
    const objekt = await legeWohnobjektAn(ad, { name, strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz", weg: "ja" });
    const wohnung = await legeWohnungAn(ad, objekt.id, { bezeichnung: "OG", wohnflaecheQm: "64" });
    const e = await db.eigentuemer.create({ data: { name: "Anna Beispiel", anschrift: "Beispielweg 1, 20095 Hamburg", iban: "DE02120300000000202051", kontoinhaber: "Anna Beispiel" } });
    await db.eigentumsanteil.create({ data: { eigentuemerId: e.id, wohnobjektId: objekt.id, anteilProzent: 100 } });
    return { ad, objekt, wohnung };
  }

  it("Mahnung während der Frist der Erinnerung: abgewiesen, mit Bestätigung und passender Frist erzeugt; Teilbeträge im Verlauf", async () => {
    const { ad, wohnung } = await anlage("Mahnhaus");
    const ed = n.editor.sitzung;
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2025-09-01", kaltmiete: "520", nebenkostenVorauszahlung: "160", mieter: [{ name: "Aylin Demir" }] });
    await erfasseMietzahlung(ed, mv.id, { datum: "2025-09-03", betrag: "680" });
    const h = heute();
    const erinnerung = await erstelleMahnschreiben(ed, mv.id, { art: "ERINNERUNG", datum: ein(h) });
    expect(erinnerung.fristBis.getTime()).toBe(plusTage(h, 10).getTime());
    const stand = await holeMahnStand(ed, mv.id);
    expect(stand.mahnungMoeglich).toBe(true);
    expect(stand.erinnerung).toMatchObject({ fristLaeuft: true });

    // ohne Bestätigung abgewiesen (Feld trotzFrist)
    const ohne = await fehlerVon(erstelleMahnschreiben(ed, mv.id, { art: "MAHNUNG", datum: ein(h), fristTage: "7" }));
    expect(ohne).toBeInstanceOf(EingabeFehler);
    expect((ohne as EingabeFehler).feldFehler.trotzFrist).toMatch(/läuft noch bis/);
    // mit Bestätigung, aber Frist vor der Frist der Erinnerung → Feld fristTage
    const kurz = await fehlerVon(erstelleMahnschreiben(ed, mv.id, { art: "MAHNUNG", datum: ein(h), fristTage: "7", trotzFrist: "ja" }));
    expect((kurz as EingabeFehler).feldFehler.fristTage).toMatch(/mindestens 11 Tage/);
    expect(await db.mahnschreiben.count({ where: { mietverhaeltnisId: mv.id, art: "MAHNUNG" } })).toBe(0);

    const mahnung = await erstelleMahnschreiben(ed, mv.id, { art: "MAHNUNG", datum: ein(h), fristTage: "11", trotzFrist: "ja" });
    expect(mahnung.fristBis.getTime()).toBe(plusTage(h, 11).getTime());
    const text = await pdfText(mahnung.dokumentId, "mahnung-mit-bestaetigung.pdf");
    const d = (x: Date) => x.toISOString().slice(0, 10).split("-").reverse().join(".");
    expect(text).toContain(`trotz unserer Zahlungserinnerung vom ${d(h)}`);
    expect(text).toContain(`spätestens bis zum ${d(plusTage(h, 11))}`);
    expect(text).toContain(`teilen Sie uns das bitte bis zum ${d(plusTage(h, 11))} mit`);
    expect(text).toContain("IBAN DE02 1203 0000 0000 2020 51");
    await pdfText(erinnerung.dokumentId, "zahlungserinnerung.pdf");

    // Teilzahlung: Verlauf zeigt, was davon noch offen ist
    await erfasseMietzahlung(ed, mv.id, { datum: ein(h), betrag: "680" });
    const verlauf = await listeMahnschreiben(ed, mv.id);
    expect(verlauf[0].erledigtAm).toBeNull();
    expect(verlauf[0].nochOffenCent).toBe(verlauf[0].rueckstandCent - 68_000);
  });

  it("Anschrift nach Auszug: über REST-Art und MCP gepflegt, in Erinnerung und Nebenkosten-Schreiben; ohne sie die alte Anschrift", async () => {
    const { ad, wohnung } = await anlage("Auszughaus");
    const ed = n.editor.sitzung;
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2024-01-01", ende: "2025-04-30", kaltmiete: "520", nebenkostenVorauszahlung: "160", mieter: [{ name: "Volker Vormieter" }] });
    await legeAbrechnungAn(ed, wohnung.id, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: [
        { bezeichnung: "Heizung", betrag: "1200", umlagefaehig: "ja", kostenart: "4" },
        { bezeichnung: "Müllabfuhr", betrag: "365", umlagefaehig: "ja", kostenart: "8" },
      ],
    });
    const nk = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });

    // ohne neue Anschrift: alte Anschrift (Hinweis im Stand)
    let stand = await holeNebenkostenStand(ed, nk.id);
    expect(stand.empfaenger.quelle).toBe("mietsache_ohne_neue");
    expect(stand.empfaenger.hinweis).toMatch(/Neue Anschrift fehlt/);
    const alt = await erzeugeNebenkostenPdf(ed, nk.id, { datum: "2026-02-01" });
    expect(await pdfText(alt.dokumentId)).toContain("Volker Vormieter Ulmenstraße 8 09111 Chemnitz");

    // kein Vorschlag, kein Übernehmen, kein Absatz für ein beendetes Mietverhältnis
    expect(stand.neueVorauszahlung).toBeNull();
    expect(await fehlerVon(uebernimmNeueVorauszahlung(ed, nk.id, String(stand.abrechnung.version), { gueltigAb: "2026-03-01", betrag: "150" }))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(erzeugeNebenkostenPdf(ed, nk.id, { datum: "2026-02-01", neueVorauszahlung: "ja", neueVorauszahlungAb: "2026-03-01", neueVorauszahlungBetrag: "150" }))).toBeInstanceOf(RegelFehler);

    // unvollständige Anschrift abgelehnt
    const v1 = (await holeMietverhaeltnis(ed, mv.id)).version;
    const halb = await fehlerVon(mietverhaeltnisse.aendern!({ ...ed, art: "key", scope: "WRITE", keyPraefix: "immo_test" }, mv.id, v1, { anschriftNachAuszugStrasse: "Birkenstraße 4" }));
    expect(halb).toBeInstanceOf(EingabeFehler);

    // über MCP mit echtem Key setzen
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const r = (await client.callTool({
      name: "update_mietverhaeltnis",
      arguments: { id: mv.id, base_version: v1, anschriftNachAuszugStrasse: "Birkenstraße 4", anschriftNachAuszugPlz: "09112", anschriftNachAuszugOrt: "Chemnitz" },
    })) as { isError?: boolean; structuredContent?: { daten?: Record<string, unknown> } };
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent?.daten).toMatchObject({ anschriftNachAuszugStrasse: "Birkenstraße 4", anschriftNachAuszugPlz: "09112", anschriftNachAuszugOrt: "Chemnitz" });
    await client.close();

    // Ändern ohne die Felder (z. B. älteres Formular) lässt sie stehen
    const geladen = await holeMietverhaeltnis(ed, mv.id);
    await aendereMietverhaeltnis(ed, mv.id, String(geladen.version), {
      beginn: "2024-01-01",
      ende: "2025-04-30",
      kaltmiete: "520",
      nebenkostenVorauszahlung: "160",
      mieter: geladen.mieter.map((m) => ({ id: m.id, name: m.name })),
    });
    expect(await holeMietverhaeltnis(ed, mv.id)).toMatchObject({ anschriftNachAuszugStrasse: "Birkenstraße 4", anschriftNachAuszugOrt: "Chemnitz" });

    stand = await holeNebenkostenStand(ed, nk.id);
    expect(stand.empfaenger).toMatchObject({ quelle: "nach_auszug", hinweis: null });
    const neu = await erzeugeNebenkostenPdf(ed, nk.id, { datum: "2026-02-01" });
    const nkText = await pdfText(neu.dokumentId, "nebenkosten-nach-auszug.pdf");
    expect(nkText).toContain("Volker Vormieter Birkenstraße 4 09112 Chemnitz");
    expect(nkText).not.toContain("passen wir die monatliche Vorauszahlung");

    // Zahlungserinnerung nach Auszug (Mieten offen) an die neue Anschrift
    const er = await erstelleMahnschreiben(ed, mv.id, { art: "ERINNERUNG" });
    const erText = await pdfText(er.dokumentId, "zahlungserinnerung-nach-auszug.pdf");
    expect(erText).toContain("Volker Vormieter Birkenstraße 4 09112 Chemnitz");
    expect(erText).toContain("in Ulmenstraße 8, 09111 Chemnitz");
  });

  it("Kautionsabrechnung vor dem Auszug nur mit Bestätigung; Text in passender Zeitform", async () => {
    const { ad, wohnung } = await anlage("Kautionshaus");
    const ed = n.editor.sitzung;
    const h = heute();
    const ende = plusTage(h, 8);
    const mv = await legeMietverhaeltnisAn(ad, wohnung.id, { beginn: "2024-01-01", ende: ein(ende), kaltmiete: "490", kaution: "1470", mieter: [{ name: "Lena Auszug" }] });
    await legeKautionsbewegungAn(ed, mv.id, { art: "EINZAHLUNG", datum: "2024-01-01", betrag: "1470" });
    const eingabe = { datum: ein(h), einbehalte: [{ grund: "NK_AUSSTEHEND", betrag: "150", text: "" }], rueckzahlungAm: ein(h), rueckzahlungErfassen: "nein" };
    const ohne = await fehlerVon(rechneKautionAb(ed, mv.id, eingabe));
    expect(ohne).toBeInstanceOf(EingabeFehler);
    expect((ohne as EingabeFehler).feldFehler.vorAuszug).toMatch(/noch nicht zurückgegeben/);
    expect(await db.kautionsbewegung.count({ where: { mietverhaeltnisId: mv.id } })).toBe(1);

    const r = await rechneKautionAb(ed, mv.id, { ...eingabe, vorAuszug: "ja" });
    const text = await pdfText(r.dokumentId, "kautionsabrechnung-vor-auszug.pdf");
    const d = (x: Date) => x.toISOString().slice(0, 10).split("-").reverse().join(".");
    expect(text).toContain(`endet am ${d(ende)}`);
    expect(text).not.toContain("zurückerhalten");
    expect(text).not.toContain("geendet");
    expect(text).toContain("Wir überweisen ihn heute.");
    expect(text).toContain("bleiben vorbehalten");
    expect(text).toContain("ist vorläufig");
  });
});
