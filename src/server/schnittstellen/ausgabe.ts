// Ausgabe der Stammdaten für REST und MCP: Datum ohne Uhrzeit als „JJJJ-MM-TT“, Zeitpunkte als ISO-Text,
// Beträge in Cent, Dezimalzahlen als Zahl. Reine Funktionen; nimmt die Ergebnisse der Dienste.

import { heute } from "@/lib/datum";
import { leseSchluesselliste } from "@/lib/schluessel";
import { kopf, tag } from "./gemeinsam";
import type { KontoKurz } from "@/server/mietkonto/laden";

type Datum = Date | null;
type Dezimal = { toString(): string } | null;

const zahl = (d: Dezimal) => (d === null ? null : Number(d.toString()));

// ---------------------------------------------------------------------------
// Kontakt
// ---------------------------------------------------------------------------

interface KontaktRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  rolle: string;
  bezeichnung: string | null;
  name: string;
  firma: string | null;
  email: string | null;
  telefon: string | null;
  mobil: string | null;
  anschrift: string | null;
  notiz: string | null;
  gewerke: string[];
  bevorzugt: boolean;
  /** nur, wenn es genau ein (sichtbares) Objekt ist */
  wohnobjektId: string | null;
  objekte: { id: string }[];
  allgemein: boolean;
  mietverhaeltnisId: string | null;
}

export function kontaktAus(k: KontaktRoh) {
  return {
    ...kopf(k),
    wohnobjektId: k.wohnobjektId,
    // Paket „kontakte“: alle sichtbaren Objekte; allgemein = für alle Objekte wählbar (auch zusätzlich zu einzelnen)
    wohnobjektIds: k.objekte.map((o) => o.id),
    allgemein: k.allgemein,
    mietverhaeltnisId: k.mietverhaeltnisId,
    rolle: k.rolle,
    bezeichnung: k.bezeichnung,
    name: k.name,
    firma: k.firma,
    email: k.email,
    telefon: k.telefon,
    mobil: k.mobil,
    anschrift: k.anschrift,
    notiz: k.notiz,
    gewerke: k.gewerke,
    bevorzugt: k.bevorzugt,
  };
}

// ---------------------------------------------------------------------------
// Hausverwaltung
// ---------------------------------------------------------------------------

interface HausverwaltungRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  name: string;
  ansprechpartner: string | null;
  email: string | null;
  telefon: string | null;
  anschrift: string | null;
  notiz: string | null;
}

export function hausverwaltungAus(h: HausverwaltungRoh & { _count?: { wohnobjekte: number } }) {
  return {
    ...kopf(h),
    name: h.name,
    ansprechpartner: h.ansprechpartner,
    email: h.email,
    telefon: h.telefon,
    anschrift: h.anschrift,
    notiz: h.notiz,
    ...(h._count ? { anzahlWohnobjekte: h._count.wohnobjekte } : {}),
  };
}

export function hausverwaltungDetailAus(
  h: HausverwaltungRoh & {
    wohnobjekte: { id: string; name: string; strasse: string; plz: string; ort: string; _count: { wohnungen: number } }[];
  },
) {
  return {
    ...hausverwaltungAus(h),
    wohnobjekte: h.wohnobjekte.map((w) => ({
      id: w.id,
      name: w.name,
      strasse: w.strasse,
      plz: w.plz,
      ort: w.ort,
      anzahlWohnungen: w._count.wohnungen,
    })),
  };
}

// ---------------------------------------------------------------------------
// Wohnobjekt
// ---------------------------------------------------------------------------

interface WohnobjektRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  name: string;
  strasse: string;
  plz: string;
  ort: string;
  baujahr: number | null;
  entfernungZehntelKm?: number | null;
  hausverwaltungId: string | null;
  weg: boolean;
  notiz: string | null;
  status: string;
  bundesland: string | null;
  angebotspreisCent: number | null;
  anzeigeUrl: string | null;
  hausverwaltung?: { id: string; name: string } | null;
  mietpreisbremse?: boolean;
  kappungsgrenze15?: boolean;
  kappungsgrenzeQuelle?: string | null;
  kappungsgrenzeBis?: Date | null;
  fernablesbar?: string | null;
  fernablesbarAm?: Date | null;
  fernablesbarQuelle?: string | null;
  fernablesbarNotiz?: string | null;
  verbrauchsinfo?: boolean | null;
  verbrauchsinfoVon?: string | null;
}

/** Vergleichsmiete je m² (Paket „kauf2“) an Wohnobjekt und Einheit. */
interface VergleichsmieteRoh {
  vergleichsmieteVonCent?: number | null;
  vergleichsmieteBisCent?: number | null;
  vergleichsmieteMittelCent?: number | null;
  vergleichsmieteQuelle?: string | null;
  vergleichsmieteStand?: Date | null;
  vergleichsmieteDokumentId?: string | null;
  vergleichsmieteBegruendung?: string | null;
}

function vergleichsmieteAus(w: VergleichsmieteRoh) {
  if (w.vergleichsmieteVonCent === undefined) return {};
  return {
    vergleichsmieteVonCent: w.vergleichsmieteVonCent,
    vergleichsmieteBisCent: w.vergleichsmieteBisCent ?? null,
    vergleichsmieteMittelCent: w.vergleichsmieteMittelCent ?? null,
    vergleichsmieteQuelle: w.vergleichsmieteQuelle ?? null,
    vergleichsmieteStand: w.vergleichsmieteStand ? w.vergleichsmieteStand.toISOString().slice(0, 10) : null,
    vergleichsmieteDokumentId: w.vergleichsmieteDokumentId ?? null,
    vergleichsmieteBegruendung: w.vergleichsmieteBegruendung ?? null,
  };
}

export function wohnobjektAus(
  w: WohnobjektRoh & VergleichsmieteRoh & { anzahlWohnungen?: number; anzahlVermietet?: number; anzahlSelbstGenutzt?: number },
) {
  return {
    ...kopf(w),
    name: w.name,
    strasse: w.strasse,
    plz: w.plz,
    ort: w.ort,
    baujahr: w.baujahr,
    hausverwaltungId: w.hausverwaltungId,
    weg: w.weg,
    notiz: w.notiz,
    status: w.status,
    bundesland: w.bundesland,
    angebotspreisCent: w.angebotspreisCent,
    anzeigeUrl: w.anzeigeUrl,
    entfernungKm: w.entfernungZehntelKm ? w.entfernungZehntelKm / 10 : null,
    ...vergleichsmieteAus(w),
    ...(w.mietpreisbremse !== undefined ? { mietpreisbremse: w.mietpreisbremse, kappungsgrenze15: w.kappungsgrenze15 ?? false, kappungsgrenzeQuelle: w.kappungsgrenzeQuelle ?? null, kappungsgrenzeBis: tag(w.kappungsgrenzeBis ?? null) } : {}),
    // Paket „stichtage“: Prüfpunkt „Verbrauchserfassung fernablesbar?“
    fernablesbar: w.fernablesbar ?? null,
    fernablesbarAm: tag(w.fernablesbarAm ?? null),
    fernablesbarQuelle: w.fernablesbarQuelle ?? null,
    fernablesbarNotiz: w.fernablesbarNotiz ?? null,
    verbrauchsinfo: w.verbrauchsinfo ?? null,
    verbrauchsinfoVon: w.verbrauchsinfoVon ?? null,
    ...(w.hausverwaltung !== undefined ? { hausverwaltung: w.hausverwaltung } : {}),
    ...(w.anzahlWohnungen !== undefined
      ? { anzahlWohnungen: w.anzahlWohnungen, anzahlVermietet: w.anzahlVermietet, anzahlSelbstGenutzt: w.anzahlSelbstGenutzt ?? 0 }
      : {}),
  };
}

export function wohnobjektDetailAus(
  w: WohnobjektRoh & {
    kontakte: KontaktRoh[];
    wohnungen: (WohnungRoh & { aktuellesMietverhaeltnis: MietverhaeltnisRoh | null; nutzung?: string })[];
  },
) {
  return {
    ...wohnobjektAus(w),
    kontakte: w.kontakte.map((k) => kontaktAus(k)),
    wohnungen: w.wohnungen.map((x) => ({
      ...wohnungAus(x),
      aktuellesMietverhaeltnis: x.aktuellesMietverhaeltnis ? mietverhaeltnisAus(x.aktuellesMietverhaeltnis) : null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Wohnung
// ---------------------------------------------------------------------------

interface WohnungRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  wohnobjektId: string;
  art: string;
  bezeichnung: string;
  lage: string | null;
  wegNummer: string | null;
  miteigentumsanteil: string | null;
  wohnflaecheQm: Dezimal;
  zimmer: Dezimal;
  grundstuecksflaecheQm: Dezimal;
  kaufdatum: Datum;
  kaufpreisCent: number | null;
  notar: string | null;
  grundbuch: string | null;
  notiz: string | null;
  wohnobjekt?: { id: string; name: string };
  aktuellesMietverhaeltnisId?: string | null;
  /** vermietet | selbst | leer (heute) */
  nutzung?: string;
  /** Paket „hinweise“ */
  ohneAbschreibung?: boolean;
  ohneAbschreibungGrund?: string | null;
  /** Paket „schreiben2“ */
  anschriftStrasse?: string | null;
  anschriftZusatz?: string | null;
  /** Paket „schluessel“ */
  schluessel?: unknown;
}

export function wohnungAus(w: WohnungRoh & VergleichsmieteRoh) {
  return {
    ...kopf(w),
    wohnobjektId: w.wohnobjektId,
    art: w.art,
    bezeichnung: w.bezeichnung,
    lage: w.lage,
    wegNummer: w.wegNummer,
    miteigentumsanteil: w.miteigentumsanteil,
    wohnflaecheQm: zahl(w.wohnflaecheQm),
    zimmer: zahl(w.zimmer),
    grundstuecksflaecheQm: zahl(w.grundstuecksflaecheQm),
    kaufdatum: tag(w.kaufdatum),
    kaufpreisCent: w.kaufpreisCent,
    notar: w.notar,
    grundbuch: w.grundbuch,
    notiz: w.notiz,
    anschriftStrasse: w.anschriftStrasse ?? null,
    anschriftZusatz: w.anschriftZusatz ?? null,
    schluessel: leseSchluesselliste(w.schluessel),
    ...vergleichsmieteAus(w),
    ...(w.ohneAbschreibung !== undefined ? { ohneAbschreibung: w.ohneAbschreibung, ohneAbschreibungGrund: w.ohneAbschreibungGrund ?? null } : {}),
    ...(w.wohnobjekt ? { wohnobjekt: { id: w.wohnobjekt.id, name: w.wohnobjekt.name } } : {}),
    ...(w.aktuellesMietverhaeltnisId !== undefined ? { aktuellesMietverhaeltnisId: w.aktuellesMietverhaeltnisId } : {}),
    ...(w.nutzung !== undefined ? { nutzung: w.nutzung } : {}),
  };
}

export function wohnungDetailAus(
  w: WohnungRoh & { mietverhaeltnisse: MietverhaeltnisRoh[]; selbstnutzungen: SelbstnutzungRoh[] },
  jetzt: Date = heute(),
) {
  const aktuell = (z: { beginn: Date; ende: Datum }) =>
    z.beginn.getTime() <= jetzt.getTime() && (!z.ende || z.ende.getTime() >= jetzt.getTime());
  const nutzung = w.mietverhaeltnisse.some(aktuell) ? "vermietet" : w.selbstnutzungen.some(aktuell) ? "selbst" : "leer";
  return {
    ...wohnungAus(w),
    nutzung,
    mietverhaeltnisse: w.mietverhaeltnisse.map((m) => mietverhaeltnisAus(m)),
    selbstnutzungen: w.selbstnutzungen.map((s) => selbstnutzungAus(s)),
  };
}

// ---------------------------------------------------------------------------
// Selbstnutzung
// ---------------------------------------------------------------------------

interface SelbstnutzungRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  wohnungId: string;
  beginn: Date;
  ende: Datum;
  notiz: string | null;
  wohnung?: { id: string; art: string; bezeichnung: string; wohnobjekt: { id: string; name: string } };
}

export function selbstnutzungAus(s: SelbstnutzungRoh) {
  return {
    ...kopf(s),
    wohnungId: s.wohnungId,
    beginn: tag(s.beginn),
    ende: tag(s.ende),
    notiz: s.notiz,
    ...(s.wohnung ? { wohnung: s.wohnung } : {}),
  };
}

// ---------------------------------------------------------------------------
// Mietverhältnis
// ---------------------------------------------------------------------------

export interface MietstufeRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  mietverhaeltnisId: string;
  gueltigAb: Date;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
  grund: string;
  notiz: string | null;
}

export function mietstufeAus(stufe: MietstufeRoh) {
  return {
    ...kopf(stufe),
    mietverhaeltnisId: stufe.mietverhaeltnisId,
    gueltigAb: tag(stufe.gueltigAb),
    kaltmieteCent: stufe.kaltmieteCent,
    nebenkostenVorauszahlungCent: stufe.nebenkostenVorauszahlungCent,
    grund: stufe.grund,
    notiz: stufe.notiz,
  };
}

/** Kurzfassung des Mietkontos (Paket „mietkonto“); null: kein Konto (Kaufkandidat). */
export function kontoKurzAus(k: KontoKurz | null) {
  if (!k) return null;
  const a = k.aeltesteOffene;
  return {
    saldoCent: k.saldoCent,
    rueckstandCent: k.rueckstandCent,
    rueckstandSeit: tag(k.rueckstandSeit),
    nichtFaelligCent: k.nichtFaelligCent,
    guthabenCent: k.guthabenCent,
    aeltesteOffene: a ? { forderung: a.schluessel, art: a.art, offenCent: a.offenCent, faelligAm: tag(a.faelligAm) } : null,
    kontoAb: tag(k.kontoAb),
  };
}

interface MietverhaeltnisRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  wohnungId: string;
  beginn: Date;
  ende: Datum;
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
  kautionCent: number | null;
  notiz: string | null;
  personen?: number | null;
  anschriftNachAuszugStrasse?: string | null;
  anschriftNachAuszugPlz?: string | null;
  anschriftNachAuszugOrt?: string | null;
  /** Paket „kuendigung“ */
  kuendigungsfristMieterMonate?: number | null;
  kuendigungsausschlussBis?: Datum;
  kontoAb?: Date | null;
  kontoAnfangssaldoCent?: number;
  mietkontoFuerMieter?: boolean;
  mieter?: { id: string; name: string; email: string | null; telefon: string | null; anrede?: string | null; anredeNachname?: string | null; anredeFrei?: string | null; geburtsdatum?: Date | null; bisherigeAnschrift?: string | null }[];
  kontakte?: KontaktRoh[];
  wohnung?: { id: string; art?: string; bezeichnung: string; wohnobjekt: { id: string; name: string } };
  mietstufen?: MietstufeRoh[];
  /** Paket „mieterhoehung“; null = kein Eintrag, dann gilt die Vergleichsmiete */
  mietanpassung?: { art: string; indexMonat: Date | null; indexWertZehntel: number | null; indexBasisjahr: number | null } | null;
}

function mietanpassungAus(a: NonNullable<MietverhaeltnisRoh["mietanpassung"]> | null) {
  const index = a?.indexMonat && a.indexWertZehntel !== null ? { monat: a.indexMonat.toISOString().slice(0, 7), wert: a.indexWertZehntel / 10, basisjahr: a.indexBasisjahr } : null;
  return { art: a?.art ?? "VERGLEICHSMIETE", index };
}

/**
 * `konto`: Kurzfassung des Mietkontos (Paket „mietkonto“); null an Kaufkandidaten, undefined = nicht geladen.
 */
export function mietverhaeltnisAus(m: MietverhaeltnisRoh, jetzt: Date = heute(), konto?: KontoKurz | null) {
  const aktuell = m.beginn.getTime() <= jetzt.getTime() && (!m.ende || m.ende.getTime() >= jetzt.getTime());
  return {
    ...kopf(m),
    wohnungId: m.wohnungId,
    beginn: tag(m.beginn),
    ende: tag(m.ende),
    aktuell,
    kaltmieteCent: m.kaltmieteCent,
    nebenkostenVorauszahlungCent: m.nebenkostenVorauszahlungCent,
    kautionCent: m.kautionCent,
    notiz: m.notiz,
    personen: m.personen ?? null,
    anschriftNachAuszugStrasse: m.anschriftNachAuszugStrasse ?? null,
    anschriftNachAuszugPlz: m.anschriftNachAuszugPlz ?? null,
    anschriftNachAuszugOrt: m.anschriftNachAuszugOrt ?? null,
    // Paket „kuendigung“: nur lesen (Ändern in der Web-Oberfläche)
    kuendigungsfristMieterMonate: m.kuendigungsfristMieterMonate ?? null,
    kuendigungsausschlussBis: tag(m.kuendigungsausschlussBis ?? null),
    // Paket „einstieg2“: gespeicherter Startpunkt des Mietkontos (null = ab Mietbeginn) und Anfangsstand
    ...(m.kontoAb !== undefined ? { kontoAb: tag(m.kontoAb), kontoAnfangssaldoCent: m.kontoAnfangssaldoCent ?? 0 } : {}),
    ...(m.mietkontoFuerMieter !== undefined ? { mietkontoFuerMieter: m.mietkontoFuerMieter } : {}),
    ...(m.mieter ? { mieter: m.mieter.map((x) => ({ id: x.id, name: x.name, email: x.email, telefon: x.telefon, anrede: x.anrede ?? null, anredeNachname: x.anredeNachname ?? null, anredeFrei: x.anredeFrei ?? null, geburtsdatum: tag(x.geburtsdatum ?? null), bisherigeAnschrift: x.bisherigeAnschrift ?? null })) } : {}),
    ...(m.kontakte ? { kontakte: m.kontakte.map((k) => kontaktAus(k)) } : {}),
    ...(m.mietstufen ? { mietstufen: m.mietstufen.map(mietstufeAus) } : {}),
    ...(m.mietanpassung !== undefined ? { mietanpassung: mietanpassungAus(m.mietanpassung) } : {}),
    ...(konto !== undefined ? { konto: kontoKurzAus(konto) } : {}),
    // Nur Id und Name des Wohnobjekts (die Seite lädt die Anschrift für Schreiben mit).
    ...(m.wohnung ? { wohnung: { id: m.wohnung.id, ...(m.wohnung.art ? { art: m.wohnung.art } : {}), bezeichnung: m.wohnung.bezeichnung, wohnobjekt: { id: m.wohnung.wohnobjekt.id, name: m.wohnung.wohnobjekt.name } } } : {}),
  };
}

// ---------------------------------------------------------------------------
// Übersicht
// ---------------------------------------------------------------------------

export function uebersichtAus(k: {
  wohnobjekte: number;
  wohnungen: number;
  vermietet: number;
  selbstGenutzt: number;
  leer: number;
  kaltmieteCent: number;
}) {
  return {
    wohnobjekte: k.wohnobjekte,
    wohnungen: k.wohnungen,
    vermietet: k.vermietet,
    selbstGenutzt: k.selbstGenutzt,
    leer: k.leer,
    kaltmieteCentJeMonat: k.kaltmieteCent,
  };
}
