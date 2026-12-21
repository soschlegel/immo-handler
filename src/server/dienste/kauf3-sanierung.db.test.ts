// Datenbank-Test (Paket „kauf3“): Zustand und Sanierung (Konflikte, Rechte, Richtwerte), Unterlagenliste, KI-Vorschläge
// zum Zustand und zu WEG-Unterlagen mit nachgestelltem Endpunkt (was hinausgeht, Prüfen und Übernehmen ohne Doppelung),
// Hinweise aus den Unterlagen (Notiz, Übernahme ins Szenario).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { leseEingaben } from "@/lib/kaufrechner";
import { EingabeFehler, KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { bearbeiteNaechstenJob } from "@/server/jobs/arbeiter";
import { registriereAlleJobArten } from "@/server/jobs/arten";
import { setzeKiAufruf, type KiDatei } from "@/server/ki/aufruf";
import type { KiAuftrag } from "@/server/ki/auftrag";
import { holeAuslesevorschlag } from "./auslesevorschlaege";
import { legeDokumentAn } from "./dokumente";
import { legeKandidatAn } from "./kaufkandidaten";
import { listeRichtwerte, setzeRichtwert } from "./richtwerte";
import { holeSanierung, setzeBauteilZustand } from "./sanierung";
import { holeSanierungsPruefung, holeWegPruefung, legeSanierungsVorschlagAn, starteSanierungsVorschlag, starteWegPruefung, uebernimmSanierungsVorschlag, uebernimmWegPruefung } from "./sanierung-vorschlaege";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { holeUnterlagen, listeUnterlagenlisten, setzeUnterlage } from "./unterlagen";
import { listeUnterlagenHinweise, setzeHinweisStatus, uebernimmHinweisInSzenario } from "./unterlagen-hinweise";

const alsKey = (a: { nutzer: Akteur["nutzer"] }): Akteur => ({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_test" });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const txt = (name: string, text: string) => ({ name, inhalt: new TextEncoder().encode(text) });

async function kandidat(art: "WOHNUNG" | "HAUS" = "WOHNUNG") {
  const k = await legeKandidatAn(editor, { name: "Haus am See", strasse: "Seeweg 7", plz: "04109", ort: "Leipzig", baujahr: "1975", art, wohnflaecheQm: "80", kaufpreis: "300000" });
  return { id: k.wohnobjekt.id, szenario: k.szenario };
}

describe.skipIf(!hatTestDatenbank)("Paket kauf3: Sanierung, Unterlagen, Vorschläge (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-kauf3-"));
    process.env.DATA_DIR = ablage;
    registriereAlleJobArten();
  });
  afterEach(() => setzeKiAufruf(null));
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });
  async function alleJobs() {
    for (let i = 0; i < 20; i++) if ((await bearbeiteNaechstenJob()) === "leer") return;
  }

  it("Zustand setzen: anlegen mit 0, Konflikte, Schätzung und Pflichten; Betrachter abgelehnt", async () => {
    const k = await kandidat("HAUS");
    const z = await setzeBauteilZustand(editor, k.id, "boeden", 0, { zustand: "FAELLIG" });
    expect(z.version).toBe(1);
    expect(await fehlerVon(setzeBauteilZustand(editor, k.id, "boeden", 0, { zustand: "GUT" }))).toBeInstanceOf(KonfliktFehler);
    await setzeBauteilZustand(alsKey(editor), k.id, "boeden", 1, { mengeHundertstel: 5_000 });
    expect(await fehlerVon(setzeBauteilZustand(editor, k.id, "boeden", 1, { zustand: "GUT" }))).toBeInstanceOf(KonfliktFehler);
    expect(await fehlerVon(setzeBauteilZustand(editor, k.id, "unbekannt", 0, { zustand: "GUT" }))).toBeInstanceOf(EingabeFehler);
    expect(await fehlerVon(setzeBauteilZustand(viewer, k.id, "dach", 0, { zustand: "GUT" }))).toBeInstanceOf(VerbotenFehler);
    const s = await holeSanierung(viewer, k.id, new Date(2026, 11, 21));
    // Böden 40–120 €/m² × 50 m² = 2 000 – 6 000 €, ohne WEG Sondereigentum
    expect(s.schaetzung.sofort.sonder).toEqual({ vonCent: 200_000, bisCent: 600_000, ansatzCent: 400_000 });
    expect(s.haus).toBe(true);
    expect(s.pflichten.map((p) => p.kennung)).toEqual(["geschossdecke", "leitungen", "heizkessel"]);
    expect(s.schaetzung.positionen.find((p) => p.bauteil === "heizung")?.vorschlag).toBe("FAELLIG"); // 51 Jahre
    expect(await db.auditLog.count({ where: { objektArt: "BauteilZustand" } })).toBe(2);
  });

  it("Richtwerte: nur ADMIN über die Web-Sitzung, wirken auf die Schätzung, zurücksetzbar", async () => {
    const k = await kandidat();
    await setzeBauteilZustand(editor, k.id, "boeden", 0, { zustand: "FAELLIG", mengeHundertstel: 10_000 });
    expect(await fehlerVon(setzeRichtwert(editor, { bauteil: "boeden", von: "10", bis: "20" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(setzeRichtwert(alsKey(admin), { bauteil: "boeden", von: "10", bis: "20" }))).toBeInstanceOf(VerbotenFehler);
    expect(await fehlerVon(setzeRichtwert(admin, { bauteil: "boeden", von: "30", bis: "20" }))).toBeInstanceOf(EingabeFehler);
    await setzeRichtwert(admin, { bauteil: "boeden", von: "10", bis: "20" });
    expect((await holeSanierung(viewer, k.id)).schaetzung.sofort.sonder).toEqual({ vonCent: 100_000, bisCent: 200_000, ansatzCent: 150_000 });
    expect((await listeRichtwerte(viewer)).bauteile.find((b) => b.kennung === "boeden")?.anpassung).toMatchObject({ vonCent: 1_000, bisCent: 2_000 });
    await setzeRichtwert(admin, { bauteil: "boeden", von: "", bis: "" });
    expect((await holeSanierung(viewer, k.id)).schaetzung.sofort.sonder.vonCent).toBe(400_000);
  });

  it("Unterlagenliste: Punkte nach Art, Status mit Version, Dokument nur vom Objekt, Fortschritt", async () => {
    const k = await kandidat();
    const andere = await kandidat();
    const liste = await holeUnterlagen(viewer, k.id);
    expect(liste.punkte.map((p) => p.schluessel)).toContain("protokolle");
    expect(liste.fortschritt.erledigt).toBe(0);
    const dok = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: k.id, titel: "Grundbuch" }, txt("g.txt", "Grundbuch"));
    const fremd = await legeDokumentAn(editor, { kategorie: "SONSTIGES", wohnobjektId: andere.id, titel: "Anderes" }, txt("a.txt", "x"));
    expect(await fehlerVon(setzeUnterlage(editor, k.id, 0, { schluessel: "grundbuch", dokumentId: fremd.id }))).toBeInstanceOf(EingabeFehler);
    await setzeUnterlage(alsKey(editor), k.id, 0, { schluessel: "grundbuch", status: "LIEGT_VOR", dokumentId: dok.id });
    expect(await fehlerVon(setzeUnterlage(editor, k.id, 0, { schluessel: "grundbuch", status: "OFFEN" }))).toBeInstanceOf(KonfliktFehler);
    await setzeUnterlage(editor, k.id, 1, { schluessel: "energieausweis" }).catch(() => null); // ohne Zeile: Konflikt
    await setzeUnterlage(editor, k.id, 0, { schluessel: "energieausweis", status: "NICHT_NOETIG" });
    const neu = await holeUnterlagen(viewer, k.id);
    expect(neu.punkte.find((p) => p.schluessel === "grundbuch")).toMatchObject({ status: "LIEGT_VOR", version: 1, dokument: { id: dok.id, titel: "Grundbuch" } });
    expect(neu.fortschritt.erledigt).toBe(2);
    expect((await listeUnterlagenlisten(viewer)).eintraege.find((e) => e.id === k.id)?.fortschritt.erledigt).toBe(2);
  });

  it("KI-Vorschlag zum Zustand: nur Merkmale ohne Personendaten, Prüfen und Übernehmen ohne Doppelung, nur Mensch", async () => {
    const k = await kandidat();
    await setzeBauteilZustand(editor, k.id, "kueche", 0, { zustand: "GUT" });
    const expose = await legeDokumentAn(editor, { kategorie: "KAUFEXPOSE", wohnobjektId: k.id, titel: "Exposé Seeweg" }, txt("e.txt", "Bad von 1975, Fenster 2019 erneuert."));
    let auftrag: KiAuftrag | undefined;
    let datei: KiDatei | undefined;
    setzeKiAufruf(async (d, _e, a) => {
      auftrag = a;
      datei = d;
      return {
        bauteile: [
          { bauteil: "bad", zustand: "FAELLIG", erneuertJahr: null, begruendung: "Bad von 1975", fundstelle: "Bad von 1975", sicherheit: "HOCH" },
          { bauteil: "fenster", zustand: "ERNEUERT", erneuertJahr: 2019, begruendung: "2019 erneuert", fundstelle: "Fenster 2019 erneuert", sicherheit: "HOCH" },
          { bauteil: "kueche", zustand: "FAELLIG", erneuertJahr: null, begruendung: "alt", fundstelle: "–", sicherheit: "NIEDRIG" },
          { bauteil: "gibtsnicht", zustand: "GUT", begruendung: "x", fundstelle: "x" },
        ],
        hinweis: null,
      };
    });
    expect(await fehlerVon(starteSanierungsVorschlag(viewer, expose.id))).toBeInstanceOf(VerbotenFehler);
    const start = await starteSanierungsVorschlag(alsKey(editor), expose.id);
    await alleJobs();
    // Was hinausgeht: das Dokument und Baujahr/Art/WEG/Zustände – keine Namen, Anschriften, Titel
    expect(auftrag?.name).toBe("sanierung");
    expect(auftrag?.anweisung).toContain("Baujahr: 1975");
    expect(auftrag?.anweisung).toContain("kueche: gut");
    for (const geheim of ["Haus am See", "Seeweg", "Leipzig", "04109", "Exposé Seeweg", editor.nutzer.email]) expect(auftrag?.anweisung).not.toContain(geheim);
    expect(new TextDecoder().decode(datei?.inhalt)).toContain("Bad von 1975");
    const v = await holeAuslesevorschlag(viewer, start.vorschlagId);
    expect(v).toMatchObject({ art: "SANIERUNG", quelle: "KI", status: "OFFEN", anzahlAngaben: 3 });

    const p = await holeSanierungsPruefung(viewer, start.vorschlagId);
    expect(p.zeilen.find((z) => z.bauteil === "kueche")?.heute).toMatchObject({ zustand: "GUT", version: 1 });
    expect(await fehlerVon(uebernimmSanierungsVorschlag(alsKey(editor), start.vorschlagId, v.version, { bauteile: ["bad"], versionen: {} }))).toBeInstanceOf(VerbotenFehler);
    // Konflikt: die Küche hat sich inzwischen geändert → nichts halb übernommen
    await setzeBauteilZustand(editor, k.id, "kueche", 1, { notiz: "neu" });
    expect(await fehlerVon(uebernimmSanierungsVorschlag(editor, start.vorschlagId, v.version, { bauteile: ["bad", "kueche"], versionen: { kueche: 1 } }))).toBeInstanceOf(KonfliktFehler);
    expect(await db.bauteilZustand.count({ where: { wohnobjektId: k.id, bauteil: "bad" } })).toBe(0);
    const r = await uebernimmSanierungsVorschlag(editor, start.vorschlagId, v.version, { bauteile: ["bad", "fenster"], versionen: {} });
    expect(r.uebernommen).toBe(2);
    expect(await db.bauteilZustand.findUnique({ where: { wohnobjektId_bauteil: { wohnobjektId: k.id, bauteil: "fenster" } } })).toMatchObject({ zustand: "ERNEUERT", erneuertJahr: 2019 });
    expect(await fehlerVon(uebernimmSanierungsVorschlag(editor, start.vorschlagId, v.version + 1, { bauteile: ["bad"], versionen: { bad: 1 } }))).toBeInstanceOf(RegelFehler);
    expect((await holeAuslesevorschlag(viewer, start.vorschlagId)).status).toBe("UEBERNOMMEN");
  });

  it("Assistent trägt einen Zustands-Vorschlag ein (Quelle ASSISTENT), ändert nichts", async () => {
    const k = await kandidat();
    const v = await legeSanierungsVorschlagAn(alsKey(editor), { wohnobjektId: k.id, daten: { bauteile: [{ bauteil: "dach", zustand: "MITTELFRISTIG", begruendung: "Ziegel alt", fundstelle: "auf dem Foto zu sehen: Moos" }] } });
    expect(v).toMatchObject({ art: "SANIERUNG", quelle: "ASSISTENT", keyPraefix: "immo_test", status: "OFFEN" });
    expect(await db.bauteilZustand.count({ where: { wohnobjektId: k.id } })).toBe(0);
    expect(await fehlerVon(legeSanierungsVorschlagAn(alsKey(editor), { wohnobjektId: k.id, daten: { bauteile: [] } }))).toBeInstanceOf(EingabeFehler);
  });

  it("WEG-Unterlagen: Funde als Hinweise übernehmen, abhaken mit Notiz, Betrag einmal ins Szenario", async () => {
    const k = await kandidat();
    const protokoll = await legeDokumentAn(editor, { kategorie: "PROTOKOLL", wohnobjektId: k.id, titel: "Protokoll 2025" }, txt("p.txt", "TOP 5: Sonderumlage Dach 45.000 €, Herr Müller klagt."));
    let anweisung = "";
    setzeKiAufruf(async (_d, _e, a) => {
      anweisung = a?.anweisung ?? "";
      return {
        funde: [
          { art: "SONDERUMLAGE", text: "Sonderumlage für das Dach", zitat: "Sonderumlage Dach 45.000 €", stelle: "TOP 5", jahr: 2025, betragEuro: 45000 },
          { art: "STREIT", text: "Ein Eigentümer klagt", zitat: "ein Eigentümer klagt", stelle: "TOP 5", jahr: null, betragEuro: null },
        ],
        hinweis: null,
      };
    });
    const start = await starteWegPruefung(editor, protokoll.id);
    await alleJobs();
    expect(anweisung).toContain("Nichts raten");
    expect(anweisung).not.toContain("Seeweg");
    const p = await holeWegPruefung(viewer, start.vorschlagId);
    expect(p.funde).toHaveLength(2);
    expect(p.funde[0]).toMatchObject({ art: "SONDERUMLAGE", betragCent: 4_500_000, index: 0 });
    await uebernimmWegPruefung(editor, start.vorschlagId, p.vorschlag.version, { funde: [0] });
    const { eintraege } = await listeUnterlagenHinweise(viewer, { wohnobjektId: k.id });
    expect(eintraege).toHaveLength(1);
    const h = eintraege[0];
    expect(h).toMatchObject({ art: "SONDERUMLAGE", status: "NEU", dokument: { id: protokoll.id } });

    expect(await fehlerVon(setzeHinweisStatus(alsKey(editor), h.id, h.version, { status: "IN_NOTIZ" }))).toBeInstanceOf(VerbotenFehler);
    await setzeHinweisStatus(editor, h.id, h.version, { status: "IN_NOTIZ" });
    const o = await db.wohnobjekt.findUniqueOrThrow({ where: { id: k.id } });
    expect(o.notiz).toContain("Sonderumlage 2025 – Sonderumlage für das Dach");
    expect(o.notiz).not.toContain("Protokoll 2025");

    await uebernimmHinweisInSzenario(editor, h.id, { szenarioId: k.szenario.id, ziel: "investition", szenarioVersion: 1 });
    const sz = await db.szenario.findUniqueOrThrow({ where: { id: k.szenario.id } });
    const e = leseEingaben(sz.eingaben);
    expect(e.kauf.investitionCent).toBe(4_500_000);
    expect(e.sanierung.aufstellung).toHaveLength(1);
    expect(await fehlerVon(uebernimmHinweisInSzenario(editor, h.id, { szenarioId: k.szenario.id, ziel: "investition", szenarioVersion: sz.version }))).toBeInstanceOf(RegelFehler);
    // Nur Kandidaten
    const bestand = await db.wohnobjekt.update({ where: { id: k.id }, data: { status: "BESTAND" } });
    expect(bestand.status).toBe("BESTAND");
    expect(await fehlerVon(starteWegPruefung(editor, protokoll.id))).toBeInstanceOf(RegelFehler);
  });
});
