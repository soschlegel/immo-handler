// Vorbelegung eines neuen Mietvertragsentwurfs aus dem Datenmodell. Reine Funktion.

import { datumZuEingabe } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import { leereAngaben, type Angaben } from "./angaben";

export interface VermieterPartei {
  name: string;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
  iban: string | null;
  kontoinhaber: string | null;
  bank: string | null;
}

export interface VorbelegungsModell {
  /**
   * Vermieter in fester Reihenfolge: die wirksamen Eigentümer der Einheit, sonst der Betreiber (Paket
   * „eigentuemer“); leer = keine Angaben. Ein einzelnes Objekt wie früher geht weiter.
   */
  vermieter: VermieterPartei[] | VermieterPartei | null;
  wohnobjekt: { strasse: string; plz: string; ort: string };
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
  };
  mietverhaeltnis: {
    beginn: Date;
    kaltmieteCent: number;
    nebenkostenVorauszahlungCent: number | null;
    kautionCent: number | null;
  };
  mieter: { name: string }[];
}

/** Zahl aus der Datenbank („65.5“) für das Formular („65,5“). */
function dezimal(wert: string | null): string {
  return wert ? wert.replace(".", ",") : "";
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
    // Bankverbindung: Vorgabe der erste Vermieter mit IBAN (im Formular unter den Eigentümern wählbar).
    const konto = liste.find((x) => x.iban) ?? v;
    a.zahlung = {
      iban: konto.iban ? formatiereIban(konto.iban) : "",
      inhaber: konto.kontoinhaber ?? konto.name,
      bank: konto.bank ?? "",
      lastschrift: false,
    };
  }
  a.mieter = m.mieter.map((x) => ({ name: x.name, geburtsdatum: "", anschrift: "" }));
  const etw = Boolean(m.wohnung.wegNummer || m.wohnung.miteigentumsanteil);
  // Ein Haus (auch in einer WEG) ist keine (Eigentums-)Wohnung: Mietsache „Haus“ mit Grundstück (Vorlage 1.1).
  const haus = m.wohnung.art === "HAUS";
  a.mietsache = {
    ...a.mietsache,
    art: haus ? "HAUS" : etw ? "EIGENTUMSWOHNUNG" : "WOHNUNG",
    bezeichnung: m.wohnung.bezeichnung,
    lage: m.wohnung.lage ?? "",
    strasse: m.wohnobjekt.strasse,
    plz: m.wohnobjekt.plz,
    ort: m.wohnobjekt.ort,
    wohnflaeche: dezimal(m.wohnung.wohnflaecheQm),
    zimmer: dezimal(m.wohnung.zimmer),
    raeume: ["KUECHE", "BAD"],
    schluessel: haus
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
  a.betriebskosten = { ...a.betriebskosten, betrag: centZuEingabe(m.mietverhaeltnis.nebenkostenVorauszahlungCent) };
  a.kaution = { betrag: centZuEingabe(m.mietverhaeltnis.kautionCent), art: "BAR" };
  a.kleinreparaturen = {
    aktiv: false,
    einzel: centZuEingabe(VORGABE_KLEINREPARATUR_EINZEL_CENT),
    jahr: centZuEingabe(vorgabeKleinreparaturJahr(m.mietverhaeltnis.kaltmieteCent)),
  };
  a.abschluss = { ort: m.wohnobjekt.ort, datum: "" };
  return a;
}
