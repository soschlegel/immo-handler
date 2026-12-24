// Zusätzliche Zeilen des Steuer-Reports, die nicht aus Buchungen des Jahres stammen (Paket „steuer“): Abschreibung,
// Zuführung zur Erhaltungsrücklage (Abzug vom Hausgeld), aus der Rücklage bezahlte Erhaltung und Teile verteilter
// Erhaltungsaufwendungen aus Vorjahren. Reine Funktion; die Regeln stehen in `abschreibung.ts`, `ruecklage.ts` und
// `verteilung.ts`, die Selbstnutzung rechnet der Report an einer Stelle (`anteilig`, Regel 4 in steuer-report.ts).
//
// Regeln:
// 1. Je Abschreibungsreihe mit Betrag im Jahr eine Zeile „AfA“ am Ort der Reihe (Einheit oder Objekt).
//    Beispiel: Kauf 2024, 300.000,00 € zu 2 % → 2026: 6.000,00 €; mit 73 Tagen Selbstnutzung 2026 → 4.800,00 €.
//    Paket „steuer2“: Bewegliche Wirtschaftsgüter ebenso, in der eigenen Rubrik AFA_BEWEGLICH, mit ihrem Beleg.
// 2. Je Einheit mit Hausgeld im Jahr die Rücklage nach `ruecklageFuer`: Quelle „abrechnung“ oder „plan“ → Zeile
//    „abzüglich Zuführung zur Erhaltungsrücklage“ (negativ, umlagefähige laufende Kosten; „plan“ als vorläufig).
//    Eine angegebene Entnahme > 0 → Zeile „aus der Rücklage bezahlte Erhaltungsmaßnahmen“ (Erhaltungsaufwendungen).
// 3. Je verteilter Instandhaltung aus einem Vorjahr, deren Zeitraum das Jahr erreicht: Zeile „Teil n von m“ bzw.
//    „Rest angesetzt“ (Erhaltungsaufwendungen) mit Verweis auf die Buchung und ihren Beleg.

import { jahrVon } from "@/lib/belege/jahr";
import { euroText } from "@/lib/geld";
import { afaImJahr, afaText, istBeweglich, type Abschreibungsreihe } from "./abschreibung";
import { ruecklageFuer, type HausgeldAngabe, type RuecklageErgebnis } from "./ruecklage";
import type { Rubrik } from "./rubriken";
import { verteilungImJahr, type VerteilungsTeil } from "./verteilung";

export type ZusatzArt = "afa" | "afaBeweglich" | "ruecklageZufuehrung" | "ruecklageEntnahme" | "verteilt";

export interface Ort {
  wohnungId: string | null;
  wohnobjektId: string | null;
}

export interface ZusatzZeile extends Ort {
  id: string;
  art: ZusatzArt;
  rubrik: Rubrik;
  text: string;
  /** gezählter Betrag mit Vorzeichen in der Rubrik (bei Selbstnutzung anteilig) */
  cent: number;
  /** Betrag vor einer Selbstnutzung */
  vollCent: number;
  soGerechnet: string;
  verweis: { art: "abschreibung" | "abrechnung" | "ruecklagenplan" | "buchung"; id: string } | null;
  beleg: { id: string; titel: string } | null;
  vorlaeufig: boolean;
  /** Paket „steuer2“: Stammdaten der Abschreibungsreihe (Tabelle im PDF für den Steuerberater) */
  reihe?: Abschreibungsreihe;
  /** Report je Eigentümer: sein Anteil am Ort in Hundertstel-Prozent */
  anteilBasispunkte?: number;
}

export interface ReportAbschreibung extends Abschreibungsreihe, Ort {
  /** Paket „steuer2“ */
  beleg?: { id: string; titel: string } | null;
}

export interface VerteilteBuchung extends Ort {
  id: string;
  version: number;
  betragCent: number;
  datum: Date;
  verteilungJahre: number;
  restAnsetzenJahr: number | null;
  beschreibung: string | null;
  beleg: { id: string; titel: string } | null;
}

/** Selbstnutzung an einer Stelle (steuer-report.ts): gezählter Betrag und Zusatz für „So gerechnet“ (null = voll). */
export type Anteilig = (vollCent: number, ort: Ort) => { cent: number; text: string | null };

export interface ZusatzEingabe {
  jahr: number;
  abschreibungen: readonly ReportAbschreibung[];
  hausgeld: readonly HausgeldAngabe[];
  /** Regel 2: Hausgeld je Einheit (voll, steuerrelevant, Ausgaben minus Erstattungen) */
  hausgeldVoll: ReadonlyMap<string, number>;
  /** Paket „konto2“: Zahl der steuerrelevanten Hausgeld-Ausgaben je Einheit (Rücklage laut Kontoauszug vollständig?) */
  hausgeldZahlungen?: ReadonlyMap<string, number>;
  /** Regel 3: steuerrelevante Instandhaltungen mit Verteilung aus den Vorjahren */
  fruehereVerteilt: readonly VerteilteBuchung[];
  anteilig: Anteilig;
}

export interface ZusatzErgebnis {
  zeilen: ZusatzZeile[];
  /** Regel 2 je Einheit mit Hausgeld oder Angaben */
  ruecklage: Map<string, RuecklageErgebnis>;
}

/** „So gerechnet“ für einen Teil einer verteilten Instandhaltung. */
export function verteilungText(betragCent: number, t: VerteilungsTeil, zahlJahr: number): string {
  const grund = `${euroText(betragCent)} aus ${zahlJahr} verteilt auf ${t.jahre} Jahre (§ 82b EStDV)`;
  return t.rest ? `${grund}: Rest ab Teil ${t.nummer} in diesem Jahr angesetzt = ${euroText(t.cent)}` : `${grund}: Teil ${t.nummer} von ${t.jahre} = ${euroText(t.cent)}`;
}

function mitAnteil(text: string, anteil: string | null): string {
  return anteil ? `${text}; ${anteil}` : text;
}

export function zusatzZeilen(e: ZusatzEingabe): ZusatzErgebnis {
  const zeilen: ZusatzZeile[] = [];
  const zeile = (z: Omit<ZusatzZeile, "cent" | "soGerechnet"> & { soGerechnet: string }) => {
    const a = e.anteilig(z.vollCent, z);
    // wie bei Buchungen: ganz selbst genutzt → keine Zeile
    if (a.cent === 0 && z.vollCent !== 0) return;
    zeilen.push({ ...z, cent: a.cent, soGerechnet: mitAnteil(z.soGerechnet, a.text) });
  };

  for (const r of e.abschreibungen) {
    const a = afaImJahr(r, e.jahr);
    if (!a) continue;
    zeile({
      id: `afa:${r.id}`,
      art: istBeweglich(r) ? "afaBeweglich" : "afa",
      rubrik: istBeweglich(r) ? "AFA_BEWEGLICH" : "AFA",
      text: `AfA ${r.bezeichnung}`,
      vollCent: a.cent,
      soGerechnet: afaText(r, a),
      wohnungId: r.wohnungId,
      wohnobjektId: r.wohnobjektId,
      verweis: { art: "abschreibung", id: r.id },
      beleg: r.beleg ?? null,
      vorlaeufig: false,
      reihe: { id: r.id, bezeichnung: r.bezeichnung, bemessungCent: r.bemessungCent, satzBp: r.satzBp, beginn: r.beginn, ende: r.ende, art: r.art, nutzungsdauerJahre: r.nutzungsdauerJahre },
    });
  }

  const ruecklage = new Map<string, RuecklageErgebnis>();
  const angaben = new Map(e.hausgeld.map((h) => [h.wohnungId, h]));
  for (const wohnungId of new Set([...e.hausgeldVoll.keys(), ...angaben.keys()])) {
    const hausgeld = e.hausgeldVoll.get(wohnungId) ?? 0;
    const a = angaben.get(wohnungId);
    const r = ruecklageFuer(hausgeld, a, e.hausgeldZahlungen?.get(wohnungId) ?? undefined);
    ruecklage.set(wohnungId, r);
    const ort = { wohnungId, wohnobjektId: null };
    if ((r.quelle === "abrechnung" || r.quelle === "plan" || r.quelle === "kontoauszug") && r.abzugCent !== 0) {
      const plan = r.quelle === "plan";
      const konto = r.quelle === "kontoauszug";
      zeile({
        id: `ruecklage-zufuehrung:${wohnungId}`,
        art: "ruecklageZufuehrung",
        rubrik: "LAUFENDE_KOSTEN",
        text: plan
          ? "abzüglich Zuführung zur Erhaltungsrücklage (vorläufig laut Wirtschaftsplan)"
          : konto
            ? r.unvollstaendig
              ? `abzüglich Zuführung zur Erhaltungsrücklage (vorläufig laut Kontoauszug, unvollständig: ${r.unvollstaendig.mit} von ${r.unvollstaendig.von} Zahlungen)`
              : "abzüglich Zuführung zur Erhaltungsrücklage (vorläufig aus den Hausgeld-Zahlungen laut Kontoauszug)"
            : "abzüglich Zuführung zur Erhaltungsrücklage",
        vollCent: -r.abzugCent,
        soGerechnet: `Hausgeld ${euroText(hausgeld)} − Zuführung ${euroText(r.abzugCent)} ${plan ? "laut Wirtschaftsplan" : konto ? "aus den Hausgeld-Zahlungen laut Kontoauszug" : "laut Hausgeld-Abrechnung"} = ${euroText(hausgeld - r.abzugCent)} (BFH, Urteil vom 14.01.2025, IX R 19/24)`,
        ...ort,
        verweis: plan ? (a?.planId ? { art: "ruecklagenplan", id: a.planId } : null) : konto ? null : a?.abrechnungId ? { art: "abrechnung", id: a.abrechnungId } : null,
        beleg: null,
        vorlaeufig: plan || konto,
      });
    }
    if (r.entnahmeCent !== null && r.entnahmeCent > 0) {
      zeile({
        id: `ruecklage-entnahme:${wohnungId}`,
        art: "ruecklageEntnahme",
        rubrik: "ERHALTUNG",
        text: "aus der Erhaltungsrücklage bezahlte Erhaltungsmaßnahmen",
        vollCent: r.entnahmeCent,
        soGerechnet: `Anteil der Einheit laut Hausgeld-Abrechnung ${e.jahr}: ${euroText(r.entnahmeCent)}, abziehbar im Jahr der Verausgabung (BFH, Urteil vom 14.01.2025, IX R 19/24)`,
        ...ort,
        verweis: a?.abrechnungId ? { art: "abrechnung", id: a.abrechnungId } : null,
        beleg: null,
        vorlaeufig: false,
      });
    }
  }

  for (const b of e.fruehereVerteilt) {
    const zahlJahr = jahrVon(b.datum);
    if (zahlJahr >= e.jahr) continue;
    const t = verteilungImJahr({ betragCent: b.betragCent, zahlJahr, jahre: b.verteilungJahre, restAnsetzenJahr: b.restAnsetzenJahr }, e.jahr);
    if (!t) continue;
    zeile({
      id: `verteilt:${b.id}`,
      art: "verteilt",
      rubrik: "ERHALTUNG",
      text: `${b.beschreibung ?? "Instandhaltung"} (${t.rest ? "Rest" : `Teil ${t.nummer}/${t.jahre}`} aus ${zahlJahr})`,
      vollCent: t.cent,
      soGerechnet: verteilungText(b.betragCent, t, zahlJahr),
      wohnungId: b.wohnungId,
      wohnobjektId: b.wohnobjektId,
      verweis: { art: "buchung", id: b.id },
      beleg: b.beleg,
      vorlaeufig: false,
    });
  }
  return { zeilen, ruecklage };
}
