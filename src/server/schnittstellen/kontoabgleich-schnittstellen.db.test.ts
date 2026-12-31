// REST und MCP des Kontoabgleichs (Paket „konto“) mit echtem Aufruf per Key: Einlesen (JSON, multipart, MCP-Text),
// Prüfliste blättern, buchen mit Merken, verknüpfen, nicht buchen; Lese-Key kann nicht einlesen und sieht die
// Werkzeuge nicht; IBANs nur maskiert.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as route from "@/app/api/mcp/route";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import { legeKontoZuordnungAn } from "@/server/dienste/kontoabgleich-zuordnungen";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN;Konto";
const csv = (...z: string[]) => [KOPF, ...z].join("\n") + "\n";
const MIETE = "01.12.2026;Erika Beispiel;Miete + Nebenkosten;850,00;DE02120300000000202051;DE02500105170137075030";
const FREMD = "02.11.2026;Paul Zahler;Musterstr. 2;850,00;DE02200505501015871393;DE02500105170137075030";
const ZINS = "30.09.2026;Musterbank;Habenzins;8,47;;DE02500105170137075030";
const HAND = "15.10.2026;Erika Beispiel;Miete Oktober;850,00;DE02700100800030876808;DE02500105170137075030";

function anfrage(pfad: string, key: string, init: RequestInit = {}, typ = "application/json") {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body && typeof init.body === "string") headers.set("content-type", typ);
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
type Antwort = { daten: Record<string, unknown> & { eintraege: Record<string, unknown>[] }; felder?: Record<string, string> };
const json = async (r: Response) => (await r.json()) as Antwort;
const post = (art: string, key: string, body: unknown) => liste.POST(anfrage(art, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art }));
const holeListe = (art: string, key: string, abfrage = "") => liste.GET(anfrage(`${art}${abfrage}`, key), ctx({ art }));
const unter = (art: string, id: string, pfad: string, key: string, body: unknown = {}) =>
  unterpfad.POST(anfrage(`${art}/${id}/${pfad}`, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art, id, unterpfad: pfad }));

async function anRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  if (req.method === "POST") return route.POST(req);
  if (req.method === "DELETE") return route.DELETE(req);
  return route.GET(req);
}
async function verbinde(key: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}
type Inhalt = { content: { type: string; text: string }[]; structuredContent?: { daten?: Record<string, unknown> }; isError?: boolean };

describe.skipIf(!hatTestDatenbank)("REST und MCP – Kontoabgleich (Datenbank)", () => {
  const n = mitNutzern();

  it("REST: einlesen (JSON und Datei), Prüfliste blättern, buchen mit Merken, nicht buchen; Lese-Key abgelehnt", async () => {
    const b = await finanzBestand(n.editor.sitzung);
    await legeKontoZuordnungAn(n.editor.sitzung, { art: "MIETVERHAELTNIS", mietverhaeltnisId: b.mvA.id, iban: "DE02120300000000202051" });
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.editor, "READ");

    let r = await post("kontoimporte", key, { dateiname: "Buchungsliste.csv", csv: csv(MIETE, FREMD, ZINS) });
    expect(r.status).toBe(201);
    const imp = (await json(r)).daten;
    expect(imp).toMatchObject({ ergebnis: "eingelesen", zahlen: { umsaetze: 3, gebucht: 1, pruefung: 2 }, hinweise: [] });
    expect((await post("kontoimporte", leseKey, { csv: csv(MIETE) })).status).toBe(403);
    // unbekannte Spalten → 400 mit den Spalten
    r = await post("kontoimporte", key, { csv: "A;B\n01.01.2026;1,00\n" });
    expect(r.status).toBe(400);
    expect((await json(r)).felder?.zuordnung).toMatch(/0=A, 1=B/);

    // Datei als multipart: dieselben Umsätze sind bekannt
    const form = new FormData();
    form.set("datei", new File([csv(MIETE, FREMD, ZINS)], "Buchungsliste.csv", { type: "text/csv" }));
    r = await liste.POST(new Request(`${BASIS}/kontoimporte`, { method: "POST", body: form, headers: { authorization: `Bearer ${key}` } }), ctx({ art: "kontoimporte" }));
    expect((await json(r)).daten).toMatchObject({ zahlen: { bekannt: 3, gebucht: 0 } });

    // Prüfliste blättert; IBAN nur maskiert
    r = await holeListe("kontoumsaetze", leseKey, "?anzahl=1");
    const seite = (await json(r)).daten;
    expect(seite).toMatchObject({ gesamt: 2, weiter: 1 });
    const text = JSON.stringify(seite);
    expect(text).not.toContain("DE02200505501015871393");
    r = await holeListe("kontoumsaetze", key, "?art=MIETE");
    const [fremd] = (await json(r)).daten.eintraege;
    expect(fremd).toMatchObject({ iban: "DE…1393", vorschlag: { art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: b.mvA.id } } });
    expect((fremd.vorschlag as { begruendung: string[] }).begruendung.join(" ")).toMatch(/IBAN/);
    expect((await einzel.GET(anfrage(`kontoumsaetze/${fremd.id}`, leseKey), ctx({ art: "kontoumsaetze", id: fremd.id as string }))).status).toBe(200);

    // buchen mit Merken (Schreib-Key), Lese-Key abgelehnt
    expect((await unter("kontoumsaetze", fremd.id as string, "buchen", leseKey)).status).toBe(403);
    r = await unter("kontoumsaetze", fremd.id as string, "buchen", key, { merken: true });
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({ status: "GEBUCHT", gemerkt: true });
    expect(await db.kontoZuordnung.count({ where: { mietverhaeltnisId: b.mvA.id } })).toBe(2);
    expect(await db.auditLog.count({ where: { objektArt: "Kontoumsatz", aktion: "buchen", kanal: "KEY" } })).toBe(2);

    // nicht buchen mit Regel
    r = await holeListe("kontoumsaetze", key, "?art=OHNE_BEZUG");
    const [zins] = (await json(r)).daten.eintraege;
    r = await unter("kontoumsaetze", zins.id as string, "uebergehen", key, { regel: "STICHWORT", stichwort: "Habenzins" });
    expect((await json(r)).daten).toMatchObject({ status: "UEBERGANGEN" });
    expect((await json(await holeListe("kontoimporte", key))).daten.gesamt).toBe(2);
  });

  it("MCP: lese_kontoauszug_ein, liste_kontoumsaetze, verknuepfe_kontoumsatz, bestaetige_kontoumsatz mit anderer Zuordnung, uebergehe_kontoumsatz", async () => {
    const b = await finanzBestand(n.editor.sitzung);
    await legeBuchungAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2026-10-16" });
    const { key } = await neuerKey(n.editor, "WRITE");
    const client = await verbinde(key);
    const ruf = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Inhalt;

    let r = await ruf("lese_kontoauszug_ein", { dateiname: "k.csv", csv: csv(HAND, ZINS, FREMD) });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent?.daten).toMatchObject({ ergebnis: "eingelesen", zahlen: { umsaetze: 3, pruefung: 3 }, hinweise: [] });
    r = await ruf("liste_kontoumsaetze", {});
    const eintraege = (r.structuredContent?.daten as { eintraege: { id: string; vorschlag: { art: string; vorhandeneBuchungen: unknown[] } }[] }).eintraege;
    const hand = eintraege.find((e) => e.vorschlag.vorhandeneBuchungen.length > 0)!;
    r = await ruf("verknuepfe_kontoumsatz", { id: hand.id });
    expect(r.structuredContent?.daten).toMatchObject({ status: "VERKNUEPFT" });
    expect(await db.buchung.count()).toBe(1);

    const zins = eintraege.find((e) => e.vorschlag.art === "OHNE_BEZUG")!;
    r = await ruf("bestaetige_kontoumsatz", { id: zins.id, zuordnung: { art: "BUCHUNG", wohnobjektId: b.objekt.id, kategorie: "SONSTIGE" } });
    expect(r.isError).toBeFalsy();
    expect(await db.buchung.count({ where: { kategorie: "SONSTIGE" } })).toBe(1);

    const fremd = eintraege.find((e) => e.vorschlag.art === "MIETE" && e.id !== hand.id)!;
    r = await ruf("uebergehe_kontoumsatz", { id: fremd.id });
    expect(r.structuredContent?.daten).toMatchObject({ status: "UEBERGANGEN" });
    r = await ruf("bestaetige_kontoumsatz", { id: fremd.id });
    expect(r.isError).toBe(true);
    await client.close();

    const { key: leseKey } = await neuerKey(n.viewer, "READ");
    const lesen = await verbinde(leseKey);
    const namen = (await lesen.listTools()).tools.map((t) => t.name);
    expect(namen).toContain("liste_kontoumsaetze");
    for (const w of ["lese_kontoauszug_ein", "bestaetige_kontoumsatz", "verknuepfe_kontoumsatz", "uebergehe_kontoumsatz", "teile_kontoumsatz_auf"]) expect(namen).not.toContain(w);
    await lesen.close();
  });

  it("Paket „aufteilen“: REST aufteilen (nur prüfen, dann buchen und merken), nächste Rate mit Aufteilung in der Prüfliste; MCP teile_kontoumsatz_auf", async () => {
    const b = await finanzBestand(n.editor.sitzung);
    await legeGrundsteuerAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "72,95" });
    await legeGrundsteuerAn(n.editor.sitzung, { wohnungId: b.wohnungB.id, jahr: "2026", betrag: "72,97" });
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.editor, "READ");
    const rate = (d: string, betrag: string) => `${d};Gemeinde Musterdorf;501000000099/Grundsteuer Rate 2026;-${betrag};DE02370502990000684712;DE02500105170137075030`;
    await post("kontoimporte", key, { csv: csv(rate("15.02.2026", "36,47")) });
    let [u] = (await json(await holeListe("kontoumsaetze", key))).daten.eintraege;
    const zeilen = [
      { wohnungId: b.wohnungA.id, betragCent: 1823 },
      { wohnungId: b.wohnungB.id, betragCent: 1824 },
    ];
    expect((await unter("kontoumsaetze", u.id as string, "aufteilen", leseKey, { kategorie: "GRUNDSTEUER", zeilen })).status).toBe(403);
    let r = await unter("kontoumsaetze", u.id as string, "aufteilen", key, { kategorie: "GRUNDSTEUER", zeilen, nurPruefen: true });
    expect((await json(r)).daten).toMatchObject({ status: "OFFEN", zeilen: [{ zeile: 1, befund: null }, { zeile: 2, befund: null }] });
    expect(await db.buchung.count()).toBe(0);
    r = await unter("kontoumsaetze", u.id as string, "aufteilen", key, { kategorie: "GRUNDSTEUER", zeilen: [zeilen[0], { ...zeilen[1], betragCent: 1 }] });
    expect(r.status).toBe(400);
    r = await unter("kontoumsaetze", u.id as string, "aufteilen", key, { kategorie: "GRUNDSTEUER", zeilen, merken: true, schluessel: "501000000099" });
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({ status: "GEBUCHT", neu: 2, gemerkt: true });
    expect(await db.buchung.count()).toBe(2);

    // nächste Rate mit Handbuchung an B im selben Monat → Prüfliste mit Aufteilung und Befund in Zeile 2
    await legeBuchungAn(n.editor.sitzung, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "18,24", datum: "2026-05-02" });
    await post("kontoimporte", key, { csv: csv(rate("15.05.2026", "36,47")) });
    [u] = (await json(await holeListe("kontoumsaetze", leseKey, "?art=AUFTEILUNG"))).daten.eintraege;
    const v = u.vorschlag as { art: string; sicher: boolean; aufteilung: { regel: string; zeilen: { wohnungId: string; betragCent: number; befund: string | null; vorhandeneBuchungen: unknown[] }[] } };
    expect(v).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { regel: "GRUNDSTEUER" } });
    expect(v.aufteilung.zeilen.map((z) => [z.wohnungId, z.betragCent, z.befund])).toEqual([
      [b.wohnungA.id, 1824, null],
      [b.wohnungB.id, 1823, "monat"],
    ]);
    expect(v.aufteilung.zeilen[1].vorhandeneBuchungen).toHaveLength(1);
    // „buchen“ verweist auf „aufteilen“
    expect((await unter("kontoumsaetze", u.id as string, "buchen", key, {})).status).toBe(422);

    // MCP: ohne Entscheidung abgelehnt, mit Verknüpfen in Zeile 2 gebucht
    const client = await verbinde(key);
    const ruf = async (args: Record<string, unknown>) => (await client.callTool({ name: "teile_kontoumsatz_auf", arguments: args })) as Inhalt;
    const z2 = v.aufteilung.zeilen.map((z) => ({ wohnungId: z.wohnungId, betragCent: z.betragCent }));
    let m = await ruf({ id: u.id, kategorie: "GRUNDSTEUER", zeilen: z2 });
    expect(m.isError).toBe(true);
    expect(m.content.map((c) => c.text).join(" ")).toMatch(/Zeile 2/);
    m = await ruf({ id: u.id, kategorie: "GRUNDSTEUER", zeilen: [z2[0], { ...z2[1], entscheidung: "verknuepfen" }] });
    expect(m.isError).toBeFalsy();
    expect(m.structuredContent?.daten).toMatchObject({ status: "GEBUCHT", neu: 1, verknuepft: 1 });
    expect(await db.buchung.count()).toBe(4);
    expect(await db.auditLog.count({ where: { objektArt: "Kontoumsatz", aktion: "aufteilen", kanal: "KEY" } })).toBe(2);
    await client.close();

    // Paket „konto3“: REST zurücknehmen – nur prüfen nennt 1 angelegte und 1 verknüpfte; danach wieder offen
    expect((await unter("kontoumsaetze", u.id as string, "zuruecknehmen", leseKey, { nurPruefen: true })).status).toBe(403);
    r = await unter("kontoumsaetze", u.id as string, "zuruecknehmen", key, { nurPruefen: true });
    const plan = (await json(r)).daten as unknown as { loeschen: { betragCent: number }[]; loesen: { betragCent: number }[]; bestaetigungNoetig: boolean };
    expect([plan.loeschen.map((x) => x.betragCent), plan.loesen.map((x) => x.betragCent), plan.bestaetigungNoetig]).toEqual([[1824], [1824], false]);
    expect(await db.buchung.count()).toBe(4);
    // Zurücknehmen löscht Buchungen: nur in der Web-Oberfläche, nie per Key (auch nicht mit Schreib-Key)
    r = await unter("kontoumsaetze", u.id as string, "zuruecknehmen", key, {});
    expect(r.status).toBe(403);
    expect(await db.buchung.count()).toBe(4);
    expect((await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id as string } })).status).not.toBe("OFFEN");
    expect(await db.auditLog.count({ where: { objektArt: "Kontoumsatz", aktion: "zuruecknehmen", kanal: "KEY" } })).toBe(0);
  });

  it("Paket „abgleich“: automatisch verknüpft, Befund mit Rest, freie Buchungen mit Anteilen, neu berechnen, Zuordnung ohne Umsatz, Rest an der Buchung", async () => {
    const b = await finanzBestand(n.editor.sitzung);
    await legeKontoZuordnungAn(n.editor.sitzung, { art: "MIETVERHAELTNIS", mietverhaeltnisId: b.mvA.id, iban: "DE02120300000000202051" });
    const buche = (x: object) => legeBuchungAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, art: "AUSGABE", ...x });
    await buche({ art: "EINNAHME", mietverhaeltnisId: b.mvA.id, kategorie: "MIETE", betrag: "850", datum: "2026-12-01" });
    const zins = await buche({ kategorie: "DARLEHENSZINSEN", betrag: "3000", datum: "2026-12-31" });
    const tilgung = await buche({ kategorie: "TILGUNG", betrag: "1639,80", datum: "2026-12-31" });
    const { key } = await neuerKey(n.editor, "WRITE");
    const { key: leseKey } = await neuerKey(n.editor, "READ");
    const rate = (d: string) => `${d};Musterbank;Darl-Leist. 6040000101 Tilg.: 136,65 Zins/Entg: 250,00;-386,65;DE02300209000106531065;DE02500105170137075030`;
    const wg = "15.10.2026;WEG Musterstr. 2;44.10251403-10.26 Hausgeld 300,00 Ruecklage 100,00;-400,00;DE02100500000054540402;DE02500105170137075030";

    let r = await post("kontoimporte", key, { csv: csv(MIETE, rate("30.10.2026"), rate("30.11.2026"), wg) });
    const imp = (await json(r)).daten;
    expect(imp).toMatchObject({ zahlen: { gebucht: 0, verknuepft: 1, pruefung: 3 }, automatischVerknuepft: [{ datum: "2026-12-01", betragCent: 85_000 }] });
    r = await einzel.GET(anfrage(`kontoimporte/${imp.id}`, leseKey), ctx({ art: "kontoimporte", id: imp.id as string }));
    expect((await json(r)).daten).toMatchObject({ automatischVerknuepft: 1, automatisch: [], automatischVerknuepfte: [{ status: "VERKNUEPFT", automatisch: true, anteile: [{ anteilCent: 85_000, restCent: 0 }] }] });

    // Darlehen unbekannt → Befund mit offenem Ort; ohne Angabe der Buchungen abgelehnt, buchen ebenso
    const umsaetze = async (f = "") => (await json(await holeListe("kontoumsaetze", key, f))).daten.eintraege as { id: string; datum: string; vorschlag: Record<string, unknown> & { vorhandeneBuchungen: { id: string; restCent: number }[]; ziel: Record<string, unknown> } }[];
    let raten = await umsaetze("?art=DARLEHEN");
    expect(raten[0].vorschlag).toMatchObject({ befund: "jahresbetrag", ortUnsicher: true, befundText: expect.stringMatching(/In den Jahresbuchungen .* 2026 enthalten – noch 4\.639,80/) });
    expect(raten[0].vorschlag.vorhandeneBuchungen.map((x) => x.restCent).sort()).toEqual([163_980, 300_000]);
    r = await unter("kontoumsaetze", raten[0].id, "verknuepfen", key, {});
    expect(r.status).toBe(422);

    // Darlehen anlegen (rechnet neu) und ausdrücklich neu berechnen; Lese-Key abgelehnt
    await post("darlehen", key, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "6040000101", betragCent: 10_000_000 });
    expect((await unter("kontoimporte", "alle", "neu-berechnen", leseKey)).status).toBe(403);
    expect((await unter("kontoimporte", "gibtesnicht", "neu-berechnen", key)).status).toBe(404);
    r = await unter("kontoimporte", "alle", "neu-berechnen", key);
    expect((await json(r)).daten).toEqual({ geprueft: 3, geaendert: 0, eindeutig: 0, verknuepft: [] });
    raten = await umsaetze("?art=DARLEHEN");
    expect(raten[0].vorschlag).toMatchObject({ befund: "jahresbetrag", ortUnsicher: false });
    expect(raten[0].vorschlag.ziel.darlehenId).toBeTruthy();
    r = await unter("kontoumsaetze", raten[0].id, "buchen", key, {});
    expect(r.status).toBe(422);
    // alter Aufruf ohne Buchungen: Anteile rechnet die App
    r = await unter("kontoumsaetze", raten[0].id, "verknuepfen", key, {});
    expect((await json(r)).daten).toMatchObject({ status: "VERKNUEPFT", ungedecktCent: 0, anteile: expect.arrayContaining([{ buchungId: zins.id, anteilCent: 25_000 }, { buchungId: tilgung.id, anteilCent: 13_665 }]) });
    r = await einzel.GET(anfrage(`buchungen/${zins.id}`, leseKey), ctx({ art: "buchungen", id: zins.id }));
    expect((await json(r)).daten).toMatchObject({ kontoabgleich: { verknuepftCent: 25_000, restCent: 275_000, umsaetze: 1 } });

    // MCP: Buchungen und Anteile selbst wählen; zu viel abgelehnt
    const client = await verbinde(key);
    const ruf = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Inhalt;
    let m = await ruf("verknuepfe_kontoumsatz", { id: raten[1].id, buchungen: [{ buchungId: zins.id, anteilCent: 300_000 }] });
    expect(m.isError).toBe(true);
    m = await ruf("verknuepfe_kontoumsatz", { id: raten[1].id, buchungen: [{ buchungId: zins.id, anteilCent: 20_000 }, { buchungId: tilgung.id }] });
    expect(m.structuredContent?.daten).toMatchObject({ status: "VERKNUEPFT", anteile: [{ buchungId: zins.id, anteilCent: 20_000 }, { buchungId: tilgung.id, anteilCent: 18_665 }] });
    m = await ruf("liste_buchungen", { kategorie: "TILGUNG" });
    expect((m.structuredContent?.daten as { eintraege: unknown[] }).eintraege).toMatchObject([{ kontoabgleich: { restCent: 163_980 - 13_665 - 18_665, umsaetze: 2 } }]);

    // Vertragsnummer ohne Umsatz hinterlegen; angezeigt nur maskiert
    m = await ruf("create_kontozuordnung", { art: "HAUSGELD", wohnungId: b.wohnungB.id, schluessel: "44.10251403" });
    expect(m.structuredContent?.daten).toMatchObject({ art: "HAUSGELD", schluessel: "…1403", wohnungId: b.wohnungB.id });
    const zid = (m.structuredContent?.daten as { id: string }).id;
    expect(JSON.stringify(m)).not.toContain("4410251403");
    expect((await umsaetze("?art=HAUSGELD"))[0].vorschlag.ziel.wohnungId).toBe(b.wohnungB.id);
    m = await ruf("get_kontozuordnung", { id: zid });
    expect(m.isError).toBeFalsy();
    m = await ruf("create_kontozuordnung", { art: "AUFGETEILT", schluessel: "501000000099", teile: [{ wohnungId: b.wohnungA.id }, { wohnungId: b.wohnungB.id }] });
    expect(m.structuredContent?.daten).toMatchObject({ kategorie: "GRUNDSTEUER", regel: "GRUNDSTEUER", teile: [{ wohnungId: b.wohnungA.id }, { wohnungId: b.wohnungB.id }] });
    m = await ruf("liste_kontozuordnungen", {});
    expect(m.structuredContent?.daten).toMatchObject({ gesamt: 3 });
    m = await ruf("berechne_kontovorschlaege_neu", { importId: imp.id, eindeutigeVerknuepfen: true });
    expect(m.structuredContent?.daten).toMatchObject({ geprueft: 1, verknuepft: [] });
    await client.close();
    expect(await db.buchung.count()).toBe(3);
  });
});
