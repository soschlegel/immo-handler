// Datenbank-Tests (Paket „pflege2“): Die Rückfragen beim Löschen nennen, was mitgeht – Wohnobjekt (Cascade, Zahlen
// auch im AuditLog), Eigentümer (Zugänge) und Dokument (Verweise als Beleg). Fremdes lehnen mieter-rechte und
// sicht-rechte ab.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeBuchungAn } from "./buchungen";
import { belegVerweiseAufDokument, belegVerweisText } from "./dokument-verweise";
import { legeDokumentAn } from "./dokumente";
import { legeEigentuemerAn, zugaengeZumEigentuemer } from "./eigentuemer";
import { legeSzenarioAn } from "./szenarien";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn, loescheWohnobjekt, mitgeloeschtMitWohnobjekt } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

describe("Text zu Beleg-Verweisen", () => {
  it("nennt nur Arten mit Verweisen", () => {
    expect(belegVerweisText({ buchungen: 0, vertraege: 0, abrechnungsposten: 0, abschreibungen: 0 })).toBeNull();
    expect(belegVerweisText({ buchungen: 2, vertraege: 1, abrechnungsposten: 0, abschreibungen: 0 })).toBe(
      "Es ist Beleg zu 2 Buchungen und 1 Vertrag; dort entfällt der Verweis (die Einträge selbst bleiben).",
    );
  });
});

describe.skipIf(!hatTestDatenbank)("Löschen nennt, was mitgeht (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-loeschen-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Wohnobjekt: zählt Szenarien je Art, das AuditLog hält die Zahlen fest", async () => {
    const admin = n.admin.sitzung;
    const o = await legeWohnobjektAn(admin, { name: "Löschhof", strasse: "Weg 1", plz: "12345", ort: "Berlin" });
    expect(await mitgeloeschtMitWohnobjekt(admin, o.id)).toEqual([]);
    await legeSzenarioAn(admin, { wohnobjektId: o.id, name: "A" });
    await legeSzenarioAn(admin, { wohnobjektId: o.id, name: "B" });
    expect(await mitgeloeschtMitWohnobjekt(admin, o.id)).toEqual(["2 Szenarien im Kaufrechner"]);
    // Nur Administratoren (wie das Löschen)
    await expect(mitgeloeschtMitWohnobjekt(n.editor.sitzung, o.id)).rejects.toThrow();

    await loescheWohnobjekt(admin, o.id);
    const eintrag = await db.auditLog.findFirstOrThrow({ where: { objektArt: "Wohnobjekt", objektId: o.id, aktion: "loeschen" } });
    expect(eintrag.details).toMatchObject({ name: "Löschhof", mitgeloescht: "2 Szenarien im Kaufrechner" });
  });

  it("Eigentümer: Zahl der Zugänge (ohne Verknüpfung 0)", async () => {
    const e = await legeEigentuemerAn(n.admin.sitzung, { name: "Erna Eigen", anschrift: "Weg 1\n12345 Berlin" });
    expect(await zugaengeZumEigentuemer(n.admin.sitzung, e.id)).toBe(0);
    await expect(zugaengeZumEigentuemer(n.editor.sitzung, e.id)).rejects.toThrow();
  });

  it("Dokument: zählt Buchungen, die es als Beleg nennen", async () => {
    const ed = n.editor.sitzung;
    const o = await legeWohnobjektAn(n.admin.sitzung, { name: "Belegweg", strasse: "Weg 2", plz: "12345", ort: "Berlin" });
    const w = await legeWohnungAn(n.admin.sitzung, o.id, { bezeichnung: "WE 1" });
    const d = await legeDokumentAn(ed, { titel: "Rechnung", kategorie: "RECHNUNG", wohnungId: w.id }, { name: "r.txt", inhalt: new TextEncoder().encode("Rechnung") });
    expect(await belegVerweiseAufDokument(ed, d.id)).toEqual({ buchungen: 0, vertraege: 0, abrechnungsposten: 0, abschreibungen: 0 });
    await legeBuchungAn(ed, { wohnungId: w.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "10", datum: "2025-01-02", dokumentId: d.id });
    expect(await belegVerweiseAufDokument(ed, d.id)).toEqual({ buchungen: 1, vertraege: 0, abrechnungsposten: 0, abschreibungen: 0 });
  });
});
