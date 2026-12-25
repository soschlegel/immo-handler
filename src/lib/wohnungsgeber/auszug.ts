// Schreiben „Bestätigung des Auszugs“ an die Mieter (Paket „interessenten“): eigener, kurzer Mustertext. Reine Funktionen.
//
// Regeln:
// 1. Freiwillig: Das Bundesmeldegesetz kennt eine Bestätigung des Wohnungsgebers nur beim Einzug (./regeln.ts). Das Schreiben sagt das
//    ausdrücklich und heißt nie „Wohnungsgeberbestätigung“.
// 2. Es nennt nur Namen, Wohnung und Auszugstag und nur, wenn der Tag erreicht ist (der Dienst prüft es). Es sagt nichts zu Zustand,
//    Kaution oder offenen Forderungen.
// 3. „ich“/„wir“, Anrede, Absender und Kontakt: src/lib/schreiben/.

import { formatiereDatum } from "@/lib/datum";
import { adresseText, briefForm, briefRahmen, kontaktSatz, mietsacheText, saetze, type Brief, type BriefMieter, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { Anschrift } from "@/lib/schreiben/empfaenger";
import { namenListe } from "@/lib/schreiben/namen";

export const AUSZUG_TITEL = "Bestätigung des Auszugs";
export const AUSZUG_VORLAGE = { version: "1.0", stand: "25.12.2026" } as const;

export function baueAuszugsbestaetigung(e: { vermieter: BriefVermieter[]; mieter: BriefMieter[]; mietsache: Mietsache; empfaenger?: Anschrift; datum: Date; auszug: Date; zusatz: string | null }): Brief {
  const { form, f } = briefForm(e.vermieter);
  const namen = namenListe(e.mieter.map((m) => m.name));
  return {
    ...briefRahmen({ ...e, titel: AUSZUG_TITEL }),
    betreff: `${AUSZUG_TITEL} – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: [
      `${f("ich bestätige", "wir bestätigen")} gern, dass ${namen} am ${formatiereDatum(e.auszug)} ausgezogen ${e.mieter.length === 1 ? "ist" : "sind"}. Es geht um ${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)}.`,
      "Diese Bestätigung ist freiwillig. Sie ist keine Wohnungsgeberbestätigung nach § 19 des Bundesmeldegesetzes; die gibt es nur für den Einzug in eine neue Wohnung und stellt Ihr neuer Wohnungsgeber aus.",
      ...(e.zusatz?.trim() ? [e.zusatz.trim()] : []),
      saetze(`Haben Sie Fragen, melden Sie sich gern bei ${f("mir", "uns")}.`, kontaktSatz(e.vermieter, form)),
    ],
    tabelle: null,
    nachTabelle: [],
    vorlage: `Mustertext Auszugsbestätigung ${AUSZUG_VORLAGE.version}, Stand ${AUSZUG_VORLAGE.stand}`,
  };
}
