// Vorbelegung eines neuen Mietvertragsentwurfs aus dem Datenmodell. Reine Funktion.

import { datumZuEingabe } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import { alsVertragsschluessel, type Schluesselangabe } from "@/lib/schluessel";
import { leereAngaben, MAX_PERSONEN, type Angaben, type Umlage } from "./angaben";

export interface VermieterPartei {
  name: string;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
}

export interface VorbelegungsModell {
  /**
   * Vermieter in fester Reihenfolge: die wirksamen Eigentümer der Einheit, sonst der Betreiber (Paket
   * „eigentuemer“); leer = keine Angaben. Ein einzelnes Objekt wie früher geht weiter.
   */
  vermieter: VermieterPartei[] | VermieterPartei | null;
  /** Anschrift der Mietsache laut `mietsacheAnschrift` (Straße der Einheit, Zusatz; PLZ und Ort vom Wohnobjekt) */
  mietsache: { strasse: string; plz: string; ort: string };
  /** Konto für die Miete laut `geltendeBank` (Einheit → Wohnobjekt → Vermieter); leere IBAN bzw. leerer Inhaber = selbst eintragen */
  konto: { iban: string; inhaber: string; bank: string };
  wohnung: {
    /** Art der Einheit (Paket „Häuser“); fehlt = Wohnung */
    art?: string;
    bezeichnung: string;
    lage: string | null;
    wohnflaecheQm: string | null;
    zimmer: string | null;
    /** nur bei Häusern (Paket „Häuser“) */
    grundstuecksflaecheQm?: string | null;
    wegNummer: string | null;
    miteigentumsanteil: string | null;
    /** an der Einheit gepflegte Schlüssel (Paket „schluessel“); leer = übliche Arten ohne Anzahl */
    schluessel?: Schluesselangabe[];
  };
  mietverhaeltnis: {
    /** null nur im Entwurf vor der Übernahme (Einzug noch offen) */
    beginn: Date | null;
    kaltmieteCent: number;
    nebenkostenVorauszahlungCent: number | null;
    /** in der Vorauszahlung enthaltene Heizkosten laut Angebot (Paket „neuvermietung“); dann nennt der Vertrag beide Beträge getrennt */
    heizkostenCent?: number | null;
    /** in der Vorauszahlung enthaltener Haushaltsstrom laut Angebot (Paket „bedingungen“): Er steht nie in der Vorauszahlung auf Betriebskosten */
    haushaltsstromCent?: number | null;
    kautionCent: number | null;
    /** Personen im Haushalt (Mietverhältnis) bzw. Erwachsene und Kinder (Interessent); fehlt = Zahl der Mieter (Paket „belegung“) */
    personen?: number | null;
  };
  /** Umlageschlüssel, die am Wohnobjekt vorgegeben sind (Paket „bedingungen“); null = keine */
  umlage?: Umlage | null;
  /** Geburtsdatum (JJJJ-MM-TT), bisherige Anschrift (Paket „interessenten“), E-Mail und Telefon (Paket „mieterkontakt“) vom Mieter, sonst leer */
  mieter: { name: string; geburtsdatum?: string; anschrift?: string; email?: string | null; telefon?: string | null }[];
}

/** Zahl aus der Datenbank („65.5“) für das Formular („65,5“). */
function dezimal(wert: string | null): string {
  return wert ? wert.replace(".", ",") : "";
}

/** Personen bei Einzug: bekannte Zahl, sonst die Zahl der Mieter; außerhalb des Felds bleibt es leer. */
function personenBeiEinzug(m: VorbelegungsModell): string {
  const n = m.mietverhaeltnis.personen || m.mieter.length;
  return n >= 1 && n <= MAX_PERSONEN ? String(n) : "";
}

/** Jahresgrenze für Kleinreparaturen als Vorgabe: 6 % der Jahresgrundmiete, auf volle 10 € abgerundet. */
export function vorgabeKleinreparaturJahr(grundmieteCent: number): number {
  return Math.floor((grundmieteCent * 12 * 0.06) / 1000) * 1000;
}

export const VORGABE_KLEINREPARATUR_EINZEL_CENT = 10_000;

export function vorbelegung(m: VorbelegungsModell): Angaben {
  const a = leereAngaben();
  const liste = Array.isArray(m.vermieter) ? m.vermieter : m.vermieter ? [m.vermieter] : [];
  const [v, ...weitere] = liste;
  if (v) {
    a.vermieter = {
      name: v.name,
      anschrift: v.anschrift,
      vertreter: v.vertretenDurch ?? "",
      email: v.email ?? "",
      telefon: v.telefon ?? "",
    };
    a.weitereVermieter = weitere.map((x) => ({ name: x.name, anschrift: x.anschrift }));
  }
  a.zahlung = { iban: m.konto.iban ? formatiereIban(m.konto.iban) : "", inhaber: m.konto.inhaber, bank: m.konto.bank, lastschrift: false };
  a.mieter = m.mieter.map((x) => ({ name: x.name, geburtsdatum: x.geburtsdatum ?? "", anschrift: x.anschrift ?? "", email: x.email ?? "", telefon: x.telefon ?? "" }));
  const etw = Boolean(m.wohnung.wegNummer || m.wohnung.miteigentumsanteil);
  // Ein Haus (auch in einer WEG) ist keine (Eigentums-)Wohnung: Mietsache „Haus“ mit Grundstück (Vorlage 1.1).
  const haus = m.wohnung.art === "HAUS";
  a.mietsache = {
    ...a.mietsache,
    art: haus ? "HAUS" : etw ? "EIGENTUMSWOHNUNG" : "WOHNUNG",
    bezeichnung: m.wohnung.bezeichnung,
    lage: m.wohnung.lage ?? "",
    strasse: m.mietsache.strasse,
    plz: m.mietsache.plz,
    ort: m.mietsache.ort,
    wohnflaeche: dezimal(m.wohnung.wohnflaecheQm),
    zimmer: dezimal(m.wohnung.zimmer),
    personen: personenBeiEinzug(m),
    raeume: ["KUECHE", "BAD"],
    schluessel: m.wohnung.schluessel?.length
      ? alsVertragsschluessel(m.wohnung.schluessel)
      : haus
      ? [
          { art: "Haustür", anzahl: "" },
          { art: "Briefkasten", anzahl: "" },
        ]
      : [
          { art: "Haustür", anzahl: "" },
          { art: "Wohnungstür", anzahl: "" },
          { art: "Briefkasten", anzahl: "" },
        ],
  };
  if (haus) a.haus = { ...a.haus, grundstueckFlaeche: dezimal(m.wohnung.grundstuecksflaecheQm ?? null) };
  a.mietzeit = { ...a.mietzeit, beginn: datumZuEingabe(m.mietverhaeltnis.beginn), art: "UNBEFRISTET" };
  a.miete = { ...a.miete, grundmiete: centZuEingabe(m.mietverhaeltnis.kaltmieteCent) };
  const { nebenkostenVorauszahlungCent: summe, heizkostenCent: heiz, haushaltsstromCent: strom } = m.mietverhaeltnis;
  // Haushaltsstrom gehört nicht zu den Betriebskosten; hinein kommt er nur mit dem Schalter (./strom.ts). Bleibt nichts übrig, ist der Betrag offen.
  const voraus = summe !== null && strom ? (summe > strom ? summe - strom : null) : summe;
  a.betriebskosten =
    heiz && voraus !== null && voraus > heiz
      ? { ...a.betriebskosten, betrag: centZuEingabe(voraus - heiz), heizung: "GETRENNT", heizBetrag: centZuEingabe(heiz) }
      : { ...a.betriebskosten, betrag: centZuEingabe(voraus) };
  if (m.umlage) a.betriebskosten = { ...a.betriebskosten, ...structuredClone(m.umlage) };
  a.kaution = { betrag: centZuEingabe(m.mietverhaeltnis.kautionCent), art: "BAR" };
  a.kleinreparaturen = {
    aktiv: false,
    einzel: centZuEingabe(VORGABE_KLEINREPARATUR_EINZEL_CENT),
    jahr: centZuEingabe(vorgabeKleinreparaturJahr(m.mietverhaeltnis.kaltmieteCent)),
  };
  a.abschluss = { ort: m.mietsache.ort, datum: "" };
  return a;
}
