// Datenbank-Tests: Übergabeprotokolle – Entwurf, Fotos (Typprüfung, Grenzen), Unterschriften, Abschluss (legt Stände
// an, danach unveränderlich), Löschen mit Aufräumen der Dateien, Rechte, Mieter-Sicht, Löschsperre.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { riesenPng, testPng } from "@/server/pdf/test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { dateiVorhanden, sha256 } from "@/server/speicher";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import {
  holeMeineUebergabe,
  ladeMeineUebergabeUnterschrift,
  ladeMeinUebergabeFoto,
  listeMeineUebergaben,
} from "./mieterportal-uebergaben";
import { loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { hatTestDatenbank } from "./test-hilfe";
import { ladeUebergabeAnsicht } from "./uebergabe-ansicht";
import {
  entferneUebergabeFoto,
  fuegeUebergabeFotoHinzu,
  ladeUebergabeFoto,
  ladeUebergabeUnterschrift,
  setzeUnterschrift,
} from "./uebergabe-dateien";
import {
  aendereUebergabeprotokoll,
  holeUebergabeprotokoll,
  legeUebergabeprotokollAn,
  listeUebergabeprotokolle,
  loescheUebergabeprotokoll,
  MELDUNG_ABGESCHLOSSEN,
  schliesseUebergabeAb,
  verwerfeUebergabeEntwurf,
} from "./uebergabeprotokolle";
import { legeZaehlerAn } from "./zaehler";
import { legeZaehlerstandAn } from "./zaehlerstaende";
import { aendereWohnung } from "./wohnungen";

async function fehlerVon(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const jpeg = (n = 1) => ({ name: `foto${n}.jpg`, inhalt: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, n]) });
// Echte PNGs: Beim Abschließen werden die Unterschriften ins PDF gesetzt.
const png = (n: number) => new Uint8Array(testPng(2, 2, [n, n, n]));
const pngUrl = (n: number) => `data:image/png;base64,${Buffer.from(png(n)).toString("base64")}`;

describe.skipIf(!hatTestDatenbank)("Übergabeprotokolle (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();
  let ablage: string;

  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-uebergabe-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  async function bestand() {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    await aendereWohnung(n.admin.sitzung, b.wohnungA.id, 1, { zimmer: "3" });
    const strom = await legeZaehlerAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, art: "STROM", nummer: "S-1" });
    const wasser = await legeZaehlerAn(n.editor.sitzung, { wohnungId: b.wohnungA.id, art: "WASSER_KALT", nummer: "W-1" });
    const fremd = await legeZaehlerAn(n.editor.sitzung, { wohnungId: b.wohnungB.id, art: "STROM", nummer: "S-B" });
    return { ...b, strom, wasser, fremd };
  }

  /** Entwurf mit Ständen und beiden Unterschriften, bereit zum Abschluss. */
  async function bereit(a: Akteur, mvId: string, zaehler: { strom: string; wasser: string }, art = "EINZUG", datum = "2024-01-01") {
    const p = await legeUebergabeprotokollAn(a, mvId, { art, datum });
    let v = (
      await aendereUebergabeprotokoll(a, p.id, p.version, {
        zaehlerangaben: [
          { zaehlerId: zaehler.strom, stand: "1000,5", notiz: "" },
          { zaehlerId: zaehler.wasser, stand: "", notiz: "" },
        ],
      })
    ).version;
    v = (await setzeUnterschrift(a, p.id, v, { rolle: "vermieter", name: "Vera Vermieter", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(a, p.id, v, { rolle: "mieter", name: "Anna Mieterin", bild: pngUrl(2) })).version;
    return { id: p.id, version: v };
  }

  it("Entwurf: Vorschläge, Ändern in Teilen, Zählerangaben gegen die Wohnung, Konflikt", async () => {
    const b = await bestand();
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "EINZUG" });
    const roh = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    expect(roh.status).toBe("ENTWURF");
    expect(roh.raeume.map((r) => r.name)).toEqual(["Zimmer 1", "Zimmer 2", "Zimmer 3", "Küche", "Bad", "Flur"]);
    expect(roh.schluessel.length).toBeGreaterThan(2);
    expect(roh.zaehler.map((z) => z.nummer)).toEqual(["S-1", "W-1"]);

    const r1 = await aendereUebergabeprotokoll(n.editor.sitzung, p.id, 1, {
      datum: "2024-01-01",
      anwesende: "Vera, Anna",
      schluessel: [
        { art: "Wohnungstür", anzahl: "2", notiz: "" },
        { art: "Keller", anzahl: 0 },
      ],
    });
    expect(r1.version).toBe(2);
    // Ohne Änderung kein neuer Stand (kein AuditLog, keine neue Version).
    expect((await aendereUebergabeprotokoll(n.editor.sitzung, p.id, 2, { anwesende: "Vera, Anna" })).version).toBe(2);
    expect(await fehlerVon(aendereUebergabeprotokoll(n.editor.sitzung, p.id, 1, { anwesende: "X" }))).toBeInstanceOf(KonfliktFehler);

    const fremd = await fehlerVon(
      aendereUebergabeprotokoll(n.editor.sitzung, p.id, 2, { zaehlerangaben: [{ zaehlerId: b.fremd.id, stand: "1" }] }),
    );
    expect((fremd as EingabeFehler).feldFehler["zaehlerangaben.0.zaehlerId"]).toMatch(/gehört nicht/);
    await legeZaehlerstandAn(n.editor.sitzung, b.strom.id, { datum: "2023-12-01", stand: "500" });
    const niedriger = await fehlerVon(
      aendereUebergabeprotokoll(n.editor.sitzung, p.id, 2, { zaehlerangaben: [{ zaehlerId: b.strom.id, stand: "400" }] }),
    );
    expect((niedriger as EingabeFehler).feldFehler["zaehlerangaben.0.notiz"]).toMatch(/niedriger/);
    const ok = await aendereUebergabeprotokoll(n.editor.sitzung, p.id, 2, {
      zaehlerangaben: [{ zaehlerId: b.strom.id, stand: "400", notiz: "Zähler getauscht" }],
    });
    expect(ok.version).toBe(3);
    const nachher = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    expect(nachher.schluessel).toEqual([{ art: "Wohnungstür", anzahl: 2, notiz: null }]);
    expect(nachher.zaehlerangaben).toEqual([{ zaehlerId: b.strom.id, stand: "400", notiz: "Zähler getauscht" }]);
    // „keine Zähler“ leert die Angaben.
    await aendereUebergabeprotokoll(n.editor.sitzung, p.id, 3, { keineZaehler: true });
    expect((await holeUebergabeprotokoll(n.viewer.sitzung, p.id)).zaehlerangaben).toEqual([]);
    expect((await listeUebergabeprotokolle(n.viewer.sitzung, b.mvA.id)).map((x) => x.id)).toEqual([p.id]);
  });

  it("Fotos: nur echte Bilder, Grenzen, Räume mit Fotos, Umordnen", async () => {
    const b = await bestand();
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "EINZUG" });
    const f1 = await fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, jpeg(1), { raumIndex: "4", beschriftung: "Fleck an der Wand" });
    expect(f1.version).toBe(2);
    expect(f1.foto).toMatchObject({ raumIndex: 4, mimeTyp: "image/jpeg", dateiname: "foto1.jpg" });
    const ohneEndung = await fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, { name: "image", inhalt: png(9) }, {});
    expect(ohneEndung.foto.dateiname).toBe("image.png");
    expect(await dateiVorhanden(sha256(jpeg(1).inhalt))).toBe(true);

    const getarnt = { name: "foto.jpg", inhalt: new TextEncoder().encode("<html>kein Bild</html>") };
    const svg = { name: "bild.svg", inhalt: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') };
    const pngAlsJpeg = { name: "foto.jpg", inhalt: png(3) };
    const pdf = { name: "x.pdf", inhalt: new TextEncoder().encode("%PDF-1.4 x") };
    for (const d of [getarnt, svg, pngAlsJpeg, pdf]) {
      expect(await fehlerVon(fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, d, {}))).toBeInstanceOf(EingabeFehler);
    }
    const gross = new Uint8Array(25 * 1024 * 1024 + 1);
    gross.set([0xff, 0xd8, 0xff]);
    expect(((await fehlerVon(fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, { name: "g.jpg", inhalt: gross }, {}))) as EingabeFehler).feldFehler.datei).toMatch(
      /25 MB/,
    );
    expect(await fehlerVon(fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, jpeg(2), { raumIndex: 99 }))).toBeInstanceOf(EingabeFehler);

    // Raum 4 (Bad) hat ein Foto: entfernen geht nicht; Umordnen nimmt das Foto mit.
    const roh = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    const raeume = roh.raeume.map((r, i) => ({ ...r, herkunft: i }));
    const ohneBad = raeume.filter((_, i) => i !== 4);
    expect(await fehlerVon(aendereUebergabeprotokoll(n.editor.sitzung, p.id, roh.version, { raeume: ohneBad }))).toBeInstanceOf(RegelFehler);
    const ohneZimmer1 = raeume.slice(1);
    await aendereUebergabeprotokoll(n.editor.sitzung, p.id, roh.version, { raeume: ohneZimmer1 });
    const foto = await db.protokollFoto.findUniqueOrThrow({ where: { id: f1.foto.id } });
    expect(foto.raumIndex).toBe(3);
    expect((await ladeUebergabeAnsicht(n.viewer.sitzung, p.id)).raeume[3]).toMatchObject({ name: "Bad", fotos: [{ id: f1.foto.id }] });

    // Höchstens 40 Fotos.
    await db.protokollFoto.createMany({
      data: Array.from({ length: 38 }, (_, i) => ({ protokollId: p.id, dateiname: "x.jpg", mimeTyp: "image/jpeg", groesse: 1, sha256: sha256(jpeg(1).inhalt), reihenfolge: 10 + i })),
    });
    expect(await fehlerVon(fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, jpeg(5), {}))).toBeInstanceOf(RegelFehler);
    expect(await dateiVorhanden(sha256(jpeg(5).inhalt))).toBe(false);

    // Entfernen räumt die Datei auf, wenn niemand sonst darauf zeigt.
    const r = await entferneUebergabeFoto(n.editor.sitzung, ohneEndung.foto.id);
    expect(r.protokollId).toBe(p.id);
    expect(await dateiVorhanden(sha256(png(9)))).toBe(false);
    expect((await ladeUebergabeFoto(n.viewer.sitzung, p.id, f1.foto.id)).mimeTyp).toBe("image/jpeg");
    expect(await fehlerVon(ladeUebergabeFoto(n.viewer.sitzung, "anderes", f1.foto.id))).toBeInstanceOf(NichtGefundenFehler);
  });

  it("Unterschriften: nur PNG mit Namen, Inhaltsänderung setzt sie zurück, AuditLog ohne Bild", async () => {
    const b = await bestand();
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "EINZUG" });
    const keinPng = await fehlerVon(setzeUnterschrift(n.editor.sitzung, p.id, 1, { rolle: "mieter", name: "A", bild: "data:image/png;base64,PHN2Zz4=" }));
    expect((keinPng as EingabeFehler).feldFehler.bild).toBeTruthy();
    const jpegUrl = `data:image/png;base64,${Buffer.from(jpeg(1).inhalt).toString("base64")}`;
    expect(await fehlerVon(setzeUnterschrift(n.editor.sitzung, p.id, 1, { rolle: "mieter", name: "A", bild: jpegUrl }))).toBeInstanceOf(EingabeFehler);
    expect(((await fehlerVon(setzeUnterschrift(n.editor.sitzung, p.id, 1, { rolle: "mieter", name: "", bild: pngUrl(1) }))) as EingabeFehler).feldFehler.name).toBeTruthy();

    let v = (await setzeUnterschrift(n.editor.sitzung, p.id, 1, { rolle: "mieter", name: "Anna", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(n.editor.sitzung, p.id, v, { rolle: "vermieter", name: "Vera", bild: pngUrl(2) })).version;
    expect((await ladeUebergabeUnterschrift(n.viewer.sitzung, p.id, "mieter")).inhalt.length).toBe(png(1).length);
    const log = await db.auditLog.findMany({ where: { objektId: p.id, aktion: "unterschreiben" } });
    expect(log).toHaveLength(2);
    expect(JSON.stringify(log)).not.toMatch(/base64|iVBOR/);

    const r = await aendereUebergabeprotokoll(n.editor.sitzung, p.id, v, { bemerkungen: "Nachtrag" });
    expect(r.unterschriftenZurueckgesetzt).toBe(true);
    const nachher = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    expect([nachher.unterschriftVermieterSha, nachher.unterschriftMieterSha]).toEqual([null, null]);
    expect(nachher.unterschriftMieterName).toBe("Anna");
    expect(await dateiVorhanden(sha256(png(1)))).toBe(false);
  });

  it("Abschluss: Voraussetzungen, Stände mit Quelle Übergabe, danach unveränderlich, nur eins je Art", async () => {
    const b = await bestand();
    const e = n.editor.sitzung;
    const leer = await legeUebergabeprotokollAn(e, b.mvA.id, { art: "EINZUG" });
    const fehlt = await fehlerVon(schliesseUebergabeAb(e, leer.id, 1));
    expect(fehlt).toBeInstanceOf(RegelFehler);
    expect((fehlt as Error).message).toMatch(/Unterschrift Vermieter.*Unterschrift Mieter/);

    const p = await bereit(e, b.mvA.id, { strom: b.strom.id, wasser: b.wasser.id });
    const f = await fuegeUebergabeFotoHinzu(e, p.id, jpeg(1), { raumIndex: 0 });
    expect(f.unterschriftenZurueckgesetzt).toBe(true);
    let v = f.version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "vermieter", name: "Vera Vermieter", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "mieter", name: "Anna Mieterin", bild: pngUrl(2) })).version;
    expect(await fehlerVon(schliesseUebergabeAb(adminKeyVon(n.admin.id), p.id, v))).toBeInstanceOf(VerbotenFehler);
    const fertig = await schliesseUebergabeAb(e, p.id, v);
    expect(fertig).toMatchObject({ status: "ABGESCHLOSSEN", abgeschlossenVonId: n.editor.id });

    const staende = await db.zaehlerstand.findMany({ where: { uebergabeprotokollId: p.id } });
    expect(staende.map((s) => [s.zaehlerId, s.stand.toString(), s.quelle])).toEqual([[b.strom.id, "1000.5", "UEBERGABE"]]);
    const roh = await holeUebergabeprotokoll(n.viewer.sitzung, p.id);
    expect(roh.zaehlerangaben[0]).toMatchObject({ nummer: "S-1", art: "STROM", einheit: "kWh" });
    expect(await db.auditLog.count({ where: { objektId: p.id, aktion: "abschliessen" } })).toBe(1);

    // Unveränderlich – für alle Wege, auch ADMIN.
    const a = n.admin.sitzung;
    for (const versuch of [
      () => aendereUebergabeprotokoll(a, p.id, fertig.version, { bemerkungen: "x" }),
      () => fuegeUebergabeFotoHinzu(a, p.id, jpeg(2), {}),
      () => entferneUebergabeFoto(a, f.foto.id),
      () => setzeUnterschrift(a, p.id, fertig.version, { rolle: "mieter", name: "X", bild: pngUrl(3) }),
      () => schliesseUebergabeAb(a, p.id, fertig.version),
      () => verwerfeUebergabeEntwurf(a, p.id),
    ]) {
      const fehler = await fehlerVon(versuch());
      expect(fehler).toBeInstanceOf(RegelFehler);
    }
    expect(((await fehlerVon(aendereUebergabeprotokoll(e, p.id, fertig.version, { anwesende: "x" }))) as Error).message).toBe(MELDUNG_ABGESCHLOSSEN);

    // Zweites abgeschlossenes Einzugsprotokoll abgelehnt; Auszug geht und zeigt Verbrauch.
    const zweites = await bereit(e, b.mvA.id, { strom: b.strom.id, wasser: b.wasser.id }, "EINZUG", "2024-01-02");
    expect(((await fehlerVon(schliesseUebergabeAb(e, zweites.id, zweites.version))) as Error).message).toMatch(/schon ein abgeschlossenes Einzugsprotokoll/);
    const auszug = await legeUebergabeprotokollAn(e, b.mvA.id, { art: "AUSZUG", datum: "2025-06-30" });
    let va = (await aendereUebergabeprotokoll(e, auszug.id, 1, { zaehlerangaben: [{ zaehlerId: b.strom.id, stand: "3000" }] })).version;
    va = (await setzeUnterschrift(e, auszug.id, va, { rolle: "vermieter", name: "Vera", bild: pngUrl(1) })).version;
    va = (await setzeUnterschrift(e, auszug.id, va, { rolle: "mieter", name: "Anna", bild: pngUrl(2) })).version;
    await schliesseUebergabeAb(e, auszug.id, va);
    expect(await db.zaehlerstand.count({ where: { zaehlerId: b.strom.id, quelle: "UEBERGABE" } })).toBe(2);
  });

  it("Löschen: Entwurf verwerfen ab EDITOR, Abgeschlossenes nur ADMIN samt Ständen, Fotos und Dateien; geteilte Datei bleibt", async () => {
    const b = await bestand();
    const e = n.editor.sitzung;
    const p = await bereit(e, b.mvA.id, { strom: b.strom.id, wasser: b.wasser.id });
    const f = await fuegeUebergabeFotoHinzu(e, p.id, jpeg(7), {});
    let v = (await setzeUnterschrift(e, p.id, f.version, { rolle: "vermieter", name: "Vera", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "mieter", name: "Anna", bild: pngUrl(2) })).version;
    await schliesseUebergabeAb(e, p.id, v);

    // Ein Entwurf (anderes Mietverhältnis) nutzt dasselbe Foto.
    const anderer = await legeUebergabeprotokollAn(e, b.mvB.id, { art: "EINZUG" });
    const geteilt = await fuegeUebergabeFotoHinzu(e, anderer.id, jpeg(7), {});

    expect(((await fehlerVon(loescheMietverhaeltnis(n.admin.sitzung, b.mvA.id))) as Error).message).toMatch(/Übergabeprotokoll/);
    expect(await fehlerVon(loescheUebergabeprotokoll(e, p.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(loescheUebergabeprotokoll(adminKeyVon(n.admin.id), p.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(verwerfeUebergabeEntwurf(e, p.id))).toBeInstanceOf(RegelFehler);

    expect(await loescheUebergabeprotokoll(n.admin.sitzung, p.id)).toEqual({ mietverhaeltnisId: b.mvA.id });
    expect(await db.zaehlerstand.count({ where: { quelle: "UEBERGABE" } })).toBe(0);
    expect(await db.protokollFoto.count({ where: { protokollId: p.id } })).toBe(0);
    expect(await dateiVorhanden(sha256(jpeg(7).inhalt))).toBe(true);
    expect(await dateiVorhanden(sha256(png(1)))).toBe(false);

    await verwerfeUebergabeEntwurf(e, anderer.id);
    expect(await db.protokollFoto.count({ where: { id: geteilt.foto.id } })).toBe(0);
    expect(await dateiVorhanden(sha256(jpeg(7).inhalt))).toBe(false);
    expect(await db.auditLog.count({ where: { objektArt: "Uebergabeprotokoll", aktion: { in: ["loeschen", "verwerfen"] } } })).toBe(2);
  });

  it("Unterschrift mit riesigen Maßen im Kopf wird schon beim Setzen abgelehnt (Paket „sicher“)", async () => {
    const b = await bestand();
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "EINZUG" });
    const bombe = `data:image/png;base64,${riesenPng(3000, 3000).toString("base64")}`;
    const f = await fehlerVon(setzeUnterschrift(n.editor.sitzung, p.id, p.version, { rolle: "mieter", name: "Anna", bild: bombe }));
    expect(f).toBeInstanceOf(EingabeFehler);
    expect((f as EingabeFehler).feldFehler.bild).toContain("zu groß");
    // Foto mit riesigen Maßen: abgelehnt
    const foto = await fehlerVon(fuegeUebergabeFotoHinzu(n.editor.sitzung, p.id, { name: "bombe.png", inhalt: riesenPng() }, {}));
    expect(foto).toBeInstanceOf(EingabeFehler);
  });

  it("Rechte: VIEWER und Key-Akteur nehmen nicht auf; MIETER bei allen Verwaltungs-Diensten abgelehnt", async () => {
    const b = await bestand();
    const p = await legeUebergabeprotokollAn(n.editor.sitzung, b.mvA.id, { art: "EINZUG" });
    for (const versuch of [
      () => legeUebergabeprotokollAn(n.viewer.sitzung, b.mvA.id, { art: "EINZUG" }),
      () => aendereUebergabeprotokoll(n.viewer.sitzung, p.id, 1, { anwesende: "x" }),
      () => fuegeUebergabeFotoHinzu(n.viewer.sitzung, p.id, jpeg(1), {}),
    ]) {
      expect(await fehlerVon(versuch())).toBeInstanceOf(VerbotenFehler);
    }
    // Entwurf anlegen, ändern und Fotos hinzufügen geht mit Schreib-Key (Paket „Protokoll über MCP“, eigener Test);
    // Unterschreiben, Abschließen, Verwerfen und Löschen nie.
    for (const a of [n.viewer.sitzung, adminKeyVon(n.admin.id)]) {
      for (const versuch of [
        () => setzeUnterschrift(a, p.id, 1, { rolle: "mieter", name: "x", bild: pngUrl(1) }),
        () => schliesseUebergabeAb(a, p.id, 1),
        () => verwerfeUebergabeEntwurf(a, p.id),
        () => loescheUebergabeprotokoll(a, p.id),
      ]) {
        expect(await fehlerVon(versuch())).toBeInstanceOf(VerbotenFehler);
      }
    }
    // Lesen geht über Keys.
    expect((await holeUebergabeprotokoll(adminKeyVon(n.admin.id), p.id)).id).toBe(p.id);
  });

  it("Mieter-Sicht: nur eigene abgeschlossene Protokolle, Fremdes und Entwürfe 404", async () => {
    const b = await bestand();
    const e = n.editor.sitzung;
    const p = await bereit(e, b.mvA.id, { strom: b.strom.id, wasser: b.wasser.id });
    const f = await fuegeUebergabeFotoHinzu(e, p.id, jpeg(3), { raumIndex: 1 });
    let v = (await setzeUnterschrift(e, p.id, f.version, { rolle: "vermieter", name: "Vera", bild: pngUrl(1) })).version;
    v = (await setzeUnterschrift(e, p.id, v, { rolle: "mieter", name: "Anna", bild: pngUrl(2) })).version;
    await schliesseUebergabeAb(e, p.id, v);
    const entwurf = await legeUebergabeprotokollAn(e, b.mvA.id, { art: "AUSZUG" });
    const entwurfFoto = await fuegeUebergabeFotoHinzu(e, entwurf.id, jpeg(4), {});
    // Protokoll von B mit Foto.
    const pB = await bereit(e, b.mvB.id, { strom: b.fremd.id, wasser: b.fremd.id });
    void pB;
    const fremdesProtokoll = await legeUebergabeprotokollAn(e, b.mvB.id, { art: "AUSZUG" });
    const fremdesFoto = await fuegeUebergabeFotoHinzu(e, fremdesProtokoll.id, jpeg(6), {});

    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    expect((await listeMeineUebergaben(m, b.mvA.id)).map((x) => x.id)).toEqual([p.id]);
    const ansicht = await holeMeineUebergabe(m, b.mvA.id, p.id);
    expect(ansicht.zaehler).toEqual([expect.objectContaining({ nummer: "S-1", stand: "1.000,5" })]);
    expect(ansicht.raeume[1].fotos.map((x) => x.id)).toEqual([f.foto.id]);
    expect((await ladeMeinUebergabeFoto(m, p.id, f.foto.id)).mimeTyp).toBe("image/jpeg");
    expect((await ladeMeineUebergabeUnterschrift(m, p.id, "vermieter")).mimeTyp).toBe("image/png");

    for (const versuch of [
      () => holeMeineUebergabe(m, b.mvA.id, entwurf.id),
      () => holeMeineUebergabe(m, b.mvB.id, fremdesProtokoll.id),
      () => holeMeineUebergabe(m, b.mvA.id, pB.id),
      () => listeMeineUebergaben(m, b.mvB.id),
      () => ladeMeinUebergabeFoto(m, entwurf.id, entwurfFoto.foto.id),
      () => ladeMeinUebergabeFoto(m, fremdesProtokoll.id, fremdesFoto.foto.id),
      () => ladeMeinUebergabeFoto(m, p.id, fremdesFoto.foto.id),
      () => ladeMeineUebergabeUnterschrift(m, pB.id, "mieter"),
      () => ladeMeineUebergabeUnterschrift(m, p.id, "x"),
    ]) {
      expect(await fehlerVon(versuch())).toBeInstanceOf(NichtGefundenFehler);
    }
    // Verwaltungs-Dienste lehnen Mieter ab (vollständig in mieter-rechte.db.test.ts).
    expect(await fehlerVon(holeUebergabeprotokoll(m, p.id))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(listeMeineUebergaben(n.viewer.sitzung, b.mvA.id))).toBeInstanceOf(VerbotenFehler);
  });
});

/** Admin-Nutzer über einen Schreib-Key (darf über Keys nie aufnehmen oder löschen). */
function adminKeyVon(id: string): Akteur {
  return { art: "key", nutzer: { id, email: "admin@schnittstellen.test", name: "ADMIN", rolle: "ADMIN", eingeschraenkt: false }, scope: "WRITE", keyPraefix: "immo_test" };
}
