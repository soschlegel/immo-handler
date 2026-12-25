// Felder der Dialoge zur Kündigung (Paket „kuendigung“). Namen wie im Dienst src/server/dienste/kuendigungen.ts.

import type { FeldDefinition } from "@/components/formular/typen";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";
import { datumZuEingabe, heute } from "@/lib/datum";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { ART_TEXT, FORM_TEXT, KUENDIGUNG_ARTEN, KUENDIGUNG_FORMEN, KUENDIGUNG_VON, VON_TEXT, type KuendigungVon } from "@/lib/kuendigung/regeln";

export type WaehlbaresSchreiben = DokumentEintrag;

/** Kündigungsschreiben anhängen: hochladen/fotografieren oder ein abgelegtes Dokument wählen. */
export function dokumentFelder(mvId: string, waehlbar: WaehlbaresSchreiben[], vorhanden: boolean): FeldDefinition[] {
  return [
    {
      name: "quelle",
      beschriftung: "Dokument der Kündigung",
      typ: "auswahl",
      breit: true,
      optionen: [
        ...(vorhanden ? [{ wert: "behalten", text: "Verknüpftes Dokument behalten" }] : []),
        { wert: "datei", text: "Datei hochladen oder am Handy fotografieren" },
        ...(waehlbar.length > 0 ? [{ wert: "dokument", text: "Schon abgelegtes Dokument wählen" }] : []),
        { wert: "kein", text: vorhanden ? "Verknüpfung entfernen (das Dokument bleibt)" : "Kein Dokument" },
      ],
    },
    {
      name: "datei",
      beschriftung: "Datei oder Foto",
      typ: "datei",
      accept: UPLOAD_ACCEPT,
      fotosAlsPdf: true,
      breit: true,
      hinweis: "PDF oder Fotos, höchstens 25 MB. Mehrere Fotos (eins je Seite) werden zu einem PDF.",
      nurWenn: { feld: "quelle", werte: ["datei"] },
    },
    {
      name: "dokumentId",
      beschriftung: "Abgelegtes Dokument",
      typ: "dokument",
      breit: true,
      auswahlTitel: "Kündigungsschreiben wählen",
      auswahl: { dokumente: waehlbar, verwendung: "kuendigung", kontext: { heute: datumZuEingabe(heute()) }, quelle: `kuendigung:${mvId}`, neu: { feld: "quelle", wert: "datei" } },
      nurWenn: { feld: "quelle", werte: ["dokument"] },
    },
  ];
}

/** `nurVon`: Die andere Seite hat schon eine offene Kündigung; dann steht nur diese zur Wahl. */
export function kuendigungFelder(mvId: string, waehlbar: WaehlbaresSchreiben[], vorhanden: boolean, nurVon?: KuendigungVon): FeldDefinition[] {
  return [
    { name: "von", beschriftung: "Gekündigt hat", typ: "auswahl", pflicht: true, optionen: KUENDIGUNG_VON.filter((v) => !nurVon || v === nurVon).map((v) => ({ wert: v, text: VON_TEXT[v] })) },
    { name: "art", beschriftung: "Art der Kündigung", typ: "auswahl", pflicht: true, optionen: KUENDIGUNG_ARTEN.map((a) => ({ wert: a, text: ART_TEXT[a] })) },
    { name: "zugangAm", beschriftung: "Zugang am", typ: "datum", pflicht: true, hinweis: "Tag, an dem die Kündigung angekommen ist; danach rechnet sich die Frist." },
    { name: "gekuendigtZum", beschriftung: "Gekündigt zum", typ: "datum", hinweis: "Im Schreiben genannter Tag, wenn vorhanden" },
    { name: "ueberlassenAm", beschriftung: "Mietsache überlassen am", typ: "datum", hinweis: "Nur, wenn abweichend vom Mietbeginn", nurWenn: { feld: "von", werte: ["VERMIETER"] } },
    // Nach diesem Feld steht das berechnete Mietende (`zusatzNach`), damit es ohne Scrollen zu sehen ist.
    { name: "festgelegtesEnde", beschriftung: "Mietende festlegen", typ: "datum", hinweis: "Leer = das berechnete Ende gilt" },
    { name: "datumSchreiben", beschriftung: "Datum des Schreibens", typ: "datum" },
    { name: "form", beschriftung: "Form", typ: "auswahl", pflicht: true, optionen: KUENDIGUNG_FORMEN.map((f) => ({ wert: f, text: FORM_TEXT[f] })), hinweis: "Wohnraum: Schriftform (§ 568 BGB)" },
    { name: "grund", beschriftung: "Grund", breit: true, hinweis: "Optional, wie im Schreiben angegeben" },
    ...dokumentFelder(mvId, waehlbar, vorhanden),
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

export const REGELN_FELDER: FeldDefinition[] = [
  { name: "kuendigungsfristMieterMonate", beschriftung: "Kürzere Frist für den Mieter (Monate)", typ: "zahl", platzhalter: "3", hinweis: "Nur, wenn der Vertrag dem Mieter eine kürzere Frist als drei Monate einräumt." },
  { name: "kuendigungsausschlussBis", beschriftung: "Kündigung ausgeschlossen bis", typ: "datum", hinweis: "Kündigungsverzicht oder Mindestmietzeit laut Vertrag" },
];

export const BESTAETIGUNG_FELDER: FeldDefinition[] = [
  { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum", pflicht: true },
  { name: "zusatz", beschriftung: "Zusatztext (optional)", typ: "textbereich", breit: true, hinweis: "Erscheint als eigener Absatz vor dem Schluss." },
];
