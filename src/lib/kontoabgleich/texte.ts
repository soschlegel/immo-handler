// Texte des Kontoabgleichs (Paket „konto“): Begründungen aus festen Codes und kurze, bereinigte Beschreibungen für
// Buchungen. Buchungen bekommen keine Freitexte aus der Datei – nur diese Beschreibungen.

import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { euroText } from "@/lib/geld";
import { monatText } from "@/lib/mietkonto/stufen";
import { AUFTEIL_HINWEIS_TEXT, AUFTEIL_REGEL_TEXT, type AufteilHinweis, type AufteilRegel } from "./aufteilung";
import type { Grund, VorschlagArt } from "./typen";
import type { Befund } from "./vorhanden";

const e = (c: number | undefined) => (c === undefined ? "" : euroText(Math.abs(c)));

export function grundText(g: Grund): string {
  switch (g.code) {
    case "iban_bekannt":
      return "IBAN ist bekannt (gemerkte Zuordnung).";
    case "iban_unbekannt":
      return "IBAN ist noch keiner Zuordnung bestätigt.";
    case "iban_abgelaufen":
      return "IBAN gehörte zu einem beendeten Mietverhältnis.";
    case "betrag_passt":
      return `Betrag ${e(g.cent)} passt.`;
    case "betrag_weicht_ab":
      return g.cent2 === undefined ? `Betrag ${e(g.cent)} passt nicht.` : `Betrag ${e(g.cent)} weicht ab (erwartet ${e(g.cent2)}).`;
    case "name_passt":
      return "Name der Gegenseite passt zu einem Mieter.";
    case "warmmiete_passt":
      return `Betrag ${e(g.cent)} entspricht der Warmmiete eines Mietverhältnisses.`;
    case "mehrere_kandidaten":
      return "Mehrere Mietverhältnisse kommen in Frage – bitte wählen.";
    case "nachzahlung_im_zweck":
      return "Verwendungszweck nennt Miete und Nebenkostenabrechnung – bitte die Aufteilung prüfen.";
    case "nachzahlung_offen":
      return `Rest ${e(g.cent)} entspricht der offenen Nachzahlung${g.jahr ? ` der Abrechnung ${g.jahr}` : ""}.`;
    case "abrechnung_passt":
      return `Betrag passt zum offenen Ergebnis der Abrechnung ${g.jahr ?? ""} (${e(g.cent)}).`.replace("  ", " ");
    case "abrechnung_fehlt":
      return `Keine versendete Abrechnung${g.jahr ? ` ${g.jahr}` : ""} mit genau diesem offenen Ergebnis.`;
    case "darlehen_nummer":
      return `Darlehen über die Nummer${g.wert ? ` ${g.wert}` : ""} erkannt.`;
    case "darlehen_unbekannt":
      return `Darlehen${g.wert ? ` mit Nummer ${g.wert}` : ""} nicht gefunden – bitte wählen.`;
    case "summe_passt":
      return `Summe der Angaben im Verwendungszweck ergibt den Betrag ${e(g.cent)}.`;
    case "summe_stimmt_nicht":
      return `Summe laut Verwendungszweck ${e(g.cent)} ergibt nicht den Betrag ${e(g.cent2)}.`;
    case "angaben_fehlen":
      return "Beträge bzw. Nummer im Verwendungszweck nicht vollständig lesbar.";
    case "vertrag_bekannt":
      return `Vertragsnummer ${g.wert ?? ""} ist einer Einheit zugeordnet.`;
    case "vertrag_unbekannt":
      return `Vertragsnummer ${g.wert ?? ""} ist noch keiner Einheit zugeordnet – bitte wählen.`;
    case "hausgeld_neu":
      return `Hausgeld ${e(g.cent)} weicht vom bisher bestätigten ${e(g.cent2)} ab (neuer Wirtschaftsplan?).`;
    case "sonderumlage":
      return "Sonderumlage der Gemeinschaft – nie automatisch gebucht.";
    case "sonderumlage_steuer":
      return "Steuerlich hängt die Einordnung vom Zweck ab (Erhaltung, Modernisierung, Zuführung zur Rücklage).";
    case "weg_ergebnis":
      return `Abrechnungsergebnis${g.jahr ? ` ${g.jahr}` : ""}: ${(g.cent ?? 0) > 0 ? "Erstattung" : "Nachzahlung"} Hausgeld – bitte mit der Hausgeld-Abrechnung abgleichen.`;
    case "grundsteuer_kassenzeichen":
      return `Kassenzeichen ${g.wert ?? ""} ist einer Einheit zugeordnet.`;
    case "grundsteuer_unbekannt":
      return `Kassenzeichen ${g.wert ?? ""} ist noch keiner Einheit zugeordnet – bitte wählen.`;
    case "grundsteuer_fehlt":
      return `Für ${g.jahr} ist an der Einheit keine Grundsteuer erfasst.`;
    case "kaution":
      return "Kaution – wird als Kautionsbewegung am Mietverhältnis erfasst (keine Buchung, kein Mietkonto).";
    case "kaution_passt":
      return `Betrag ${e(g.cent)} entspricht einer offenen Rate bzw. dem offenen Rest der Kaution.`;
    case "kaution_weicht_ab":
      return `Betrag ${e(g.cent)} entspricht keiner offenen Rate der vereinbarten Kaution.`;
    case "kaution_rueckzahlung":
      return "Rückzahlung der Kaution an den Mieter – nie automatisch; bitte prüfen (Abrechnung der Kaution).";
    case "kaution_weiterleitung":
      return "Weiterleitung auf das Kautionskonto – nicht buchen (die Kaution bleibt beim Vermieter angelegt). Auf Wunsch als Regel merken.";
    case "bankzins":
      return "Zinsen, Steuern oder Entgelte der Bank gehören nicht zur Vermietung.";
    case "kein_treffer":
      return "Kein passender Vorschlag.";
    case "vorhandene_buchung":
      return "Es gibt schon eine passende Buchung (gleicher Ort, gleicher Betrag, Datum ± 3 Tage) – verknüpfen statt neu buchen.";
    case "schon_gebucht_monat":
      return `Möglicherweise schon gebucht: Für ${g.wert ?? "diesen Monat"} gibt es am selben Ort schon eine Buchung derselben Art${g.cent !== undefined ? ` (${e(g.cent)})` : ""} – bitte verknüpfen oder nach Prüfung trotzdem buchen.`;
    case "jahresbetrag":
      return `Für ${g.jahr ?? "dieses Jahr"} ist schon ein Jahresbetrag erfasst (${g.wert ?? "Buchung"} ${e(g.cent)}) – nicht zusätzlich buchen?`;
    case "doppelzahlung": {
      const [bezahlt, auf] = (g.wert ?? "|").split("|");
      return `${bezahlt} ist schon bezahlt; diese Zahlung liefe auf ${auf} – Doppelzahlung?`;
    }
    case "gleicher_betrag":
      return `Möglicherweise schon gebucht: ${g.wert ?? "Eine Buchung"}${g.cent !== undefined ? ` mit genau ${e(g.cent)}` : " mit genau diesem Betrag"} ist schon erfasst – bitte verknüpfen oder nach Prüfung trotzdem buchen.`;
    case "jahresbetrag_ausgeschoepft":
      return `Die Jahresbuchung ${g.wert ?? ""} ${g.jahr ?? ""}${g.cent !== undefined ? ` (${e(g.cent)})` : ""} ist durch andere Umsätze schon ausgeschöpft – dieser Umsatz ist darin nicht mehr enthalten.`.replace(/ {2,}/g, " ");
    case "ort_unsicher":
      return "Ohne bekanntes Ziel über alle Orte gesucht – bitte prüfen, ob die vorhandene Buchung gemeint ist.";
    case "zurueckgenommen":
      return "Buchung zurückgenommen – bitte neu entscheiden.";
    case "inhalt_geloescht":
      return "Angaben aus der Datei nach 90 Tagen gelöscht.";
    case "hinweis_kategorie":
      return "Hinweis der Banking-App (unzuverlässig).";
    case "aufteilung_gemerkt":
      return `Gegenkonto gehört zu einer gemerkten Aufteilung (${AUFTEIL_REGEL_TEXT[g.wert as AufteilRegel] ?? "Aufteilung"}).`;
    case "aufteilung_offene_rate":
      return `Betrag ${e(g.cent)} entspricht der offenen Rate der erfassten Grundsteuer ${g.jahr ?? ""}.`.replace(" .", ".");
    case "aufteilung_von_hand":
      return "Kein Vorschlag für die Beträge – bitte von Hand aufteilen.";
    case "aufteilung_hinweis":
      return AUFTEIL_HINWEIS_TEXT[g.wert as AufteilHinweis] ?? "Bitte die Aufteilung prüfen.";
    case "aufteilung_erkannt":
      return erkanntText(g, []);
    case "aufteilung_mehrdeutig":
      return `Mehrere Aufteilungen möglich: Der Betrag passt zu ${g.wert ?? "mehreren"} verschiedenen Kombinationen von Einheiten mit erfasster Grundsteuer – bitte von Hand aufteilen.`;
  }
}

const WEISE_TEXT: Record<string, string> = { rate: "den Raten", rest: "dem offenen Rest", jahr: "den Jahresbeträgen" };

/**
 * Paket „konto3“: Begründung der erkannten gemeinsamen Lastschrift mit den Einheiten (Namen erst beim Anzeigen aus den
 * Verweisen), z. B. „Betrag 36,47 € entspricht den Raten von WE 2 und WE 3 (Grundsteuer 2026).“
 */
export function erkanntText(g: Grund, orte: readonly string[]): string {
  const wer = orte.length === 0 ? "der Einheiten der Aufteilung" : orte.length === 1 ? orte[0] : `${orte.slice(0, -1).join(", ")} und ${orte[orte.length - 1]}`;
  return `Betrag ${e(g.cent)} entspricht ${WEISE_TEXT[g.wert ?? "rate"] ?? "den Raten"} von ${wer}${g.jahr ? ` (Grundsteuer ${g.jahr})` : ""} – erkannt, nicht gemerkt; bitte prüfen.`;
}

const mm = (monat: string | undefined) => (monat ? `${monat.slice(5, 7)}/${monat.slice(0, 4)}` : "");

/** Kurze Beschreibung einer Buchung aus dem Kontoabgleich (ohne Freitext der Datei). */
export function buchungsText(art: VorschlagArt, p: { datum: Date; monat?: string; jahr?: number; betragCent: number; teil?: "zins" | "tilgung" | "miete" | "nachzahlung" }): string {
  const monat = p.monat && /^\d{4}-\d{2}$/.test(p.monat) ? p.monat : `${p.datum.getUTCFullYear()}-${String(p.datum.getUTCMonth() + 1).padStart(2, "0")}`;
  const mieteMonat = monatText(Number(monat.slice(0, 4)), Number(monat.slice(5, 7)) - 1);
  switch (art) {
    case "MIETE":
      return `Miete ${mieteMonat} (Kontoabgleich)`;
    case "MIETE_MIT_NACHZAHLUNG":
      return p.teil === "nachzahlung"
        ? `Nachzahlung Nebenkostenabrechnung${p.jahr ? ` ${p.jahr}` : ""} (Kontoabgleich)`
        : `Miete ${mieteMonat} (Kontoabgleich)`;
    case "NK_ABRECHNUNG":
      return `${p.betragCent > 0 ? "Nachzahlung" : "Erstattung"} Nebenkostenabrechnung${p.jahr ? ` ${p.jahr}` : ""} (Kontoabgleich)`;
    case "DARLEHEN":
      return `Darlehensrate ${mm(monat)}${p.teil === "zins" ? " – Zins" : p.teil === "tilgung" ? " – Tilgung" : ""} (Kontoabgleich)`;
    case "HAUSGELD":
      return `Hausgeld ${mm(monat)} (Kontoabgleich)`;
    case "SONDERUMLAGE":
      return "Sonderumlage (Kontoabgleich)";
    case "WEG_ERGEBNIS":
      return `Hausgeld-Abrechnung${p.jahr ? ` ${p.jahr}` : ""} – ${p.betragCent > 0 ? "Erstattung" : "Nachzahlung"} (Kontoabgleich)`;
    case "GRUNDSTEUER":
      return `Grundsteuer ${p.jahr ?? p.datum.getUTCFullYear()} (Kontoabgleich)`;
    default:
      return "Buchung aus dem Kontoabgleich";
  }
}

/** Paket „aufteilen“: Beschreibung jeder Zeile einer Aufteilung ohne eigene Beschreibung, z. B. „Grundsteuer 2026 (Kontoabgleich, aufgeteilt)“. */
export function aufteilText(kategorie: BuchungsKategorie, p: { datum: Date; jahr?: number }): string {
  return `${KATEGORIE_BEZEICHNUNG[kategorie]} ${kategorie === "GRUNDSTEUER" ? (p.jahr ?? p.datum.getUTCFullYear()) : mm(`${p.datum.getUTCFullYear()}-${String(p.datum.getUTCMonth() + 1).padStart(2, "0")}`)} (Kontoabgleich, aufgeteilt)`;
}

/** Kurzform eines Befunds „schon gebucht?“ (Abzeichen, Zusammenfassung). */
export const BEFUND_KURZ: Record<Befund, string> = {
  monat: "möglicherweise schon gebucht",
  gleicher_betrag: "gleicher Betrag schon gebucht",
  jahresbetrag: "in Jahresbuchung enthalten",
  doppelzahlung: "Doppelzahlung?",
};

/**
 * Paket „abgleich“: Befund in einem Satz mit dem heutigen Rest der vorhandenen Buchungen, z. B. „In der Jahresbuchung
 * Grundsteuer 2025 enthalten – noch 73,00 € offen.“ Ohne sichtbare Buchung nur der allgemeine Text.
 */
export function befundText(befund: Befund, vorhandene: readonly { kategorie: string; datum: Date; betragCent: number; restCent: number }[]): string {
  const namen = [...new Set(vorhandene.map((b) => KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie] ?? b.kategorie))];
  const liste = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}` : (namen[0] ?? "");
  const rest = euroText(vorhandene.reduce((s, b) => s + b.restCent, 0));
  const mehrere = vorhandene.length > 1;
  if (befund === "doppelzahlung") return "Der Monat ist schon bezahlt; die Zahlung liefe als Vorauszahlung in künftige Monate.";
  if (vorhandene.length === 0) {
    return befund === "jahresbetrag" ? "Für dieses Jahr ist schon ein Jahresbetrag erfasst." : befund === "monat" ? "Für diesen Monat gibt es am selben Ort schon eine Buchung derselben Art." : "Es gibt schon eine Buchung mit genau diesem Betrag.";
  }
  if (befund === "jahresbetrag") {
    const jahre = [...new Set(vorhandene.map((b) => b.datum.getUTCFullYear()))].join("/");
    return `In ${mehrere ? "den Jahresbuchungen" : "der Jahresbuchung"} ${liste} ${jahre} enthalten – noch ${rest} offen.`;
  }
  return `Möglicherweise schon gebucht: ${liste} – noch ${rest} ohne Umsatz.`;
}
