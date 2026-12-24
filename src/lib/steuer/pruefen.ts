// Liste „Bitte prüfen“ des Steuer-Reports (Paket „steuer“). Reine Funktion; die App bucht nichts um und entscheidet
// nichts – sie weist nur hin (Überschlag, keine Steuerberatung).
//
// Regeln (Fundstellen vom Hauptagenten am 22.12.2026 nachgelesen):
// 1. Rücklage unbekannt: Einheit mit Hausgeld im Jahr ohne Zuführung laut Abrechnung und ohne Wirtschaftsplan
//    (BFH, Urteil vom 14.01.2025, IX R 19/24). Vorläufig (nur Wirtschaftsplan): eigener, schwächerer Hinweis. Zuführung
//    höher als das gebuchte Hausgeld: Hinweis.
// 2. Abschreibung fehlt: Einheit mit Mietverhältnis im Jahr ohne Abschreibungsreihe an der Einheit oder ihrem Objekt
//    (§ 9 Abs. 1 Satz 3 Nr. 7, § 7 Abs. 4 EStG). Paket „hinweise“: entfällt, wenn an der Einheit „Bewusst ohne
//    Abschreibung“ gesetzt ist (z. B. Stellplatz ohne Gebäudeanteil). Eine Reihe am Objekt gilt für alle seine Einheiten.
// 3. Anschaffungsnahe Herstellungskosten (§ 6 Abs. 1 Nr. 1a EStG): Für jeden Ort mit Abschreibung gilt die früheste
//    Reihe als Anschaffung. Liegt das Jahr in den drei Jahren ab ihrem Beginn und übersteigen die Instandhaltungen
//    (Ausgaben, an der Einheit bzw. am Objekt und seinen Einheiten, Datum ab Beginn, vor Beginn + 3 Jahre und bis
//    Jahresende) netto 15 % der Bemessungsgrundlage, gibt es einen Hinweis. Netto = brutto × 100 / 119 (Annahme 19 %
//    Umsatzsteuer, `nettoAusBrutto`); Grenze über `ueberAnschaffungsnaherGrenze` (eine Stelle mit dem Kaufrechner).
//    Keine Umbuchung. Beispiel: Bemessung 200.000,00 €, Instandhaltung 2025–2026 brutto 40.000,00 € → netto
//    33.613,45 € > 30.000,00 € → Hinweis.
// 4. Verbilligte Überlassung (§ 21 Abs. 2 EStG): Ist an der Einheit eine Vergleichsmiete erfasst und liegt die Kaltmiete
//    eines Mietverhältnisses im Jahr unter 66 % der Vergleichsmiete im Monat, gibt es einen Hinweis; gerechnet wird
//    nichts. Beispiel: Vergleichsmiete 1.000,00 €, Kaltmiete 600,00 € → 60 % → Hinweis.
// 5. Verteilungsrest (§ 82b Abs. 2 EStDV): Endet im Jahr die Vermietung (Ende einer Abschreibungsreihe am Ort) oder
//    beginnt eine Selbstnutzung, und läuft die Verteilung einer Instandhaltung über das Jahr hinaus ohne angesetzten
//    Rest, weist der Report den offenen Rest aus und bietet „Rest in diesem Jahr ansetzen“ an.
// 6. Tilgung als steuerrelevant markiert: Hinweis (Tilgung ist keine Werbungskost).
// 7. Grundsteuer weicht ab (Paket „konto2“, Entscheidung des Eigentümers vom 23.12.2026: Buchungen zählen, Abweichung
//    melden): Gibt es im Jahr Grundsteuer-Buchungen an der Einheit, zählt der Report deren Summe (Zu- und Abfluss).
//    Weicht sie vom erfassten Jahresbetrag ab (weder voll noch anteilig bei Selbstnutzung gleich), gibt es einen
//    Hinweis. Beispiel: erfasst 312,40 €, gebucht eine Rate 78,10 € → „78,10 € gebucht, 312,40 € erfasst – fehlen Raten?“.

// 8. Restwert nach Abgang (Paket „steuer2“): Ist ein bewegliches Wirtschaftsgut im Jahr abgegangen und noch nicht voll
//    abgeschrieben, nennt der Hinweis den Restwert; abgesetzt wird er nicht (§ 7 Abs. 1 Satz 7 EStG lässt Absetzungen für
//    außergewöhnliche Abnutzung zu – ob das passt, z. B. bei Verkauf oder Entnahme, entscheidet die App nicht).
//    Beispiel: 2.000,00 € über 10 Jahre ab Oktober 2023, abgegangen 30.06.2026 → Restwert 1.450,00 €.
// Die Regeln 2, 3 und 5 gelten nur für Gebäude-Reihen; eine Küche ersetzt weder die Gebäude-Abschreibung noch setzt sie
// die Dreijahresfrist in Gang.

import { jahrVon } from "@/lib/belege/jahr";
import { formatiereDatum, plusJahre } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { nettoAusBrutto, ueberAnschaffungsnaherGrenze } from "@/lib/kaufrechner/anschaffungsnah";
import { formatiereBp } from "@/lib/prozent";
import { istBeweglich } from "./abschreibung";
import { restwertNachAbgang } from "./bewegliche";
import type { Zeitraum } from "@/lib/zeitraum";
import { MELDUNG_RUECKLAGE_UNBEKANNT, type HausgeldAngabe, type RuecklageErgebnis } from "./ruecklage";
import { letztesJahr, offenNach } from "./verteilung";
import type { Ort, ReportAbschreibung, VerteilteBuchung } from "./zusatz";

export type PruefArt =
  | "ruecklageUnbekannt"
  | "ruecklageVorlaeufig"
  | "ruecklageHoeher"
  | "afaFehlt"
  | "anschaffungsnah"
  | "verbilligt"
  | "verteilungsrest"
  | "tilgung"
  | "grundsteuerAbweichung"
  | "abgangRestwert";

export interface PruefPunkt extends Ort {
  art: PruefArt;
  /** Bereich (Einheit oder Objekt) */
  titel: string;
  text: string;
  fundstelle: string | null;
  /** Regel 1: Jahr für das Feld „geplante Zuführung laut Wirtschaftsplan“ und der eingetragene Wert */
  jahr?: number;
  plan?: { cent: number; version: number } | null;
  /** Regel 5: Aktion „Rest in diesem Jahr ansetzen“ */
  rest?: { buchungId: string; version: number; offenCent: number; /** Jahr der Zahlung (Rückfrage „schon erklärt?“) */ zahlJahr: number };
  /** Regel 2: Version der Einheit für „Bewusst ohne Abschreibung“ (Paket „hinweise“) */
  einheitVersion?: number;
}

export interface Mietvergleich {
  kaltmieteMonatCent: number;
  vergleichMonatCent: number;
  /** Basis der Vergleichsmiete (Mittelwert, ohne Mittelwert der Oberwert) */
  basis: "mittelwert" | "oberwert";
}

export interface PruefWohnung {
  id: string;
  titel: string;
  wohnobjektId: string;
  vermietetImJahr: boolean;
  selbstnutzungen: readonly Zeitraum[];
  /** Regel 4: niedrigste Kaltmiete eines Mietverhältnisses im Jahr gegen die Vergleichsmiete; null = nichts erfasst */
  mietvergleich: Mietvergleich | null;
  /** Regel 2 (Paket „hinweise“): bewusst ohne Abschreibung; Version der Einheit für die Aktion im Report */
  ohneAbschreibung?: boolean;
  version?: number;
}

export interface PruefInstandhaltung extends Ort {
  betragCent: number;
  datum: Date;
}

export interface PruefEingabe {
  jahr: number;
  wohnungen: readonly PruefWohnung[];
  objekte: readonly { id: string; name: string }[];
  abschreibungen: readonly ReportAbschreibung[];
  ruecklage: ReadonlyMap<string, RuecklageErgebnis>;
  /** Regel 1: eingetragene Wirtschaftspläne (zum Ändern) */
  hausgeld?: readonly HausgeldAngabe[];
  /** Regel 3: Instandhaltungen (Ausgaben) aus dem Jahr und den drei Jahren davor */
  instandhaltung: readonly PruefInstandhaltung[];
  /** Regel 5: verteilte Instandhaltungen (Jahr und Vorjahre) */
  verteilt: readonly VerteilteBuchung[];
  /** Regel 6: Zahl der gezählten Tilgungs-Buchungen je Bereich-Titel */
  tilgung: readonly { titel: string; ort: Ort }[];
  /** Regel 7: je Einheit mit erfasster Grundsteuer und Grundsteuer-Buchungen im Jahr */
  grundsteuer?: readonly { wohnungId: string; erfasstCent: number; anteiligCent: number; gebuchtCent: number }[];
}

export const FUNDSTELLE = {
  ruecklage: "BFH, Urteil vom 14.01.2025, IX R 19/24",
  afa: "§ 9 Abs. 1 Satz 3 Nr. 7, § 7 Abs. 4 EStG",
  anschaffungsnah: "§ 6 Abs. 1 Nr. 1a EStG",
  verbilligt: "§ 21 Abs. 2 EStG",
  verteilung: "§ 82b EStDV",
  abgang: "§ 7 Abs. 1 Satz 7 EStG",
} as const;

/** Regel 4: Kaltmiete unter 66 % der Vergleichsmiete (exakt ohne Rundung). */
export function unter66Prozent(m: Mietvergleich): boolean {
  return m.vergleichMonatCent > 0 && m.kaltmieteMonatCent * 100 < m.vergleichMonatCent * 66;
}

export function pruefPunkte(e: PruefEingabe): PruefPunkt[] {
  const punkte: PruefPunkt[] = [];
  const gebaeude = e.abschreibungen.filter((r) => !istBeweglich(r));
  const titelWohnung = new Map(e.wohnungen.map((w) => [w.id, w.titel]));
  const titelObjekt = new Map(e.objekte.map((o) => [o.id, o.name]));
  const titelVon = (o: Ort) => (o.wohnungId ? titelWohnung.get(o.wohnungId) : o.wohnobjektId ? titelObjekt.get(o.wohnobjektId) : undefined) ?? "";
  const einheitenJe = new Map<string, PruefWohnung[]>();
  for (const w of e.wohnungen) einheitenJe.set(w.wohnobjektId, [...(einheitenJe.get(w.wohnobjektId) ?? []), w]);
  const objektVon = new Map(e.wohnungen.map((w) => [w.id, w.wohnobjektId]));

  // Regel 1
  const planJe = new Map((e.hausgeld ?? []).filter((h) => h.planCent !== null).map((h) => [h.wohnungId, { cent: h.planCent as number, version: h.planVersion ?? 1 }]));
  for (const [wohnungId, r] of e.ruecklage) {
    const ort = { wohnungId, wohnobjektId: null };
    const titel = titelWohnung.get(wohnungId) ?? "";
    if (r.quelle === "unbekannt") {
      punkte.push({ art: "ruecklageUnbekannt", ...ort, titel, text: MELDUNG_RUECKLAGE_UNBEKANNT, fundstelle: FUNDSTELLE.ruecklage, jahr: e.jahr, plan: null });
    } else if (r.quelle === "plan" || r.quelle === "kontoauszug") {
      punkte.push({
        art: "ruecklageVorlaeufig",
        ...ort,
        titel,
        text:
          r.quelle === "plan"
            ? "Zuführung zur Rücklage vorläufig laut Wirtschaftsplan abgezogen – sobald die Hausgeld-Abrechnung vorliegt, bitte ihre Zahlen eintragen."
            : r.unvollstaendig
              ? `Rücklagenanteil nur für ${r.unvollstaendig.mit} von ${r.unvollstaendig.von} Hausgeld-Zahlungen bekannt (${euroText(r.abzugCent)}) – Abrechnung der Hausverwaltung erfassen oder Wert laut Wirtschaftsplan eintragen.`
              : "Zuführung zur Rücklage vorläufig aus den Hausgeld-Zahlungen laut Kontoauszug abgezogen – sobald die Hausgeld-Abrechnung vorliegt, bitte ihre Zahlen eintragen.",
        fundstelle: FUNDSTELLE.ruecklage,
        jahr: e.jahr,
        plan: planJe.get(wohnungId) ?? null,
      });
    }
    if (r.hoeherAlsHausgeld) {
      punkte.push({
        art: "ruecklageHoeher",
        ...ort,
        titel,
        text: "Die Zuführung zur Rücklage ist höher als das gebuchte Hausgeld des Jahres – bitte Buchungen und Abrechnung prüfen.",
        fundstelle: FUNDSTELLE.ruecklage,
      });
    }
  }

  // Regel 2
  const mitReihe = new Set(gebaeude.map((r) => r.wohnungId ?? r.wohnobjektId));
  for (const w of e.wohnungen) {
    if (!w.vermietetImJahr || w.ohneAbschreibung || mitReihe.has(w.id) || mitReihe.has(w.wohnobjektId)) continue;
    punkte.push({
      art: "afaFehlt",
      wohnungId: w.id,
      wohnobjektId: null,
      titel: w.titel,
      text: "Vermietet, aber keine Abschreibung erfasst – bitte an der Einheit (oder am Objekt) eine Abschreibungsreihe anlegen.",
      fundstelle: FUNDSTELLE.afa,
      ...(w.version !== undefined ? { einheitVersion: w.version } : {}),
    });
  }

  // Regel 3
  const fruehesteJe = new Map<string, ReportAbschreibung>();
  for (const r of gebaeude) {
    const k = (r.wohnungId ?? r.wohnobjektId) as string;
    const bisher = fruehesteJe.get(k);
    if (!bisher || r.beginn.getTime() < bisher.beginn.getTime()) fruehesteJe.set(k, r);
  }
  const jahresende = Date.UTC(e.jahr, 11, 31);
  for (const r of fruehesteJe.values()) {
    const ende = plusJahre(r.beginn, 3);
    if (e.jahr < r.beginn.getUTCFullYear() || e.jahr > ende.getUTCFullYear()) continue;
    const imBereich = (b: Ort) => {
      if (r.wohnungId) {
        if (b.wohnungId === r.wohnungId) return true;
        const objekt = objektVon.get(r.wohnungId);
        return !b.wohnungId && b.wohnobjektId === objekt && (einheitenJe.get(objekt)?.length ?? 0) === 1;
      }
      return b.wohnobjektId === r.wohnobjektId || (b.wohnungId !== null && objektVon.get(b.wohnungId) === r.wohnobjektId);
    };
    const summe = e.instandhaltung
      .filter((b) => imBereich(b) && b.datum.getTime() >= r.beginn.getTime() && b.datum.getTime() < ende.getTime() && b.datum.getTime() <= jahresende)
      .reduce((s, b) => s + b.betragCent, 0);
    const netto = nettoAusBrutto(summe);
    if (!ueberAnschaffungsnaherGrenze(netto, r.bemessungCent)) continue;
    punkte.push({
      art: "anschaffungsnah",
      wohnungId: r.wohnungId,
      wohnobjektId: r.wohnobjektId,
      titel: titelVon(r),
      text:
        `Instandhaltung seit ${formatiereDatum(r.beginn)} netto ${euroText(netto)} (brutto ${euroText(summe)}, Annahme 19 % Umsatzsteuer) ` +
        `liegt über 15 % der Bemessungsgrundlage ${euroText(r.bemessungCent)} – möglicherweise anschaffungsnahe Herstellungskosten, ` +
        `die nur über die Abschreibung wirken. Die App bucht nichts um.`,
      fundstelle: FUNDSTELLE.anschaffungsnah,
    });
  }

  // Regel 4
  for (const w of e.wohnungen) {
    if (!w.mietvergleich || !unter66Prozent(w.mietvergleich)) continue;
    const m = w.mietvergleich;
    const bp = Math.floor((m.kaltmieteMonatCent * 10_000) / m.vergleichMonatCent);
    punkte.push({
      art: "verbilligt",
      wohnungId: w.id,
      wohnobjektId: null,
      titel: w.titel,
      text:
        `Kaltmiete ${euroText(m.kaltmieteMonatCent)} im Monat ist ${formatiereBp(bp, "ohneNullen")} der Vergleichsmiete ` +
        `${euroText(m.vergleichMonatCent)} (${m.basis === "mittelwert" ? "Mittelwert" : "Oberwert"} der erfassten Spanne) – unter 66 % kann der ` +
        `Abzug der Werbungskosten gekürzt werden. Die App rechnet das nicht.`,
      fundstelle: FUNDSTELLE.verbilligt,
    });
  }

  // Regel 5
  const endeImJahr = (o: Ort): string | null => {
    const objekt = o.wohnungId ? objektVon.get(o.wohnungId) : o.wohnobjektId;
    for (const r of gebaeude) {
      const passt = r.wohnungId ? r.wohnungId === o.wohnungId : r.wohnobjektId === objekt;
      if (passt && r.ende && r.ende.getUTCFullYear() === e.jahr) return `Ende der Abschreibung „${r.bezeichnung}“ am ${formatiereDatum(r.ende)}`;
    }
    const einheit = o.wohnungId ?? ((objekt && einheitenJe.get(objekt)?.length === 1 ? einheitenJe.get(objekt)![0].id : null) as string | null);
    const w = e.wohnungen.find((x) => x.id === einheit);
    const s = w?.selbstnutzungen.find((z) => z.beginn.getUTCFullYear() === e.jahr);
    return s ? `Selbstnutzung ab ${formatiereDatum(s.beginn)}` : null;
  };
  for (const b of e.verteilt) {
    const v = { betragCent: b.betragCent, zahlJahr: jahrVon(b.datum), jahre: b.verteilungJahre, restAnsetzenJahr: b.restAnsetzenJahr };
    if (v.zahlJahr > e.jahr || letztesJahr(v) <= e.jahr || b.restAnsetzenJahr !== null) continue;
    const anlass = endeImJahr(b);
    if (!anlass) continue;
    const offen = offenNach(v, e.jahr);
    punkte.push({
      art: "verteilungsrest",
      wohnungId: b.wohnungId,
      wohnobjektId: b.wohnobjektId,
      titel: titelVon(b),
      text:
        `${anlass}: Von „${b.beschreibung ?? "Instandhaltung"}“ (${euroText(b.betragCent)} aus ${v.zahlJahr}, verteilt auf ${v.jahre} Jahre) ` +
        `sind nach ${e.jahr} noch ${euroText(offen)} offen. Endet die Vermietung, ist der Rest in diesem Jahr abzusetzen – die App setzt ihn nur auf Ihre Entscheidung an.`,
      fundstelle: FUNDSTELLE.verteilung,
      rest: { buchungId: b.id, version: b.version, offenCent: offen, zahlJahr: v.zahlJahr },
    });
  }

  // Regel 6
  for (const t of e.tilgung) {
    punkte.push({
      art: "tilgung",
      ...t.ort,
      titel: t.titel,
      text: "Eine Tilgung ist als steuerrelevant markiert und steht unter „Sonstige Werbungskosten“ – Tilgung ist keine Werbungskost; bitte den Haken prüfen.",
      fundstelle: null,
    });
  }
  // Regel 7
  for (const g of e.grundsteuer ?? []) {
    if (g.gebuchtCent === g.erfasstCent || g.gebuchtCent === g.anteiligCent) continue;
    punkte.push({
      art: "grundsteuerAbweichung",
      wohnungId: g.wohnungId,
      wohnobjektId: null,
      titel: titelWohnung.get(g.wohnungId) ?? "",
      text: `${euroText(g.gebuchtCent)} gebucht, ${euroText(g.erfasstCent)} erfasst – fehlen Raten? Gezählt werden die Buchungen; bitte die Grundsteuer-Buchungen der Einheit prüfen.`,
      fundstelle: null,
    });
  }
  // Regel 8
  for (const r of e.abschreibungen) {
    if (r.ende?.getUTCFullYear() !== e.jahr) continue;
    const rest = restwertNachAbgang(r);
    if (!rest) continue;
    punkte.push({
      art: "abgangRestwert",
      wohnungId: r.wohnungId,
      wohnobjektId: r.wohnobjektId,
      titel: titelVon(r),
      text:
        `„${r.bezeichnung}“ ist am ${formatiereDatum(r.ende)} abgegangen und noch nicht voll abgeschrieben: Restwert ${euroText(rest)}. ` +
        `Die App setzt ihn nicht ab – ob er abziehbar ist (z. B. weil der Gegenstand unbrauchbar wurde), bitte klären.`,
      fundstelle: FUNDSTELLE.abgang,
    });
  }
  return punkte;
}
