// „Was steht an“ auf der Übersicht des Mietverhältnisses (Paket „mietreiter“): was offen ist und wohin es führt. Reine Funktion; die
// Zustände selbst rechnen die Fachregeln (Mahnwesen, Kaution, Kündigung, Nebenkostenfrist, Vertrag, Mieterhöhung), hier entstehen nur
// Zeilen. Dringendes zuerst, sonst in fester Reihenfolge.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { AuszugSchritt } from "@/lib/kuendigung/aufgaben";
import { VON_GENITIV, type KuendigungVon } from "@/lib/kuendigung/regeln";
import { MAHN_ART_TEXT, type MahnArt } from "@/lib/mahnwesen/regeln";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";

export type PunktTon = "neutral" | "warnung" | "fehler";

export interface OffenerPunkt {
  schluessel: string;
  titel: string;
  text: string | null;
  href: string;
  ton: PunktTon;
  /** Abzeichen rechts */
  marke: string | null;
}

export interface PunkteDaten {
  id: string;
  ende: Date | null;
  konto: { rueckstandCent: number; rueckstandSeit: Date | null } | null;
  /** Schreiben, neueste zuerst */
  mahnungen: readonly { art: MahnArt; datum: Date; fristBis: Date; erledigtAm: Date | null }[];
  kuendigungen: readonly { von: KuendigungVon; status: string; mietende: Date | null }[];
  kaution: { rueckstand: { offenCent: number; seit: Date } | null; nochAbzurechnen: boolean; verjaehrungBis: Date | null };
  /** offene Nebenkostenabrechnung des abgelaufenen Jahres */
  frist: { jahr: number; frist: Date; ampel: "gruen" | "gelb" | "rot"; abrechnungId: string | null } | null;
  /** offene Mieterhöhungen mit ihrem Zustand als Text */
  erhoehungen: readonly { titel: string; zustand: string; dringend: boolean }[];
  /** Erinnerung zum Mietvertrag */
  vertrag: "fehlt" | "verknuepfen" | null;
  wohnungsgeberFrist: Date | null;
}

export function offenePunkte(d: PunkteDaten, heute: Date): OffenerPunkt[] {
  const punkte: OffenerPunkt[] = [];
  const dazu = (schluessel: string, titel: string, text: string | null, href: string, ton: PunktTon = "neutral", marke: string | null = null) => punkte.push({ schluessel, titel, text, href, ton, marke });
  const zu = (abschnitt: Parameters<typeof mvAbschnittHref>[1]) => mvAbschnittHref(d.id, abschnitt);

  if (d.konto && d.konto.rueckstandCent > 0) dazu("rueckstand", `Mietrückstand ${euroText(d.konto.rueckstandCent)}`, `offen seit ${formatiereDatum(d.konto.rueckstandSeit)}`, zu("mietkonto"), "fehler", "Rückstand");
  const mahnung = d.mahnungen.find((m) => !m.erledigtAm);
  if (mahnung) {
    const vorbei = mahnung.fristBis.getTime() < heute.getTime();
    dazu("mahnung", `${MAHN_ART_TEXT[mahnung.art]} vom ${formatiereDatum(mahnung.datum)}`, `Frist ${formatiereDatum(mahnung.fristBis)}`, zu("mahnungen"), vorbei ? "fehler" : "warnung", vorbei ? "Frist abgelaufen" : "offen");
  }

  for (const k of d.kuendigungen.filter((x) => x.status === "ERFASST")) {
    dazu(`kuendigung-${k.von}`, `Kündigung ${VON_GENITIV[k.von]} noch nicht bestätigt`, k.mietende ? `Mietende wäre der ${formatiereDatum(k.mietende)}` : "Mietende bitte festlegen", zu("kuendigung"), "warnung", "erfasst");
  }
  if (d.ende && d.ende.getTime() >= heute.getTime()) dazu("ende", `Mietverhältnis endet am ${formatiereDatum(d.ende)}`, "Kündigung und Auszug", zu("kuendigung"));

  if (d.frist) {
    const vorbei = d.frist.frist.getTime() < heute.getTime();
    dazu(
      "nebenkosten",
      `Nebenkostenabrechnung ${d.frist.jahr} noch nicht versendet`,
      `Frist ${formatiereDatum(d.frist.frist)}${d.frist.abrechnungId ? " · Entwurf besteht" : ""}`,
      zu("abrechnungen"),
      d.frist.ampel === "rot" ? "fehler" : d.frist.ampel === "gelb" ? "warnung" : "neutral",
      vorbei ? "abgelaufen" : null,
    );
  }

  if (d.kaution.rueckstand) dazu("kaution-offen", "Kaution nicht vollständig eingegangen", `${euroText(d.kaution.rueckstand.offenCent)} offen seit ${formatiereDatum(d.kaution.rueckstand.seit)}`, zu("kaution"), "warnung");
  if (d.kaution.nochAbzurechnen) dazu("kaution-abrechnen", "Kaution noch nicht abgerechnet", d.kaution.verjaehrungBis ? `Ersatzansprüche verjähren am ${formatiereDatum(d.kaution.verjaehrungBis)}` : null, zu("kaution"), "warnung");
  d.erhoehungen.forEach((e, i) => dazu(`erhoehung-${i}`, e.titel, e.zustand, zu("mietanpassung"), e.dringend ? "warnung" : "neutral"));
  if (d.vertrag) dazu("vertrag", d.vertrag === "fehlt" ? "Mietvertrag noch nicht unterschrieben" : "Unterschriebenes Exemplar verknüpfen?", d.vertrag === "fehlt" ? "unterschriebenes Exemplar anhängen" : "später abgelegtes Dokument „Mietvertrag“ gefunden", zu("mietvertrag"));
  if (d.wohnungsgeberFrist) {
    const vorbei = d.wohnungsgeberFrist.getTime() < heute.getTime();
    dazu("wohnungsgeber", "Wohnungsgeberbestätigung ausstellen", `Frist ${formatiereDatum(d.wohnungsgeberFrist)}`, zu("wohnungsgeber"), vorbei ? "fehler" : "warnung", vorbei ? "Frist abgelaufen" : null);
  }
  return dringendesZuerst(punkte);
}

type Teil<T, K extends keyof T> = Pick<T, K> & Partial<T>;
/** Was `doppelteAufgaben` aus den Daten der Karte braucht; die Erinnerungen kennen nur diese Felder. */
export interface AnlassDaten {
  wohnungsgeberFrist: Date | null;
  kaution: Teil<PunkteDaten["kaution"], "nochAbzurechnen">;
  frist: Teil<NonNullable<PunkteDaten["frist"]>, "frist"> | null;
}

/**
 * Aufgaben, die die App zum Einzug und Auszug selbst anlegt und die denselben Anlass haben wie eine Zeile von `offenePunkte`. Die Zeile
 * mit der gerechneten Frist hat Vorrang; die Aufgabe bleibt in der Aufgabenliste. Ist die Zeile weg (z. B. Frist nicht mehr bekannt),
 * steht die Aufgabe wieder da. Bei den Nebenkosten nur mit demselben Termin: Sonst geht es um ein anderes Jahr.
 * Einzige Stelle für diese Zuordnung; auch die Seite „Was steht an“, die Glocke und die Wochenübersicht fragen sie
 * (`src/server/erinnerungen/doppelte.ts`), die Startseite über `doppelteZuFristen`.
 */
export function doppelteAufgaben(d: AnlassDaten): (({ einzugSchritt: string } | { auszugSchritt: AuszugSchritt }) & { faelligAm?: Date })[] {
  return [
    ...(d.wohnungsgeberFrist ? [{ einzugSchritt: WGB_SCHRITT }] : []),
    ...(d.kaution.nochAbzurechnen ? [{ auszugSchritt: "KAUTION" as const }] : []),
    ...(d.frist ? [{ auszugSchritt: "NEBENKOSTEN" as const, faelligAm: d.frist.frist }] : []),
  ];
}

/** Dasselbe für eine Liste von Nebenkostenfristen mehrerer Mietverhältnisse (Startseite: Karte der Fristen neben der Karte der Aufgaben). */
export function doppelteZuFristen(fristen: readonly { mietverhaeltnisId: string; frist: Date }[]) {
  return fristen.flatMap(({ mietverhaeltnisId, frist }) => doppelteAufgaben({ wohnungsgeberFrist: null, kaution: { nochAbzurechnen: false }, frist: { frist } }).map((a) => ({ ...a, mietverhaeltnisId })));
}

const RANG: Record<PunktTon, number> = { fehler: 0, warnung: 1, neutral: 2 };

/** Stabil nach Dringlichkeit; auch für Zeilen aus Schäden und Aufgaben. */
export function dringendesZuerst<T extends { ton: PunktTon }>(punkte: readonly T[]): T[] {
  return [...punkte].sort((a, b) => RANG[a.ton] - RANG[b.ton]);
}
