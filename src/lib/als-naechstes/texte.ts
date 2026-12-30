// Beschriftungen zu „Als Nächstes“ (Paket „startseite“): Knopf je Quelle, Zeile eines Bündels und „wann“. Reine Funktionen.

import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { formatiereDatum } from "@/lib/datum";
import { tageBis } from "@/lib/erinnerungen/regeln";
import { stufeVon, type Punkt, type Quelle } from "./dringlichkeit";

interface QuellenText {
  /** Knopf der einzelnen Zeile: wohin er führt */
  knopf: string;
  /** Zeile für mehrere: „3 Mieter im Rückstand“ */
  mehrere: string;
  /** Liste, die alle zeigt; ohne Angabe „Was steht an“ */
  liste?: string;
}

export const QUELLEN_TEXT: Record<Quelle, QuellenText> = {
  // Eine Quelle je Zeile.
  "schaden-notfallmeldung": { knopf: "Schaden öffnen", mehrere: "offene Notfälle", liste: "/schaeden" },
  "schaden-notfall": { knopf: "Schaden öffnen", mehrere: "offene Notfälle", liste: "/schaeden" },
  nebenkosten: { knopf: "Abrechnung öffnen", mehrere: "Nebenkostenabrechnungen mit Frist", liste: "/abrechnungen?art=NEBENKOSTEN" },
  "mieterhoehung-frist": { knopf: "Mieterhöhung", mehrere: "Mieterhöhungen warten auf Zustimmung" },
  vertrag: { knopf: "Vertrag öffnen", mehrere: "Verträge mit Kündigungstermin", liste: "/vertraege?handeln=ja" },
  "kaution-abrechnen": { knopf: "Kaution", mehrere: "Kautionen abzurechnen" },
  "interessent-loeschen": { knopf: "Interessent", mehrere: "Interessenten mit Daten zum Löschen" },
  "dokument-loeschen": { knopf: "Dokument", mehrere: "Dokumente zum Löschen" },
  rueckstand: { knopf: "Mietkonto", mehrere: "Mieter im Rückstand", liste: "/mieter?konto=rueckstand&status=alle" },
  mahnfrist: { knopf: "Mahnungen", mehrere: "abgelaufene Zahlungsfristen" },
  "kaution-offen": { knopf: "Kaution", mehrere: "Kautionen unvollständig" },
  aufgabe: { knopf: "Aufgabe öffnen", mehrere: "fällige Aufgaben", liste: "/aufgaben" },
  "aufgabe-bald": { knopf: "Aufgabe öffnen", mehrere: "Aufgaben in Kürze fällig", liste: "/aufgaben" },
  "schaden-meldung": { knopf: "Schaden öffnen", mehrere: "Schadensmeldungen von Mietern", liste: "/schaeden" },
  "schaden-ergaenzung": { knopf: "Schaden öffnen", mehrere: "Schäden mit neuen Angaben", liste: "/schaeden" },
  "interessent-angaben": { knopf: "Angaben prüfen", mehrere: "Interessenten mit neuen Angaben" },
  "interessent-link-gesperrt": { knopf: "Link öffnen", mehrere: "gesperrte Einladungslinks", liste: "/interessenten/links" },
  "interessent-link-ablauf": { knopf: "Link öffnen", mehrere: "Einladungslinks laufen ab", liste: "/interessenten/links" },
  "mieter-eingang-voll": { knopf: "Stand ansehen", mehrere: "Hinweise zum Speicher für Dateien von Mietern" },
  befristung: { knopf: "Mietverhältnis", mehrere: "Mietverhältnisse enden" },
  staffel: { knopf: "Miete ansehen", mehrere: "neue Staffelmieten" },
  "index-uebernehmen": { knopf: "Miete anpassen", mehrere: "Indexanpassungen zu übernehmen" },
  zinsbindung: { knopf: "Darlehen", mehrere: "Zinsbindungen enden", liste: "/finanzen?reiter=darlehen" },
  energieausweis: { knopf: "Energieausweis", mehrere: "Energieausweise laufen ab" },
  "schaden-stillstand": { knopf: "Schaden öffnen", mehrere: "Schäden ohne Bewegung", liste: "/schaeden" },
  "unterschrift-fehlt": { knopf: "Mietvertrag", mehrere: "Mietverträge ohne Unterschrift" },
  "unterschrift-verknuepfen": { knopf: "Mietvertrag", mehrere: "Mietverträge zu verknüpfen" },
  kontoumsaetze: { knopf: "Umsätze prüfen", mehrere: "Kontoumsätze" },
  emails: { knopf: "E-Mails zuordnen", mehrere: "E-Mails" },
};

export const ZIEL_ALLE = "/was-steht-an";

/** Anker eines Hinweises unter „Was steht an“; der Schlüssel ist bei gespeicherten Hinweisen und live gerechneten Punkten derselbe. */
export const hinweisAnker = (schluessel: string) => `hinweis-${schluessel}`;

export function buendelTitel(quelle: Quelle, anzahl: number, weitere: boolean): string {
  return `${anzahl} ${weitere ? "weitere " : ""}${QUELLEN_TEXT[quelle].mehrere}`;
}

/** Überschrift eines Bündels unter „Was steht an“: mit gemeinsamer Frist „15 Nebenkostenabrechnungen mit Frist 31.12.2026“. */
export function listenBuendelTitel(quelle: Quelle, punkte: readonly Punkt[]): string {
  const titel = buendelTitel(quelle, punkte.length, false);
  const [von, bis] = spanne(punkte);
  return quelle === "nebenkosten" && von && von === bis ? `${titel} ${von}` : titel;
}

/** Unterzeile dazu: die Termine, sofern sie nicht schon in der Überschrift stehen; bei Zuständen („seit“) der älteste. */
export function listenBuendelText(quelle: Quelle, punkte: readonly Punkt[]): string {
  const [von, bis] = spanne(punkte);
  if (!von || (quelle === "nebenkosten" && von === bis)) return "";
  if (SEIT.includes(quelle)) return von === bis ? `seit ${von}` : `ältester seit ${von}`;
  return von === bis ? `Termin ${von}` : `Termine ${von} bis ${bis}`;
}

function spanne(punkte: readonly Punkt[]): [string, string] | [null, null] {
  const zeiten = punkte.flatMap((p) => (p.termin ? [p.termin.getTime()] : []));
  return zeiten.length === 0 ? [null, null] : [formatiereDatum(new Date(Math.min(...zeiten))), formatiereDatum(new Date(Math.max(...zeiten)))];
}

/** „3 Umsätze zu prüfen“, „1 Umsatz zu prüfen“ (auch für „Was steht an“). */
export const umsaetzeTitel = (n: number) => `${n} ${n === 1 ? "Umsatz" : "Umsätze"} zu prüfen`;
export const emailsTitel = (n: number) => `${n} ${n === 1 ? "E-Mail" : "E-Mails"} ohne Ort`;

/** Beginn eines Zustands statt einer Frist: „seit 03.10.“ ist hier keine Überschreitung. */
const SEIT: readonly Quelle[] = ["rueckstand", "kaution-offen", "schaden-notfall", "schaden-notfallmeldung", "schaden-meldung", "schaden-ergaenzung", "schaden-stillstand", "interessent-angaben", "interessent-link-gesperrt", "index-uebernehmen", "energieausweis"];

/** Abzeichen „wann“ zu einem Punkt; null, wenn es keinen Termin gibt. */
export function wann(p: Punkt, heute: Date): { text: string; ton: AbzeichenTon } | null {
  if (!p.termin || p.quelle === "unterschrift-fehlt" || p.quelle === "unterschrift-verknuepfen" || p.quelle === "mieter-eingang-voll") return null;
  const stufe = stufeVon(p, heute);
  const tage = tageBis(p.termin, heute);
  const ton: AbzeichenTon = stufe === "notfall" || stufe === "geld" || stufe === "ueberfaellig" || (stufe === "rechtsfrist" && tage <= 7) ? "fehler" : stufe === "antwort" || stufe === "bald" ? "warnung" : "neutral";
  if (tage < 0 && SEIT.includes(p.quelle)) return { text: `seit ${-tage} ${tage === -1 ? "Tag" : "Tagen"}`, ton };
  if (tage < 0) return { text: `überfällig seit ${formatiereDatum(p.termin)}`, ton };
  if (tage === 0) return { text: "heute", ton };
  if (tage === 1) return { text: "morgen", ton };
  return { text: tage <= 30 ? `in ${tage} Tagen` : `bis ${formatiereDatum(p.termin)}`, ton };
}
