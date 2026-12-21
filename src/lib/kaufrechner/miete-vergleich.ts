// Ergebnisgruppe „Miete im Vergleich“ des Kaufrechners (Paket „kauf2“, nur bei Vermietung). Überschlag, keine
// Rechtsberatung; die Regeln (Basis der Vergleichsmiete, Mietpreisbremse, Kappungsgrenze) stehen im Kopf von
// `src/lib/mietrecht/vergleichsmiete.ts`.
//
// Regeln:
// - Ohne Vergleichsmiete im Rahmen keine Gruppe (null); ohne Wohnfläche nur die Spanne, keine Monatsbeträge.
// - Geplante Miete = Kaltmiete des Szenarios; je m² über die Wohnfläche aller Einheiten.
// - Mietpreisbremse nur, wenn das Objekt sie trägt und das Szenario nicht „vermietet gekauft“ ist (bei einem laufenden
//   Mietverhältnis gilt § 558 BGB, nicht § 556d). Zulässig = Vergleichsmiete im Monat + 10 % bzw. höhere Vormiete.
// - Nötige Miete (Umkehrfrage) wird mit der zulässigen Miete verglichen: Abstand = nötig − zulässig (> 0: darüber).
// - Vermietet gekauft: aktuelle Miete aus dem Szenario, sonst aus den laufenden Mietverhältnissen im Bestand; Runden der
//   Kappungsgrenze und ab welcher Runde die nötige Miete (nach Steuern) erreichbar wäre.

import {
  basisQmCent,
  einordnung,
  erreichbarkeit,
  kappung,
  mietpreisbremse,
  mieteJeQmCent,
  monatsbetrag,
  type BasisArt,
  type Bremse,
  type Einordnung,
  type Erreichbar,
  type Kappung,
  type Spanne,
} from "@/lib/mietrecht/vergleichsmiete";
import type { Eingaben, ObjektRahmen } from "./eingaben";
import type { Umkehr } from "./typen";

export interface NoetigImVergleich {
  noetigCent: number;
  /** nötig − zulässig: > 0 liegt darüber, ≤ 0 innerhalb */
  abstandCent: number;
}

export interface MieteVergleich {
  spanne: Spanne;
  basisQmCent: number;
  basisArt: BasisArt;
  flaecheHundertstelQm: number | null;
  geplantMonatCent: number;
  geplantQmCent: number | null;
  einordnung: Einordnung | null;
  /** Vergleichsmiete (Basis) × Fläche im Monat; null ohne Fläche */
  vergleichMonatCent: number | null;
  /** null: Objekt ohne Mietpreisbremse, ohne Fläche oder vermietet gekauft */
  bremse: Bremse | null;
  /** geplante Miete über der zulässigen (Cent, > 0), sonst null */
  ueberZulaessigCent: number | null;
  noetigNachSteuern: NoetigImVergleich | null;
  noetigVorSteuern: NoetigImVergleich | null;
  vermietetBeiKauf: boolean;
  /** nur vermietet gekauft (mit aktueller Miete und Fläche) */
  kappung: Kappung | null;
  erreichbarNachSteuern: Erreichbar | null;
}

function imVergleich(u: Umkehr | null | undefined, zulaessig: number | null): NoetigImVergleich | null {
  if (!u || u.status !== "ok" || zulaessig === null) return null;
  return { noetigCent: u.wertCent, abstandCent: u.wertCent - zulaessig };
}

export function rechneMieteVergleich(
  eingaben: Eingaben,
  rahmen: ObjektRahmen,
  umkehr: { noetigeMieteNachSteuern: Umkehr; noetigeMieteVorSteuern: Umkehr } | null,
): MieteVergleich | null {
  const spanne = rahmen.vergleichsmiete ?? null;
  if (!spanne) return null;
  const flaeche = rahmen.wohnflaecheHundertstelQm !== null && rahmen.wohnflaecheHundertstelQm > 0 ? rahmen.wohnflaecheHundertstelQm : null;
  const basis = basisQmCent(spanne);
  const geplant = eingaben.vermietung.kaltmieteMonatCent;
  const geplantQm = mieteJeQmCent(geplant, flaeche);
  const vergleichMonat = flaeche === null ? null : monatsbetrag(basis.qmCent, flaeche);
  const m = eingaben.miete;
  const aktuell = m.aktuelleKaltmieteMonatCent ?? rahmen.laufendeKaltmieteCent ?? null;
  const vermietet = m.vermietetBeiKauf || (rahmen.laufendeKaltmieteCent ?? 0) > 0;

  const bremse =
    vergleichMonat === null || vermietet || !rahmen.mietpreisbremse
      ? null
      : mietpreisbremse(vergleichMonat, {
          gebiet: true,
          erstbezugNach2014: m.erstbezugNach2014,
          umfassendModernisiert: m.umfassendModernisiert,
          vormieteMonatCent: m.vormieteMonatCent,
        });
  const zulaessig = bremse?.gilt ? bremse.zulaessigCent : null;
  const k = vermietet && aktuell !== null && vergleichMonat !== null ? kappung(aktuell, vergleichMonat, rahmen.kappung15 === true) : null;
  const noetigNach = umkehr?.noetigeMieteNachSteuern;

  return {
    spanne,
    basisQmCent: basis.qmCent,
    basisArt: basis.art,
    flaecheHundertstelQm: flaeche,
    geplantMonatCent: geplant,
    geplantQmCent: geplantQm,
    einordnung: geplantQm === null || geplant === 0 ? null : einordnung(geplantQm, spanne),
    vergleichMonatCent: vergleichMonat,
    bremse,
    ueberZulaessigCent: zulaessig !== null && geplant > zulaessig ? geplant - zulaessig : null,
    noetigNachSteuern: imVergleich(noetigNach, zulaessig),
    noetigVorSteuern: imVergleich(umkehr?.noetigeMieteVorSteuern, zulaessig),
    vermietetBeiKauf: vermietet,
    kappung: k,
    erreichbarNachSteuern: k && noetigNach?.status === "ok" ? erreichbarkeit(noetigNach.wertCent, k) : null,
  };
}
