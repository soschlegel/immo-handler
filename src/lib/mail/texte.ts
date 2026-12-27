// Vorschläge für Betreff und Begleittext (Paket „mailversand“): kurz, neutral, frei änderbar. Reine Funktionen.
//
// Regeln:
// 1. Der Begleittext nennt nur, was anhängt – keine Beträge, Fristen, Rechtsfolgen oder Aussagen zur Wirksamkeit. Das steht im Schreiben.
// 2. Auftrag: Beschreibung, Ort und Wunschtermin; Name und Telefon des Mieters nur mit ausdrücklichem Haken (`vorOrt`).

import type { InteressentSchreibenArt } from "@/generated/prisma/client";
import { formWahl, schreibForm, type FormVermieter } from "@/lib/schreiben/form";
import type { Anschrift } from "@/lib/schreiben/empfaenger";
import { namenListe } from "@/lib/schreiben/namen";

/** Vorgang aus dem AuditLog („Mahnschreiben:<id>“) → wie der Betreff das Schreiben nennt. */
const SCHREIBEN: Record<string, string> = {
  // Ein Vorgang je Zeile.
  Abrechnung: "Nebenkostenabrechnung",
  Mahnschreiben: "Schreiben zu Ihrem Mietkonto",
  Mieterhoehung: "Schreiben zu Ihrer Miete",
  Kaution: "Abrechnung der Mietkaution",
  Kuendigung: "Bestätigung zur Kündigung",
  Aufhebungsvertrag: "Aufhebungsvertrag",
  Mietvertragsentwurf: "Mietvertrag",
  Uebergabeprotokoll: "Übergabeprotokoll",
  Wohnungsgeberbestaetigung: "Wohnungsgeberbestätigung",
  Auszugsbestaetigung: "Bestätigung des Auszugs",
  Schaden: "Ankündigung eines Termins",
};

/** `vorgang` = „Art:<id>“ des Vorgangs, aus dem die App das Schreiben erzeugt hat. */
export function schreibenName(vorgang: string | null): string {
  return SCHREIBEN[vorgang?.split(":")[0] ?? ""] ?? "Schreiben zu Ihrem Mietverhältnis";
}

const gruss = (vermieter: readonly FormVermieter[]) => ["Mit freundlichen Grüßen", ...vermieter.map((v) => v.name)].join("\n");

export function schreibenMail(e: { vorgang: string | null; anrede: string; einheit: string; vermieter: readonly FormVermieter[] }): { betreff: string; text: string } {
  const name = schreibenName(e.vorgang);
  return {
    betreff: `${name} – ${e.einheit}`,
    text: [e.anrede, `im Anhang finden Sie als PDF-Datei: ${name}.`, `Bei Fragen antworten Sie bitte auf diese E-Mail.`, gruss(e.vermieter)].join("\n\n"),
  };
}

const INTERESSENT_SCHREIBEN: Record<InteressentSchreibenArt, string> = { MIETANGEBOT: "Mietangebot", VERTRAGSENTWURF: "Entwurf des Mietvertrags" };

/** Mietangebot bzw. Vertragsentwurf an einen Interessenten (Paket „pdfversand“). Der Entwurf heißt so, damit ihn niemand für den Vertrag hält. */
export function interessentMail(e: { art: InteressentSchreibenArt; anrede: string; einheit: string; vermieter: readonly FormVermieter[] }): { betreff: string; text: string } {
  const name = INTERESSENT_SCHREIBEN[e.art];
  return {
    betreff: `${name} – ${e.einheit}`,
    text: [e.anrede, `im Anhang finden Sie als PDF-Datei: ${name}${e.art === "VERTRAGSENTWURF" ? " (nicht unterschrieben)" : ""}.`, "Bei Fragen antworten Sie bitte auf diese E-Mail.", gruss(e.vermieter)].join("\n\n"),
  };
}

/** Beliebiges Dokument (Paket „pdfversand“): An wen es geht, weiß die App nicht, daher ohne Namen in der Anrede. */
export const dokumentMail = (titel: string, vonName: string | null): { betreff: string; text: string } => ({
  betreff: titel,
  text: `Guten Tag,\n\nim Anhang finden Sie: ${titel}.\n\nMit freundlichen Grüßen${vonName ? `\n${vonName}` : ""}`,
});

export interface AuftragMail {
  angebot: boolean;
  kontaktName: string;
  ortName: string;
  anschrift: Anschrift;
  raum: string | null;
  titel: string;
  beschreibung: string;
  wunschtermin: string | null;
  vorOrt: { name: string; telefon: string | null }[] | null;
  fotos: number;
  vermieter: readonly FormVermieter[];
}

export function auftragMail(e: AuftragMail): { betreff: string; text: string } {
  const f = formWahl(schreibForm(e.vermieter));
  return {
    betreff: `${e.angebot ? "Bitte um ein Angebot" : "Auftrag zur Reparatur"} – ${e.ortName}`,
    text: [
      `Guten Tag${e.kontaktName ? ` ${e.kontaktName}` : ""},`,
      e.angebot
        ? `${f("ich bitte", "wir bitten")} Sie um ein Angebot, um den folgenden Schaden zu beheben. Bitte beginnen Sie erst nach ${f("meiner", "unserer")} Zusage.`
        : `${f("ich beauftrage", "wir beauftragen")} Sie, den folgenden Schaden zu beheben.`,
      [
        `Objekt: ${e.ortName}`,
        `Anschrift: ${e.anschrift.strasse}, ${e.anschrift.plz} ${e.anschrift.ort}`,
        ...(e.raum ? [`Ort im Haus: ${e.raum}`] : []),
        `Schaden: ${e.titel}`,
        ...(e.wunschtermin ? [`Gewünschter Termin: ${e.wunschtermin}`] : []),
      ].join("\n"),
      e.beschreibung.trim(),
      e.vorOrt?.length
        ? `Vor Ort: ${namenListe(e.vorOrt.map((m) => (m.telefon ? `${m.name} (Telefon ${m.telefon})` : m.name)))}. Bitte stimmen Sie den Termin direkt dort ab und geben Sie ${f("mir", "uns")} kurz Bescheid.`
        : `Bitte stimmen Sie den Termin und den Zugang mit ${f("mir", "uns")} ab.`,
      ...(e.fotos > 0 ? [e.fotos === 1 ? "Ein Foto hängt an." : `${e.fotos} Fotos hängen an.`] : []),
      gruss(e.vermieter),
    ].join("\n\n"),
  };
}

/** Antwort: Anrede und Gruß als Gerüst, dazwischen schreibt der Mensch. */
export const antwortText = (absender: string | null, vonName: string | null = null) => `Guten Tag${absender ? ` ${absender}` : ""},\n\n\n\nMit freundlichen Grüßen${vonName ? `\n${vonName}` : ""}`;

export const TEST_MAIL = {
  betreff: "Testnachricht der Immobilienverwaltung",
  text: "Guten Tag,\n\ndiese Nachricht prüft einen Versandweg der Immobilienverwaltung. Kommt sie an, ist er richtig eingerichtet. Umlaute: ä ö ü ß €\n\nSie müssen nichts tun.",
} as const;
