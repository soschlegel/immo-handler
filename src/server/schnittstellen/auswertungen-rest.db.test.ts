// REST /api/v1/auswertungen (Paket „auswertungen“): Themen und Zahlen mit Lese-Key, Fehlendes genannt, Eingabefehler, nur lesen.

import { describe, expect, it } from "vitest";
import * as einzel from "@/app/api/v1/[art]/[id]/route";
import * as liste from "@/app/api/v1/[art]/route";
import { legeBuchungAn, listeBuchungen } from "@/server/dienste/buchungen";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { ladeSteuerReport } from "@/server/dienste/steuer-report";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern, neuerKey } from "./test-hilfe";

const BASIS = "http://localhost/api/v1";
const ctx = <P,>(params: P) => ({ params: Promise.resolve(params) });
const anfrage = (pfad: string, key: string) => new Request(`${BASIS}/${pfad}`, { headers: { authorization: `Bearer ${key}` } });

describe.skipIf(!hatTestDatenbank)("REST /api/v1/auswertungen (Datenbank)", () => {
  const n = mitNutzern();

  it("liefert je Thema die Zahlen von Buchungsliste und Steuer-Report; Kennzahlen ohne Angaben sind null mit Grund", async () => {
    const b = await finanzBestand(n.editor.sitzung);
    const buche = (art: string, kategorie: string, betrag: string, datum: string) => legeBuchungAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, art, kategorie, betrag, datum });
    await buche("EINNAHME", "MIETE", "850,00", "2025-03-01");
    await buche("AUSGABE", "INSTANDHALTUNG", "1.000,00", "2025-04-01");
    const { key } = await neuerKey(n.viewer, "READ");
    const hole = async (pfad: string) => {
      const r = await einzel.GET(anfrage(`auswertungen/${pfad}`, key), ctx({ art: "auswertungen", id: pfad.split("?")[0] }));
      return { status: r.status, json: (await r.json()) as { daten: Record<string, unknown>; felder?: Record<string, string> } };
    };
    const themen = await liste.GET(anfrage("auswertungen", key), ctx({ art: "auswertungen" }));
    expect((await themen.json()).daten).toMatchObject({ gesamt: 4, weiter: null, eintraege: [{ id: "ueberschuss" }, { id: "ausgaben" }, { id: "steuer" }, { id: "darlehen" }] });

    const { summen } = await listeBuchungen(n.viewer.sitzung, { jahr: 2025 });
    const u = await hole("ueberschuss?von=2025&bis=2025");
    expect(u.status).toBe(200);
    expect(u.json.daten).toMatchObject({
      von: 2025,
      bis: 2025,
      laufendesJahr: false,
      gesamt: { einnahmenCent: summen.einnahmenCent, ausgabenCent: summen.ausgabenCent, ueberschussCent: -15_000 },
      jahre: [{ bruttorenditeBp: { wert: null, fehlt: ["Kaufpreis: Haus am See · WE 1", "Kaufpreis: Haus am See · WE 2"] } }],
    });
    expect((u.json.daten.monate as { monat: number }[]).map((m) => m.monat)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect((await hole(`ausgaben?von=2025&bis=2025&wohnung=${b.wohnungA.id}`)).json.daten).toMatchObject({ gesamtCent: 100_000, groesste: [{ datum: "2025-04-01", cent: 100_000 }], bereich: { wohnungId: b.wohnungA.id } });
    const report = await ladeSteuerReport(n.viewer.sitzung, 2025);
    expect((await hole("steuer?bis=2025")).json.daten).toMatchObject({ von: 2025, jahre: [{ jahr: 2025, ergebnisCent: report.gesamt.ueberschussCent }] });
    expect((await hole("darlehen?bis=2025")).json.daten).toMatchObject({ jahre: [{ stichtag: "2025-12-31", restschuldCent: { wert: 0 }, eigenkapitalCent: { wert: null } }], darlehen: [] });

    // Eingabefehler und Unbekanntes
    for (const falsch of ["steuer?von=abc", "steuer?von=2025&bis=2024", "steuer?von=2000&bis=2025", "steuer?bis=2199", `steuer?wohnung=${b.wohnungA.id}&wohnobjekt=${b.objekt.id}`, "steuer?gibts=nicht"]) {
      expect((await hole(falsch)).status, falsch).toBe(400);
    }
    expect((await hole("quatsch")).status).toBe(404);
    expect((await hole("steuer?wohnung=gibtsnicht")).status).toBe(404);
    const post = await liste.POST(new Request(`${BASIS}/auswertungen`, { method: "POST", headers: { authorization: `Bearer ${key}` }, body: "{}" }), ctx({ art: "auswertungen" }));
    expect(post.status).toBeGreaterThanOrEqual(403);
  });
});
