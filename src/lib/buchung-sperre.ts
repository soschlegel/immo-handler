// Sperre gebundener Buchungen (Paket „sperre“, Entscheidung des Eigentümers vom 23.12.2026: „sperren mit Erklärung“).
// Eine Stelle für Löschen, Ändern und Zurücknehmen im Kontoabgleich (Dienste) und für die Buchungsliste (gebündelt je
// Seite, `src/server/dienste/buchung-sperre.ts`). Reine Funktionen; die Bedingungen für die Datenbank stehen unten.
//
// Regeln:
// 1. Abrechnung: Eine Buchung ist an eine Nebenkostenabrechnung im Status „versendet“ oder „erledigt“ gebunden, wenn
//    (a) ein Posten der Abrechnung aus ihr stammt (Herkunft `Abrechnungsposten.buchungId`, „übernommen“),
//    (b) ein Posten der Hauskosten aus ihr stammt, aus dem ein Posten der Abrechnung stammt (Mehrparteienhaus:
//        `Hauskostenposten.buchungId` → `Abrechnungsposten.hauskostenpostenId`), oder
//    (c) die Abrechnung gegen die tatsächlich gezahlten Vorauszahlungen rechnet (Grundlage „gezahlt“) und die Buchung
//        eine davon ist: Einnahme „Nebenkosten-Vorauszahlung“ am Mietverhältnis der Abrechnung mit Datum in der
//        Mietzeit des Abrechnungszeitraums (dieselbe Auswahl wie `ladeNebenkostenKontext`), und zwar der Mietzeit, wie
//        sie beim Versenden galt (Regel 7).
//    Nicht gebunden: Abrechnungen im Entwurf oder „erhalten“; Hausgeld-Abrechnungen (kommen von der WEG und gehen an
//    niemanden); Vorauszahlungen bei Grundlage „Soll“, „eigener Betrag“ oder älteren Abrechnungen ohne Grundlage (der
//    Betrag stammt nicht aus den Buchungen); Zahlungen einer Nachzahlung bzw. Erstattung (Kategorie
//    Nebenkostenabrechnung): Das Mietkonto verrechnet sie mit den Ergebnissen, die Abrechnung enthält sie nicht.
//    Beispiel: Abrechnung 2025 für Erika Muster versendet, Grundlage „gezahlt“, Mietzeit ganzes Jahr → die Vorauszahlung
//    vom 03.03.2025 ist gebunden, die vom 03.01.2026 nicht; im Entwurf ist keine gebunden.
// 2. Verteilung: Erhaltungsaufwand, der steuerlich auf mehrere Jahre verteilt ist (§ 82b EStDV, `verteilungJahre`),
//    ist gesperrt, sobald das erste Jahr der Verteilung (das Jahr der Zahlung) abgelaufen ist: Jahr der Zahlung kleiner
//    als das laufende Jahr (Kalendertag in Deutschland). Begründung: Erst nach Ablauf des Jahres kann dessen Teil in
//    einer Steuererklärung stehen; ändert sich danach Betrag oder Datum, passen die Teile der Folgejahre nicht mehr zum
//    erklärten. Eine Verteilung, die im laufenden Jahr beginnt, sperrt nicht. Zeitraum im Text: Jahr der Zahlung bis
//    zum letzten Jahr (mit angesetztem Rest bis zu dessen Jahr).
//    Beispiel: 3.000,00 € am 10.05.2025 auf 3 Jahre, heute 23.12.2026 → gesperrt („2025–2027“); dieselbe Ausgabe am
//    10.05.2026 → nicht gesperrt (bis zum 31.12.2026).
// 3. Was gesperrt ist: Löschen, Zurücknehmen (eine vom Umsatz angelegte Buchung) und Ändern von Art, Kategorie, Betrag,
//    Datum, Mietverhältnis und „steuerrelevant“ (der Ort ist ohnehin fest). Frei bleiben Beschreibung, Beleg,
//    § 35a-Kennzeichen mit Lohnanteil (der Posten hat seine eigene Angabe), die Verteilung selbst (Weg zum Entsperren
//    nach Regel 2) und „Rest ansetzen“ – beide nach Ablauf des ersten Jahres nur mit Bestätigung (Regel 5).
// 4. Weg zum Entsperren (so gibt es ihn): Regel 1 – an der Abrechnung „Status ändern“ auf „Entwurf“ (oder „erhalten“):
//    Der Versandtag entfällt, ihr Ergebnis steht nicht mehr im Mietkonto, Posten und Vorauszahlungen sind wieder
//    bearbeitbar (`setzeAbrechnungsStatus`). Regel 2 – an der Buchung „Steuerlich verteilen“ auf „nicht verteilen“
//    (ein angesetzter Rest entfällt damit).
// 5. Bestätigung (Paket „sperre2“): Ist das Jahr der Zahlung abgelaufen, verlangt jede Änderung einer bestehenden
//    Verteilung (aufheben, andere Zahl der Jahre, Rest ansetzen oder zurücknehmen) eine ausdrückliche Bestätigung
//    (`verteilungBestaetigt`) – das erste Jahr kann schon erklärt sein. Im laufenden Jahr und beim erstmaligen Verteilen
//    nicht.
// 6. Hinweis statt Sperre (Paket „sperre2“): Stammt aus der Buchung ein Posten einer Abrechnung, die nicht fest ist, oder
//    ein Posten der Hauskosten, nennt die Rückfrage beim Löschen ihn; er bleibt mit Betrag stehen und verliert die
//    Herkunft.
// 7. Mietzeit beim Versand (Paket „kaution2“): Beim Versenden merkt sich die Abrechnung die Mietzeit in ihrem Zeitraum
//    (`versandMietzeitVon/Bis`); zurück auf Entwurf entfällt sie. Danach geänderte Mietzeiten lösen keine Bindung.
//    Beispiel: Abrechnung 2025 versendet, Zahlungen im Mai und Oktober 2025; Mietende nachträglich auf den 31.08.2025 → die
//    Zahlung vom Oktober bleibt gebunden. Umgekehrt: Ende war beim Versand der 30.06., Zahlung im Juli → nie gebunden, auch
//    wenn das Ende später entfällt. Fehlt die Angabe (vor Einführung versendet), ist sie unbekannt: Es gilt wie zuvor die
//    heutige Mietzeit, und die Oberfläche sagt das.
// 8. Rückfrage (Paket „kaution2“): Ändert sich Beginn oder Ende eines Mietverhältnisses und damit die Mietzeit im Zeitraum
//    einer versendeten oder erledigten Abrechnung, braucht das eine ausdrückliche Bestätigung (`mietzeitBestaetigt`); ihre
//    Zahlen bleiben stehen. Keine Rückfrage, wenn sich im Zeitraum nichts ändert oder die Änderung die Mietzeit beim Versand
//    wiederherstellt. Beispiel: Abrechnung 2025, Ende neu 31.08.2025 → Rückfrage; Ende neu 31.03.2026 → keine.
// 9. Abweichung (Paket „kaution2“): Rechnet eine versendete oder erledigte Abrechnung gegen die gezahlten Vorauszahlungen
//    und weicht deren heutige Summe (Mietzeit nach Regel 7) vom abgerechneten Betrag ab, gibt es einen Hinweis mit beiden
//    Zahlen und dem Weg – kein Verbot. Beispiel: abgerechnet gegen 200,00 €, 100,00 € vom 03.10. nachgetragen → „gezahlt
//    300,00 €“. Bei Grundlage „Soll“, „eigener Betrag“ oder ohne Grundlage kein Hinweis: Dort ist die Abweichung gewollt
//    bzw. steht als offene Miete im Mietkonto.

import { jahrVon } from "@/lib/belege/jahr";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { schnitt, type Zeitraum } from "@/lib/nebenkosten/zeit";

export const BINDENDE_STATUS = ["VERSENDET", "ERLEDIGT"] as const;
export type BindenderStatus = (typeof BINDENDE_STATUS)[number];

/** Bedingung für die Datenbank (Abrechnung): Regel 1 – eine Nebenkostenabrechnung, die bindet. */
export function bindendeAbrechnungBedingung() {
  return { art: "NEBENKOSTEN" as const, status: { in: [...BINDENDE_STATUS] as BindenderStatus[] } };
}

/** Bedingung für die Datenbank (Abrechnung): Regel 1 (c) – rechnet gegen die gezahlten Vorauszahlungen. */
export function vorauszahlungsAbrechnungBedingung(mietverhaeltnisIds: string[]) {
  return { ...bindendeAbrechnungBedingung(), vorauszahlungGrundlage: "GEZAHLT" as const, mietverhaeltnisId: { in: mietverhaeltnisIds } };
}

/** Bedingung für die Datenbank (Buchung): Regel 1 (a) und (b) – über die Herkunft eines Postens gebunden. */
export function herkunftGebundenBedingung() {
  const abrechnung = bindendeAbrechnungBedingung();
  return {
    OR: [{ abrechnungsposten: { some: { abrechnung } } }, { hauskostenposten: { some: { abrechnungsposten: { some: { abrechnung } } } } }],
  };
}

/** Regel 1 (c): Kandidat für gezahlte Vorauszahlungen? */
export function istVorauszahlung(b: { art: string; kategorie: string; mietverhaeltnisId: string | null }): boolean {
  return b.art === "EINNAHME" && b.kategorie === "NEBENKOSTEN_VORAUSZAHLUNG" && b.mietverhaeltnisId !== null;
}

export interface SperrBuchung {
  id: string;
  art: string;
  kategorie: string;
  datum: Date;
  mietverhaeltnisId: string | null;
  verteilungJahre: number | null;
  restAnsetzenJahr: number | null;
}

export interface BindendeAbrechnung {
  id: string;
  jahr: number;
  status: BindenderStatus;
  /** Mieter (nur, wenn die Abrechnung im Bereich liegt), sonst null */
  fuer: string | null;
  /** Verweis auf die Abrechnung (nur im Bereich) */
  href: string | null;
  /** Regel 1 (a)/(b): Buchungen, aus denen ein Posten stammt */
  herkunft: readonly string[];
  /** Regel 1 (c): Grundlage „gezahlt“ – Mietverhältnis und Mietzeit im Zeitraum */
  vorauszahlungen: { mietverhaeltnisId: string; von: Date; bis: Date } | null;
}

export type Sperre =
  | { grund: "abrechnung"; meldung: string; abrechnungId: string; href: string | null }
  | { grund: "verteilung"; meldung: string; von: number; bis: number };

/** Regel 1: die erste Abrechnung, an die die Buchung gebunden ist (oder null). */
export function abrechnungsBindung(b: SperrBuchung, abrechnungen: readonly BindendeAbrechnung[]): BindendeAbrechnung | null {
  for (const a of abrechnungen) {
    if (a.herkunft.includes(b.id)) return a;
    const v = a.vorauszahlungen;
    if (v && istVorauszahlung(b) && b.mietverhaeltnisId === v.mietverhaeltnisId && b.datum.getTime() >= v.von.getTime() && b.datum.getTime() <= v.bis.getTime()) return a;
  }
  return null;
}

/** Regel 2: Zeitraum der Verteilung, wenn ihr erstes Jahr abgelaufen ist (sonst null). */
export function verteilungsSperre(b: Pick<SperrBuchung, "datum" | "verteilungJahre" | "restAnsetzenJahr">, laufendesJahr: number): { von: number; bis: number } | null {
  if (!b.verteilungJahre || b.verteilungJahre < 2) return null;
  const von = jahrVon(b.datum);
  if (von >= laufendesJahr) return null;
  const letztes = von + b.verteilungJahre - 1;
  const bis = b.restAnsetzenJahr && b.restAnsetzenJahr > von && b.restAnsetzenJahr < letztes ? b.restAnsetzenJahr : letztes;
  return { von, bis };
}

/** Text Regel 1 (Grund und Weg). */
export function abrechnungsMeldung(a: Pick<BindendeAbrechnung, "jahr" | "status" | "fuer">): string {
  const zustand = a.status === "ERLEDIGT" ? "erledigten" : "versendeten";
  return `Diese Buchung steht in der ${zustand} Nebenkostenabrechnung ${a.jahr}${a.fuer ? ` für ${a.fuer}` : ""} – erst die Abrechnung auf „Entwurf“ zurücksetzen (an der Abrechnung „Status ändern“).`;
}

/** Text Regel 2 (Grund und Weg). */
export function verteilungsMeldung(v: { von: number; bis: number }): string {
  return `Diese Buchung ist steuerlich auf ${v.von}–${v.bis} verteilt, ${v.von} ist abgelaufen – erst die Verteilung aufheben (Buchung bearbeiten, „Steuerlich verteilen“ auf „nicht verteilen“).`;
}

/** Regeln 1 und 2: die Sperre der Buchung (Abrechnung zuerst) oder null. */
export function sperreVon(b: SperrBuchung, abrechnungen: readonly BindendeAbrechnung[], laufendesJahr: number): Sperre | null {
  const a = abrechnungsBindung(b, abrechnungen);
  if (a) return { grund: "abrechnung", meldung: abrechnungsMeldung(a), abrechnungId: a.id, href: a.href };
  const v = verteilungsSperre(b, laufendesJahr);
  if (v) return { grund: "verteilung", meldung: verteilungsMeldung(v), ...v };
  return null;
}

/** Regel 3: Felder, die bei einer gesperrten Buchung gleich bleiben müssen, mit Bezeichnung für die Meldung. */
export const GESPERRTE_FELDER = {
  art: "Art",
  kategorie: "Kategorie",
  betragCent: "Betrag",
  datum: "Datum",
  mietverhaeltnisId: "Mietverhältnis",
  steuerrelevant: "„steuerrelevant“",
} as const;

export type GesperrteWerte = { art: string; kategorie: string; betragCent: number; datum: Date; mietverhaeltnisId: string | null; steuerrelevant: boolean };

/** Regel 3: welche gesperrten Felder ändern sich (Bezeichnungen, leer = keins)? */
export function geaenderteGesperrteFelder(alt: GesperrteWerte, neu: GesperrteWerte): string[] {
  const gleich = (k: keyof GesperrteWerte) => (k === "datum" ? alt.datum.getTime() === neu.datum.getTime() : (alt[k] ?? null) === (neu[k] ?? null));
  return (Object.keys(GESPERRTE_FELDER) as (keyof GesperrteWerte)[]).filter((k) => !gleich(k)).map((k) => GESPERRTE_FELDER[k]);
}

/** Meldung beim Ändern: welche Felder und warum. */
export function aenderungsMeldung(felder: readonly string[], s: Sperre): string {
  const liste = felder.length === 1 ? felder[0] : `${felder.slice(0, -1).join(", ")} und ${felder[felder.length - 1]}`;
  return `${liste} ${felder.length === 1 ? "lässt" : "lassen"} sich nicht mehr ändern. ${s.meldung}`;
}

export type VerteilungsWerte = { verteilungJahre: number | null; restAnsetzenJahr: number | null };

/** Regel 5: Text der Rückfrage, wenn die Änderung der Verteilung eine Bestätigung braucht (sonst null). */
export function verteilungsRueckfrage(alt: VerteilungsWerte & { datum: Date }, neu: VerteilungsWerte, laufendesJahr: number): string | null {
  const seit = jahrVon(alt.datum);
  if (!alt.verteilungJahre || seit >= laufendesJahr) return null;
  if (alt.verteilungJahre === neu.verteilungJahre && alt.restAnsetzenJahr === neu.restAnsetzenJahr) return null;
  return verteilungsRueckfrageText(seit, neu.verteilungJahre === null);
}

/** Regel 5: der Text allein (auch für Dialoge, die nur ändern können, z. B. „Rest ansetzen“ im Steuer-Report). */
export function verteilungsRueckfrageText(seit: number, aufheben: boolean): string {
  return `Die Verteilung läuft seit ${seit}. Ist ${seit} schon erklärt? Dann ändert ${aufheben ? "das Aufheben" : "das"} die Zahlen der Folgejahre.`;
}

/** Regel 6: Herkunft, die beim Löschen verloren geht (`posten` null: außerhalb des Bereichs, dann ohne Bezeichnung). */
export type VerloreneHerkunft = { art: "abrechnung"; posten: string | null; jahr: number; status: string } | { art: "hauskosten"; posten: string | null; jahr: number };

/** Regel 6: Satz für die Rückfrage beim Löschen (nichts verloren = null). */
export function herkunftHinweis(liste: readonly VerloreneHerkunft[]): string | null {
  const teile = liste.map((h) => {
    const posten = h.posten === null ? "ein Posten" : `der Posten „${h.posten}“`;
    return h.art === "hauskosten" ? `${posten} der Hauskosten ${h.jahr}` : `${posten} der Nebenkostenabrechnung ${h.jahr} (${h.status === "ERHALTEN" ? "erhalten" : "Entwurf"})`;
  });
  if (teile.length === 0) return null;
  return teile.length === 1
    ? `Daraus stammt ${teile[0]}; er bleibt mit seinem Betrag stehen und verliert die Herkunft.`
    : `Daraus stammen ${teile.slice(0, -1).join(", ")} und ${teile[teile.length - 1]}; sie bleiben mit ihrem Betrag stehen und verlieren die Herkunft.`;
}

// ---------------------------------------------------------------------------------------------------------------
// Mietzeit beim Versand (Regeln 7 bis 9)
// ---------------------------------------------------------------------------------------------------------------

export interface VersandLage {
  zeitraumVon: Date;
  zeitraumBis: Date;
  versandMietzeitVon: Date | null;
  versandMietzeitBis: Date | null;
}
export interface Laufzeit {
  beginn: Date;
  ende: Date | null;
}

const heutigeMietzeit = (a: VersandLage, mv: Laufzeit) => schnitt({ von: a.zeitraumVon, bis: a.zeitraumBis }, mv);

/** Regel 7: Mietzeit, die für die Abrechnung zählt; `bekannt` = beim Versand gespeichert. Null: kein gemeinsamer Tag. */
export function bindendeMietzeit(a: VersandLage, mv: Laufzeit): (Zeitraum & { bekannt: boolean }) | null {
  if (a.versandMietzeitVon && a.versandMietzeitBis) return { von: a.versandMietzeitVon, bis: a.versandMietzeitBis, bekannt: true };
  const z = heutigeMietzeit(a, mv);
  return z && { ...z, bekannt: false };
}

export interface MietzeitAbrechnung extends VersandLage {
  jahr: number;
  status: string;
  vorauszahlungGrundlage: string | null;
}

const gleich = (a: Zeitraum | null, b: Zeitraum | null) => a?.von.getTime() === b?.von.getTime() && a?.bis.getTime() === b?.bis.getTime();

/** Regel 8: Text der Rückfrage zu den betroffenen (festen) Abrechnungen, sonst null. */
export function mietzeitRueckfrage(abrechnungen: readonly MietzeitAbrechnung[], alt: Laufzeit, neu: Laufzeit): string | null {
  const saetze = abrechnungen.flatMap((a) => {
    const vorher = heutigeMietzeit(a, alt);
    const nachher = heutigeMietzeit(a, neu);
    if (gleich(vorher, nachher)) return [];
    const gilt = bindendeMietzeit(a, alt);
    if (gilt?.bekannt && gleich(gilt, nachher)) return [];
    const bezug = gilt ?? { von: a.zeitraumVon, bis: a.zeitraumBis, bekannt: false };
    const beginnNeu = nachher === null || nachher.von.getTime() !== bezug.von.getTime();
    const endeNeu = nachher === null || nachher.bis.getTime() !== bezug.bis.getTime();
    const zeit = beginnNeu && endeNeu ? `vom ${formatiereDatum(bezug.von)} bis ${formatiereDatum(bezug.bis)}` : beginnNeu ? `ab ${formatiereDatum(bezug.von)}` : `bis ${formatiereDatum(bezug.bis)}`;
    const unbekannt =
      !bezug.bekannt && a.vorauszahlungGrundlage === "GEZAHLT"
        ? " Die Mietzeit beim Versand ist zu dieser älteren Abrechnung nicht gespeichert: Gezahlte Vorauszahlungen außerhalb der neuen Mietzeit sind danach nicht mehr an sie gebunden."
        : "";
    return [
      `Die Abrechnung ${a.jahr} ist schon ${a.status === "ERLEDIGT" ? "erledigt" : "versendet"}; sie rechnet ${zeit}. Bitte prüfen, ob sie zurückgesetzt und neu erstellt werden muss.${unbekannt}`,
    ];
  });
  return saetze.length > 0 ? saetze.join(" ") : null;
}

export interface VorauszahlungsAbweichung {
  gezahltCent: number;
  abgerechnetCent: number;
}

/** Regel 9: Abweichung einer festen Abrechnung mit Grundlage „gezahlt“, sonst null. */
export function vorauszahlungsAbweichung(a: { art: string; status: string; vorauszahlungGrundlage: string | null; vorauszahlungenCent: number | null }, gezahltCent: number): VorauszahlungsAbweichung | null {
  if (a.art !== "NEBENKOSTEN" || !(BINDENDE_STATUS as readonly string[]).includes(a.status) || a.vorauszahlungGrundlage !== "GEZAHLT") return null;
  const abgerechnetCent = a.vorauszahlungenCent ?? 0;
  return gezahltCent === abgerechnetCent ? null : { gezahltCent, abgerechnetCent };
}

/** Regel 9: Hinweis an der Abrechnung (beide Zahlen und der Weg). */
export function abweichungsMeldung({ gezahltCent, abgerechnetCent }: VorauszahlungsAbweichung): string {
  const zahlen = `Gezahlt sind ${euroText(gezahltCent)}, abgerechnet wurde gegen ${euroText(abgerechnetCent)}: `;
  const weg = "die Abrechnung mit „Status ändern“ auf Entwurf zurücksetzen, unter „Verteilung und Schreiben“ die Vorauszahlungen neu übernehmen und sie neu versenden";
  return gezahltCent > abgerechnetCent
    ? `${zahlen}${euroText(gezahltCent - abgerechnetCent)} Vorauszahlungen stehen nicht in dieser Abrechnung. Entweder ${weg} – oder den Betrag als Guthaben im Mietkonto stehen lassen.`
    : `${zahlen}${euroText(abgerechnetCent - gezahltCent)} davon sind nicht (mehr) als Vorauszahlung in der Mietzeit gebucht. Bitte die Buchungen prüfen; stimmt die Abrechnung nicht, ${weg}.`;
}

/** Regel 9: kurzer Hinweis nach dem Buchen, Zuordnen oder Einlesen einer Vorauszahlung (`fuer`: Mieter, wenn mehrere möglich sind). */
export function nachgetrageneVorauszahlungMeldung(a: { jahr: number; status: string; fuer?: string | null }, w: VorauszahlungsAbweichung): string {
  return (
    `Die Nebenkostenabrechnung ${a.jahr}${a.fuer ? ` für ${a.fuer}` : ""} ist schon ${a.status === "ERLEDIGT" ? "erledigt" : "versendet"}: abgerechnet gegen ${euroText(w.abgerechnetCent)}, gezahlt sind jetzt ${euroText(w.gezahltCent)}. ` +
    "Bitte zurücksetzen und neu versenden oder als Guthaben im Mietkonto stehen lassen."
  );
}
