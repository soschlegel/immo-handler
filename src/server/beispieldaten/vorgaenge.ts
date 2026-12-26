// Beispieldaten, Teil Vorgänge: Abrechnungen mit Dokumenten, E-Mails (wie aus Gmail gespeichert), Aufgaben, Verträge.

import type { Akteur } from "@/server/access/regeln";
import { legeAbrechnungAn } from "@/server/dienste/abrechnungen";
import { legeAufgabeAn } from "@/server/dienste/aufgaben";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { legeVertragAn } from "@/server/dienste/vertraege";
import type { AusgewerteteNachricht } from "@/server/gmail/nachricht";
import { musterPng } from "@/server/gmail/muster-bilder";
import { speichereNachricht } from "@/server/gmail/speichern";
import { NICHT_ZUGEORDNET, type Zuordnung } from "@/server/gmail/zuordnung";
import type { Bestand } from "./bestand";
import { beispielPdf, gescanntesBeispielPdf } from "./pdf";

const HV = "Hausverwaltung Nordlicht GmbH";

/** Posten der Hausgeldabrechnung 2025 für WE 1: [Bezeichnung, Betrag, umlagefähig]. */
const HAUSGELD_POSTEN: [string, string, boolean][] = [
  ["Heizung und Warmwasser", "1.104,20", true],
  ["Wasser und Abwasser", "412,30", true],
  ["Müllabfuhr", "186,00", true],
  ["Hausmeister", "320,00", true],
  ["Gartenpflege", "142,50", true],
  ["Gebäudeversicherung", "245,60", true],
  ["Allgemeinstrom", "64,90", true],
  ["Verwaltergebühr", "357,00", false],
  ["Kontoführung", "18,00", false],
  ["Zuführung Instandhaltungsrücklage", "600,00", false],
];

function posten(liste: [string, string, boolean][]) {
  return liste.map(([bezeichnung, betrag, umlagefaehig]) => ({ bezeichnung, betrag, umlagefaehig }));
}

export async function legeVorgaengeAn(a: Akteur, b: Bestand) {
  // Abrechnungen: Hausgeld 2025 (erhalten), daraus Nebenkosten 2025 (Entwurf); Nebenkosten 2024 schon versendet.
  const hausgeld = await legeAbrechnungAn(a, b.we1.id, {
    art: "HAUSGELD",
    jahr: 2025,
    zeitraumVon: "2025-01-01",
    zeitraumBis: "2025-12-31",
    status: "ERHALTEN",
    messdienst: "Metrona",
    co2Kosten: "96,00",
    co2AnteilProzent: "40",
    vorauszahlungen: "3.720,00",
    posten: posten(HAUSGELD_POSTEN),
  });
  const umlagefaehig = HAUSGELD_POSTEN.filter(([, , u]) => u);
  await legeAbrechnungAn(a, b.we1.id, {
    art: "NEBENKOSTEN",
    jahr: 2025,
    zeitraumVon: "2025-01-01",
    zeitraumBis: "2025-12-31",
    mietverhaeltnisId: b.mvErika.id,
    grundlageId: hausgeld.id,
    status: "ENTWURF",
    co2Kosten: "96,00",
    co2AnteilProzent: "40",
    posten: posten([...umlagefaehig, ["Grundsteuer", "312,40", true]]),
  });
  const nk2024 = await legeAbrechnungAn(a, b.we1.id, {
    art: "NEBENKOSTEN",
    jahr: 2024,
    zeitraumVon: "2024-01-01",
    zeitraumBis: "2024-12-31",
    mietverhaeltnisId: b.mvErika.id,
    status: "VERSENDET",
    vorauszahlungen: "2.160,00",
    posten: posten([
      ["Heizung und Warmwasser", "1.051,80", true],
      ["Wasser und Abwasser", "398,10", true],
      ["Müllabfuhr", "180,00", true],
      ["Hausmeister", "310,00", true],
      ["Gebäudeversicherung", "233,40", true],
      ["Grundsteuer", "312,40", true],
    ]),
  });

  const pdf = async (name: string, absender: string, titel: string, zeilen: string[]) => ({ name, inhalt: await beispielPdf(absender, titel, zeilen) });
  await legeDokumentAn(
    a,
    { abrechnungId: hausgeld.id, kategorie: "ABRECHNUNG", abrechnungsRolle: "HAUSGELDABRECHNUNG", titel: "Hausgeldabrechnung 2025 WE 1", datum: "2026-04-15" },
    await pdf("hausgeldabrechnung-2025.pdf", HV, "Hausgeldabrechnung 2025 – Lindenhof, WE 1", [
      "Abrechnungszeitraum 01.01.2025 bis 31.12.2025",
      ...HAUSGELD_POSTEN.map(([n, betrag]) => `${n}: ${betrag} EUR`),
      "Vorauszahlungen: 3.720,00 EUR",
    ]),
  );
  await legeDokumentAn(
    a,
    { abrechnungId: hausgeld.id, kategorie: "ABRECHNUNG", abrechnungsRolle: "HEIZKOSTENABRECHNUNG", titel: "Heizkostenabrechnung 2025 (Metrona)", datum: "2026-03-20" },
    await pdf("heizkosten-2025.pdf", "Messdienst (Beispiel)", "Heizkostenabrechnung 2025", [
      "Heizung und Warmwasser: 1.104,20 EUR",
      "CO2-Kosten: 96,00 EUR, Anteil Vermieter 40 %",
    ]),
  );
  await legeDokumentAn(
    a,
    { abrechnungId: nk2024.id, kategorie: "ABRECHNUNG", titel: "Nebenkostenabrechnung 2024", datum: "2025-05-10", fuerMieter: true },
    await pdf("nebenkostenabrechnung-2024.pdf", "Anna Beispiel", "Nebenkostenabrechnung 2024", ["Mieter: Erika und Max Mustermann", "Lindenallee 12, WE 1"]),
  );
  await legeDokumentAn(
    a,
    { mietverhaeltnisId: b.mvErika.id, kategorie: "MIETVERTRAG", titel: "Mietvertrag Mustermann", datum: "2022-03-01", fuerMieter: true },
    await pdf("mietvertrag-mustermann.pdf", "Anna Beispiel", "Wohnraummietvertrag", ["Mietsache: Lindenallee 12, WE 1, 22041 Hamburg", "Mieter: Erika und Max Mustermann", "Beginn: 01.04.2022"]),
  );
  const hausordnung = await pdf("hausordnung.pdf", HV, "Hausordnung Lindenhof", ["Ruhezeiten 22 bis 6 Uhr.", "Die Heizung im Treppenhaus nicht abdrehen.", "Fahrräder in den Fahrradkeller."]);
  await legeDokumentAn(
    a,
    { wohnobjektId: b.linden.id, kategorie: "SONSTIGES", titel: "Hausordnung Lindenhof", datum: "2021-06-01", fuerMieter: true },
    hausordnung,
  );
  // Versehentlich zweimal hochgeladen (Kandidat der Bereinigung „doppelte Dokumente“).
  await legeDokumentAn(a, { wohnobjektId: b.linden.id, kategorie: "SONSTIGES", titel: "hausordnung", datum: "2021-06-01" }, hausordnung);
  await legeDokumentAn(
    a,
    { wohnobjektId: b.linden.id, kategorie: "KORRESPONDENZ", titel: "Protokoll Eigentümerversammlung 2026", datum: "2026-06-18" },
    await pdf("protokoll-etv-2026.pdf", HV, "Protokoll der Eigentümerversammlung 2026", [
      "TOP 3: Erneuerung der Heizungsanlage – Angebote einholen.",
      "TOP 4: Wirtschaftsplan 2027 beschlossen.",
    ]),
  );

  // Gescannter Brief ohne Textebene: zeigt die Texterkennung (Paket „ocr“).
  await legeDokumentAn(
    a,
    { wohnobjektId: b.linden.id, kategorie: "KORRESPONDENZ", titel: "Schreiben der Hausverwaltung (Scan)", datum: "2026-02-02" },
    { name: "scan-schreiben-hausverwaltung.pdf", inhalt: await gescanntesBeispielPdf() },
  );

  // E-Mails, wie sie der Gmail-Abruf speichert (Zuordnung hier fest vorgegeben).
  const zu = (z: Partial<Zuordnung>): Zuordnung => ({ ...NICHT_ZUGEORDNET, stufe: "regel-adresse", ...z });
  const mail = (id: string, von: [string, string], betreff: string, datum: string, text: string, anhaenge: AusgewerteteNachricht["anhaenge"] = []): AusgewerteteNachricht => ({
    gmailId: `beispiel-${id}`,
    threadId: `beispiel-${id}`,
    von: `${von[0]} <${von[1]}>`,
    vonAdresse: von[1],
    an: [{ name: "Anna Beispiel", adresse: "vermietung@beispiel.example" }],
    cc: [],
    anText: "Anna Beispiel <vermietung@beispiel.example>",
    ccText: "",
    betreff,
    datum: new Date(datum),
    messageId: null, referenzen: null,
    text,
    anhaenge,
  });
  const ohneLaden = async () => Buffer.alloc(0);
  const wirtschaftsplan = await beispielPdf(HV, "Wirtschaftsplan 2027", ["Hausgeld WE 1 ab 01.01.2027: 325,00 EUR monatlich."]);
  await speichereNachricht(
    mail("etv", ["Hausverwaltung Nordlicht", "info@nordlicht-hv.example"], "Wirtschaftsplan 2027 und Hausgeld", "2026-12-15T09:12:00Z",
      "Sehr geehrte Eigentümer,\n\nanbei der beschlossene Wirtschaftsplan 2027. Das Hausgeld ändert sich ab Januar.\n\nMit freundlichen Grüßen\nThomas Lang",
      [{ dateiname: "wirtschaftsplan-2027.pdf", mimeTyp: "application/pdf", groesse: wirtschaftsplan.length, attachmentId: null, daten: wirtschaftsplan, einbettung: null }]),
    zu({ wohnobjektId: b.linden.id, hausverwaltungId: b.hv.id }),
    ohneLaden,
  );
  // Outlook-artige Antwort: Signaturbild (image001.png, per cid: im Text) und der Wirtschaftsplan noch einmal angehängt.
  // Das Bild wird nicht abgelegt, das PDF liegt schon am Wohnobjekt: beides steht als Vermerk an der E-Mail.
  const signatur = musterPng(180, 60, 12_000, 7);
  await speichereNachricht(
    mail("etv-nachtrag", ["Hausverwaltung Nordlicht", "info@nordlicht-hv.example"], "AW: Wirtschaftsplan 2027 und Hausgeld", "2026-12-16T10:30:00Z",
      "Sehr geehrte Eigentümer,\n\nzur Sicherheit noch einmal der Wirtschaftsplan im Anhang.\n\nMit freundlichen Grüßen\nThomas Lang\nHausverwaltung Nordlicht GmbH",
      [
        { dateiname: "image001.png", mimeTyp: "image/png", groesse: signatur.length, attachmentId: null, daten: signatur, einbettung: "cid-verweis" },
        { dateiname: "wirtschaftsplan-2027.pdf", mimeTyp: "application/pdf", groesse: wirtschaftsplan.length, attachmentId: null, daten: wirtschaftsplan, einbettung: null },
      ]),
    zu({ wohnobjektId: b.linden.id, hausverwaltungId: b.hv.id }),
    ohneLaden,
  );
  // Altbestand wie vor der Erkennung eingebetteter Bilder: ein als Anhang gesendetes Signaturbild wurde Dokument
  // (Kandidat der Bereinigung unter Postfach › Bereinigen).
  const altLogo = musterPng(200, 80, 14_000, 11);
  await speichereNachricht(
    mail("rauchmelder-rueckfrage", ["Klaus Kehr", "kehr@example.com"], "Re: Termin Rauchmelder-Wartung", "2026-11-29T07:45:00Z",
      "Guten Morgen,\n\nder 14. Januar passt, ich komme gegen 9 Uhr.\n\nGruß\nKlaus Kehr",
      [{ dateiname: "logo-kehr.png", mimeTyp: "image/png", groesse: altLogo.length, attachmentId: null, daten: altLogo, einbettung: null }]),
    zu({ wohnobjektId: b.linden.id, kontaktId: b.hausmeister.id, stufe: "kontakt" }),
    ohneLaden,
  );
  const heizungMail = await speichereNachricht(
    mail("heizung", ["Erika Mustermann", "erika.mustermann@example.com"], "Heizung im Bad wird nicht warm", "2026-12-12T17:40:00Z",
      "Hallo Frau Beispiel,\n\nseit gestern wird die Heizung im Bad nicht mehr warm. Können Sie jemanden schicken?\n\nViele Grüße\nErika Mustermann"),
    zu({ mietverhaeltnisId: b.mvErika.id, stufe: "mieter" }),
    ohneLaden,
  );
  await speichereNachricht(
    mail("rauchmelder", ["Klaus Kehr", "kehr@example.com"], "Termin Rauchmelder-Wartung", "2026-11-28T08:05:00Z",
      "Guten Morgen,\n\ndie jährliche Wartung der Rauchmelder steht an. Ich schlage den 14. Januar vor.\n\nGruß\nKlaus Kehr"),
    zu({ wohnobjektId: b.linden.id, kontaktId: b.hausmeister.id, stufe: "kontakt" }),
    ohneLaden,
  );

  // Aufgaben
  await legeAufgabeAn(a, { wohnobjektId: b.linden.id, titel: "Rauchmelder-Wartung beauftragen", kategorie: "Wartung", prioritaet: "HOCH", faelligAm: "2026-12-10" });
  await legeAufgabeAn(a, {
    wohnungId: b.we1.id,
    mietverhaeltnisId: b.mvErika.id,
    kontaktId: b.hausmeister.id,
    emailId: heizungMail.emailId,
    titel: "Heizung im Bad prüfen lassen",
    beschreibung: "Mieterin meldet kalten Heizkörper im Bad. Hausmeister beauftragen.",
    kategorie: "Reparatur",
    prioritaet: "DRINGEND",
    faelligAm: "2026-12-22",
  });
  await legeAufgabeAn(a, { wohnungId: b.we2.id, titel: "Zählerstände für Nebenkostenabrechnung anfordern", status: "IN_ARBEIT", prioritaet: "NIEDRIG", faelligAm: "2027-01-31" });
  await legeAufgabeAn(a, { wohnungId: b.we3.id, titel: "Kaution Jonas Beispiel abrechnen", status: "ERLEDIGT", kategorie: "Auszug", faelligAm: "2024-12-31" });

  // Verträge
  await legeVertragAn(a, {
    wohnobjektId: b.linden.id,
    kategorie: "VERSICHERUNG",
    name: "Haus- und Grundbesitzerhaftpflicht",
    anbieter: "Muster Versicherung AG",
    vertragsnummer: "HG-2022-0177",
    beginn: "2022-03-01",
    ende: "2027-02-28",
    kuendigungsfristMonate: "1",
    verlaengerungMonate: "12",
    jahreskosten: "218,00",
  });
  await legeVertragAn(a, {
    wohnobjektId: b.linden.id,
    kategorie: "WARTUNG",
    name: "Wartung Rauchwarnmelder",
    anbieter: "Rauchmelder-Service Nord (Beispiel)",
    beginn: "2023-01-01",
    ende: "2027-12-31",
    kuendigungsfristMonate: "3",
    verlaengerungMonate: "12",
    jahreskosten: "96,00",
    umlagefaehig: "ja",
  });
  await legeVertragAn(a, { kategorie: "TELEKOMMUNIKATION", name: "Mobilfunk Vermietung", anbieter: "Beispiel Mobil", beginn: "2024-05-01", jahreskosten: "119,88" });

  return { hausgeld, nk2024 };
}
