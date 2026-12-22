// Annahmen und Hinweise des Kaufrechners als kurze deutsche Sätze.
//
// Regeln:
// - Annahmen ohne das Präfix „So gerechnet:“ (setzt die Oberfläche davor); je Gruppe ein Satz. Gruppen, die für die
//   Nutzung nicht gelten (z. B. Vermietung bei Eigennutzung), bleiben leer.
// - Hinweise nur, wenn etwas fehlt, unsicher ist oder auffällt; Beträge als „1.234,56 €“, Sätze als „3,5 %“.

import { AFA_STAND, afaRegel } from "./afa";
import type { Eingaben, ObjektRahmen, SzenarioNutzung } from "./eingaben";
import { bundeslandZu, GRUNDERWERBSTEUER_STAND } from "./grunderwerbsteuer";
import { euro, prozent } from "./rechnen";
import type { MieteVergleich } from "./miete-vergleich";
import type { Ergebnis, Finanzierung, Gesamtkosten, Vermietung } from "./typen";

export function annahmenFuer(nutzung: SzenarioNutzung): Ergebnis["annahmen"] {
  const vermietung = nutzung === "VERMIETUNG";
  return {
    kosten:
      "Grunderwerbsteuer, Notar/Grundbuch und Makler als Prozentsatz vom Kaufpreis, je Posten auf den Cent gerundet; Gesamtkosten = Kaufpreis + Nebenkosten + Anfangsinvestition.",
    finanzierung:
      "Monatliche Raten, Zinsen je Monat auf den Cent gerundet, nach der Zinsbindung mit dem Anschlusszins (ohne Angabe Sollzins + 1 Prozentpunkt) und gleicher Rate weiter; Sondertilgung am Ende jedes Darlehensjahres, nur während der Zinsbindung.",
    vermietung: vermietung
      ? "Erstes volles Jahr ohne Steigerung (die Steigerung wirkt erst ab Jahr 2); Überschuss ohne Sondertilgung, da freiwillig; die Rücklage mindert den Überschuss, ist steuerlich aber erst bei Verwendung abziehbar; Steuerwirkung mit dem Grenzsteuersatz, ohne Solidaritätszuschlag und Kirchensteuer."
      : "",
    eigennutzung: vermietung
      ? ""
      : "Belastung = durchschnittliche Rate im ersten Jahr + laufende Kosten; getilgt ohne Wertsteigerung und ohne Eigenkapital; bei Eigennutzung keine Abschreibung und kein Abzug von Schuldzinsen; Handwerkerleistungen und haushaltsnahe Dienstleistungen können nach § 35a EStG teilweise von der Steuer abziehbar sein.",
    umkehr: vermietung
      ? "Nötige Miete auf den Cent genau, bei der der Überschuss je Monat nicht negativ ist; höchster Kaufpreis auf den Cent genau bei gleichem Eigenkapital und gleichen Konditionen, Nebenkosten mit gleichen Sätzen, Investition und sonstige Kosten fest, der Rest über Darlehen 1."
      : "",
    stresstest: vermietung
      ? "Jede Variante ändert genau eine Annahme: Anschlusszins aller Darlehen + 2 Prozentpunkte, 3 Monatsmieten Leerstand statt des Mietausfall-Satzes, doppelte Instandhaltungsrücklage."
      : "Anschlusszins aller Darlehen + 2 Prozentpunkte, sonst alles gleich.",
    miete: vermietung
      ? "Vergleichsmiete = Mittelwert der Spanne, ohne Mittelwert der Oberwert; Mietpreisbremse: Vergleichsmiete + 10 % oder höhere Vormiete (§§ 556d–556f BGB); Kappungsgrenze: je Runde höchstens + 20 % bzw. 15 % und nie über die Vergleichsmiete (§ 558 BGB), erste Erhöhung frühestens 15 Monate nach Beginn bzw. letzter Erhöhung, weitere Runden alle drei Jahre, Vergleichsmiete gleichbleibend. Überschlag, keine Rechtsberatung."
      : "",
    sanierung: vermietung
      ? "15-Prozent-Grenze: Anschaffungskosten des Gebäudes = (Kaufpreis + Nebenkosten) × Gebäudeanteil; geplante Ausgaben der ersten drei Jahre ohne Umsatzsteuer (brutto / 1,19, wenn nicht als netto markiert); darüber gehen sie in die Abschreibung, darunter sind sie im Jahr der Zahlung sofort abziehbar. Mittelfristige Maßnahmen auf Wunsch über 10 Jahre als Zuschlag zur Rücklage je m². Überschlag, keine Steuerberatung."
      : "Mittelfristige Maßnahmen auf Wunsch über 10 Jahre (120 Monate) als zusätzliche laufende Kosten.",
  };
}

/** Hinweise zur Sanierung (Paket „kauf3“). */
export function sanierungHinweise(eingaben: Eingaben, rahmen: ObjektRahmen, vermietet: boolean): string[] {
  const san = eingaben.sanierung;
  const hinweise: string[] = [];
  if (vermietet && san.mittelfristigInRuecklage && san.mittelfristigCent > 0 && !rahmen.wohnflaecheHundertstelQm) {
    hinweise.push("Wohnfläche fehlt: Die mittelfristigen Maßnahmen lassen sich nicht je m² in die Rücklage umrechnen.");
  }
  if (vermietet && san.weitereDreiJahreCent > 0) {
    hinweise.push("Die weiteren Ausgaben der Jahre 2 und 3 zählen zur 15-Prozent-Grenze, wirken steuerlich aber erst im Jahr der Zahlung (nicht im ersten Jahr gerechnet).");
  }
  return hinweise;
}

export function hinweiseFuer(
  rahmen: ObjektRahmen,
  kosten: Gesamtkosten,
  finanzierung: Finanzierung,
  vermietung: Vermietung | null,
  eingaben?: Eingaben,
): string[] {
  const hinweise: string[] = [];
  const nk = kosten.nebenkosten;
  if (nk.grunderwerbsteuerVorgabe) {
    const land = bundeslandZu(rahmen.bundesland);
    if (!land) {
      hinweise.push(`Bundesland unbekannt: Grunderwerbsteuer mit ${prozent(nk.grunderwerbsteuerBp)} angenommen.`);
    } else if (!land.sicher) {
      hinweise.push(
        `Grunderwerbsteuer ${land.name} (${prozent(land.satzBp)}, Stand ${GRUNDERWERBSTEUER_STAND}) bitte prüfen – der Satz hat sich möglicherweise geändert.`,
      );
    }
  }
  if (kosten.differenzCent < 0) {
    hinweise.push(`Finanzierungslücke: Eigenkapital und Darlehen decken die Gesamtkosten um ${euro(-kosten.differenzCent)} nicht.`);
  } else if (kosten.differenzCent > 0) {
    hinweise.push(`Überdeckung: Eigenkapital und Darlehen übersteigen die Gesamtkosten um ${euro(kosten.differenzCent)}.`);
  }
  for (const d of finanzierung.darlehen) {
    if (d.laufzeit.status === "nie") {
      hinweise.push(
        `${d.name} wird nie getilgt: Die Rate deckt die Zinsen nicht. Zinsen gesamt bis zum Ende der Zinsbindung + 30 Jahre gerechnet.`,
      );
    } else if (d.laufzeit.status === "zu-lang") {
      hinweise.push(`${d.name} ist nach 100 Jahren noch nicht getilgt. Zinsen gesamt über 100 Jahre gerechnet.`);
    }
  }
  if (vermietung) {
    if (vermietung.ruecklageOhneFlaeche) {
      hinweise.push("Wohnfläche fehlt: Instandhaltungsrücklage mit 0 gerechnet.");
    }
    if (vermietung.afaVorgabe && !afaRegel(rahmen.baujahr)) {
      hinweise.push(`Baujahr unbekannt: Abschreibung mit ${prozent(vermietung.afaBp)} angenommen (§ 7 Abs. 4 EStG, Stand ${AFA_STAND}).`);
    }
    if (kosten.investitionCent > 0 && !vermietung.investitionAnschaffungsnah && !eingaben?.sanierung.erhaltungImErstenJahr) {
      hinweise.push(
        "Die Anfangsinvestition liegt unter der 15-Prozent-Grenze und ist darum nicht in der Abschreibung: Als Erhaltungsaufwand mindert sie die Steuer im Jahr der Zahlung (Option „im ersten Jahr abziehen“).",
      );
    }
  }
  return hinweise;
}

/** Hinweise zur Miete im Vergleich (Paket „kauf2“): Bremse ohne Vergleichsmiete, Miete über der zulässigen. */
export function mieteHinweise(m: MieteVergleich | null, rahmen: ObjektRahmen): string[] {
  const hinweise: string[] = [];
  if (!m) {
    if (rahmen.mietpreisbremse) hinweise.push("Mietpreisbremse eingetragen, aber keine Vergleichsmiete: Die zulässige Miete lässt sich nicht prüfen.");
    return hinweise;
  }
  if (m.flaecheHundertstelQm === null) hinweise.push("Wohnfläche fehlt: Miete und Vergleichsmiete lassen sich nicht je m² vergleichen.");
  if (m.ueberZulaessigCent !== null) {
    hinweise.push(`Die geplante Kaltmiete liegt ${euro(m.ueberZulaessigCent)} über der nach der Mietpreisbremse zulässigen Miete.`);
  }
  return hinweise;
}
