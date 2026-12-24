// Schreiben zu einem Schaden (Paket „schaeden“): „Auftrag an den Handwerker“ und „Terminankündigung an den Mieter“. Eigene
// Mustertexte der App mit Versionskennung, nicht aus fremden Formularen; Muster ohne Rechtsberatung. Reine Funktionen.
//
// Regeln:
// 1. „ich“/„wir“, Absender, Gruß und Kontakt wie in allen Schreiben (src/lib/schreiben/); beide werden über `Brief` gesetzt.
// 2. Auftrag: Mit „Angebot vorab“ bittet das Schreiben nur um ein Angebot und erteilt keinen Auftrag; mit Kostenrahmen nennt es
//    ihn mit der Bitte, eine Überschreitung vorher abzustimmen; sonst sagt es nichts zu den Kosten.
// 3. Name und Telefon des Mieters stehen nur im Auftrag, wenn der Anwender das ausdrücklich ankreuzt.
// 4. Terminankündigung: Anlass, Firma, Tag und Zeitfenster, Bitte um Zugang bzw. frühe Rückmeldung. Keine Rechtsfolgen, keine
//    Aussage dazu, wer den Schaden verursacht hat oder bezahlt. Der Termin liegt nie vor dem Datum des Schreibens (prüft der Dienst).

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { adresseText, briefForm, briefRahmen, kontaktSatz, mietsacheText, saetze, type Brief, type BriefMieter, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { Anschrift } from "@/lib/schreiben/empfaenger";
import { namenListe } from "@/lib/schreiben/namen";
import { terminText } from "./regeln";

export const AUFTRAG_VORLAGE = { version: "1.0", stand: "25.12.2026" } as const;
export const TERMIN_VORLAGE = { version: "1.0", stand: "25.12.2026" } as const;
export const AUFTRAG_TITEL = "Auftrag zur Reparatur";
export const ANGEBOT_TITEL = "Bitte um ein Angebot";
export const TERMIN_TITEL = "Ankündigung eines Termins";

export const KOSTEN_ARTEN = ["OHNE", "RAHMEN", "ANGEBOT"] as const;
export type KostenArt = (typeof KOSTEN_ARTEN)[number];
export const KOSTEN_ART_TEXT: Record<KostenArt, string> = {
  OHNE: "keine Angabe",
  RAHMEN: "Kostenrahmen nennen",
  ANGEBOT: "vor der Ausführung ein Angebot",
};

export interface AuftragEingabe {
  vermieter: BriefVermieter[];
  handwerker: { name: string; firma: string | null; anschrift: string | null };
  /** „Lindenhof · WE 3“ bzw. der Name des Objekts */
  ortName: string;
  anschrift: Anschrift;
  datum: Date;
  titel: string;
  beschreibung: string;
  raum: string | null;
  wunschtermin: string | null;
  kosten: { art: "OHNE" | "ANGEBOT" } | { art: "RAHMEN"; betragCent: number };
  /** nur mit ausdrücklicher Freigabe (Regel 3) */
  vorOrt: { name: string; telefon: string | null }[] | null;
  rechnungAn: string | null;
  zusatz: string | null;
  fotos: number;
}

const zeilenAus = (text: string | null) => (text ?? "").split(/\n|,(?=\s*\d{5}\s)/).map((z) => z.trim()).filter(Boolean);

export function baueAuftrag(e: AuftragEingabe): Brief {
  const { form, f } = briefForm(e.vermieter);
  const angebot = e.kosten.art === "ANGEBOT";
  const titel = angebot ? ANGEBOT_TITEL : AUFTRAG_TITEL;
  const rahmen = briefRahmen({ titel, vermieter: e.vermieter, mieter: [], mietsache: { art: "WOHNUNG", bezeichnung: e.ortName, ...e.anschrift }, datum: e.datum });
  const name = e.handwerker.name.trim();
  const firma = e.handwerker.firma?.trim();
  const zeilen: string[][] = [
    ["Objekt", e.ortName],
    ["Anschrift", `${e.anschrift.strasse}, ${e.anschrift.plz} ${e.anschrift.ort}`],
    ...(e.raum ? [["Ort im Haus", e.raum]] : []),
    ["Schaden", e.titel],
    ...(e.wunschtermin ? [["Gewünschter Termin", e.wunschtermin]] : []),
  ];
  const vorOrt = e.vorOrt?.length
    ? `Vor Ort ${e.vorOrt.length > 1 ? "erreichen Sie" : "ist"} ${namenListe(e.vorOrt.map((m) => (m.telefon ? `${m.name} (Telefon ${m.telefon})` : m.name)))}${e.vorOrt.length > 1 ? "" : " Ansprechpartner"}. Bitte stimmen Sie den Termin direkt dort ab und geben Sie ${f("mir", "uns")} kurz Bescheid.`
    : `Bitte stimmen Sie den Termin und den Zugang mit ${f("mir", "uns")} ab.`;
  return {
    ...rahmen,
    empfaenger: [firma, name && name !== firma ? name : null, ...zeilenAus(e.handwerker.anschrift)].filter((z): z is string => Boolean(z)),
    anrede: name ? `Guten Tag ${name},` : "Guten Tag,",
    betreff: `${titel} – ${e.ortName}, ${e.anschrift.strasse}`,
    vorTabelle: [
      angebot
        ? `${f("ich bitte", "wir bitten")} Sie um ein Angebot, um den folgenden Schaden zu beheben. Bitte beginnen Sie mit den Arbeiten erst, wenn ${f("ich das Angebot angenommen habe", "wir das Angebot angenommen haben")}.`
        : `${f("ich beauftrage", "wir beauftragen")} Sie, den folgenden Schaden zu beheben.`,
    ],
    tabelle: { spalten: [{ titel: "", anteil: 3 }, { titel: "", anteil: 9 }], zeilen, summen: [], schlicht: true },
    nachTabelle: [
      e.beschreibung.trim(),
      ...(e.kosten.art === "RAHMEN"
        ? [`Der Kostenrahmen beträgt ${euroText(e.kosten.betragCent)} einschließlich Umsatzsteuer. Reicht er voraussichtlich nicht aus, stimmen Sie das bitte vor der Ausführung mit ${f("mir", "uns")} ab.`]
        : []),
      vorOrt,
      ...(e.rechnungAn ? [`Die Rechnung richten Sie bitte an: ${zeilenAus(e.rechnungAn).join(", ")}. Bitte weisen Sie Arbeits-, Fahrt- und Materialkosten getrennt aus.`] : []),
      ...(e.zusatz?.trim() ? [e.zusatz.trim()] : []),
      saetze("Vielen Dank.", kontaktSatz(e.vermieter, form)),
    ],
    anlagen: e.fotos > 0 ? [e.fotos === 1 ? "1 Foto" : `${e.fotos} Fotos`] : undefined,
    vorlage: `Mustertext Handwerkerauftrag ${AUFTRAG_VORLAGE.version}, Stand ${AUFTRAG_VORLAGE.stand}`,
  };
}

export interface TerminEingabe {
  vermieter: BriefVermieter[];
  mieter: BriefMieter[];
  mietsache: Mietsache;
  empfaenger?: Anschrift;
  datum: Date;
  /** Schaden in Worten, z. B. „Tropfender Wasserhahn in der Küche“ */
  anlass: string;
  raum: string | null;
  firma: string;
  termin: { terminAm: Date; terminVon: string | null; terminBis: string | null };
  zusatz: string | null;
}

export function baueTerminankuendigung(e: TerminEingabe): Brief {
  const { form, f } = briefForm(e.vermieter);
  const rahmen = briefRahmen({ ...e, titel: TERMIN_TITEL });
  return {
    ...rahmen,
    betreff: `${TERMIN_TITEL} am ${formatiereDatum(e.termin.terminAm)} – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: [
      `es geht um ${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)} und folgenden Schaden: ${e.anlass.trim().replace(/[.\s]+$/, "")}. ${f("Ich lasse", "Wir lassen")} ihn ansehen und beheben.`,
      `Dafür kommt ${e.firma} am ${terminText(e.termin)} zu Ihnen.`,
      `Bitte sorgen Sie dafür, dass zu dieser Zeit jemand da ist und den Zugang zur betroffenen Stelle${e.raum ? ` (${e.raum})` : ""} ermöglicht. Stellen Sie bitte vorher beiseite, was dort im Weg steht.`,
      saetze(`Passt Ihnen der Termin nicht, geben Sie ${f("mir", "uns")} bitte möglichst früh Bescheid, damit wir einen anderen finden.`, kontaktSatz(e.vermieter, form)),
      ...(e.zusatz?.trim() ? [e.zusatz.trim()] : []),
    ],
    tabelle: null,
    nachTabelle: [],
    vorlage: `Mustertext Terminankündigung ${TERMIN_VORLAGE.version}, Stand ${TERMIN_VORLAGE.stand}`,
  };
}
