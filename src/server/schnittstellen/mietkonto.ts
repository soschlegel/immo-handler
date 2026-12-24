// Arten „mietstufen“ und „mietkonten“ für REST und MCP (Paket „mietkonto“), dazu die Mietzahlung in einer Eingabe
// (MCP-Werkzeug erfasse_mietzahlung, REST POST /api/v1/mietverhaeltnisse/{id}/mietzahlung). Nur Eingabe und Ausgabe;
// die Regeln stehen in den Diensten und in src/lib/mietkonto/.
//
// Mietstufen: lesen, anlegen („Miete ändern ab …“), ändern (Tippfehler) – Löschen nur in der Web-Oberfläche
// (Unterangabe, wie überall über Keys ausgeschlossen). Mietkonten: nur lesen; die Liste blättert über die Forderungen
// (neueste zuerst) bzw. Zahlungen eines Mietverhältnisses, gezählt über die gerechnete Liste (Forderungen werden nicht
// gespeichert, darum ohne Blatt in der Datenbank).

import { z } from "zod";
import { MIETSTUFE_GRUENDE } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { vorauszahlungsHinweise } from "@/server/dienste/versand-mietzeit";
import { holeMietkonto } from "@/server/dienste/mietkonto";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { erfasseMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import { aendereMietstufe, holeMietstufe, legeMietstufeAn, listeMietstufen } from "@/server/dienste/mietstufen";
import { kontoKurz } from "@/server/mietkonto/laden";
import type { Art, Filter } from "./arten";
import { kontoKurzAus, mietstufeAus } from "./ausgabe";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, mitAussenNamen, tag, text, verlangeBaseVersion, zuDienstMitCent } from "./gemeinsam";
import { seiteAusDienst, seiteAusListe } from "./seiten";

const cent = (pflicht = false) => {
  const basis = z.number({ error: "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben, z. B. 85000 für 850,00 €." }).int().min(0);
  return pflicht ? basis.optional() : basis.nullable().optional();
};

const STUFE_FELDER: Felder = {
  gueltigAb: datum().describe("Ab diesem Tag gilt die Miete (JJJJ-MM-TT); bei der ersten Stufe der Mietbeginn (fest)."),
  kaltmieteCent: cent(true).describe("Monatliche Kaltmiete in Cent."),
  nebenkostenVorauszahlungCent: cent().describe("Monatliche Nebenkosten-Vorauszahlung in Cent (null = keine)."),
  grund: z
    .enum(MIETSTUFE_GRUENDE, { error: `Bitte einen Grund angeben: ${MIETSTUFE_GRUENDE.join(", ")}.` })
    .optional()
    .describe("VEREINBARUNG (Standard), MIETSPIEGEL, INDEX, STAFFEL, MODERNISIERUNG oder SONSTIGES."),
  notiz: text(),
};
const STUFE_ANLEGEN_FELDER: Felder = {
  mietverhaeltnisId: z.string({ error: "Bitte die Id des Mietverhältnisses angeben." }),
  ...STUFE_FELDER,
};
const UMBENANNT = { kaltmieteCent: "kaltmiete", nebenkostenVorauszahlungCent: "nebenkostenVorauszahlung" };
const AUSSEN = (feld: string) => ({ kaltmiete: "kaltmieteCent", nebenkostenVorauszahlung: "nebenkostenVorauszahlungCent", baseVersion: "base_version" })[feld] ?? feld;

const MELDUNG_MV_FILTER = "Bitte den Filter mietverhaeltnis angeben (Id).";

function mvFilter(f: Filter): string {
  const id = f.mietverhaeltnis;
  if (typeof id !== "string" || !id) throw new EingabeFehler({ mietverhaeltnis: MELDUNG_MV_FILTER }, MELDUNG_MV_FILTER);
  return id;
}

export const mietstufen: Art = {
  name: "mietstufen",
  einzahl: "mietstufe",
  bezeichnung: "Mietstufe (Mietverlauf: Kaltmiete und Vorauszahlung ab einem Datum)",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Stufen dieses Mietverhältnisses (Id). Pflicht." }],
  anlegenFelder: STUFE_ANLEGEN_FELDER,
  aendernFelder: STUFE_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Eine Mieterhöhung ist eine neue Stufe (create_mietstufe mit gueltigAb); update_mietstufe nur für Tippfehler. Löschen nur in der Web-Oberfläche.",
  liste: (a, f) => seiteAusDienst(f, "Mietstufen", (b) => listeMietstufen(a, mvFilter(f), b), mietstufeAus),
  hole: async (a, id) => mietstufeAus(await holeMietstufe(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { mietverhaeltnisId, ...daten } = pruefeEingabe(STUFE_ANLEGEN_FELDER, eingabe);
    return mietstufeAus(await mitAussenNamen(() => legeMietstufeAn(a, mietverhaeltnisId as string, zuDienstMitCent(daten, UMBENANNT)), AUSSEN));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(STUFE_FELDER, eingabe);
    const alles = ergaenze(STUFE_FELDER, mietstufeAus(await holeMietstufe(a, id)), daten);
    return mietstufeAus(await mitAussenNamen(() => aendereMietstufe(a, id, baseVersion, zuDienstMitCent(alles, UMBENANNT)), AUSSEN));
  },
};

type Konto = NonNullable<Awaited<ReturnType<typeof holeMietkonto>>["konto"]>;

function forderungAus(p: Konto["posten"][number]) {
  return {
    forderung: p.schluessel,
    art: p.art,
    monat: p.jahr !== undefined && p.monat0 !== undefined ? `${p.jahr}-${String(p.monat0 + 1).padStart(2, "0")}` : null,
    abrechnungId: p.abrechnungId ?? null,
    abrechnungsJahr: p.abrechnungsJahr ?? null,
    kaltmieteCent: p.kaltmieteCent,
    nebenkostenCent: p.nebenkostenCent,
    betragCent: p.betragCent,
    gezahltCent: p.gezahltCent,
    offenCent: p.offenCent,
    faelligAm: tag(p.faelligAm),
    zustand: p.zustand,
    faellig: p.faellig,
    rueckstaendig: p.rueckstaendig,
    anteilig: p.anteilig ?? null,
    anpassung: p.anpassung ?? null,
    erledigt: p.erledigt ?? false,
  };
}

function zahlungAus(z: Konto["zahlungen"][number]) {
  return { buchungId: z.id, datum: tag(z.datum), betragCent: z.betragCent, art: z.art, kategorie: z.kategorie, beschreibung: z.beschreibung, zaehlt: !z.vorKonto };
}

async function kontoVon(a: Akteur, mietverhaeltnisId: string): Promise<Konto> {
  const { konto } = await holeMietkonto(a, mietverhaeltnisId);
  if (!konto) throw new NichtGefundenFehler("Mietverhältnisse an Kaufkandidaten haben kein Mietkonto.");
  return konto;
}

export const mietkonten: Art = {
  name: "mietkonten",
  einzahl: "mietkonto",
  bezeichnung: "Mietkonto (fällige Miete, Zahlungen, Saldo; Id = Id des Mietverhältnisses)",
  filter: [
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Konto dieses Mietverhältnisses (Id). Pflicht." },
    { name: "inhalt", typ: "text", beschreibung: "forderungen (Standard: Monate und Abrechnungsergebnisse, neueste zuerst) oder zahlungen." },
  ],
  blaettern: true,
  liste: async (a, f) => {
    const konto = await kontoVon(a, mvFilter(f));
    const inhalt = f.inhalt ?? "forderungen";
    if (inhalt === "zahlungen") return seiteAusListe(f, "Zahlungen", konto.zahlungen, zahlungAus);
    if (inhalt !== "forderungen") throw new EingabeFehler({ inhalt: "Bitte forderungen oder zahlungen angeben." });
    return seiteAusListe(f, "Forderungen", [...konto.posten].reverse(), forderungAus);
  },
  hole: async (a, id) => {
    const konto = await kontoVon(a, id);
    return {
      mietverhaeltnisId: id,
      ...kontoKurzAus(kontoKurz(konto)),
      sollCent: konto.sollCent,
      gezahltCent: konto.gezahltCent,
      gutschriftenCent: konto.gutschriftenCent,
      schonfristTage: konto.schonfristTage,
      forderungen: konto.posten.length,
      zahlungen: konto.zahlungen.length,
      offeneForderungen: konto.posten.filter((p) => p.offenCent > 0 && !p.erledigt).map(forderungAus),
    };
  },
};

// ---------------------------------------------------------------------------
// Mietzahlung (MCP-Werkzeug und REST-Unterpfad)
// ---------------------------------------------------------------------------

export const MIETZAHLUNG_FELDER: Felder = {
  datum: datum().describe("Tag der Zahlung (Wertstellung auf dem Kontoauszug), JJJJ-MM-TT."),
  betragCent: cent(true).describe("Gezahlter Betrag in Cent (> 0), z. B. die Warmmiete in einer Summe."),
  beschreibung: text().describe("Optional, z. B. Verwendungszweck; Standard „Mietzahlung“."),
};

export const MIETZAHLUNG_BESCHREIBUNG =
  "Erfasst EINE Zahlung eines Mieters (z. B. aus einem Kontoauszug): Datum und Betrag. Die App verteilt den Betrag Monat für Monat ab dem ältesten offenen Monat (je Monat erst Kaltmiete, dann Vorauszahlung; danach bis zu 12 kommende Monate nach der dann gültigen Mietstufe; ein Rest zählt als Miete) und legt höchstens zwei Buchungen an: Summe MIETE und Summe NEBENKOSTEN_VORAUSZAHLUNG. Die Antwort nennt die bedienten Monate. Vorher mit liste_mietverhaeltnisse (aktuell=true) das richtige Mietverhältnis finden; dieselbe Zahlung nicht zweimal eintragen (liste_mietkonten mit inhalt=zahlungen prüfen). Nicht für Nachzahlungen oder Erstattungen aus einer Nebenkostenabrechnung (dafür create_buchung mit kategorie NEBENKOSTEN_ABRECHNUNG und mietverhaeltnisId).";

/**
 * Mietzahlung aus Außen-Eingabe { datum, betragCent, beschreibung }. Das Mietverhältnis wird vor der Eingabe geprüft
 * (fremd → 404 vor jeder Formprüfung); `eingabe` darf erst danach gelesen werden (REST-Rumpf).
 */
export async function erfasseMietzahlungAussen(a: Akteur, mietverhaeltnisId: string, eingabe: unknown | (() => Promise<unknown>)) {
  verlangeSchreiben(a);
  await holeMietverhaeltnis(a, mietverhaeltnisId);
  const daten = pruefeEingabe(MIETZAHLUNG_FELDER, typeof eingabe === "function" ? await (eingabe as () => Promise<unknown>)() : eingabe);
  const umbenannt = (feld: string) => (feld === "betrag" ? "betragCent" : feld);
  const r = await mitAussenNamen(() => erfasseMietzahlung(a, mietverhaeltnisId, zuDienstMitCent(daten, { betragCent: "betrag" })), umbenannt);
  return {
    mietverhaeltnisId,
    mieteCent: r.mieteCent,
    vorauszahlungCent: r.vorauszahlungCent,
    monate: r.monate.map((m) => ({ monat: m.schluessel, mieteCent: m.kaltCent, vorauszahlungCent: m.nkCent })),
    ueberschussCent: r.ueberschussCent,
    buchungen: r.buchungen.map((b) => ({ id: b.id, kategorie: b.kategorie, betragCent: b.betragCent, datum: tag(b.datum) })),
    // Paket „kaution2“: Vorauszahlung fällt in eine schon versendete Abrechnung
    hinweise: await vorauszahlungsHinweise(a, r.buchungen.map((b) => b.id)),
  };
}
