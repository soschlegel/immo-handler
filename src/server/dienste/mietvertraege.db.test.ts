// Datenbank-Tests: Vermieter-Angaben und Mietvertragsentwürfe (gegen DATABASE_URL_TEST).

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { angabenSchema, leseAngaben } from "@/lib/mietvertrag/angaben";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { lesePdf } from "@/server/pdf/test-hilfe";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { loescheDokument } from "./dokumente";
import {
  aendereMietvertragsentwurf,
  erzeugeMietvertrag,
  holeMietvertragsentwurf,
  kopiereMietvertragsentwurf,
  legeMietvertragsentwurfAn,
  listeMietvertraege,
  verwerfeMietvertragsentwurf,
} from "./mietvertraege";
import { legeMietverhaeltnisAn, loescheMietverhaeltnis } from "./mietverhaeltnisse";
import { admin, adminKey, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import {
  aendereVermieterangaben,
  legeVermieterangabenAn,
  listeVermieterangaben,
  loescheVermieterangaben,
  vermieterZustand,
} from "./vermieterangaben";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const editorKey = akteur("EDITOR", "key");
const VERMIETER = { name: "Max Mustermann", anschrift: "Am Markt 1, 10115 Berlin", iban: "DE89 3704 0044 0532 0130 00", kontoinhaber: "Max Mustermann" };

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" });
  const wohnung = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 3", wohnflaecheQm: "65,5", zimmer: "2" });
  const mv = await legeMietverhaeltnisAn(admin, wohnung.id, {
    beginn: "2027-02-01",
    kaltmiete: "800",
    nebenkostenVorauszahlung: "150",
    kaution: "2400",
    mieter: [{ name: "Anna Müller" }, { name: "Jörg Weiß" }],
  });
  return { objekt, wohnung, mv };
}

/** Speichert die Angaben eines Entwurfs mit einer Änderung. */
async function speichere(id: string, version: number, aendern: (a: ReturnType<typeof leseAngaben>) => void) {
  const e = await holeMietvertragsentwurf(editor, id);
  const a = structuredClone(e.angaben);
  aendern(a);
  return aendereMietvertragsentwurf(editor, id, version, { angaben: JSON.stringify(a) });
}

const vollstaendig = (a: ReturnType<typeof leseAngaben>) => {
  a.mietsache.schluessel = [{ art: "Haustür", anzahl: "2" }];
  a.zustand.art = "UNRENOVIERT";
};

describe.skipIf(!hatTestDatenbank)("Vermieter-Angaben (Datenbank)", () => {
  mitLeererDatenbank();

  it("ADMIN legt die allgemeinen und abweichende Angaben an; doppelte werden abgelehnt; IBAN wird geprüft", async () => {
    const { objekt } = await bestand();
    expect(await vermieterZustand(viewer)).toEqual({ standard: false, abweichend: 0 });
    const v = await legeVermieterangabenAn(admin, VERMIETER);
    expect(v.iban).toBe("DE89370400440532013000");
    await expect(legeVermieterangabenAn(admin, VERMIETER)).rejects.toThrow(RegelFehler);
    await legeVermieterangabenAn(admin, { ...VERMIETER, name: "Objekt GmbH", wohnobjektId: objekt.id });
    await expect(legeVermieterangabenAn(admin, { ...VERMIETER, wohnobjektId: objekt.id })).rejects.toThrow(EingabeFehler);
    const falsch = await legeVermieterangabenAn(admin, { ...VERMIETER, iban: "DE00 3704 0044 0532 0130 00", wohnobjektId: "x" }).catch((e) => e);
    expect(falsch).toBeInstanceOf(EingabeFehler);
    expect((falsch as EingabeFehler).feldFehler.iban).toMatch(/Prüfziffer/);
    expect(await vermieterZustand(editor)).toEqual({ standard: true, abweichend: 1 });
    expect((await listeVermieterangaben(admin)).map((x) => x.name)).toEqual(["Max Mustermann", "Objekt GmbH"]);
    // Die IBAN steht nicht im AuditLog.
    const log = await db.auditLog.findMany({ where: { objektArt: "Vermieterangaben" } });
    expect(JSON.stringify(log)).not.toContain("DE89");
  });

  it("ändern mit baseVersion (Konflikt), löschen; EDITOR, VIEWER und Keys dürfen nichts ändern und die Bankverbindung nicht lesen", async () => {
    const v = await legeVermieterangabenAn(admin, VERMIETER);
    await aendereVermieterangaben(admin, v.id, 1, { ...VERMIETER, bank: "Bank" });
    await expect(aendereVermieterangaben(admin, v.id, 1, VERMIETER)).rejects.toThrow(KonfliktFehler);
    for (const a of [editor, viewer, adminKey]) {
      await expect(legeVermieterangabenAn(a, VERMIETER)).rejects.toThrow(VerbotenFehler);
      await expect(aendereVermieterangaben(a, v.id, 2, VERMIETER)).rejects.toThrow(VerbotenFehler);
      await expect(loescheVermieterangaben(a, v.id)).rejects.toThrow(VerbotenFehler);
      await expect(listeVermieterangaben(a)).rejects.toThrow(VerbotenFehler);
    }
    await loescheVermieterangaben(admin, v.id);
    await expect(loescheVermieterangaben(admin, v.id)).rejects.toThrow(NichtGefundenFehler);
  });
});

describe.skipIf(!hatTestDatenbank)("Mietvertragsentwürfe (Datenbank)", () => {
  mitLeererDatenbank();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-ablage-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  it("legt einen Entwurf mit Vorbelegung an (abweichende Vermieter-Angaben vor den allgemeinen)", async () => {
    const { objekt, mv } = await bestand();
    await legeVermieterangabenAn(admin, VERMIETER);
    let e = await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id);
    expect(e.vorlageVersion).toBe(VORLAGE.version);
    expect(e.vermieterVorhanden).toBe(true);
    expect(e.angaben.vermieter.name).toBe("Max Mustermann");
    expect(e.angaben.zahlung.iban).toBe("DE89 3704 0044 0532 0130 00");
    expect(e.angaben.mieter.map((m) => m.name)).toEqual(["Anna Müller", "Jörg Weiß"]);
    expect(e.angaben.mietsache).toMatchObject({ bezeichnung: "WE 3", strasse: "Seeweg 1", wohnflaeche: "65,5", zimmer: "2" });
    expect(e.angaben.miete.grundmiete).toBe("800,00");
    expect(e.angaben.betriebskosten.betrag).toBe("150,00");
    expect(e.angaben.kaution.betrag).toBe("2.400,00");
    expect(e.angaben.mietzeit.beginn).toBe("2027-02-01");

    await legeVermieterangabenAn(admin, { ...VERMIETER, name: "Objekt GmbH", wohnobjektId: objekt.id });
    e = await holeMietvertragsentwurf(editor, (await legeMietvertragsentwurfAn(editor, mv.id)).id);
    expect(e.angaben.vermieter.name).toBe("Objekt GmbH");
    expect((await listeMietvertraege(viewer, mv.id)).length).toBe(2);
  });

  it("ändern mit baseVersion, Konflikt, ungültige Angaben", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    expect(await speichere(id, 1, (a) => (a.sondervereinbarungen = "Garten"))).toEqual({ id, version: 2 });
    expect((await holeMietvertragsentwurf(editor, id)).angaben.sondervereinbarungen).toBe("Garten");
    await expect(speichere(id, 1, () => {})).rejects.toThrow(KonfliktFehler);
    const zuLang = await aendereMietvertragsentwurf(editor, id, 2, { angaben: { sondervereinbarungen: "x".repeat(5001) } }).catch((e) => e);
    expect((zuLang as EingabeFehler).feldFehler.sondervereinbarungen).toMatch(/5000/);
    await expect(aendereMietvertragsentwurf(editor, id, 2, { angaben: "{kaputt" })).rejects.toThrow(EingabeFehler);
    await expect(aendereMietvertragsentwurf(editor, "unbekannt", 1, { angaben: "{}" })).rejects.toThrow(NichtGefundenFehler);
  });

  it("erzeugen: prüft vollständig, legt das PDF als Dokument am Mietverhältnis ab und sperrt den Entwurf", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    // ohne Vermieter-Angaben und ohne Zustand: Fehler je Feld
    const fehler = await erzeugeMietvertrag(editor, id, 1).catch((e) => e);
    expect(fehler).toBeInstanceOf(EingabeFehler);
    expect(Object.keys((fehler as EingabeFehler).feldFehler)).toEqual(expect.arrayContaining(["vermieter.name", "zustand.art", "zahlung.iban"]));
    await speichere(id, 1, (a) => {
      vollstaendig(a);
      a.vermieter = { name: "Max Mustermann", anschrift: "Am Markt 1, 10115 Berlin", vertreter: "", email: "", telefon: "" };
      a.zahlung = { iban: "DE89370400440532013000", inhaber: "Max Mustermann", bank: "", lastschrift: false };
      a.sondervereinbarungen = "<script>alert(1)</script>";
    });
    await expect(erzeugeMietvertrag(editor, id, 1)).rejects.toThrow(KonfliktFehler);
    const { dokumentId } = await erzeugeMietvertrag(editor, id, 2);

    const dok = await db.dokument.findUniqueOrThrow({ where: { id: dokumentId } });
    expect(dok).toMatchObject({ kategorie: "MIETVERTRAG", mietverhaeltnisId: mv.id, mimeTyp: "application/pdf", fuerMieter: false });
    expect(dok.titel).toBe("Mietvertrag Anna Müller, Jörg Weiß – WE 3");
    expect(await dateiVorhanden(dok.sha256)).toBe(true);
    const { text, seiten } = await lesePdf(await leseAbgelegteDatei(dok.sha256));
    expect(seiten.length).toBeGreaterThan(3);
    expect(text).toContain("Anna Müller");
    expect(text).toContain("<script>alert(1)</script>");
    expect(await db.job.count({ where: { nutzlast: { path: ["objekt"], equals: dokumentId } } })).toBe(1);

    const e = await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id } });
    expect(e).toMatchObject({ status: "ERZEUGT", dokumentId, version: 3, vorlageVersion: VORLAGE.version });
    expect(e.erzeugtAm).not.toBeNull();
    expect((await db.auditLog.findMany({ where: { objektId: id }, orderBy: { zeitpunkt: "asc" } })).map((x) => x.aktion)).toEqual(["anlegen", "aendern", "erzeugen"]);

    // unveränderlich
    await expect(speichere(id, 3, () => {})).rejects.toThrow(RegelFehler);
    await expect(erzeugeMietvertrag(editor, id, 3)).rejects.toThrow(RegelFehler);
    await expect(verwerfeMietvertragsentwurf(editor, id)).rejects.toThrow(RegelFehler);

    // kopieren ergibt einen neuen Entwurf mit denselben Angaben
    const kopie = await kopiereMietvertragsentwurf(editor, id);
    const k = await holeMietvertragsentwurf(editor, kopie.id);
    expect(k.status).toBe("ENTWURF");
    expect(k.angaben).toEqual(leseAngaben(e.angaben));
    expect(angabenSchema.parse(k.angaben).sondervereinbarungen).toBe("<script>alert(1)</script>");

    // Wird das Dokument gelöscht, bleibt der erzeugte Entwurf ohne Verweis.
    await loescheDokument(admin, dokumentId);
    expect((await db.mietvertragsentwurf.findUniqueOrThrow({ where: { id } })).dokumentId).toBeNull();
  });

  it("verwerfen und Löschsperre des Mietverhältnisses", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    await expect(loescheMietverhaeltnis(admin, mv.id)).rejects.toThrow(/1 Mietvertragsentwurf/);
    expect(await verwerfeMietvertragsentwurf(editor, id)).toEqual({ mietverhaeltnisId: mv.id });
    await expect(holeMietvertragsentwurf(editor, id)).rejects.toThrow(NichtGefundenFehler);
    await loescheMietverhaeltnis(admin, mv.id);
  });

  it("Rechte: VIEWER liest nur die Liste, Keys und VIEWER schreiben nicht", async () => {
    const { mv } = await bestand();
    const { id } = await legeMietvertragsentwurfAn(editor, mv.id);
    for (const a of [viewer, editorKey, adminKey]) {
      await expect(legeMietvertragsentwurfAn(a, mv.id)).rejects.toThrow(VerbotenFehler);
      await expect(holeMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
      await expect(aendereMietvertragsentwurf(a, id, 1, { angaben: "{}" })).rejects.toThrow(VerbotenFehler);
      await expect(erzeugeMietvertrag(a, id, 1)).rejects.toThrow(VerbotenFehler);
      await expect(kopiereMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
      await expect(verwerfeMietvertragsentwurf(a, id)).rejects.toThrow(VerbotenFehler);
    }
    expect(await listeMietvertraege(viewer, mv.id)).toHaveLength(1);
    expect(await db.mietvertragsentwurf.count()).toBe(1);
  });
});
