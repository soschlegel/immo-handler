// REST /api/v1/belege (Paket „belege“): Jahresmappe lesen mit Lese-Key, Liste seitenweise mit Summen, Übersicht
// mit dem Jahr als Id, Eingabefehler.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { belegBestand } from "@/server/belege/test-bestand";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
const anfrage = (pfad: string, key: string) => new Request(`${BASIS}/${pfad}`, { headers: { authorization: `Bearer ${key}` } });
type Antwort = { daten: Record<string, unknown>; fehler?: string };
const json = async (r: Response) => (await r.json()) as Antwort;

describe.skipIf(!hatTestDatenbank)("REST /api/v1/belege (Datenbank)", () => {
  const n = mitNutzern();

  it("Liste seitenweise mit Summen und Lücken, Übersicht je Jahr; nur lesen", async () => {
    const b = await belegBestand(n.editor.sitzung);
    const { key } = await neuerKey(n.viewer, "READ");

    let r = await liste.GET(anfrage(`belege?jahr=2025&wohnung=${b.wohnungA.id}&anzahl=2`, key), ctx({ art: "belege" }));
    expect(r.status).toBe(200);
    const seite = (await json(r)).daten;
    expect(seite).toMatchObject({ gesamt: 7, offset: 0, anzahl: 2, weiter: 2, jahr: 2025, bereich: "Haus am See · WE 1" });
    expect(seite.hinweis).toMatch(/Nicht vollständig: 1–2 von 7 Einträge/);
    expect(seite.summen).toMatchObject({ einnahmenCent: 85_000, ausgabenCent: 33_850 });
    expect(seite).toMatchObject({ sicht: "steuerlich" });
    expect(seite.luecken).toEqual({ ausgabenOhneBeleg: 1, dokumenteOhneBelegdatum: 0, belegeOhneZahlung: 1 });
    expect((seite.eintraege as unknown[])[0]).toMatchObject({ gruppe: "buchung", typ: "buchung", datum: "2025-01-10", betragCent: 23_850, beleg: { id: b.dok.rechnung.id } });

    r = await liste.GET(anfrage(`belege?jahr=2025&wohnung=${b.wohnungA.id}&art=abrechnung`, key), ctx({ art: "belege" }));
    const abr = (await json(r)).daten;
    expect((abr.eintraege as { dokumente: { id: string }[] }[])[0].dokumente.map((d) => d.id)).toEqual([b.dok.abrechnungDok.id]);

    // Sicht angefallen: die Rechnung Heizung (Belegdatum 2024) steht samt Buchung in 2024, mit Zahlungsdatum
    r = await liste.GET(anfrage(`belege?jahr=2024&sicht=angefallen&wohnung=${b.wohnungA.id}`, key), ctx({ art: "belege" }));
    const an = (await json(r)).daten;
    expect(an).toMatchObject({ sicht: "angefallen", luecken: { belegeOhneZahlung: null } });
    expect((an.eintraege as Record<string, unknown>[]).find((e) => e.typ === "buchung" && e.datum === "2025-01-10")).toMatchObject({
      jahrNach: "beleg",
      zahlungInAnderemJahr: true,
      vermerke: ["bezahlt am 10.01.2025"],
      beleg: { id: b.dok.rechnung.id, titel: "Rechnung Heizung" },
    });
    r = await einzel.GET(anfrage(`belege/2025?wohnung=${b.wohnungA.id}&sicht=angefallen`, key), ctx({ art: "belege", id: "2025" }));
    expect((await json(r)).daten).toMatchObject({ sicht: "angefallen", jahre: [2026, 2025, 2024] });
    expect((await liste.GET(anfrage("belege?jahr=2025&sicht=bar", key), ctx({ art: "belege" }))).status).toBe(400);

    r = await einzel.GET(anfrage(`belege/2025?wohnobjekt=${b.objekt.id}&steuer=35a`, key), ctx({ art: "belege", id: "2025" }));
    expect(r.status).toBe(200);
    expect((await json(r)).daten).toMatchObject({
      jahr: 2025,
      steuer: "35a",
      jahre: [2026, 2025, 2024],
      summen: { p35aBetragCent: 50_000, p35aLohnanteilCent: 20_000 },
      gruppen: [
        { art: "buchung", anzahl: 1 },
        { art: "abrechnung", anzahl: 1 },
      ],
    });

    expect((await liste.GET(anfrage("belege", key), ctx({ art: "belege" }))).status).toBe(400);
    expect((await liste.GET(anfrage("belege?jahr=2025&steuer=x", key), ctx({ art: "belege" }))).status).toBe(400);
    expect((await einzel.GET(anfrage("belege/2025?wohnung=gibtsnicht", key), ctx({ art: "belege", id: "2025" }))).status).toBe(404);
    expect((await liste.POST(new Request(`${BASIS}/belege`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: "{}" }), ctx({ art: "belege" }))).status).toBeGreaterThanOrEqual(403);
  });
});
