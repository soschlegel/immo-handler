// Arten „kautionen“, „kautionsbewegungen“ und „mahnschreiben“ für REST und MCP (Paket „kaution“). Nur Eingabe und
// Ausgabe; die Regeln stehen in den Diensten (src/server/dienste/kaution.ts, mahnwesen.ts) und in src/lib/kaution/ bzw.
// src/lib/mahnwesen/.
//
// - kautionen: lesen (Id = Id des Mietverhältnisses): vereinbarter Betrag, Anlage, Stand, Raten, offener Teil, Status.
//   Bank und Konto der Anlage stehen wie die Bankverbindung der Eigentümer in der Antwort, nie im AuditLog.
// - kautionsbewegungen: lesen und anlegen (Einzahlung, Zinsgutschrift, Einbehalt, Rückzahlung); Einbehalt mit Grund
//   und – nur ausdrücklich mit buchungAnlegen=true – der passenden Buchung am Mietverhältnis. Ändern und Löschen nur in
//   der Web-Oberfläche.
// - mahnschreiben: nur lesen (Verlauf der Zahlungserinnerungen und Mahnungen); erzeugen nur ein Mensch in der
//   Web-Oberfläche.

import { z } from "zod";
import { BEWEGUNG_ARTEN, EINBEHALT_GRUENDE } from "@/lib/kaution/regeln";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { holeKaution, holeKautionsbewegung, legeKautionsbewegungAn, listeKautionen, listeKautionsbewegungen } from "@/server/dienste/kaution";
import { holeMahnschreiben, listeMahnschreiben } from "@/server/dienste/mahnwesen";
import type { Art, Filter } from "./arten";
import { pruefeEingabe, type Felder } from "./eingabe";
import { datum, mitAussenNamen, tag, text, zuDienstMitCent } from "./gemeinsam";
import { seiteAusDienst } from "./seiten";

function pflicht(f: Filter, name: string, meldung: string): string {
  const w = f[name];
  if (typeof w !== "string" || !w) throw new EingabeFehler({ [name]: meldung }, meldung);
  return w;
}

type Bewegung = Awaited<ReturnType<typeof holeKautionsbewegung>>;
const bewegungAus = (b: Bewegung) => ({
  id: b.id,
  version: b.version,
  mietverhaeltnisId: b.mietverhaeltnisId,
  datum: tag(b.datum),
  art: b.art,
  betragCent: b.betragCent,
  grund: b.grund,
  text: b.text,
  buchungId: b.buchungId,
  erstelltAm: b.erstelltAm,
});

const BEWEGUNG_FELDER: Felder = {
  mietverhaeltnisId: z.string({ error: "Bitte die Id des Mietverhältnisses angeben." }),
  datum: datum().describe("Tag der Bewegung (JJJJ-MM-TT)."),
  art: z.enum(BEWEGUNG_ARTEN, { error: `Bitte eine Art angeben: ${BEWEGUNG_ARTEN.join(", ")}.` }).describe("EINZAHLUNG (des Mieters), ZINSEN (Zinsgutschrift), EINBEHALT, RUECKZAHLUNG."),
  betragCent: z.number({ error: "Bitte den Betrag in Cent als ganze Zahl > 0 angeben." }).int().min(1).describe("Betrag in Cent (> 0)."),
  grund: z
    .enum(EINBEHALT_GRUENDE, { error: `Bitte einen Grund angeben: ${EINBEHALT_GRUENDE.join(", ")}.` })
    .nullable()
    .optional()
    .describe("Nur und immer beim EINBEHALT: MIETE, NEBENKOSTEN, SCHADEN, NK_AUSSTEHEND (vorläufig für die noch ausstehende Nebenkostenabrechnung), SONSTIGES."),
  text: text().describe("Optional, z. B. „2. Rate“ oder der Schaden."),
  buchungAnlegen: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe("Nur beim EINBEHALT mit Grund MIETE, NEBENKOSTEN oder SCHADEN: true legt die passende Einnahme am Mietverhältnis an (Miete, Nebenkosten-Abrechnung bzw. Sonstige), damit das Mietkonto ausgeglichen ist. Standard false."),
};

export const kautionen: Art = {
  name: "kautionen",
  einzahl: "kaution",
  bezeichnung: "Kaution eines Mietverhältnisses (Id = Id des Mietverhältnisses): vereinbart, eingegangen, Zinsen, Einbehalte, Rückzahlung, Status",
  filter: [{ name: "wohnung", typ: "id", beschreibung: "Nur Mietverhältnisse dieser Einheit (Id)." }],
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(
      f,
      "Kautionen",
      (b) => listeKautionen(a, { wohnungId: typeof f.wohnung === "string" ? f.wohnung : undefined }, b),
      (k) => ({
        mietverhaeltnisId: k.id,
        wohnungId: k.wohnungId,
        beginn: tag(k.beginn),
        ende: tag(k.ende),
        anlage: k.kaution?.anlage ?? null,
        ...k.stand,
        status: k.status,
        abgerechnetAm: tag(k.kaution?.abgerechnetAm ?? null),
        bewegungen: k.bewegungen,
      }),
    ),
  hole: async (a, id) => {
    const k = await holeKaution(a, id);
    return {
      mietverhaeltnisId: k.mietverhaeltnisId,
      anlage: k.angaben?.anlage ?? null,
      bank: k.angaben?.bank ?? null,
      konto: k.angaben?.konto ?? null,
      version: k.angaben?.version ?? 0,
      ...k.stand,
      status: k.status,
      abgerechnetAm: tag(k.angaben?.abgerechnetAm ?? null),
      abrechnungDokumentId: k.angaben?.abrechnungDokumentId ?? null,
      raten: k.raten.map((r) => ({ nummer: r.nummer, betragCent: r.betragCent, faelligAm: tag(r.faelligAm) })),
      rueckstand: k.rueckstand ? { offenCent: k.rueckstand.offenCent, seit: tag(k.rueckstand.seit) } : null,
      hinweise: {
        hoechstbetragUeberschritten: k.hoechstbetrag.ueberschritten,
        hoechstbetragCent: k.hoechstbetrag.grenzeCent,
        schwelleParagraph569Abs2a: k.schwelle569,
      },
      rueckgabe: tag(k.rueckgabe),
      verjaehrungBis: tag(k.verjaehrungBis),
      bewegungen: k.bewegungen.length,
    };
  },
};

export const kautionsbewegungen: Art = {
  name: "kautionsbewegungen",
  einzahl: "kautionsbewegung",
  bezeichnung: "Bewegung einer Kaution (Einzahlung des Mieters, Zinsgutschrift, Einbehalt mit Grund, Rückzahlung); keine Buchung, zählt nicht im Mietkonto",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Bewegungen dieses Mietverhältnisses (Id), älteste zuerst. Pflicht." }],
  anlegenFelder: BEWEGUNG_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Die Kaution ist kein Mietertrag: Einzahlungen nie als Buchung erfassen. Einbehalt und Rückzahlung höchstens bis zum Guthaben. Ändern und Löschen sowie das Schreiben „Abrechnung der Mietkaution“ nur in der Web-Oberfläche.",
  liste: (a, f) =>
    seiteAusDienst(f, "Kautionsbewegungen", (b) => listeKautionsbewegungen(a, pflicht(f, "mietverhaeltnis", "Bitte den Filter mietverhaeltnis angeben (Id)."), b), bewegungAus),
  hole: async (a, id) => bewegungAus(await holeKautionsbewegung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { mietverhaeltnisId, buchungAnlegen, ...daten } = pruefeEingabe(BEWEGUNG_FELDER, eingabe);
    const dienst = { ...zuDienstMitCent(daten, { betragCent: "betrag" }), buchungAnlegen: buchungAnlegen === true ? "ja" : "nein" };
    const b = await mitAussenNamen(
      () => legeKautionsbewegungAn(a, mietverhaeltnisId as string, dienst),
      (feld) => (feld === "betrag" ? "betragCent" : feld),
    );
    return bewegungAus(b);
  },
};

type Schreiben = Awaited<ReturnType<typeof holeMahnschreiben>>;
const schreibenAus = (m: Schreiben) => ({
  id: m.id,
  version: m.version,
  mietverhaeltnisId: m.mietverhaeltnisId,
  art: m.art,
  datum: tag(m.datum),
  fristBis: tag(m.fristBis),
  rueckstandCent: m.rueckstandCent,
  posten: m.posten.map((p) => ({ forderung: p.schluessel, offenCent: p.offenCent, faelligAm: tag(p.faelligAm) })),
  dokumentId: m.dokumentId,
  versendetAm: tag(m.versendetAm),
  versandWeg: m.versandWeg,
  erledigtDurchZahlungAm: tag(m.erledigtAm),
});

export const mahnschreiben: Art = {
  name: "mahnschreiben",
  einzahl: "mahnschreiben",
  bezeichnung: "Zahlungserinnerung oder Mahnung am Mietkonto (Verlauf; nur lesen): Datum, Frist, Rückstand, offene Forderungen, versendet, erledigt durch Zahlung am",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Schreiben dieses Mietverhältnisses (Id), neueste zuerst. Pflicht." }],
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(f, "Schreiben", (b) => listeMahnschreiben(a, pflicht(f, "mietverhaeltnis", "Bitte den Filter mietverhaeltnis angeben (Id)."), b), schreibenAus),
  hole: async (a, id) => schreibenAus(await holeMahnschreiben(a, id)),
};
