// Paket „nacharbeit8“: Ein gespeicherter Beleg, dessen Dokument inzwischen woanders liegt, hält andere Änderungen nicht auf;
// geprüft wird nur ein neu gewählter (Regel in `src/lib/dokumente/verweis.ts`). Eine Zeile je Dienst mit dieser Prüfung.

import { describe, expect, it } from "vitest";
import { EingabeFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { aendereAbschreibung, legeAbschreibungAn } from "./abschreibungen";
import { aendereBuchung, legeBuchungAn } from "./buchungen";
import { holeVerknuepftesDokument } from "./dokument-auswahl";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { aendereKuendigung, legeKuendigungAn } from "./kuendigungen";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";
import { setzeUnterlage } from "./unterlagen";
import { setzeVergleichsmiete } from "./vergleichsmiete";
import { aendereVertrag, legeVertragAn } from "./vertraege";
import { aendereVertragsdokument, haengeVertragsdokumentAn } from "./vertragsdokumente";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeZaehlerAn } from "./zaehler";
import { aendereZaehlerstand, legeZaehlerstandAn } from "./zaehlerstaende";

type Bestand = Awaited<ReturnType<typeof finanzBestand>>;
interface Fall {
  dienst: string;
  /** legt den Eintrag mit dem Dokument an und liefert, wie man ihn mit einer Dokument-Id ändert */
  anlegen: (b: Bestand, dokumentId: string) => Promise<{ aendern: (dokumentId: string) => Promise<unknown>; gespeichert: () => Promise<string | null | undefined> }>;
  feld?: string;
}

const buchung = { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "80", datum: "2025-03-01" };
const gebaeude = { bezeichnung: "Kauf", bemessung: "100000", satz: "2", beginn: "2024-01-01" };
const kueche = { art: "BEWEGLICH", bezeichnung: "Küche", bemessung: "2000", nutzungsdauer: "10", beginn: "2024-01-01" };
const vertrag = { kategorie: "VERSICHERUNG", name: "Hausrat" };
const kuendigung = { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", datumSchreiben: "2026-07-31", zugangAm: "2026-08-03" };

const abschreibung = (dienst: string, daten: Record<string, string>): Fall => ({
  dienst,
  anlegen: async (b, dokumentId) => {
    const a = await legeAbschreibungAn(editor, { wohnungId: b.wohnungA.id, ...daten, dokumentId });
    return {
      aendern: (id) => aendereAbschreibung(editor, a.id, 1, { ...daten, bezeichnung: "neu", dokumentId: id }),
      gespeichert: async () => (await db.abschreibung.findUniqueOrThrow({ where: { id: a.id } })).dokumentId,
    };
  },
});

const FAELLE: Fall[] = [
  {
    dienst: "Buchung",
    anlegen: async (b, dokumentId) => {
      const x = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, ...buchung, dokumentId });
      return {
        aendern: (id) => aendereBuchung(editor, x.id, 1, { ...buchung, betrag: "90", dokumentId: id }),
        gespeichert: async () => (await db.buchung.findUniqueOrThrow({ where: { id: x.id } })).dokumentId,
      };
    },
  },
  abschreibung("Abschreibung (Gebäude)", gebaeude),
  abschreibung("Wirtschaftsgut", kueche),
  {
    dienst: "Vertrag",
    anlegen: async (b, dokumentId) => {
      const v = await legeVertragAn(editor, { wohnungId: b.wohnungA.id, ...vertrag, dokumentId });
      return {
        aendern: (id) => aendereVertrag(editor, v.id, 1, { ...vertrag, name: "neu", dokumentId: id }),
        gespeichert: async () => (await db.vertrag.findUniqueOrThrow({ where: { id: v.id } })).dokumentId,
      };
    },
  },
  {
    dienst: "Zählerstand",
    anlegen: async (b, dokumentId) => {
      const z = await legeZaehlerAn(editor, { wohnungId: b.wohnungA.id, art: "STROM", nummer: "Z-1" });
      const s = await legeZaehlerstandAn(editor, z.id, { datum: "2025-01-01", stand: "10", dokumentId });
      return {
        aendern: (id) => aendereZaehlerstand(editor, s.id, 1, { datum: "2025-01-01", stand: "11", dokumentId: id }),
        gespeichert: async () => (await db.zaehlerstand.findUniqueOrThrow({ where: { id: s.id } })).dokumentId,
      };
    },
  },
  {
    dienst: "Kündigung",
    anlegen: async (b, dokumentId) => {
      const k = await legeKuendigungAn(editor, b.mvA.id, { ...kuendigung, dokumentId });
      return {
        aendern: (id) => aendereKuendigung(editor, k.id, k.version, { ...kuendigung, notiz: "neu", dokumentId: id }),
        gespeichert: async () => (await db.kuendigung.findUniqueOrThrow({ where: { id: k.id } })).dokumentId,
      };
    },
  },
  {
    dienst: "Vertragsdokument",
    anlegen: async (b, dokumentId) => {
      const angaben = { bezeichnung: "Hausordnung", art: "ANLAGE", unterschriebenAm: "2025-01-10", vermieterUnterschrieben: "ja", mieterUnterschrieben: "ja" };
      const e = await haengeVertragsdokumentAn(editor, { mietverhaeltnisId: b.mvA.id, ...angaben, dokumentId });
      return {
        aendern: (id) => aendereVertragsdokument(editor, e.id, 1, { ...angaben, notiz: "neu", dokumentId: id }),
        gespeichert: async () => (await db.vertragsunterschrift.findUniqueOrThrow({ where: { id: e.id } })).dokumentId,
      };
    },
  },
];

describe.skipIf(!hatTestDatenbank)("Gespeicherter Verweis auf ein Dokument an einem anderen Ort (Datenbank)", () => {
  mitLeererDatenbank();

  it.each(FAELLE)("$dienst: unverändert speichert, gewechselt wird geprüft", async ({ anlegen }) => {
    const b = await finanzBestand(editor);
    const beleg = await testDokument({ wohnungId: b.wohnungA.id });
    await db.dokument.update({ where: { id: beleg.id }, data: { mimeTyp: "image/jpeg" } }); // Zählerfoto: nur Bilder
    const fremd = await testDokument({ wohnungId: b.wohnungB.id });
    const e = await anlegen(b, beleg.id);
    await db.dokument.update({ where: { id: beleg.id }, data: { wohnungId: b.wohnungB.id } });
    const fehler = await e.aendern(fremd.id).then(() => null, (f: unknown) => f);
    expect(fehler).toBeInstanceOf(EingabeFehler);
    expect((fehler as EingabeFehler).feldFehler).toHaveProperty("dokumentId");
    expect(await e.gespeichert()).toBe(beleg.id);
    await e.aendern(beleg.id);
    expect(await e.gespeichert()).toBe(beleg.id);
  });

  it("Unterlage eines Kaufkandidaten und Mietspiegel zur Vergleichsmiete", async () => {
    const b = await finanzBestand(editor);
    const k = await legeWohnobjektAn(editor, { name: "Kandidat", strasse: "Weg 2", plz: "12345", ort: "Berlin", status: "KAUFINTERESSE" });
    const dok = await testDokument({ wohnobjektId: k.id });
    await setzeUnterlage(editor, k.id, 0, { schluessel: "grundbuch", status: "LIEGT_VOR", dokumentId: dok.id });
    await db.dokument.update({ where: { id: dok.id }, data: { wohnobjektId: b.objekt.id } });
    expect(await setzeUnterlage(editor, k.id, 1, { schluessel: "grundbuch", status: "LIEGT_VOR", dokumentId: dok.id, notiz: "neu" })).toMatchObject({ version: 2 });
    const fremd = await testDokument({ wohnobjektId: b.objekt.id });
    await expect(setzeUnterlage(editor, k.id, 2, { schluessel: "grundbuch", dokumentId: fremd.id })).rejects.toBeInstanceOf(EingabeFehler);

    await db.dokument.updateMany({ where: { id: { in: [dok.id, fremd.id] } }, data: { kategorie: "MIETSPIEGEL" } });
    const w = await setzeVergleichsmiete(editor, { wohnungId: b.wohnungA.id }, b.wohnungA.version, { vergleichsmieteVon: "8", vergleichsmieteBis: "9", vergleichsmieteDokumentId: dok.id });
    await db.dokument.updateMany({ where: { id: { in: [dok.id, fremd.id] } }, data: { kategorie: "SONSTIGES" } });
    const neu = await setzeVergleichsmiete(editor, { wohnungId: b.wohnungA.id }, w.version, { vergleichsmieteBis: "10", vergleichsmieteDokumentId: dok.id });
    expect(neu).toMatchObject({ vergleichsmieteBisCent: 1_000, vergleichsmieteDokumentId: dok.id });
    await expect(setzeVergleichsmiete(editor, { wohnungId: b.wohnungA.id }, neu.version, { vergleichsmieteDokumentId: fremd.id })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Hinweis am Feld: Titel und Ort des Dokuments; unbekannte Id → null", async () => {
    const b = await finanzBestand(editor);
    const beleg = await testDokument({ wohnungId: b.wohnungB.id }, "Rechnung Muster");
    expect(await holeVerknuepftesDokument(editor, beleg.id)).toMatchObject({ titel: "Rechnung Muster", ort: { art: "wohnung", id: b.wohnungB.id } });
    expect(await holeVerknuepftesDokument(editor, "gibtsnicht")).toBeNull();
  });
});
