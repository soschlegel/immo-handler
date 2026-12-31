// Was die Tabellen im Browser bekommen (Paket „listen“): Die Angaben je Zeile stehen lesbar in der Seite. Ohne Schreibrecht darf dort nichts
// liegen, was die Zeile nicht zeigt – keine Notiz, keine Vorbelegung eines Dialogs, keine Auswahl-Optionen.

import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AufgabenListe } from "@/components/aufgaben/aufgaben-liste";
import { UebersichtListe } from "@/components/dokumente/uebersicht-liste";
import { AdressbuchTabelle } from "@/components/kontakte/adressbuch-tabelle";
import { VertragsListe } from "@/components/vertraege/vertrags-liste";
import { formatiereDatum, heute, plusTage } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { listeAdressbuch } from "@/server/dienste/adressbuch";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { listeAlleDokumente } from "@/server/dienste/dokument-uebersicht";
import { bauePruefbestand, ernaAkteur, MARKE } from "@/server/dienste/sicht-test-hilfe";
import { hatTestDatenbank, viewer } from "@/server/dienste/test-hilfe";
import { listeVertraege } from "@/server/dienste/vertraege";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";

vi.mock("@/app/(app)/aufgaben/aktionen", () => ({ aendereAufgabeAktion: vi.fn(), loescheAufgabeAktion: vi.fn(), setzeAufgabenStatusAktion: vi.fn() }));
vi.mock("@/app/(app)/dokumente/aktionen", () => ({ aendereDokumentAktion: vi.fn() }));
vi.mock("@/app/(app)/vertraege/aktionen", () => ({ aendereVertragAktion: vi.fn(), loescheVertragAktion: vi.fn(), setzeVertragsEntscheidungAktion: vi.fn() }));

const VERDECKT = "VERDECKT";
/** Werte, die die Zeile als Wort, Symbol oder Marke zeigt */
const UEBERSETZT = new Set(["art", "ortArt", "kategorie", "status", "prioritaet", "datei", "stand", "entscheidung", "schluessel", "heute"]);

/** Alle Texte, Zahlen und Tage in den Eigenschaften einer Tabelle, die nicht in ihrem HTML stehen. */
function nichtGezeigt(tabelle: ReactElement): string[] {
  const html = renderToStaticMarkup(tabelle).replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
  const fehlt: string[] = [];
  const pruefe = (name: string, w: unknown) => {
    if (w instanceof Date) {
      if (name !== "heute" && !html.includes(formatiereDatum(w))) fehlt.push(`${name}=${w.toISOString()}`);
    } else if (w && typeof w === "object") Object.entries(w).forEach(([k, x]) => pruefe(Array.isArray(w) ? name : k, x));
    else if (typeof w === "string" && w !== "" && !UEBERSETZT.has(name) && !html.includes(w)) fehlt.push(`${name}=${w}`);
    else if (typeof w === "number" && name !== "jahreskostenCent" && !html.includes(String(w))) fehlt.push(`${name}=${w}`);
  };
  pruefe("", tabelle.props);
  return fehlt;
}

describe.skipIf(!hatTestDatenbank)("Angaben der Listen im Browser (Datenbank)", () => {
  const n = mitNutzern();

  /** Prüfbestand; dazu Einträge am eigenen und am fremden Objekt mit allem, was eine Zeile nicht zeigt. Erna liest den Fremdhof nur. */
  async function bestand() {
    const b = await bauePruefbestand(n.admin.sitzung);
    const einladung = await db.einladung.findFirstOrThrow({ where: { email: b.erna.nutzer.email } });
    await db.objektFreigabe.create({ data: { einladungId: einladung.id, wohnobjektId: b.fremd.o2.id, recht: "LESEN" } });
    const ende = plusTage(heute(), 200);
    for (const [o, w, mv] of [[b.eigen.o1, b.eigen.w1, b.eigen.mv1], [b.fremd.o2, b.fremd.w2, b.fremd.mv2]] as const) {
      const kontakt = await db.kontakt.create({ data: { rolle: "HANDWERKER", name: "Paul Pinsel", telefon: "030 5550100", notiz: `${VERDECKT}-Notiz`, anschrift: `${VERDECKT}-Weg 1`, objekte: { create: { wohnobjektId: o.id } } } });
      await db.dokument.create({ data: { titel: "Schreiben", kategorie: "KORRESPONDENZ", dateiname: `${VERDECKT}.pdf`, mimeTyp: "application/pdf", groesse: 77_123, sha256: "a".repeat(64), notiz: `${VERDECKT}-Notiz`, loeschenAb: new Date("2031-02-03"), version: 987_654, mietverhaeltnisId: mv.id } });
      await db.dokument.create({ data: { titel: "Selbstauskunft", kategorie: "SONSTIGES", dateiname: "b.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "b".repeat(64), notiz: `${VERDECKT}-Notiz`, geschuetzt: true, mietverhaeltnisId: mv.id } });
      await db.aufgabe.create({ data: { titel: "Streichen", beschreibung: "Flur zuerst", wohnungId: w.id, mietverhaeltnisId: mv.id, kontaktId: kontakt.id, emailId: b.fremd.email.id, version: 987_654 } });
      await db.vertrag.create({ data: { kategorie: "WARTUNG", name: "Wartung", wohnobjektId: o.id, ende, kuendigungsfristMonate: 1, verlaengerungMonate: 12, sollWeiterlaufen: true, dokumentId: b.eigen.dok1.id, version: 987_654 } });
    }
    return b;
  }

  /** Die Tabellen, wie die Seiten sie bauen; `schreiben` und `loeschen` nach den Rechten der Seite */
  async function tabellen(a: Akteur, schreiben: boolean) {
    const [d, k, v, t] = [await listeAlleDokumente(a, { auchKandidaten: true }), await listeAdressbuch(a, {}), await listeVertraege(a), await listeAufgaben(a)];
    const optionen = { orte: [{ wert: "x", text: `${VERDECKT}-Ort` }], belege: [], weitereBelege: false, objektJeOrt: {}, mvs: [], kontakte: [] };
    return {
      dokumente: UebersichtListe({ dokumente: d.eintraege, orte: optionen.orte }),
      kontakte: AdressbuchTabelle({ eintraege: k.eintraege }),
      vertraege: VertragsListe({ vertraege: v.eintraege, optionen, schreiben, loeschen: schreiben, mitOrt: true, summeCent: v.summeJahreskostenCent }),
      aufgaben: AufgabenListe({ aufgaben: t.eintraege, optionen, heute: heute(), schreiben, loeschen: schreiben, mitOrt: true }),
    };
  }
  const zeilen = (t: ReactElement) => Object.values(t.props as Record<string, unknown>).find((x): x is { titel?: string; name?: string; bearbeiten?: unknown; ort?: { text: string } }[] => Array.isArray(x))!;

  it("nur lesen: alles, was mitgeht, steht auch in der Zeile", async () => {
    await bestand();
    for (const [name, t] of Object.entries(await tabellen(viewer, false))) {
      expect(zeilen(t).length, name).toBeGreaterThan(0);
      expect(nichtGezeigt(t), name).toEqual([]);
      expect(JSON.stringify(t.props), name).not.toContain(VERDECKT);
      expect(zeilen(t).every((z) => !z.bearbeiten), name).toBe(true);
    }
  });

  it("eingeschränkte Person: Vorbelegungen nur zu Dokumenten, die sie ändern darf; Fremdes ohne Freigabe fehlt ganz", async () => {
    await bestand();
    const { dokumente, kontakte } = await tabellen(ernaAkteur((await db.user.findFirstOrThrow({ where: { email: "erna@zugang.test" } })).id), true);
    const schreiben = zeilen(dokumente).filter((d) => d.titel === "Schreiben");
    expect(schreiben).toHaveLength(2);
    for (const d of schreiben) {
      const fremd = d.ort!.text.includes(MARKE);
      expect(Boolean(d.bearbeiten), d.ort!.text).toBe(!fremd);
      expect(JSON.stringify(d).includes(VERDECKT)).toBe(!fremd);
    }
    // Das geschützte am nur lesbaren Ort: ohne Notiz und ohne Weg zur Datei
    expect(zeilen(dokumente).filter((d) => d.titel === "Selbstauskunft" && d.ort!.text.includes(MARKE))).toEqual([expect.not.objectContaining({ datei: expect.anything(), bearbeiten: expect.anything() })]);
    expect(JSON.stringify(dokumente.props)).not.toContain("Mischdokument");
    expect(JSON.stringify(kontakte.props)).not.toContain(VERDECKT);
  });

  it("mit Schreibrecht liegt die Vorbelegung der Dialoge bereit", async () => {
    await bestand();
    const { dokumente, vertraege, aufgaben } = await tabellen(n.admin.sitzung, true);
    for (const t of [dokumente, vertraege, aufgaben]) expect(zeilen(t).every((z) => z.bearbeiten)).toBe(true);
    expect(zeilen(dokumente).find((d) => d.titel === "Schreiben")!.bearbeiten).toMatchObject({ notiz: `${VERDECKT}-Notiz`, loeschenAb: new Date("2031-02-03"), version: 987_654 });
    expect(zeilen(vertraege).find((v) => v.name === "Wartung")!.bearbeiten).toMatchObject({ kuendigungsfristMonate: 1, verlaengerungMonate: 12, sollWeiterlaufen: true });
    expect(renderToStaticMarkup(createElement("div", null, aufgaben))).toContain("Aufgabe „Streichen“ bearbeiten");
  });
});
