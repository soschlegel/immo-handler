// Datenbank-Test (Paket „zugang“): REST /api/v1 und MCP mit dem Key einer eingeschränkten Bearbeiterin. Generisch
// über die Arten-Registry (neue Arten werden automatisch geprüft): Liste ohne Fremdes (auch mit fremden Filtern),
// Einzelabruf, Unterpfade und Ändern fremder Objekte → 404/403, Anlegen an fremden Orten → 404/403; dazu jedes
// MCP-Werkzeug. Ohne AuditLog-Eintrag und ohne Änderung.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import * as mcpRoute from "@/app/api/mcp/route";
import * as suchRoute from "@/app/api/v1/suche/route";
import * as uebersichtRoute from "@/app/api/v1/uebersicht/route";
import * as unterpfad from "@/app/api/v1/[art]/[id]/[unterpfad]/route";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { db } from "@/server/db";
import { legeApiKeyAn } from "@/server/dienste/api-keys";
import { bauePruefbestand, fingerabdruck, fremdesIn, MARKE, type Pruefbestand } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { ARTEN } from "./arten";
import { keyBegrenzung } from "./begrenzung";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });

function anfrage(pfad: string, key: string, init: RequestInit = {}) {
  keyBegrenzung.leeren(); // viele Anfragen in kurzer Zeit: die Begrenzung je Key ist hier nicht Gegenstand
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${key}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`${BASIS}/${pfad}`, { ...init, headers });
}

/** Anlegen an fremden Orten je Art (gültige Eingaben, damit die Ablehnung am Bereich liegt, nicht an der Eingabe). */
function anlegenFremd(b: Pruefbestand): Record<string, unknown> {
  const f = b.fremd;
  return {
    hausverwaltungen: null, // Anlegen ohne Ort ist erlaubt
    // Paket „abgleich“
    kontozuordnungen: { art: "HAUSGELD", wohnungId: f.w2.id, schluessel: "44.10000001" },
    kontoimporte: null, // Einlesen ohne Ort; gebucht wird nur im Bereich (sicht-rechte.db.test.ts, MCP lese_kontoauszug_ein unten)
    wohnobjekte: null, // eigenes neues Objekt ist erlaubt (gehört dann dem eigenen Eigentümer)
    wohnungen: { wohnobjektId: f.o2.id, bezeichnung: "X" },
    mietverhaeltnisse: { wohnungId: f.w2.id, beginn: "2030-01-01", kaltmieteCent: 100, mieter: [{ name: "A" }] },
    mietstufen: { mietverhaeltnisId: f.mv2.id, gueltigAb: "2031-01-01", kaltmieteCent: 100 },
    mietkonten: null, // nur lesen
    selbstnutzungen: { wohnungId: f.w2.id, beginn: "2031-01-01" },
    kontakte: { wohnobjektId: f.o2.id, rolle: "HAUSMEISTER", name: "X" },
    darlehen: { wohnungId: f.w2.id, bank: "X", betragCent: 100 },
    abschreibungen: { wohnungId: f.w2.id, bezeichnung: "X", bemessungCent: 100, satzBp: 200, beginn: "2024-01-01" },
    grundsteuer: { wohnungId: f.w2.id, jahr: 2026, betragCent: 100 },
    buchungen: { wohnungId: f.w2.id, art: "EINNAHME", kategorie: "MIETE", betragCent: 100, datum: "2024-01-01" },
    aufgaben: { wohnungId: f.w2.id, titel: "X" },
    vertraege: { wohnobjektId: f.o2.id, kategorie: "WARTUNG", name: "X" },
    dokumente: null, // Upload als multipart (anlegenAusAnfrage), unten eigens geprüft
    abrechnungen: { wohnungId: f.w2.id, art: "HAUSGELD", jahr: 2026 },
    hauskosten: { wohnobjektId: f.o2.id, jahr: 2026 },
    zaehler: { wohnungId: f.w2.id, art: "GAS", nummer: "X" },
    zaehlerstaende: { zaehlerId: f.za.id, datum: "2024-02-01", stand: 2, quelle: "ABLESUNG" },
    uebergabeprotokolle: { mietverhaeltnisId: f.mv2.id, art: "AUSZUG" },
    eingang: null, // eigener Eingang ohne Ort
    exposes: { wohnungId: f.w3b.id, ueberschrift: "X" },
    energieausweise: { wohnobjektId: f.o2.id, art: "BEDARF" },
    szenarien: { wohnobjektId: f.o2.id, name: "X" },
    exposevorschlaege: { wohnobjektId: f.kand.id, daten: { kaufpreisCent: 1 } },
    sanierungsvorschlaege: { wohnobjektId: f.kand.id, daten: { bauteile: [{ bauteil: "bad", zustand: "GUT", begruendung: "x", fundstelle: "x" }] } },
    // Paket „kaution“
    kautionen: null, // nur lesen
    kautionsbewegungen: { mietverhaeltnisId: f.mv2.id, datum: "2024-02-01", art: "EINZAHLUNG", betragCent: 100 },
    mahnschreiben: null, // nur lesen
    mieterhoehungen: null, // nur lesen
    // Paket „vertrag“
    vertragsdokumente: { mietverhaeltnisId: f.mv2.id, dokumentId: "fremd", unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true, mieterUnterschrieben: true },
    // Paket „schaeden“
    schaeden: { wohnungId: f.w2.id, titel: "X" },
    // Paket „wissen“: ohne Ort, Schreiben nur uneingeschränkt
    wissensnotizen: { titel: "X", text: "X" },
    // Paket „kuendigung“
    kuendigungen: { mietverhaeltnisId: f.mv2.id, von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2024-01-02" },
  };
}

describe.skipIf(!hatTestDatenbank)("Eingeschränkte Sicht über REST und MCP (Datenbank)", () => {
  const n = mitNutzern();

  async function aufbau() {
    const b = await bauePruefbestand(n.admin.sitzung);
    const { key } = await legeApiKeyAn(b.erna, { name: "Erna", scope: "WRITE" });
    const admin = await neuerKey(n.admin, "READ");
    return { b, key, adminKey: admin.key };
  }

  it("REST: jede Art – Liste, Filter, Einzelabruf, Unterpfade, Ändern und Anlegen lassen Fremdes außen vor", async () => {
    const { b, key, adminKey } = await aufbau();
    const f = b.fremd;
    const ortIds = [f.o2.id, f.w2.id, f.mv2.id, f.za.id, f.w3b.id, b.eigen.o3.id];
    const vorher = { audit: await db.auditLog.count(), stand: await fingerabdruck() };
    const fehler: string[] = [];
    const geprueft = { arten: 0, einzel: 0, anlegen: 0 };
    const anlegen = anlegenFremd(b);

    for (const art of ARTEN) {
      geprueft.arten++;
      const standard = art.name === "belege" ? "?jahr=2024" : "";
      // Liste (ohne und mit fremden Filtern)
      const filterIds = art.filter.filter((x) => x.typ === "id").map((x) => x.name);
      const abfragen = [standard, ...filterIds.flatMap((name) => ortIds.map((id) => `${standard ? `${standard}&` : "?"}${name}=${id}`))];
      for (const abfrage of abfragen) {
        const r = await liste.GET(anfrage(`${art.name}${abfrage}`, key), ctx({ art: art.name }));
        const text = await r.text();
        if (r.status >= 500 || (r.status === 200 && fremdesIn(text, b.fremdeIds).length > 0)) {
          fehler.push(`GET ${art.name}${abfrage}: ${r.status} ${fremdesIn(text, b.fremdeIds).join(", ")}`);
        }
      }
      // Fremde Objekte dieser Art (aus der Liste des Admins): Einzelabruf, Unterpfade, Ändern
      const adminListe = await (await liste.GET(anfrage(`${art.name}${standard}`, adminKey), ctx({ art: art.name }))).text();
      const fremdeDerArt = [...b.fremdeIds].filter((id) => adminListe.includes(`"${id}"`));
      if (art.name !== "belege" && art.name !== "eingang") {
        for (const id of fremdeDerArt) {
          geprueft.einzel++;
          const r = await einzel.GET(anfrage(`${art.name}/${id}`, key), ctx({ art: art.name, id }));
          if (![403, 404].includes(r.status)) fehler.push(`GET ${art.name}/${id}: ${r.status}`);
          if (art.aendern) {
            const p = await einzel.PATCH(anfrage(`${art.name}/${id}`, key, { method: "PATCH", body: JSON.stringify({ base_version: 1, notiz: "X" }) }), ctx({ art: art.name, id }));
            if (![400, 403, 404].includes(p.status) || (p.status === 400 && !(await p.text()).includes("notiz"))) fehler.push(`PATCH ${art.name}/${id}: ${p.status}`);
          }
          for (const [name, u] of Object.entries(art.unterpfade ?? {})) {
            for (const methode of ["GET", "POST"] as const) {
              if (!u[methode]) continue;
              const r2 = await unterpfad[methode](anfrage(`${art.name}/${id}/${name}`, key, { method: methode }), ctx({ art: art.name, id, unterpfad: name }));
              if (![403, 404].includes(r2.status)) fehler.push(`${methode} ${art.name}/${id}/${name}: ${r2.status}`);
            }
          }
        }
      }
      // Anlegen an fremden Orten
      if (art.anlegen || art.anlegenAusAnfrage) {
        if (!(art.name in anlegen)) fehler.push(`${art.name}: Anlegen an fremdem Ort fehlt im Test`);
        const body = anlegen[art.name];
        if (body) {
          geprueft.anlegen++;
          const r = await liste.POST(anfrage(art.name, key, { method: "POST", body: JSON.stringify(body) }), ctx({ art: art.name }));
          if (![403, 404].includes(r.status)) fehler.push(`POST ${art.name}: ${r.status} ${await r.text()}`);
        }
      }
    }
    // Upload an einen fremden Ort (multipart)
    const form = new FormData();
    form.set("datei", new Blob([MARKE], { type: "text/plain" }), "x.txt");
    form.set("wohnungId", f.w2.id);
    form.set("kategorie", "SONSTIGES");
    keyBegrenzung.leeren();
    const up = await liste.POST(new Request(`${BASIS}/dokumente`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: form }), ctx({ art: "dokumente" }));
    if (up.status !== 404) fehler.push(`POST dokumente (Upload an fremden Ort): ${up.status}`);
    // Übersicht und Suche
    const ue = await (await uebersichtRoute.GET(anfrage("uebersicht", key), ctx({}))).json();
    expect(ue.daten.wohnobjekte).toBe(2);
    const su = await (await suchRoute.GET(anfrage(`suche?q=${MARKE}`, key), ctx({}))).json();
    expect(fremdesIn(su.daten.gruppen, b.fremdeIds)).toEqual([]);

    expect(fehler).toEqual([]);
    expect(geprueft.arten).toBe(ARTEN.length);
    expect(geprueft.einzel).toBeGreaterThan(25);
    expect(await db.auditLog.count()).toBe(vorher.audit);
    expect(await fingerabdruck()).toBe(vorher.stand);
  }, 120_000);

  async function verbinde(key: string) {
    const anRoute = async (input: string | URL | Request, init?: RequestInit) => {
      keyBegrenzung.leeren();
      const req = new Request(input, init);
      return req.method === "POST" ? mcpRoute.POST(req) : req.method === "DELETE" ? mcpRoute.DELETE(req) : mcpRoute.GET(req);
    };
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), { fetch: anRoute, requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    return client;
  }

  type Inhalt = { content: { type: string; text: string }[]; isError?: boolean };

  it("REST: jede Liste blättert einheitlich (Paket „pflege3“); gesamt zählt nur Sichtbares, auch seitenweise", async () => {
    const { b, key } = await aufbau();
    const e = b.eigen;
    const ohneBlaettern = ARTEN.filter((a) => !a.blaettern).map((a) => a.name);
    expect(ohneBlaettern).toEqual([]);
    const fehler: string[] = [];
    const lies = async (pfad: string) => {
      const r = await liste.GET(anfrage(pfad, key), ctx({ art: pfad.split("?")[0] }));
      return { status: r.status, daten: r.status === 200 ? ((await r.json()) as { daten: Record<string, unknown> }).daten : null };
    };
    for (const art of ARTEN) {
      const standard = art.name === "belege" ? "jahr=2024&" : "";
      // Ohne Filter, sonst je Id-Filter mit eigenen Orten (Pflichtfilter wie bei Kontakten und Zählern).
      const ids = art.filter.filter((x) => x.typ === "id").map((x) => x.name);
      const abfragen = [`?${standard}`, ...ids.flatMap((name) => [e.o1.id, e.w1.id, e.mv1.id].map((id) => `?${standard}${name}=${id}&`))];
      for (const q of abfragen) {
        const ganz = await lies(`${art.name}${q}`);
        if (ganz.status !== 200 || !ganz.daten) continue;
        const d = ganz.daten;
        if (!Array.isArray(d.eintraege) || typeof d.gesamt !== "number" || !("weiter" in d) || !("hinweis" in d)) {
          fehler.push(`${art.name}${q}: Antwortform`);
          continue;
        }
        if (d.weiter === null && d.gesamt !== d.eintraege.length) fehler.push(`${art.name}${q}: gesamt ${d.gesamt} ≠ ${d.eintraege.length}`);
        const erste = await lies(`${art.name}${q}anzahl=1`);
        const e1 = erste.daten as { eintraege: unknown[]; gesamt: number; weiter: number | null } | null;
        if (!e1 || e1.gesamt !== d.gesamt || e1.eintraege.length > 1 || (d.gesamt > 1 && e1.weiter !== 1)) {
          fehler.push(`${art.name}${q}anzahl=1: ${JSON.stringify(e1 && { gesamt: e1.gesamt, n: e1.eintraege.length, weiter: e1.weiter })}`);
        }
      }
    }
    expect(fehler).toEqual([]);
  });

  it("MCP: jedes Werkzeug – Listen ohne Fremdes, get_/update_/create_ mit fremden Ids abgelehnt", async () => {
    const { b, key } = await aufbau();
    const f = b.fremd;
    const client = await verbinde(key);
    const { tools } = await client.listTools();
    // Paket „nacharbeit7“: Geräte für Mitteilungen (Verwaltung und Mieter) gibt es nur in der Web-Sitzung
    expect([...tools.map((t) => t.name), ...ARTEN.map((a) => a.name)].filter((x) => /push|geraet|mitteilung/i.test(x))).toEqual([]);
    // Paket „konto“: lese_kontoauszug_ein liest einen eigenen Auszug ein (Vermerk im AuditLog, keine Buchung)
    const ohneEinlesen = { where: { aktion: { not: "kontoauszug_einlesen" } } };
    const vorher = { audit: await db.auditLog.count(ohneEinlesen), stand: await fingerabdruck() };
    const fehler: string[] = [];
    const fremdeIds = [...b.fremdeIds];
    const ortArgumente = { wohnungId: f.w2.id, wohnobjektId: f.o2.id, mietverhaeltnisId: f.mv2.id, zaehlerId: f.za.id };
    for (const t of tools) {
      const props = Object.keys((t.inputSchema as { properties?: Record<string, unknown> }).properties ?? {});
      const aufrufe: Record<string, unknown>[] = [];
      // Paket „konto“: Bestätigen, Verknüpfen, Übergehen mit fremden Ids abgelehnt
      if (["bestaetige_kontoumsatz", "verknuepfe_kontoumsatz", "uebergehe_kontoumsatz"].includes(t.name)) {
        for (const id of fremdeIds) {
          const r = (await client.callTool({ name: t.name, arguments: { id } })) as Inhalt;
          if (!r.isError) fehler.push(`${t.name} ${id}: gelang`);
          else if (r.content.some((c) => c.text.includes(MARKE))) fehler.push(`${t.name} ${id}: Meldung verrät Fremdes`);
        }
        continue;
      }
      // Paket „abgleich“: neu berechnen betrifft nur eigene Umsätze; fremde Importe gibt es nicht
      if (t.name === "berechne_kontovorschlaege_neu") {
        for (const id of fremdeIds.slice(0, 5)) {
          const r = (await client.callTool({ name: t.name, arguments: { importId: id } })) as Inhalt;
          if (!r.isError) fehler.push(`${t.name} ${id}: gelang`);
        }
        continue;
      }
      // Paket „aufteilen“: fremde Umsätze bzw. eigene Ids mit fremden Einheiten als Zeilen abgelehnt
      if (t.name === "teile_kontoumsatz_auf") {
        for (const id of fremdeIds) {
          const args = { id, kategorie: "SONSTIGE", zeilen: [{ wohnungId: f.w2.id, betragCent: 1 }, { wohnungId: f.w3b.id, betragCent: 1 }] };
          const r = (await client.callTool({ name: t.name, arguments: args })) as Inhalt;
          if (!r.isError) fehler.push(`${t.name} ${id}: gelang`);
          else if (r.content.some((c) => c.text.includes(MARKE))) fehler.push(`${t.name} ${id}: Meldung verrät Fremdes`);
        }
        continue;
      }
      if (t.name.startsWith("liste_") || t.name === "uebersicht" || t.name === "suche" || t.name === "lese_kontoauszug_ein") {
        aufrufe.push(t.name === "suche" ? { q: MARKE } : t.name === "liste_belege" ? { jahr: "2024" } : t.name === "lese_kontoauszug_ein" ? { csv: "Datum;Empfaenger;Verwendungszweck;Betrag\n01.12.2026;Paul Zahler;Miete;900,00\n" } : {});
        for (const p of props.filter((x) => ["wohnung", "wohnobjekt", "mietverhaeltnis", "zaehler"].includes(x))) {
          for (const id of [f.w2.id, f.o2.id, f.mv2.id, f.za.id]) aufrufe.push({ ...(t.name === "liste_belege" ? { jahr: "2024" } : {}), [p]: id });
        }
        for (const args of aufrufe) {
          const r = (await client.callTool({ name: t.name, arguments: args })) as Inhalt;
          // Die Suche wiederholt die Anfrage; geprüft werden die Treffer.
          const text = r.content.map((c) => c.text).join("\n").replace(new RegExp(`"anfrage":\\s*"[^"]*"`, "g"), "");
          if (!r.isError && fremdesIn(text, b.fremdeIds).length > 0) fehler.push(`${t.name} ${JSON.stringify(args)}: ${fremdesIn(text, b.fremdeIds).join(", ")}`);
        }
        continue;
      }
      if (t.name.startsWith("get_") || t.name.startsWith("update_") || t.name === "starte_texterkennung" || t.name === "ordne_eingang_zu") {
        for (const id of fremdeIds) {
          const args: Record<string, unknown> = { id, base_version: 1 };
          if (t.name === "ordne_eingang_zu") Object.assign(args, { kategorie: "SONSTIGES", wohnungId: b.eigen.w1.id });
          if (t.name === "get_belegmappe") continue;
          const r = (await client.callTool({ name: t.name, arguments: args })) as Inhalt;
          if (!r.isError) fehler.push(`${t.name} ${id}: gelang`);
          else if (r.content.some((c) => c.text.includes(MARKE))) fehler.push(`${t.name} ${id}: Meldung verrät Fremdes`);
        }
        continue;
      }
      if (t.name.startsWith("create_") || t.name === "upload_dokument" || t.name === "anfordern_dokument_upload" || t.name === "erfasse_mietzahlung" || t.name === "erfasse_anfahrt" || t.name === "setze_kaution_erledigt" || t.name === "pruefe_kuendigungsfrist") {
        if (t.name === "create_hausverwaltung" || t.name === "create_wohnobjekt") continue; // ohne Ort erlaubt
        const args: Record<string, unknown> = {};
        for (const p of props) if (p in ortArgumente) args[p] = ortArgumente[p as keyof typeof ortArgumente];
        if (props.includes("wohnungId") && props.includes("wohnobjektId")) delete args.wohnobjektId;
        if (props.includes("mietverhaeltnisId") && "wohnungId" in args && t.name !== "create_aufgabe") delete args.mietverhaeltnisId;
        if (t.name === "create_kontakt") delete args.mietverhaeltnisId;
        const pflicht = { name: "X", bezeichnung: "X", titel: "X", bank: "X", betragCent: 100, jahr: 2026, art: t.name === "create_abrechnung" ? "HAUSGELD" : t.name === "create_wohnung" ? "WOHNUNG" : t.name.includes("zaehler") ? "GAS" : t.name === "create_uebergabeprotokoll" ? "AUSZUG" : t.name === "create_buchung" ? "EINNAHME" : t.name === "create_kautionsbewegung" ? "EINZAHLUNG" : t.name === "create_abschreibung" ? "GEBAEUDE" : "BEDARF", kategorie: t.name === "create_buchung" ? "MIETE" : t.name === "create_vertrag" ? "WARTUNG" : "SONSTIGES", nummer: "X", rolle: "HAUSMEISTER", beginn: "2031-01-01", gueltigAb: "2031-01-01", kaltmieteCent: 1, mieter: [{ name: "A" }], datum: "2024-02-01", stand: 2, quelle: "ABLESUNG", bemessungCent: 100, satzBp: 200, dateiname: "x.txt", text: "x", daten: t.name === "create_sanierungsvorschlag" ? { bauteile: [{ bauteil: "bad", zustand: "GUT", begruendung: "x", fundstelle: "x" }], hinweis: null } : { kaufpreisCent: 1 } };
        for (const p of props) if (p in pflicht && !(p in args)) args[p] = pflicht[p as keyof typeof pflicht];
        // Paket „vertrag“: gültige Art und ein (beliebiges) Dokument, damit die Ablehnung am Bereich liegt
        if (t.name === "create_vertragsdokument") Object.assign(args, { art: "VERTRAG", dokumentId: "x", unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true });
        // Paket „kuendigung“: gültige Angaben, damit die Ablehnung am Bereich liegt
        if (t.name === "create_kuendigung" || t.name === "pruefe_kuendigungsfrist") Object.assign(args, { von: "MIETER", art: "ORDENTLICH", zugangAm: "2024-03-04", ...(t.name === "create_kuendigung" ? { form: "SCHRIFT" } : {}) });
        // Paket „steuer2“: Grund ist Pflicht im Werkzeug-Schema
        if (t.name === "erfasse_anfahrt") Object.assign(args, { grund: "BESICHTIGUNG", entfernungKm: 10 });
        // Paket „abgleich“: gültige Zuordnung an der fremden Einheit
        if (t.name === "create_kontozuordnung") Object.assign(args, { art: "HAUSGELD", schluessel: "44.10000001", kategorie: undefined });
        const r = (await client.callTool({ name: t.name, arguments: args })) as Inhalt;
        if (!r.isError) fehler.push(`${t.name}: gelang mit ${JSON.stringify(args)}`);
        else if (!/nicht\.|gibt es nicht|Nicht gefunden|nur lesbar|eigenen Objekten|eingeschränkt/.test(r.content.map((c) => c.text).join(" "))) {
          fehler.push(`${t.name}: abgelehnt, aber nicht am Bereich: ${r.content.map((c) => c.text).join(" ").slice(0, 200)}`);
        }
        continue;
      }
      // Paket „mieterhoehung“: rechnet nur, auch dafür muss das Mietverhältnis im Bereich liegen
      if (t.name === "pruefe_mieterhoehung") {
        const r = (await client.callTool({ name: t.name, arguments: { mietverhaeltnisId: f.mv2.id } })) as Inhalt;
        if (!r.isError || fremdesIn(r.content, b.fremdeIds).length > 0) fehler.push(`${t.name}: ${JSON.stringify(r.content)}`);
        continue;
      }
      fehler.push(`${t.name}: Werkzeug im Test nicht berücksichtigt`);
    }
    expect(fehler).toEqual([]);
    expect(tools.length).toBeGreaterThan(60);
    expect(await db.auditLog.count(ohneEinlesen)).toBe(vorher.audit);
    expect(await fingerabdruck()).toBe(vorher.stand);
  }, 300_000);
});
