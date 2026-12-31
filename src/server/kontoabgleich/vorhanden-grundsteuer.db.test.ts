// Paket „sperre“ (Datenbank): Jahresbetrag-Schutz auch bei einem nicht aufgeteilten Grundsteuer-Umsatz an einer
// Einheit mit erfasster Jahres-Grundsteuer (Regel 3 in `src/lib/kontoabgleich/vorhanden.ts`). Beispiel und
// Gegenbeispiele: Jahresbuchung, ohne erfasste Grundsteuer, andere Kategorie.

import { describe, expect, it } from "vitest";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { finanzBestand } from "@/server/dienste/finanz-test-hilfe";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "@/server/dienste/test-hilfe";
import { pruefeSchonGebucht } from "./schon-gebucht";

const umsatz = { datum: new Date("2026-08-15T00:00:00Z"), betragCent: -1_522 };
const vorschlag = (wohnungId: string, art: "GRUNDSTEUER" | "BUCHUNG" = "GRUNDSTEUER", kategorie = "GRUNDSTEUER"): Vorschlag =>
  ({ art, sicher: false, gruende: [], ziel: { wohnungId, ...(art === "BUCHUNG" ? { kategorie } : {}) } }) as Vorschlag;

describe.skipIf(!hatTestDatenbank)("Paket „sperre“: Jahresbetrag-Schutz bei einzelnen Grundsteuer-Raten (Datenbank)", () => {
  mitLeererDatenbank();

  it("Quartalsrate 46,60 € von Hand → kein „Jahresbetrag“ für einen Teilbetrag 15,22 €; Jahresbuchung 186,40 € → Befund", async () => {
    const b = await finanzBestand(editor);
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "186,40" });
    const hand = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "46,60", datum: "2026-02-15" });
    expect((await pruefeSchonGebucht(umsatz, vorschlag(b.wohnungA.id)))?.befund ?? null).toBeNull();
    // auch als Buchung der Kategorie Grundsteuer (von Hand zugeordnet)
    expect((await pruefeSchonGebucht(umsatz, vorschlag(b.wohnungA.id, "BUCHUNG")))?.befund ?? null).toBeNull();
    await db.buchung.update({ where: { id: hand.id }, data: { betragCent: 18_640 } });
    expect((await pruefeSchonGebucht(umsatz, vorschlag(b.wohnungA.id)))?.befund).toBe("jahresbetrag");
  });

  it("Gegenbeispiele: ohne erfasste Jahres-Grundsteuer (bzw. anderes Jahr) und andere Kategorie bleibt das Dreifache des Betrags", async () => {
    const b = await finanzBestand(editor);
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungB.id, jahr: "2025", betrag: "186,40" });
    await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "46,60", datum: "2026-02-15" });
    expect((await pruefeSchonGebucht(umsatz, vorschlag(b.wohnungB.id)))?.befund).toBe("jahresbetrag");
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "186,40" });
    await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "46,60", datum: "2026-02-15" });
    expect((await pruefeSchonGebucht(umsatz, vorschlag(b.wohnungA.id, "BUCHUNG", "VERSICHERUNG")))?.befund).toBe("jahresbetrag");
  });
});
