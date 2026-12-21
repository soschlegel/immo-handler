// Datenbank-Test (Paket „sicher“, Befund 3): Vermerke zu Anhängen nennen keine Titel von Dokumenten außerhalb des
// Bereichs des Lesers; Verbindungen eingeschränkter Personen suchen vorhandene Inhalte nur in ihrem Bereich.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VERMERK_TEXT } from "@/lib/email-vermerke";
import { db } from "@/server/db";
import { holeEmail } from "@/server/dienste/emails";
import { bauePruefbestand, ernaAkteur, MARKE } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { fuehreAbrufAus } from "./abruf";
import type { ScheinNachricht } from "./test-google";
import { mitScheinGoogle, verbinde } from "./test-verbinden";

const mitAnhang = (id: string, von: string): ScheinNachricht => ({
  id,
  von,
  an: "Ich <ich@gmail.test>",
  betreff: `Betreff ${id}`,
  datum: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
  text: `Text ${id}`,
  // derselbe Inhalt wie das fremde Dokument „Rechnung FREMDMARKE“ im Prüfbestand
  anhaenge: [{ name: "kopie.txt", mime: "text/plain", inhalt: Buffer.from(`${MARKE} Inhalt`) }],
});

describe.skipIf(!hatTestDatenbank)("Vermerke zu Anhängen nur im Bereich (Datenbank, Schein-Server)", () => {
  const n = mitNutzern();
  const g = mitScheinGoogle();
  let ablage = "";
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-vermerke-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("Admin-Abruf: Vermerk ohne Titel; die eingeschränkte Leserin sieht weder Titel noch Verweis", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    g.s.zustand.nachrichten.push(mitAnhang("m1", "erik@eigen.test"));
    const { verbindung } = await verbinde(g.s, n.admin.sitzung);
    await fuehreAbrufAus(verbindung.id);
    const e = await db.email.findUniqueOrThrow({ where: { gmailId: "m1" } });
    expect(e.mietverhaeltnisId).toBe(b.eigen.mv1.id);
    expect(JSON.stringify(e.uebersprungeneAnhaenge)).not.toContain(MARKE);
    expect(e.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ art: "auch-anderswo", grund: VERMERK_TEXT.auchAnderswo, dokumentId: b.fremd.dokW2.id })]);
    const alsErna = await holeEmail(ernaAkteur(b.ernaId), e.id);
    expect(alsErna.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ dokument: null })]);
    expect(JSON.stringify(alsErna)).not.toContain(MARKE);
    // Administrator: Titel aus dem Verweis
    const alsAdmin = await holeEmail(n.admin.sitzung, e.id);
    expect(alsAdmin.uebersprungeneAnhaenge[0].dokument?.titel).toBe(`Rechnung ${MARKE}`);
  });

  it("eigene Verbindung der eingeschränkten Person: kein Verweis auf fremde Dokumente, eigenes Dokument entsteht", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    g.s.zustand.nachrichten.push(mitAnhang("m2", "erik@eigen.test"));
    g.s.zustand.adresse = "erna@gmail.test";
    const { verbindung } = await verbinde(g.s, ernaAkteur(b.ernaId));
    await fuehreAbrufAus(verbindung.id);
    const e = await db.email.findUniqueOrThrow({ where: { gmailId: "m2" }, include: { anhaenge: true } });
    expect(e.anhaenge).toHaveLength(1);
    expect(e.uebersprungeneAnhaenge).toBeNull();
  });

  it("alte Vermerke mit Titel im Text: für eingeschränkte Leser ohne Titel, für Administratoren unverändert", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const alt = `schon vorhanden als „Rechnung ${MARKE}“`;
    const e = await db.email.create({
      data: {
        gmailId: "alt",
        threadId: "t",
        von: "erik@eigen.test",
        vonAdresse: "erik@eigen.test",
        an: "x",
        betreff: "Alt",
        datum: new Date("2024-05-01"),
        text: "x",
        mietverhaeltnisId: b.eigen.mv1.id,
        uebersprungeneAnhaenge: [{ name: "a.txt", grund: alt, art: "vorhanden", dokumentId: b.fremd.dokW2.id }],
      },
    });
    const alsErna = await holeEmail(ernaAkteur(b.ernaId), e.id);
    expect(alsErna.uebersprungeneAnhaenge).toEqual([expect.objectContaining({ grund: VERMERK_TEXT.vorhanden, dokument: null })]);
    expect(JSON.stringify(alsErna)).not.toContain(MARKE);
    expect((await holeEmail(n.admin.sitzung, e.id)).uebersprungeneAnhaenge[0].grund).toBe(alt);
  });
});
