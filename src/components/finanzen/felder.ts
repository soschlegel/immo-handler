// Formularfelder und Auswahl-Optionen der Finanzen (Namen wie in src/server/dienste/finanz-schemata.ts).

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { ortsOptionen, type OrtsOption } from "@/lib/orts-optionen";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";

type Text = string | null;
type Datum = Date | null;

/** Belege und Mietverhältnisse für den Buchungsdialog (serialisierbar). */
export interface BuchungsOptionen {
  orte: OrtsOption[];
  /** Laufzeit als „JJJJ-MM-TT“ (bis leer = offen), Beträge in Cent (Paket „schnell“: Vorbelegung, Warmmiete-Hinweis) */
  mvs: { id: string; wohnungId: string; text: string; von?: string; bis?: string; kaltmieteCent?: number; vorauszahlungCent?: number | null }[];
  belege: (DokumentEintrag & { orte: string[] })[];
  /** Es gibt mehr Dokumente als in `belege`; die Dokumentauswahl lädt sie nach. */
  weitereBelege?: boolean;
  /**
   * § 35a (Paket „steuer“): selbst genutzte Zeiträume je Ort („wohnung:id“, bei einem Wohnobjekt mit genau einer
   * Einheit auch „wohnobjekt:id“), Datum „JJJJ-MM-TT“, bis leer = offen. Fehlt der Ort, ist dort kein § 35a möglich.
   */
  selbstnutzung?: Record<string, { von: string; bis: string }[]>;
}

/** § 35a im Dialog anbieten: Der Ort hat eine Selbstnutzung, die das Jahr des Datums berührt (ohne Datum: irgendeine). */
export function selbstGenutztImJahr(zeitraeume: { von: string; bis: string }[] | undefined, datum: string): boolean {
  if (!zeitraeume?.length) return false;
  const jahr = /^\d{4}/.exec(datum)?.[0];
  if (!jahr) return true;
  return zeitraeume.some((z) => z.von <= `${jahr}-12-31` && (!z.bis || z.bis >= `${jahr}-01-01`));
}

/** Kategorien, bei denen das am Datum laufende Mietverhältnis vorbelegt wird (Paket „schnell“). */
export const KATEGORIEN_MIT_MIETVERHAELTNIS = ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"];

/** Das einzige Mietverhältnis, das am Datum („JJJJ-MM-TT“) läuft; sonst (keins, mehrere, kein Datum) null. */
export function einzigesMietverhaeltnisAm<T extends { von?: string; bis?: string }>(mvs: T[], datum: string): T | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return null;
  const laufend = mvs.filter((m) => m.von && m.von <= datum && (!m.bis || m.bis >= datum));
  return laufend.length === 1 ? laufend[0]! : null;
}

/**
 * Hinweis, wenn eine als „Miete“ erfasste Einnahme genau Kaltmiete plus Vorauszahlung des Mietverhältnisses ist
 * (Warmmiete in einer Buchung); nur Hinweis, kein Verbot.
 */
export function istWarmmiete(betragCent: number | null, mv: { kaltmieteCent?: number; vorauszahlungCent?: number | null } | undefined): boolean {
  if (betragCent === null || !mv || mv.kaltmieteCent === undefined || !mv.vorauszahlungCent) return false;
  return betragCent === mv.kaltmieteCent + mv.vorauszahlungCent;
}

/** Der Ort ist am Datum selbst genutzt (ohne gültiges Datum: nein). Dann ist „steuerrelevant“ zunächst nicht angehakt. */
export function selbstGenutztAm(zeitraeume: { von: string; bis: string }[] | undefined, datum: string): boolean {
  if (!zeitraeume?.length || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return false;
  return zeitraeume.some((z) => z.von <= datum && (!z.bis || z.bis >= datum));
}

/** Orte für `Ortsauswahl`: je Wohnobjekt eine wählbare Überschrift mit seinen Einheiten. */
export function ortOptionen(a: {
  objekte: { id: string; name: string }[];
  wohnungen: { id: string; bezeichnung: string; wohnobjektId?: string; wohnobjekt: { name: string } }[];
}): OrtsOption[] {
  // Was am Wohnobjekt selbst hängt, nicht an einer Einheit (Filter und Formulare verstehen den Ort so).
  return ortsOptionen(a, { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "am Objekt, ohne Einheiten" });
}

export function buchungsOptionen(a: {
  objekte: { id: string; name: string; einzigeWohnungId?: string | null }[];
  wohnungen: { id: string; bezeichnung: string; wohnobjekt: { name: string } }[];
  mvs: {
    id: string;
    wohnungId: string;
    beginn: Date;
    ende: Date | null;
    kaltmieteCent?: number;
    nebenkostenVorauszahlungCent?: number | null;
    mieter: { name: string }[];
  }[];
  belege: (DokumentEintrag & { orte: string[] })[];
  weitereBelege?: boolean;
  selbstnutzungen?: { wohnungId: string; beginn: Date; ende: Date | null }[];
}): BuchungsOptionen {
  const selbstnutzung: Record<string, { von: string; bis: string }[]> = {};
  for (const s of a.selbstnutzungen ?? []) {
    const z = { von: datumZuEingabe(s.beginn), bis: datumZuEingabe(s.ende) };
    (selbstnutzung[`wohnung:${s.wohnungId}`] ??= []).push(z);
  }
  for (const o of a.objekte) {
    const einheit = o.einzigeWohnungId ? selbstnutzung[`wohnung:${o.einzigeWohnungId}`] : undefined;
    if (einheit) selbstnutzung[`wohnobjekt:${o.id}`] = einheit;
  }
  return {
    selbstnutzung,
    orte: ortOptionen(a),
    mvs: a.mvs.map((m) => ({
      id: m.id,
      wohnungId: m.wohnungId,
      text: `${m.mieter.map((x) => x.name).join(", ") || "ohne Mieter"} (ab ${formatiereDatum(m.beginn)}${m.ende ? ` bis ${formatiereDatum(m.ende)}` : ""})`,
      von: datumZuEingabe(m.beginn),
      bis: datumZuEingabe(m.ende),
      kaltmieteCent: m.kaltmieteCent,
      vorauszahlungCent: m.nebenkostenVorauszahlungCent,
    })),
    belege: a.belege,
    weitereBelege: a.weitereBelege,
  };
}

/** Belege eines Orts für die `Dokumentauswahl` (ohne Ort: alle); fehlt der gespeicherte Beleg darin, lädt der Baustein ihn nach. */
export interface BelegWahl {
  dokumente: DokumentEintrag[];
  quelle: string;
  mehr: boolean;
  /** Titel des gespeicherten Belegs, falls er nicht mehr zur Wahl steht (z. B. an einen anderen Ort gehängt) */
  wertTitel?: string;
}
export function belegWahl(o: Pick<BuchungsOptionen, "belege" | "weitereBelege">, ort: string): BelegWahl {
  return { dokumente: ort ? o.belege.filter((b) => b.orte.includes(ort)) : o.belege, quelle: `beleg:${ort}`, mehr: o.weitereBelege === true };
}

/** Paket „steuer“: Auswahl „verteilen auf … Jahre“ (§ 82b EStDV). */
export const VERTEILUNG_OPTIONEN: AuswahlOption[] = [2, 3, 4, 5].map((n) => ({ wert: String(n), text: `auf ${n} Jahre` }));

/** Darlehen; `orte` nur beim Anlegen ohne festen Ort (Seite /finanzen). */
export function darlehenFelder(orte?: OrtsOption[]): FeldDefinition[] {
  return [
    ...(orte
      ? [{ name: "ort", beschriftung: "Ort", typ: "ort", optionen: orte, pflicht: true, breit: true } satisfies FeldDefinition]
      : []),
    { name: "bank", beschriftung: "Bank", pflicht: true },
    { name: "darlehensnummer", beschriftung: "Darlehensnummer" },
    { name: "betrag", beschriftung: "Darlehensbetrag", typ: "euro", pflicht: true },
    { name: "zinssatz", beschriftung: "Zinssatz in %", typ: "zahl", platzhalter: "z. B. 3,25" },
    { name: "rate", beschriftung: "Monatliche Rate", typ: "euro" },
    { name: "zinsbindungBis", beschriftung: "Zinsbindung bis", typ: "datum" },
    { name: "beginn", beschriftung: "Beginn", typ: "datum" },
    { name: "ende", beschriftung: "Ende", typ: "datum" },
    { name: "restschuld", beschriftung: "Restschuld", typ: "euro" },
    { name: "restschuldStand", beschriftung: "Restschuld zum", typ: "datum" },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

export function darlehenWerte(d: {
  bank: string;
  darlehensnummer: Text;
  betragCent: number;
  zinssatzProzent: { toString(): string } | null;
  zinsbindungBis: Datum;
  rateCent: number | null;
  beginn: Datum;
  ende: Datum;
  restschuldCent: number | null;
  restschuldStand: Datum;
  notiz: Text;
}): Record<string, string> {
  return {
    bank: d.bank,
    darlehensnummer: d.darlehensnummer ?? "",
    betrag: centZuEingabe(d.betragCent),
    zinssatz: d.zinssatzProzent === null ? "" : zinssatzText(d.zinssatzProzent),
    zinsbindungBis: datumZuEingabe(d.zinsbindungBis),
    rate: centZuEingabe(d.rateCent),
    beginn: datumZuEingabe(d.beginn),
    ende: datumZuEingabe(d.ende),
    restschuld: centZuEingabe(d.restschuldCent),
    restschuldStand: datumZuEingabe(d.restschuldStand),
    notiz: d.notiz ?? "",
  };
}

/** „3.250“ → „3,25“ */
export function zinssatzText(z: { toString(): string }): string {
  return Number(z.toString()).toLocaleString("de-DE", { maximumFractionDigits: 3 });
}

/** Grundsteuer; `wohnungen` nur beim Anlegen ohne feste Wohnung (Seite /finanzen), `fest`: Jahr und Betrag ausgegraut. */
export function grundsteuerFelder(wohnungen?: OrtsOption[], fest = false): FeldDefinition[] {
  return [
    ...(wohnungen
      ? [{ name: "wohnungId", beschriftung: "Einheit", typ: "ort", optionen: wohnungen, auswahlTitel: "Einheit wählen", pflicht: true, breit: true } satisfies FeldDefinition]
      : []),
    { name: "jahr", beschriftung: "Jahr", typ: "zahl", pflicht: true, gesperrt: fest },
    { name: "betrag", beschriftung: "Jahresbetrag", typ: "euro", pflicht: true, gesperrt: fest },
    { name: "aktenzeichen", beschriftung: "Aktenzeichen", breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

export function grundsteuerWerte(g: { jahr: number; betragCent: number; aktenzeichen: Text; notiz: Text }): Record<string, string> {
  return { jahr: String(g.jahr), betrag: centZuEingabe(g.betragCent), aktenzeichen: g.aktenzeichen ?? "", notiz: g.notiz ?? "" };
}

export function buchungWerte(b: {
  art: string;
  kategorie: string;
  betragCent: number;
  datum: Date;
  beschreibung: Text;
  steuerrelevant: boolean;
  mietverhaeltnisId: Text;
  dokumentId: Text;
  steuerermaessigung?: Text;
  lohnanteilCent?: number | null;
  verteilungJahre?: number | null;
  restAnsetzenJahr?: number | null;
}): Record<string, string> {
  return {
    art: b.art,
    kategorie: b.kategorie,
    betrag: centZuEingabe(b.betragCent),
    datum: datumZuEingabe(b.datum),
    beschreibung: b.beschreibung ?? "",
    steuerrelevant: b.steuerrelevant ? "ja" : "nein",
    mietverhaeltnisId: b.mietverhaeltnisId ?? "",
    dokumentId: b.dokumentId ?? "",
    steuerermaessigung: b.steuerermaessigung ?? "",
    lohnanteil: centZuEingabe(b.lohnanteilCent ?? null),
    verteilungJahre: b.verteilungJahre ? String(b.verteilungJahre) : "",
    restAnsetzenJahr: b.restAnsetzenJahr ? String(b.restAnsetzenJahr) : "",
  };
}

/** Anzeige des Orts einer Buchung oder eines Darlehens. */
export function ortText(x: {
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
}): string {
  if (x.wohnung) return `${x.wohnung.wohnobjekt.name} · ${x.wohnung.bezeichnung}`;
  return `${x.wohnobjekt?.name ?? ""} (am Objekt)`;
}

/** Ort in zwei Teilen für `OrtName` (gekürzt wird nur das Wohnobjekt). */
export function ortTeile(x: Parameters<typeof ortText>[0]): { objekt: string; einheit: string } {
  return x.wohnung ? { objekt: x.wohnung.wohnobjekt.name, einheit: x.wohnung.bezeichnung } : { objekt: x.wohnobjekt?.name ?? "", einheit: "(am Objekt)" };
}

export function ortHref(x: { wohnobjektId: string | null; wohnungId: string | null }): string {
  return x.wohnungId ? einheitReiterHref(x.wohnungId, "geld") : objektAbschnittHref(x.wohnobjektId!, "buchungen");
}
