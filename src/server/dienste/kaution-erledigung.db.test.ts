// Paket „kaution2“ (Datenbank): Kaution ohne Schreiben erledigt – von selbst (beendet, Guthaben 0 nach Rückzahlung) oder
// ausdrücklich markiert (Datum, Begründung), mit Erinnerung „Kaution abrechnen“, Verlauf, AuditLog und Zurücknehmen.

import { describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { kautionAnlass } from "@/server/erinnerungen/anlaesse/kaution";
import { finanzBestand } from "./finanz-test-hilfe";
import { holeKaution, legeKautionsbewegungAn, listeKautionen } from "./kaution";
import { markiereKautionErledigt, MELDUNG_NOCH_NICHT_BEENDET, MELDUNG_SCHON_ERLEDIGT, MELDUNG_SCHON_ZURUECKGEZAHLT, nimmKautionErledigtZurueck } from "./kaution-erledigung";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";

const t = (d: Date) => d.toISOString().slice(0, 10);
const HEUTE = heute();
const ENDE = plusTage(HEUTE, -40);
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error);

async function erinnert(mvId: string) {
  const r = await kautionAnlass.finde({ akteur: editor, sicht: await ladeSicht(editor), heute: HEUTE, jetzt: new Date(), einstellungen: {} as never, lauf: {} as never } as never);
  return r.funde.filter((f) => f.bezugId === mvId).map((f) => f.anlass);
}

describe.skipIf(!hatTestDatenbank)("Paket „kaution2“: Kaution erledigt ohne Schreiben (Datenbank)", () => {
  mitLeererDatenbank();

  async function anlage(ende: Date | null = ENDE, kautionCent: number | null = 180000) {
    const b = await finanzBestand(editor);
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { beginn: new Date("2024-01-01"), ende, kautionCent } });
    return b.mvA.id;
  }
  const bewegung = (id: string, art: string, betrag: string, datum = "2024-01-05", x = {}) => legeKautionsbewegungAn(editor, id, { art, betrag, datum, ...x });

  it("beendet und voll zurückgezahlt (1.800 €) → „zurückgezahlt“ ohne Schreiben; Hinweis und Erinnerung entfallen", async () => {
    const id = await anlage();
    await bewegung(id, "EINZAHLUNG", "1800");
    expect(await erinnert(id)).toEqual(["kaution-abrechnen"]);
    expect(await holeKaution(editor, id)).toMatchObject({ status: "offen", nochAbzurechnen: true });
    await bewegung(id, "EINBEHALT", "300", t(ENDE), { grund: "SCHADEN" });
    await bewegung(id, "RUECKZAHLUNG", "1500", t(ENDE));
    expect(await holeKaution(editor, id)).toMatchObject({ status: "zurueckgezahlt", nochAbzurechnen: false, rueckstand: null, stand: { guthabenCent: 0 } });
    expect((await listeKautionen(editor, {})).map((k) => k.status)).toEqual(["zurueckgezahlt"]);
    expect(await erinnert(id)).toEqual([]);
    expect((await fehlerVon(markiereKautionErledigt(editor, id, { datum: t(ENDE), grund: "x" })))?.message).toBe(MELDUNG_SCHON_ZURUECKGEZAHLT);
  });

  it("nur 1.200 von 1.800 € eingezahlt und ganz zurückgezahlt: kein „nicht vollständig eingegangen“ mehr", async () => {
    const id = await anlage();
    await bewegung(id, "EINZAHLUNG", "1200");
    expect((await holeKaution(editor, id)).rueckstand?.offenCent).toBe(60000);
    await bewegung(id, "RUECKZAHLUNG", "1200", t(ENDE));
    expect(await holeKaution(editor, id)).toMatchObject({ status: "zurueckgezahlt", rueckstand: null });
  });

  it("laufendes Mietverhältnis: Guthaben 0 bleibt offen, Markieren abgelehnt", async () => {
    const id = await anlage(null);
    await bewegung(id, "EINZAHLUNG", "1800");
    await bewegung(id, "RUECKZAHLUNG", "1800", "2024-02-01");
    expect((await holeKaution(editor, id)).status).toBe("offen");
    const f = await fehlerVon(markiereKautionErledigt(editor, id, { datum: "2024-02-01", grund: "x" }));
    expect(f).toBeInstanceOf(RegelFehler);
    expect(f?.message).toBe(MELDUNG_NOCH_NICHT_BEENDET);
  });

  it("nie erfasst: markieren (Datum und Begründung Pflicht), Verlauf, AuditLog, zurücknehmen", async () => {
    const id = await anlage();
    expect(await erinnert(id)).toEqual(["kaution-abrechnen"]);
    expect(((await fehlerVon(markiereKautionErledigt(editor, id, {}))) as EingabeFehler).feldFehler).toMatchObject({ datum: expect.any(String), grund: expect.any(String) });
    expect(((await fehlerVon(markiereKautionErledigt(editor, id, { datum: t(plusTage(HEUTE, 1)), grund: "bar" }))) as EingabeFehler).feldFehler).toHaveProperty("datum");
    expect(((await fehlerVon(markiereKautionErledigt(editor, id, { datum: "2023-12-31", grund: "bar" }))) as EingabeFehler).feldFehler).toHaveProperty("datum");
    expect(await fehlerVon(markiereKautionErledigt(viewer, id, { datum: t(ENDE), grund: "bar" }))).toBeInstanceOf(VerbotenFehler);

    await markiereKautionErledigt(editor, id, { datum: t(ENDE), grund: "bar zurückgegeben" });
    const k = await holeKaution(editor, id);
    expect(k).toMatchObject({ status: "erledigt", nochAbzurechnen: false, erledigung: { grund: "bar zurückgegeben" } });
    // keine erfundenen Angaben zur Anlage
    expect(k.angaben).toBeNull();
    expect(await erinnert(id)).toEqual([]);
    expect((await fehlerVon(markiereKautionErledigt(editor, id, { datum: t(ENDE), grund: "nochmal" })))?.message).toBe(MELDUNG_SCHON_ERLEDIGT);

    await nimmKautionErledigtZurueck(editor, id);
    expect(await holeKaution(editor, id)).toMatchObject({ status: "offen", nochAbzurechnen: true, erledigung: null });
    expect(await erinnert(id)).toEqual(["kaution-abrechnen"]);
    expect(await fehlerVon(nimmKautionErledigtZurueck(editor, id))).toBeInstanceOf(RegelFehler);
    const audit = await db.auditLog.findMany({ where: { objektArt: "KautionErledigung" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => a.aktion)).toEqual(["kaution-erledigt", "kaution-erledigt-zuruecknehmen"]);
    expect(audit[0].details).toMatchObject({ mietverhaeltnisId: id, grund: "bar zurückgegeben", guthabenCent: 0 });
  });

  it("Guthaben 100 €: nur mit Begründung erledigt, der Rest bleibt sichtbar; Mietende entfernt → Markierung gilt nicht", async () => {
    const id = await anlage();
    await bewegung(id, "EINZAHLUNG", "1800");
    await bewegung(id, "RUECKZAHLUNG", "1700", t(ENDE));
    expect(((await fehlerVon(markiereKautionErledigt(editor, id, { datum: t(ENDE), grund: " " }))) as EingabeFehler).feldFehler).toHaveProperty("grund");
    expect(await markiereKautionErledigt(editor, id, { datum: t(ENDE), grund: "Rest bar" })).toMatchObject({ guthabenCent: 10000 });
    expect(await holeKaution(editor, id)).toMatchObject({ status: "erledigt", stand: { guthabenCent: 10000 } });
    await db.mietverhaeltnis.update({ where: { id }, data: { ende: null } });
    expect((await holeKaution(editor, id)).status).toBe("offen");
  });
});
