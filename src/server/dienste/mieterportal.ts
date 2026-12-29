// Mieter-Bereich /mein (Paket „Mieterzugang“): Mieter sehen nur ihr eigenes Mietverhältnis.
// Jede Funktion verlangt Rolle MIETER über die Web-Sitzung, ermittelt die erlaubten Mietverhältnisse aus den
// aktiven Zugängen und filtert in der Datenbank-Abfrage darauf. Fremdes ergibt 404. Nur lesen; nie Notizen,
// Kaufdaten, ausgelesenen Text, KI-Felder, andere Mietverhältnisse oder das AuditLog.
//
// Nach dem Auszug (Paket „sicher“, Vorgabe des Eigentümers): Freigaben am Wohnobjekt (Dokumente „für alle Mieter des
// Objekts“, Kontakte am Objekt) gelten nur für laufende Mietverhältnisse – ohne Ende oder mit Ende heute oder später
// (Tag in Berlin). Eigenes (Vertrag, Abrechnungen, Protokolle, Dokumente am eigenen Mietverhältnis) bleibt sichtbar,
// bis der Zugang gesperrt wird.

import type { Prisma } from "@/generated/prisma/client";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { heute } from "@/lib/datum";
import { db } from "@/server/db";
import { vermieterOhneBank } from "@/server/eigentum/wirksam";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";

const UNBEKANNT = "Nicht gefunden.";
/** Abrechnungen, die Mieter sehen: an sie versendet oder erledigt. */
const SICHTBARE_STATUS = ["VERSENDET", "ERLEDIGT"] as ("VERSENDET" | "ERLEDIGT")[];

function verlangeMieter(akteur: Akteur) {
  if (akteur.art !== "sitzung" || akteur.nutzer.rolle !== "MIETER") throw new VerbotenFehler();
  return akteur;
}

/** Ids der Mietverhältnisse, zu denen der Nutzer einen nicht gesperrten Zugang hat; in der Ansicht der Verwaltung genau das gewählte. */
export async function erlaubteMietverhaeltnisse(akteur: Akteur): Promise<string[]> {
  const a = verlangeMieter(akteur);
  if (a.nurAnsicht) return [a.nurAnsicht.mietverhaeltnisId];
  const zugaenge = await db.mieterZugang.findMany({
    where: { userId: a.nutzer.id, gesperrtAm: null },
    select: { mieter: { select: { mietverhaeltnisId: true } } },
  });
  return [...new Set(zugaenge.map((z) => z.mieter.mietverhaeltnisId))];
}

/** Bedingung „Abrechnung für diesen Mieter sichtbar“. */
function sichtbareAbrechnung(mvIds: string[]): Prisma.AbrechnungWhereInput {
  return { art: "NEBENKOSTEN", mietverhaeltnisId: { in: mvIds }, status: { in: SICHTBARE_STATUS } };
}

/** Wohnobjekte, in denen eines der Mietverhältnisse am Tag `stichtag` läuft (für Freigaben am Objekt). */
function objektMitLaufendem(mvIds: string[], stichtag: Date): Prisma.WohnobjektWhereInput {
  return { wohnungen: { some: { mietverhaeltnisse: { some: { id: { in: mvIds }, OR: [{ ende: null }, { ende: { gte: stichtag } }] } } } } };
}

/**
 * Bedingung „Dokument für diesen Mieter sichtbar“ (über alle oder ein erlaubtes Mietverhältnis); Dokumente am
 * Wohnobjekt nur mit laufendem Mietverhältnis dort.
 */
export function sichtbaresDokument(mvIds: string[], stichtag: Date = heute()): Prisma.DokumentWhereInput {
  return {
    fuerMieter: true,
    OR: [{ mietverhaeltnisId: { in: mvIds } }, { abrechnung: sichtbareAbrechnung(mvIds) }, { wohnobjekt: objektMitLaufendem(mvIds, stichtag) }],
  };
}

/** Prüft eine Id aus der Adresse gegen die erlaubten Mietverhältnisse; sonst 404. */
async function einMietverhaeltnis(akteur: Akteur, mietverhaeltnisId: string): Promise<string[]> {
  const erlaubt = await erlaubteMietverhaeltnisse(akteur);
  if (!erlaubt.includes(mietverhaeltnisId)) throw new NichtGefundenFehler(UNBEKANNT);
  return [mietverhaeltnisId];
}

const WOHNUNG_AUSWAHL = {
  art: true,
  bezeichnung: true,
  lage: true,
  wohnflaecheQm: true,
  zimmer: true,
  wohnobjekt: { select: { name: true, strasse: true, plz: true, ort: true } },
} as const;

/** Eigene Mietverhältnisse (für die Auswahl, wenn es mehrere gibt). */
export async function listeMeineMietverhaeltnisse(akteur: Akteur) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  return db.mietverhaeltnis.findMany({
    where: { id: { in: ids } },
    select: { id: true, beginn: true, ende: true, wohnung: { select: WOHNUNG_AUSWAHL } },
    orderBy: { beginn: "desc" },
  });
}

/** Eckdaten eines eigenen Mietverhältnisses mit Mitmietern (nur Namen). */
export async function holeMeinMietverhaeltnis(akteur: Akteur, mietverhaeltnisId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  const mv = await db.mietverhaeltnis.findFirst({
    where: { id: { in: ids } },
    select: {
      id: true,
      beginn: true,
      ende: true,
      kaltmieteCent: true,
      nebenkostenVorauszahlungCent: true,
      kautionCent: true,
      mietkontoFuerMieter: true,
      wohnung: { select: WOHNUNG_AUSWAHL },
      mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
    },
  });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  return mv;
}

const DOKUMENT_AUSWAHL = {
  id: true,
  titel: true,
  kategorie: true,
  datum: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  wohnobjektId: true,
  abrechnung: { select: { id: true, jahr: true } },
  // Paket „vertrag“: unterschriebenes Exemplar, Nachtrag oder Anlage erkennbar; erzeugtes PDF als Fassung ohne Unterschrift bzw. mit Unterschriftsbild
  vertragsunterschrift: { select: { art: true, unterschriebenAm: true } },
  mietvertragsentwuerfe: { select: { id: true }, take: 1 },
  mitUnterschriftsbild: true,
} as const;

/** Freigegebene Dokumente zu einem eigenen Mietverhältnis (am Mietverhältnis, an versendeten Abrechnungen, am Wohnobjekt). */
export async function listeMeineDokumente(akteur: Akteur, mietverhaeltnisId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  return db.dokument.findMany({
    where: sichtbaresDokument(ids),
    select: DOKUMENT_AUSWAHL,
    orderBy: [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }],
  });
}

/** Versendete oder erledigte Nebenkostenabrechnungen eines eigenen Mietverhältnisses (ohne Posten). */
export async function listeMeineAbrechnungen(akteur: Akteur, mietverhaeltnisId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  return db.abrechnung.findMany({
    where: sichtbareAbrechnung(ids),
    select: { id: true, jahr: true, zeitraumVon: true, zeitraumBis: true, status: true, ergebnisCent: true },
    orderBy: { jahr: "desc" },
  });
}

/**
 * Eine eigene Abrechnung mit Posten, Summen, CO2-Anteil des Vermieters und freigegebenen Dokumenten; keine Notiz,
 * kein KI-Ergebnis, keine Herkunft der Posten.
 */
export async function holeMeineAbrechnung(akteur: Akteur, mietverhaeltnisId: string, abrechnungId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  const a = await db.abrechnung.findFirst({
    where: { id: abrechnungId, ...sichtbareAbrechnung(ids) },
    select: {
      id: true,
      jahr: true,
      zeitraumVon: true,
      zeitraumBis: true,
      status: true,
      gesamtCent: true,
      umlagefaehigCent: true,
      nichtUmlagefaehigCent: true,
      vorauszahlungenCent: true,
      ergebnisCent: true,
      // CO2: nur Kosten und Anteil des Vermieters (kein Messdienst, keine Herkunft der Posten).
      co2KostenCent: true,
      co2AnteilVermieterProzent: true,
      co2AnteilVermieterCent: true,
      posten: {
        select: { id: true, bezeichnung: true, betragCent: true, umlagefaehig: true, schluessel: true },
        orderBy: { reihenfolge: "asc" },
      },
      dokumente: { where: { fuerMieter: true }, select: DOKUMENT_AUSWAHL, orderBy: { erstelltAm: "desc" } },
    },
  });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  return a;
}

/**
 * Kontakte am Wohnobjekt des eigenen Mietverhältnisses, die an GENAU DIESEM Objekt freigegeben sind (ohne Notiz, ohne ihre
 * anderen Objekte); nur solange es läuft. Dass ein Kontakt für
 * alle Objekte gilt, zählt hier nicht: Auch er erscheint nur über eine freigegebene Zuordnung.
 */
export async function listeMeineKontakte(akteur: Akteur, mietverhaeltnisId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  const zuordnungen = await db.kontaktObjekt.findMany({
    where: { fuerMieter: true, wohnobjekt: objektMitLaufendem(ids, heute()), kontakt: { mietverhaeltnisId: null } },
    select: { kontakt: { select: {
      id: true,
      rolle: true,
      bezeichnung: true,
      name: true,
      firma: true,
      email: true,
      telefon: true,
      mobil: true,
      anschrift: true,
    } } },
    orderBy: [{ kontakt: { rolle: "asc" } }, { kontakt: { name: "asc" } }, { kontaktId: "asc" }],
  });
  return zuordnungen.map((z) => z.kontakt);
}

/**
 * Wer vermietet (Paket „eigentuemer“): die wirksamen Eigentümer der Einheit, sonst der Betreiber. Mieter sehen nur
 * Name, Anschrift, E-Mail und Telefon – nie Steuer-ID, Notiz, Anteile oder Bankverbindung (die stand im Mieterbereich
 * nie; sie steht im Mietvertrag).
 */
export async function holeMeineVermieter(akteur: Akteur, mietverhaeltnisId: string) {
  const ids = await einMietverhaeltnis(akteur, mietverhaeltnisId);
  const mv = await db.mietverhaeltnis.findFirst({ where: { id: { in: ids } }, select: { wohnungId: true } });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  const v = await vermieterOhneBank(db, mv.wohnungId);
  return v.vermieter.map((x) => ({ name: x.name, anschrift: x.anschrift, email: x.email, telefon: x.telefon }));
}

/** Prüfung vor jedem Abruf: für den Mieter sichtbares Dokument (Filter wie in der Liste, über alle eigenen Mietverhältnisse). Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function meineDokumentDateiAngaben(akteur: Akteur, dokumentId: string) {
  const ids = await erlaubteMietverhaeltnisse(akteur);
  const dok = await db.dokument.findFirst({
    where: { id: dokumentId, ...sichtbaresDokument(ids) },
    select: { sha256: true, mimeTyp: true, dateiname: true },
  });
  if (!dok || !(await dateiVorhanden(dok.sha256))) throw new NichtGefundenFehler(UNBEKANNT);
  return dok;
}

/** Datei eines freigegebenen Dokuments. */
export async function ladeMeineDokumentDatei(akteur: Akteur, dokumentId: string) {
  const dok = await meineDokumentDateiAngaben(akteur, dokumentId);
  return { inhalt: await leseAbgelegteDatei(dok.sha256), mimeTyp: dok.mimeTyp, dateiname: dok.dateiname };
}
