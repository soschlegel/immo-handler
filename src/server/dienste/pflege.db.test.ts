// Datenbank-Test (Paket „pflege“): Korrekturen aus dem Optimierungs-Durchgang – gleichzeitige KI-Anstöße, Ablageort
// vor der Datei, Zinsbindung ab dem 29.02., gleichzeitiges Anlegen eines Bauteils, Zielversion der Vergleichsmiete.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { setzeKiAufruf } from "@/server/ki/aufruf";
import { legeDateiAb } from "@/server/speicher";
import { starteExposeAuslesen } from "./auslesevorschlaege";
import { uebernimmVergleichsmieteVorschlag } from "./vergleichsmiete-uebernahme";
import { legeDokumentAn } from "./dokumente";
import { legeKandidatAn } from "./kaufkandidaten";
import { uebernimmInBestand } from "./kaufkandidaten-uebernahme";
import { legeSanierungsVorschlagAn, starteSanierungsVorschlag, uebernimmSanierungsVorschlag } from "./sanierung-vorschlaege";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";

vi.mock("@/server/speicher", async (original) => {
  const m = await original<typeof import("@/server/speicher")>();
  return { ...m, legeDateiAb: vi.fn(m.legeDateiAb) };
});

const txt = (name: string, text: string) => ({ name, inhalt: new TextEncoder().encode(text) });
const fehlerVon = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

describe.skipIf(!hatTestDatenbank)("Paket pflege: Korrekturen (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-pflege-"));
    process.env.DATA_DIR = ablage;
  });
  afterEach(() => setzeKiAufruf(null));
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("KI-Anstöße gleichzeitig (Doppelklick): je Dokument und Art nur ein laufender Vorschlag", async () => {
    setzeKiAufruf(async () => ({}));
    const k = await legeKandidatAn(n.editor.sitzung, { name: "Kandidat", strasse: "Weg 1", plz: "12345", ort: "Berlin", kaufpreis: "200000", status: "KAUFINTERESSE" });
    const expose = await legeDokumentAn(n.editor.sitzung, { kategorie: "KAUFEXPOSE", wohnobjektId: k.wohnobjekt.id, titel: "Exposé" }, txt("e.txt", "Kaufpreis 200.000 €, Bad von 1975."));
    const jobsVorher = await db.job.count();
    const sanierung = await Promise.all([1, 2, 3, 4].map(() => starteSanierungsVorschlag(n.editor.sitzung, expose.id)));
    expect(sanierung.filter((s) => s.neu)).toHaveLength(1);
    const auslesen = await Promise.all([1, 2, 3, 4].map(() => starteExposeAuslesen(n.editor.sitzung, expose.id)));
    expect(auslesen.filter((s) => s.neu)).toHaveLength(1);
    expect(await db.auslesevorschlag.count({ where: { dokumentId: expose.id, status: "LAEUFT" } })).toBe(2);
    expect(await db.job.count()).toBe(jobsVorher + 2);
  });

  it("Dokument an fremden Ort: abgelehnt, bevor die Datei abgelegt wird", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    vi.mocked(legeDateiAb).mockClear();
    expect(await fehlerVon(legeDokumentAn(b.erna, { kategorie: "RECHNUNG", wohnobjektId: b.fremd.o2.id }, txt("r.txt", "Rechnung nur für pflege")))).toBeInstanceOf(NichtGefundenFehler);
    expect(legeDateiAb).not.toHaveBeenCalled();
  });

  it("Übernahme am 29.02.: Zinsbindung endet am 28.02. des Zieljahres, nicht am 01.03.", async () => {
    const k = await legeKandidatAn(n.editor.sitzung, { name: "Schaltjahr", strasse: "Weg 3", plz: "12345", ort: "Berlin", kaufpreis: "300000" });
    await uebernimmInBestand(n.admin.sitzung, k.wohnobjekt.id, 1, { szenarioId: k.szenario.id, kaufdatum: "2028-02-29", darlehen: ["0"] });
    const dl = await db.darlehen.findFirstOrThrow({ where: { wohnobjektId: k.wohnobjekt.id } });
    expect(dl.zinsbindungBis?.toISOString().slice(0, 10)).toBe("2038-02-28");
  });

  it("Bauteil gleichzeitig zum ersten Mal übernommen: einmal angelegt, sonst Konflikt (409) statt Datenbankfehler", async () => {
    const k = await legeKandidatAn(n.editor.sitzung, { name: "Zwei Vorschläge", strasse: "Weg 4", plz: "12345", ort: "Berlin", kaufpreis: "200000", status: "KAUFINTERESSE" });
    const daten = { bauteile: [{ bauteil: "bad", zustand: "FAELLIG", begruendung: "alt", fundstelle: "Bad von 1975" }] };
    const vorschlaege = await Promise.all([1, 2, 3].map(() => legeSanierungsVorschlagAn(n.editor.sitzung, { wohnobjektId: k.wohnobjekt.id, daten })));
    const ergebnisse = await Promise.allSettled(vorschlaege.map((v) => uebernimmSanierungsVorschlag(n.editor.sitzung, v.id, v.version, { bauteile: ["bad"], versionen: {} })));
    expect(ergebnisse.filter((e) => e.status === "fulfilled")).toHaveLength(1);
    for (const e of ergebnisse) if (e.status === "rejected") expect(e.reason).toBeInstanceOf(KonfliktFehler);
    expect(await db.bauteilZustand.count({ where: { wohnobjektId: k.wohnobjekt.id } })).toBe(1);
  });

  it("Vergleichsmiete übernehmen: Zielversion keine Zahl → Eingabefehler (400) statt 500", async () => {
    for (const zielVersion of ["abc", "", 0, 1.5]) {
      expect(await fehlerVon(uebernimmVergleichsmieteVorschlag(n.editor.sitzung, "gibtsnicht", 1, { felder: ["spanne"], zielVersion }))).toBeInstanceOf(EingabeFehler);
    }
  });
});
