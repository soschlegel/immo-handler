// Datenbank-Tests der Stammdaten-Dienste gegen DATABASE_URL_TEST (vor jedem Test geleert).

import { describe, expect, it } from "vitest";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import {
  aendereHausverwaltung,
  holeHausverwaltung,
  legeHausverwaltungAn,
  listeHausverwaltungen,
  loescheHausverwaltung,
} from "./hausverwaltungen";
import {
  aendereMietverhaeltnis,
  beendeMietverhaeltnis,
  holeMietverhaeltnis,
  legeMietverhaeltnisAn,
  loescheMietverhaeltnis,
} from "./mietverhaeltnisse";
import { admin, adminKey, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { ladeKennzahlen } from "./uebersicht";
import { holeWohnobjekt, legeWohnobjektAn, listeWohnobjekte, loescheWohnobjekt } from "./wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn, loescheWohnung } from "./wohnungen";

const objektEingabe = { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin" };

async function bestand() {
  const hv = await legeHausverwaltungAn(editor, { name: "HV Nord" });
  const objekt = await legeWohnobjektAn(editor, { ...objektEingabe, hausverwaltungId: hv.id });
  const wohnung = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" });
  return { hv, objekt, wohnung };
}

describe.skipIf(!hatTestDatenbank)("Stammdaten-Dienste (Datenbank)", () => {
  mitLeererDatenbank();

  describe("Anlegen, Ändern, Versionskonflikt", () => {
    it("legt an, ändert mit passender Version und erhöht sie", async () => {
      const hv = await legeHausverwaltungAn(editor, { name: "HV Nord", email: "info@hv.de" });
      expect(hv.version).toBe(1);
      const neu = await aendereHausverwaltung(editor, hv.id, 1, { name: "HV Nord GmbH" });
      expect(neu).toMatchObject({ name: "HV Nord GmbH", version: 2, email: null });
      expect((await listeHausverwaltungen(viewer)).map((h) => h.name)).toEqual(["HV Nord GmbH"]);
    });

    it("veraltete baseVersion → KonfliktFehler (409), nichts geändert", async () => {
      const hv = await legeHausverwaltungAn(editor, { name: "A" });
      await aendereHausverwaltung(editor, hv.id, 1, { name: "B" });
      const fehler = await aendereHausverwaltung(editor, hv.id, 1, { name: "C" }).catch((e) => e);
      expect(fehler).toBeInstanceOf(KonfliktFehler);
      expect(fehler.status).toBe(409);
      expect(fehler.message).toMatch(/Wurde inzwischen geändert/);
      expect((await holeHausverwaltung(viewer, hv.id)).name).toBe("B");
    });

    it("Wohnung: Teiländerung (Kauf) lässt Stammdaten stehen", async () => {
      const { wohnung } = await bestand();
      await aendereWohnung(editor, wohnung.id, 1, { kaufpreis: "189.000,50", kaufdatum: "2019-05-01" });
      const w = await holeWohnung(viewer, wohnung.id);
      expect(w).toMatchObject({ bezeichnung: "WE 1", kaufpreisCent: 18900050, version: 2 });
      await expect(aendereWohnung(editor, wohnung.id, 1, { notar: "X" })).rejects.toBeInstanceOf(KonfliktFehler);
    });

    it("unbekannte Id → 404", async () => {
      await expect(holeWohnobjekt(viewer, "gibt-es-nicht")).rejects.toBeInstanceOf(NichtGefundenFehler);
      await expect(aendereHausverwaltung(editor, "gibt-es-nicht", 1, { name: "X" })).rejects.toBeInstanceOf(
        NichtGefundenFehler,
      );
      await expect(legeWohnungAn(editor, "gibt-es-nicht", { bezeichnung: "X" })).rejects.toBeInstanceOf(
        NichtGefundenFehler,
      );
      await expect(loescheMietverhaeltnis(admin, "gibt-es-nicht")).rejects.toBeInstanceOf(NichtGefundenFehler);
    });

    it("ungültige Eingaben und doppelte Wohnungsbezeichnung → Feldfehler", async () => {
      const { objekt } = await bestand();
      const e1 = await legeWohnobjektAn(editor, { ...objektEingabe, plz: "1" }).catch((e) => e);
      expect(e1).toBeInstanceOf(EingabeFehler);
      expect(e1.feldFehler.plz).toMatch(/fünfstellig/);
      const e2 = await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 1" }).catch((e) => e);
      expect(e2).toBeInstanceOf(EingabeFehler);
      expect(e2.feldFehler.bezeichnung).toMatch(/schon/);
      const e3 = await legeWohnobjektAn(editor, { ...objektEingabe, hausverwaltungId: "unbekannt" }).catch((e) => e);
      expect(e3.feldFehler.hausverwaltungId).toMatch(/gibt es nicht/);
    });
  });

  describe("Rechte", () => {
    it("VIEWER darf lesen, aber nicht schreiben", async () => {
      const { objekt, wohnung } = await bestand();
      await expect(holeWohnobjekt(viewer, objekt.id)).resolves.toBeTruthy();
      await expect(legeHausverwaltungAn(viewer, { name: "X" })).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(legeWohnungAn(viewer, objekt.id, { bezeichnung: "WE 2" })).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(aendereWohnung(viewer, wohnung.id, 1, { notar: "X" })).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(
        legeMietverhaeltnisAn(viewer, wohnung.id, { beginn: "2024-01-01", kaltmiete: "1", mieter: mieterEingabe }),
      ).rejects.toBeInstanceOf(VerbotenFehler);
    });

    it("Löschen nur ADMIN über Sitzung: EDITOR und Key-Akteur (auch Admin) nicht", async () => {
      const hv = await legeHausverwaltungAn(editor, { name: "X" });
      await expect(loescheHausverwaltung(editor, hv.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await expect(loescheHausverwaltung(adminKey, hv.id)).rejects.toBeInstanceOf(VerbotenFehler);
      await loescheHausverwaltung(admin, hv.id);
      expect(await listeHausverwaltungen(viewer)).toEqual([]);
    });

    it("Key-Akteur mit Schreib-Scope darf anlegen", async () => {
      await expect(legeHausverwaltungAn(adminKey, { name: "Per Key" })).resolves.toMatchObject({ name: "Per Key" });
    });
  });

  describe("Mietverhältnisse", () => {
    it("Überschneidung wird abgelehnt, Anschluss mit Lücke ist erlaubt", async () => {
      const { wohnung } = await bestand();
      const a = await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2020-01-01",
        ende: "2022-03-31",
        kaltmiete: "700",
        mieter: mieterEingabe,
      });
      const fehler = await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2022-03-31",
        kaltmiete: "800",
        mieter: mieterEingabe,
      }).catch((e) => e);
      expect(fehler).toBeInstanceOf(RegelFehler);
      expect(fehler.message).toMatch(/überschneidet sich.*01\.01\.2020 bis 31\.03\.2022/);

      const b = await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2022-06-01",
        kaltmiete: "800",
        mieter: [...mieterEingabe, { name: "Max Muster" }],
      });
      // offenes Ende von b sperrt alles danach
      await expect(
        legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2030-01-01", kaltmiete: "900", mieter: mieterEingabe }),
      ).rejects.toBeInstanceOf(RegelFehler);
      // a über den Beginn von b hinaus verlängern geht nicht
      await expect(
        aendereMietverhaeltnis(editor, a.id, 1, {
          beginn: "2020-01-01",
          ende: "2022-06-01",
          kaltmiete: "700",
          mieter: mieterEingabe,
        }),
      ).rejects.toBeInstanceOf(RegelFehler);
      expect((await holeMietverhaeltnis(viewer, b.id)).mieter.map((m) => m.name)).toEqual([
        "Erika Muster",
        "Max Muster",
      ]);
    });

    it("Ändern ersetzt Mieter; Beenden setzt Ende und prüft Version", async () => {
      const { wohnung } = await bestand();
      const mv = await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2020-01-01",
        kaltmiete: "700",
        mieter: mieterEingabe,
      });
      await aendereMietverhaeltnis(editor, mv.id, 1, {
        beginn: "2020-01-01",
        kaltmiete: "750,50",
        kaution: "2.100",
        mieter: [{ name: "Neu" }],
      });
      const geaendert = await holeMietverhaeltnis(viewer, mv.id);
      expect(geaendert).toMatchObject({ kaltmieteCent: 75050, kautionCent: 210000, version: 2 });
      expect(geaendert.mieter.map((m) => m.name)).toEqual(["Neu"]);

      const vorBeginn = await beendeMietverhaeltnis(editor, mv.id, 2, { ende: "2019-12-31" }).catch((e) => e);
      expect(vorBeginn).toBeInstanceOf(EingabeFehler);
      expect(vorBeginn.feldFehler.ende).toMatch(/vor dem Beginn/);
      await expect(beendeMietverhaeltnis(editor, mv.id, 1, { ende: "2024-12-31" })).rejects.toBeInstanceOf(
        KonfliktFehler,
      );
      const beendet = await beendeMietverhaeltnis(editor, mv.id, 2, { ende: "2024-12-31" });
      expect(beendet.ende?.toISOString().slice(0, 10)).toBe("2024-12-31");
      expect(beendet.version).toBe(3);
    });

    it("Kennzahlen und Liste zählen nur aktuelle Mietverhältnisse", async () => {
      const { objekt, wohnung } = await bestand();
      await legeWohnungAn(editor, objekt.id, { bezeichnung: "WE 2" });
      await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2015-01-01",
        ende: "2016-01-01",
        kaltmiete: "500",
        mieter: mieterEingabe,
      });
      await legeMietverhaeltnisAn(editor, wohnung.id, { beginn: "2020-01-01", kaltmiete: "850", mieter: mieterEingabe });
      expect(await ladeKennzahlen(viewer)).toEqual({
        wohnobjekte: 1,
        wohnungen: 2,
        vermietet: 1,
        selbstGenutzt: 0,
        leer: 1,
        kaltmieteCent: 85000,
      });
      const [eintrag] = await listeWohnobjekte(viewer);
      expect(eintrag).toMatchObject({ anzahlWohnungen: 2, anzahlVermietet: 1, hausverwaltung: { name: "HV Nord" } });
      const detail = await holeWohnobjekt(viewer, objekt.id);
      expect(detail.wohnungen.map((w) => w.aktuellesMietverhaeltnis?.kaltmieteCent ?? null)).toEqual([85000, null]);
    });
  });

  describe("Löschsperre", () => {
    it("Löschen nur, wenn nichts mehr daran hängt", async () => {
      const { hv, objekt, wohnung } = await bestand();
      const mv = await legeMietverhaeltnisAn(editor, wohnung.id, {
        beginn: "2020-01-01",
        kaltmiete: "700",
        mieter: mieterEingabe,
      });

      await expect(loescheHausverwaltung(admin, hv.id)).rejects.toThrow(/1 Wohnobjekt daran/);
      await expect(loescheWohnobjekt(admin, objekt.id)).rejects.toThrow(/1 Einheit daran/);
      await expect(loescheWohnung(admin, wohnung.id)).rejects.toThrow(/1 Mietverhältnis daran/);

      await loescheMietverhaeltnis(admin, mv.id);
      expect(await db.mieter.count()).toBe(0);
      await loescheWohnung(admin, wohnung.id);
      await loescheWohnobjekt(admin, objekt.id);
      await loescheHausverwaltung(admin, hv.id);
      expect(await db.wohnobjekt.count()).toBe(0);
    });
  });

  describe("AuditLog", () => {
    it("trägt Anlegen, Ändern und Löschen in derselben Transaktion ein", async () => {
      const hv = await legeHausverwaltungAn(editor, { name: "HV" });
      await aendereHausverwaltung(editor, hv.id, 1, { name: "HV 2" });
      await loescheHausverwaltung(admin, hv.id);
      const eintraege = await db.auditLog.findMany({ where: { objektId: hv.id }, orderBy: { zeitpunkt: "asc" } });
      expect(eintraege.map((e) => [e.aktion, e.objektArt, e.nutzerId, e.kanal])).toEqual([
        ["anlegen", "Hausverwaltung", editor.nutzer.id, "WEB"],
        ["aendern", "Hausverwaltung", editor.nutzer.id, "WEB"],
        ["loeschen", "Hausverwaltung", admin.nutzer.id, "WEB"],
      ]);
    });

    it("kein Eintrag, wenn die Änderung scheitert", async () => {
      const hv = await legeHausverwaltungAn(editor, { name: "HV" });
      await aendereHausverwaltung(editor, hv.id, 5, { name: "X" }).catch(() => undefined);
      expect(await db.auditLog.count({ where: { objektId: hv.id, aktion: "aendern" } })).toBe(0);
    });

    it("Key-Akteur wird mit Kanal KEY und Präfix protokolliert", async () => {
      const hv = await legeHausverwaltungAn(adminKey, { name: "HV" });
      const e = await db.auditLog.findFirstOrThrow({ where: { objektId: hv.id } });
      expect(e).toMatchObject({ kanal: "KEY", keyPraefix: "immo_test" });
    });
  });
});
