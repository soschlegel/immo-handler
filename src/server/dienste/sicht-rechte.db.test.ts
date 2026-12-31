// Datenbank-Test (Paket „zugang“): Jede Dienstfunktion behandelt Fremdes für eine eingeschränkte Bearbeiterin wie
// nicht vorhanden – Einzelabruf, Ändern, Löschen und Anlegen an fremden Orten werden abgelehnt (404 bzw. 403), ohne
// AuditLog-Eintrag und ohne Änderung; Listen, Summen, Auswahl und Suche enthalten nichts Fremdes (Ids und Marke).
// Ein Test ohne Datenbank verlangt, dass jede exportierte Dienstfunktion hier aufgerufen wird oder begründet fehlt.

import * as einheitReiter from "./einheit-reiter";
import * as objektReiter from "./objekt-reiter";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ZugriffsFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import * as abrechnungGrundsteuer from "./abrechnung-grundsteuer";
import * as abrechnungKi from "./abrechnung-ki";
import * as abrechnungen from "./abrechnungen";
import * as bankverbindung from "./bankverbindung";
import * as anzeigeAbruf from "./anzeige-abruf";
import * as besichtigungAbschluss from "./besichtigung-abschluss";
import * as besichtigungen from "./besichtigungen";
import * as bestandWirkung from "./bestand-wirkung";
import * as finanzierungsuebersicht from "./finanzierungsuebersicht";
import * as richtwerte from "./richtwerte";
import * as sanierung from "./sanierung";
import * as sanierungVorschlaege from "./sanierung-vorschlaege";
import * as kaufReiter from "./kauf-reiter";
import * as unterlagen from "./unterlagen";
import * as unterlagenHinweise from "./unterlagen-hinweise";
import * as auslesevorschlaege from "./auslesevorschlaege";
import * as exposeUebernahme from "./expose-uebernahme";
import * as kandidatAusExpose from "./kandidat-aus-expose";
import * as vergleichsmiete from "./vergleichsmiete";
import * as vergleichsmieteUebernahme from "./vergleichsmiete-uebernahme";
import * as apiKeys from "./api-keys";
import * as auditAnsicht from "./audit-ansicht";
import * as aufgaben from "./aufgaben";
import { THEMEN } from "@/lib/auswertungen/wahl";
import * as auswertungen from "./auswertungen";
import * as auswertungenPdf from "./auswertungen-pdf";
import * as belege from "./belege";
import * as buchungen from "./buchungen";
import * as buchungSperre from "./buchung-sperre";
import * as belegBuchung from "./beleg-buchung";
import * as darlehen from "./darlehen";
import * as abschreibungen from "./abschreibungen";
import * as anfahrten from "./anfahrten";
import * as kilometersatz from "./kilometersatz";
import * as steuerberater from "./steuerberater";
import * as ruecklagenplan from "./ruecklagenplan";
import * as ohneAbschreibung from "./ohne-abschreibung";
import * as dokumentAuswahl from "./dokument-auswahl";
import * as dokumentVerweise from "./dokument-verweise";
import * as dokumentVorschau from "./dokument-vorschau";
import * as dokumente from "./dokumente";
import * as eigentum from "./eigentum";
import * as eigentuemer from "./eigentuemer";
import * as eingang from "./eingang";
import * as eingangZuordnen from "./eingang-zuordnen";
import * as fotosDokument from "./fotos-dokument";
import * as emailBestaetigung from "./email-bestaetigung";
import * as emailRegeln from "./email-regeln";
import * as emails from "./emails";
import * as dokumentUebersicht from "./dokument-uebersicht";
import * as emailVorschlag from "./email-vorschlag";
import * as mvWohnung from "./mietverhaeltnis-wohnung";
import * as erinnerungen from "./erinnerungen";
import * as erinnerungenGeraete from "./erinnerungen-geraete";
import * as einrichtung from "./einrichtung";
import * as energieausweise from "./energieausweise";
import * as expose from "./expose";
import * as finanzAuswahl from "./finanz-auswahl";
import * as gmailVerbindung from "./gmail-verbindung";
import * as grundsteuer from "./grundsteuer";
import * as hausverwaltungen from "./hausverwaltungen";
import * as kiEndpunkte from "./ki-endpunkte";
import * as kaufkandidaten from "./kaufkandidaten";
import * as kaufkandidatenUebernahme from "./kaufkandidaten-uebernahme";
import * as kontakte from "./kontakte";
import * as kontaktObjekte from "./kontakt-objekte";
import * as kontaktZusammenfuehren from "./kontakt-zusammenfuehren";
import * as kontaktVerlauf from "./kontakt-verlauf";
import * as kontaktDubletten from "./kontakt-dubletten";
import * as adressbuch from "./adressbuch";
import * as mailBereinigung from "./mail-bereinigung";
import * as mieterportal from "./mieterportal";
import * as mieterportalUebergaben from "./mieterportal-uebergaben";
import * as mieterportalMietkonto from "./mieterportal-mietkonto";
import * as mietstufen from "./mietstufen";
import * as hauskosten from "./hauskosten";
import * as nebenkosten from "./nebenkosten";
import * as nebenkostenFristen from "./nebenkosten-fristen";
import * as mietverhaeltnisReiter from "./mietverhaeltnis-reiter";
import * as nebenkostenPdf from "./nebenkosten-pdf";
import * as nebenkostenStand from "./nebenkosten-stand";
import * as nebenkostenVorauszahlung from "./nebenkosten-vorauszahlung";
import * as mietkonto from "./mietkonto";
import * as mietkontoSchreiben from "./mietkonto-schreiben";
import * as mietkontoAltbestand from "./mietkonto-altbestand";
import * as abrechnungFest from "./abrechnung-fest";
import * as abrechnungVersand from "./abrechnung-versand";
import * as mietkontoZuordnen from "./mietkonto-zuordnen";
import * as mieterZugang from "./mieter-zugang";
import * as mieteransicht from "./mieteransicht";
import * as mieteradresse from "./mieteradresse";
import * as mietverhaeltnisse from "./mietverhaeltnisse";
import * as mietvertraege from "./mietvertraege";
import * as vertragsakte from "./vertragsakte";
import * as vertragsdokumente from "./vertragsdokumente";
import * as einheitLeiste from "./einheit-leiste";
import * as mietverhaeltnisHerkunft from "./mietverhaeltnis-herkunft";
import * as neuvermietungWeg from "./neuvermietung-weg";
import * as neuvermietungen from "./neuvermietungen";
import * as neuvermietungErmittlung from "./neuvermietung-ermittlung";
import * as umlagevorgabe from "./umlagevorgabe";
import * as fernablesung from "./fernablesung";
import * as stichtage from "./stichtage";
import * as vertragsbedingungen from "./vertragsbedingungen";
import * as interessentenSchreiben from "./interessenten-schreiben";
import * as interessenten from "./interessenten";
import * as interessentenLinks from "./interessenten-links";
import * as interessentenLinkliste from "./interessenten-linkliste";
import * as interessentenLoeschen from "./interessenten-loeschen";
import * as interessentenNachweise from "./interessenten-nachweise";
import * as interessentenUebernahme from "./interessenten-uebernahme";
import * as interessentenVorschlaege from "./interessenten-vorschlaege";
import * as mieterBank from "./mieter-bank";
import * as wohnungsgeber from "./wohnungsgeber";
import * as schaeden from "./schaeden";
import * as schaedenBezuege from "./schaeden-bezuege";
import * as vorgaenge from "./vorgaenge";
import * as schaedenFotos from "./schaeden-fotos";
import * as schaedenSchreiben from "./schaeden-schreiben";
import * as mailEntwuerfe from "./mail-entwuerfe";
import * as mailEntwuerfeDokumente from "./mail-entwuerfe-dokumente";
import * as mailListen from "./mail-listen";
import * as mailVersand from "./mail-versand";
import * as mieterportalMitteilungen from "./mieterportal-mitteilungen";
import * as mieterportalSchaeden from "./mieterportal-schaeden";
import * as kuendigungen from "./kuendigungen";
import * as kuendigungAblauf from "./kuendigung-ablauf";
import * as auszugAufgaben from "./auszug-aufgaben";
import * as aufhebungsvertraege from "./aufhebungsvertraege";
import * as nutzer from "./nutzer";
import * as selbstnutzungen from "./selbstnutzungen";
import { bauePruefbestand, ernaAkteur, fingerabdruck, fremdesIn, MARKE, type Pruefbestand } from "./sicht-test-hilfe";
import * as steuerReport from "./steuer-report";
import * as suche from "./suche";
import * as schnellsuche from "./schnellsuche";
import * as alsNaechstes from "./als-naechstes";
import { hatTestDatenbank } from "./test-hilfe";
import * as texterkennung from "./texterkennung";
import * as wartung from "./wartung";
import * as uebergabeAnsicht from "./uebergabe-ansicht";
import * as uebergabeDateien from "./uebergabe-dateien";
import * as uebergabePdf from "./uebergabe-pdf";
import * as uebergabeprotokolle from "./uebergabeprotokolle";
import * as szenarien from "./szenarien";
import * as uebersicht from "./uebersicht";
import * as uploadAdressen from "./upload-adressen";
import * as vermieterangaben from "./vermieterangaben";
import * as vertraege from "./vertraege";
import * as vertragEntscheidung from "./vertrag-entscheidung";
import * as unterschriftEinsetzen from "./unterschrift-einsetzen";
import * as unterschriftsbild from "./unterschriftsbild";
import * as versandwege from "./versandwege";
import * as wohnobjekte from "./wohnobjekte";
import * as wohnungen from "./wohnungen";
import * as schluesselVorschlag from "./schluessel-vorschlag";
import * as zaehler from "./zaehler";
import * as zaehlerstaende from "./zaehlerstaende";
import * as kaution from "./kaution";
import * as kautionAbrechnung from "./kaution-abrechnung";
import * as kautionErledigung from "./kaution-erledigung";
import * as versandMietzeit from "./versand-mietzeit";
import * as mahnwesen from "./mahnwesen";
import * as mieterhoehungen from "./mieterhoehungen";
import * as mietanpassung from "./mietanpassung";
import * as zaehlerstandFoto from "./zaehlerstand-foto";
import * as zugang from "./zugang";
import * as kontoabgleich from "./kontoabgleich";
import * as kontoabgleichPruefliste from "./kontoabgleich-pruefliste";
import * as kontoabgleichZuordnungen from "./kontoabgleich-zuordnungen";
import * as kontoabgleichVerknuepfen from "./kontoabgleich-verknuepfen";
import * as kontoabgleichNeuBerechnen from "./kontoabgleich-neu-berechnen";
import * as kontoabgleichRestschuld from "./kontoabgleich-restschuld";
import * as kontoabgleichAufteilen from "./kontoabgleich-aufteilen";
import * as kontoabgleichZuruecknehmen from "./kontoabgleich-zuruecknehmen";
import { ibanHash as kontoIbanHash } from "@/server/kontoabgleich/schluessel";

type Aufruf = [string, (a: Akteur) => Promise<unknown>];

/** Paket „kuendigung“: gültige Eingabe, damit die Ablehnung am Bereich liegt */
const KUENDIGUNG = { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2024-03-04" };
const txt = (name: string, text = "x") => ({ name, inhalt: new TextEncoder().encode(text) });
const bild = { name: "f.jpg", inhalt: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) };
const mappe = (bereich: { art: "gesamt" } | { art: "wohnobjekt" | "wohnung"; id: string }, sicht: "steuerlich" | "angefallen" = "steuerlich") =>
  ({ jahr: 2024, sicht, bereich, steuer: "alle", art: null }) as const;

/** Paket „erinnerungen“: Hinweis und Gerät des Admins (im Aufbau angelegt). */
const fremdeErinnerung = { erinnerungId: "", geraetId: "" };

/** Paket „konto“: Import, Umsatz, Zuordnung und Regel des Admins; ein eigener Umsatz Ernas mit fremdem Ziel. */
const konto = { importId: "", umsatzId: "", zuordnungId: "", regelId: "", ernaUmsatzId: "", ernaAusgangId: "", aufteilungId: "" };
const KONTO_IBAN_FREMD = "DE02120300000000202051";
const kontoDatei = () =>
  new TextEncoder().encode(
    "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN\n01.12.2026;Paul Zahler;Miete;900,00;DE02120300000000202051\n01.12.2026;Paul Zahler;99.1-12.26 Hausgeld 500,00;-500,00;DE02100500000054540402\n",
  );

/** Zugriffe auf Fremdes: müssen abgelehnt werden (404, 403 oder 400). */
function fremdeAufrufe(b: Pruefbestand, ernaKey: Akteur): Aufruf[] {
  const f = b.fremd;
  const bu = { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2024-01-01" };
  return [
    // Stammdaten
    ["holeHausverwaltung", (a) => hausverwaltungen.holeHausverwaltung(a, f.hvFremd.id)],
    ["aendereHausverwaltung", (a) => hausverwaltungen.aendereHausverwaltung(a, f.hvFremd.id, 1, { name: "X" })],
    ["loescheHausverwaltung", (a) => hausverwaltungen.loescheHausverwaltung(a, f.hvFremd.id)],
    ["holeWohnobjekt", (a) => wohnobjekte.holeWohnobjekt(a, f.o2.id)],
    ["aendereWohnobjekt", (a) => wohnobjekte.aendereWohnobjekt(a, f.o2.id, 1, { name: "X", strasse: "X", plz: "1", ort: "X" })],
    ["aendereWohnobjekt (Hülle Mischhaus)", (a) => wohnobjekte.aendereWohnobjekt(a, b.eigen.o3.id, 1, { name: "X", strasse: "X", plz: "1", ort: "X" })],
    ["aendereWohnobjekt (fremde Hausverwaltung)", (a) => wohnobjekte.aendereWohnobjekt(a, b.eigen.o1.id, 1, { name: "Eigenhof", strasse: "Weg 1", plz: "12345", ort: "Berlin", hausverwaltungId: f.hvFremd.id })],
    ["loescheWohnobjekt", (a) => wohnobjekte.loescheWohnobjekt(a, f.o2.id)],
    ["mitgeloeschtMitWohnobjekt", (a) => wohnobjekte.mitgeloeschtMitWohnobjekt(a, f.o2.id)],
    // Paket „kaufrechner“
    ["holeRechenrahmen", (a) => szenarien.holeRechenrahmen(a, f.o2.id)],
    ["listeSzenarien (fremdes Objekt)", (a) => szenarien.listeSzenarien(a, { wohnobjektId: f.o2.id })],
    // Paket „schnell“
    ["kaufInhaltAmObjekt", (a) => kaufReiter.kaufInhaltAmObjekt(a, f.o2.id)],
    ["zaehleObjektReiter", (a) => objektReiter.zaehleObjektReiter(a, f.o2.id)],
    ["zaehleEinheitReiter", (a) => einheitReiter.zaehleEinheitReiter(a, f.w2.id)],
    ["zaehleMietverhaeltnisReiter", (a) => mietverhaeltnisReiter.zaehleMietverhaeltnisReiter(a, f.mv2.id)],
    ["holeSzenario", (a) => szenarien.holeSzenario(a, f.sz.id)],
    ["legeSzenarioAn", (a) => szenarien.legeSzenarioAn(a, { wohnobjektId: f.o2.id, name: "X" })],
    ["aendereSzenario", (a) => szenarien.aendereSzenario(a, f.sz.id, 1, { name: "X" })],
    ["kopiereSzenario", (a) => szenarien.kopiereSzenario(a, f.sz.id)],
    ["loescheSzenario", (a) => szenarien.loescheSzenario(a, f.sz.id)],
    ["setzeKandidatStatus", (a) => kaufkandidaten.setzeKandidatStatus(a, f.kand.id, 1, { status: "VERWORFEN" })],
    ["uebernimmInBestand", (a) => kaufkandidatenUebernahme.uebernimmInBestand(a, f.kand.id, 1, { szenarioId: f.kandSz.id, kaufdatum: "2025-01-01", darlehen: ["0"], abschreibung: "ja" })],
    ["abschreibungsVorschlaege", (a) => kaufkandidatenUebernahme.abschreibungsVorschlaege(a, f.kand.id)],
    // Paket „kauf2“
    ["listeAuslesevorschlaege (fremdes Objekt)", (a) => auslesevorschlaege.listeAuslesevorschlaege(a, { wohnobjektId: f.kand.id })],
    ["holeAuslesevorschlag", (a) => auslesevorschlaege.holeAuslesevorschlag(a, f.exVorschlag.id)],
    ["holeAuslesevorschlag (Einheit)", (a) => auslesevorschlaege.holeAuslesevorschlag(a, f.vmVorschlag.id)],
    ["legeExposeVorschlagAn (fremder Kandidat)", (a) => auslesevorschlaege.legeExposeVorschlagAn(a, { wohnobjektId: f.kand.id, daten: { kaufpreisCent: 1 } })],
    ["verwerfeAuslesevorschlag", (a) => auslesevorschlaege.verwerfeAuslesevorschlag(a, f.exVorschlag.id, 1)],
    ["starteExposeAuslesen", (a) => auslesevorschlaege.starteExposeAuslesen(a, f.kandExpose.id)],
    ["starteVergleichsmieteVorschlag", (a) => auslesevorschlaege.starteVergleichsmieteVorschlag(a, f.mietspiegel.id, {})],
    ["holeExposePruefung", (a) => exposeUebernahme.holeExposePruefung(a, f.exVorschlag.id)],
    ["uebernimmExposeVorschlag", (a) => exposeUebernahme.uebernimmExposeVorschlag(a, f.exVorschlag.id, 1, { felder: ["kaufpreis"], objektVersion: 1 })],
    ["holeVergleichsmietePruefung", (a) => vergleichsmieteUebernahme.holeVergleichsmietePruefung(a, f.vmVorschlag.id)],
    ["uebernimmVergleichsmieteVorschlag", (a) => vergleichsmieteUebernahme.uebernimmVergleichsmieteVorschlag(a, f.vmVorschlag.id, 1, { felder: ["spanne"], zielVersion: 1 })],
    ["setzeVergleichsmiete (Objekt)", (a) => vergleichsmiete.setzeVergleichsmiete(a, { wohnobjektId: f.o2.id }, 1, { vergleichsmieteVon: "8", vergleichsmieteBis: "9" })],
    ["setzeVergleichsmiete (Einheit)", (a) => vergleichsmiete.setzeVergleichsmiete(a, { wohnungId: f.w3b.id }, 1, { vergleichsmieteVon: "8", vergleichsmieteBis: "9" })],
    ["holeMieteImVergleich", (a) => vergleichsmiete.holeMieteImVergleich(a, f.w2.id)],
    ["rufeAnzeigeAb", (a) => anzeigeAbruf.rufeAnzeigeAb(a, f.kand.id)],
    ["legeKandidatAusExposeAn (fremder Eingang)", (a) => kandidatAusExpose.legeKandidatAusExposeAn(a, { eingangId: f.eingangId }, null)],
    // Paket „kauf3“
    ["holeSanierung", (a) => sanierung.holeSanierung(a, f.kand.id)],
    ["listeSanierungen (fremdes Objekt)", (a) => sanierung.listeSanierungen(a, { wohnobjektId: f.kand.id })],
    ["setzeBauteilZustand", (a) => sanierung.setzeBauteilZustand(a, f.kand.id, "bad", 1, { zustand: "GUT" })],
    ["setzeBauteilZustand (neu)", (a) => sanierung.setzeBauteilZustand(a, f.kand.id, "dach", 0, { zustand: "GUT" })],
    ["setzeRichtwert (nur ADMIN)", (a) => richtwerte.setzeRichtwert(a, { bauteil: "bad", von: "1", bis: "2" })],
    ["holeUnterlagen", (a) => unterlagen.holeUnterlagen(a, f.kand.id)],
    ["setzeUnterlage", (a) => unterlagen.setzeUnterlage(a, f.kand.id, 1, { schluessel: "grundbuch", status: "OFFEN" })],
    ["listeBesichtigungen (fremdes Objekt)", (a) => besichtigungen.listeBesichtigungen(a, { wohnobjektId: f.kand.id })],
    ["holeBesichtigung", (a) => besichtigungen.holeBesichtigung(a, f.besichtigung.id)],
    ["legeBesichtigungAn", (a) => besichtigungen.legeBesichtigungAn(a, f.kand.id, { datum: "2026-12-01" })],
    ["aendereBesichtigung", (a) => besichtigungen.aendereBesichtigung(a, f.besichtigung.id, 1, { eindruck: "X" })],
    ["loescheBesichtigung", (a) => besichtigungen.loescheBesichtigung(a, f.besichtigung.id)],
    ["fuegeBesichtigungsFotoHinzu", (a) => besichtigungAbschluss.fuegeBesichtigungsFotoHinzu(a, f.besichtigung.id, "bad", { name: "f.jpg", inhalt: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) })],
    ["entferneBesichtigungsFoto", (a) => besichtigungAbschluss.entferneBesichtigungsFoto(a, f.besichtigung.id, f.dokO2.id)],
    ["schliesseBesichtigungAb", (a) => besichtigungAbschluss.schliesseBesichtigungAb(a, f.besichtigung.id, 1, { bauteile: [] })],
    ["holeBestandSummen (fremder Eigentümer)", (a) => bestandWirkung.holeBestandSummen(a, f.F.id)],
    ["erzeugeFinanzierungsuebersicht", (a) => finanzierungsuebersicht.erzeugeFinanzierungsuebersicht(a, f.kandSz.id, {})],
    ["starteSanierungsVorschlag", (a) => sanierungVorschlaege.starteSanierungsVorschlag(a, f.kandExpose.id)],
    ["starteWegPruefung", (a) => sanierungVorschlaege.starteWegPruefung(a, f.protokoll.id)],
    ["legeSanierungsVorschlagAn", (a) => sanierungVorschlaege.legeSanierungsVorschlagAn(a, { wohnobjektId: f.kand.id, daten: { bauteile: [{ bauteil: "bad", zustand: "GUT", begruendung: "x", fundstelle: "x" }] } })],
    ["holeSanierungsPruefung", (a) => sanierungVorschlaege.holeSanierungsPruefung(a, f.saVorschlag.id)],
    ["uebernimmSanierungsVorschlag", (a) => sanierungVorschlaege.uebernimmSanierungsVorschlag(a, f.saVorschlag.id, 1, { bauteile: ["bad"], versionen: { bad: 1 } })],
    ["holeWegPruefung", (a) => sanierungVorschlaege.holeWegPruefung(a, f.wegVorschlag.id)],
    ["uebernimmWegPruefung", (a) => sanierungVorschlaege.uebernimmWegPruefung(a, f.wegVorschlag.id, 1, { funde: [0] })],
    ["listeUnterlagenHinweise (fremdes Objekt)", (a) => unterlagenHinweise.listeUnterlagenHinweise(a, { wohnobjektId: f.kand.id })],
    ["holeUnterlagenHinweis", (a) => unterlagenHinweise.holeUnterlagenHinweis(a, f.hinweis.id)],
    ["setzeHinweisStatus", (a) => unterlagenHinweise.setzeHinweisStatus(a, f.hinweis.id, 1, { status: "IN_NOTIZ" })],
    ["uebernimmHinweisInSzenario", (a) => unterlagenHinweise.uebernimmHinweisInSzenario(a, f.hinweis.id, { szenarioId: f.kandSz.id, ziel: "sonstige", szenarioVersion: 1 })],
    ["holeWohnung", (a) => wohnungen.holeWohnung(a, f.w2.id)],
    ["holeWohnung (fremde Einheit im Mischhaus)", (a) => wohnungen.holeWohnung(a, f.w3b.id)],
    ["legeWohnungAn", (a) => wohnungen.legeWohnungAn(a, f.o2.id, { bezeichnung: "X" })],
    ["legeWohnungAn (Hülle)", (a) => wohnungen.legeWohnungAn(a, b.eigen.o3.id, { bezeichnung: "X" })],
    ["holeSchluesselVorschlag", (a) => schluesselVorschlag.holeSchluesselVorschlag(a, f.w2.id)],
    ["aendereWohnung", (a) => wohnungen.aendereWohnung(a, f.w2.id, 1, { bezeichnung: "X" })],
    ["loescheWohnung", (a) => wohnungen.loescheWohnung(a, f.w2.id)],
    ["holeSelbstnutzung", (a) => selbstnutzungen.holeSelbstnutzung(a, f.sn.id)],
    ["legeSelbstnutzungAn", (a) => selbstnutzungen.legeSelbstnutzungAn(a, f.w2.id, { beginn: "2030-01-01" })],
    ["aendereSelbstnutzung", (a) => selbstnutzungen.aendereSelbstnutzung(a, f.sn.id, 1, { beginn: "2023-01-01" })],
    ["loescheSelbstnutzung", (a) => selbstnutzungen.loescheSelbstnutzung(a, f.sn.id)],
    ["holeMietverhaeltnis", (a) => mietverhaeltnisse.holeMietverhaeltnis(a, f.mv2.id)],
    ["legeMietverhaeltnisAn", (a) => mietverhaeltnisse.legeMietverhaeltnisAn(a, f.w2.id, { beginn: "2030-01-01", kaltmiete: "1", mieter: [{ name: "X" }] })],
    ["aendereMietverhaeltnis", (a) => mietverhaeltnisse.aendereMietverhaeltnis(a, f.mv2.id, 1, { beginn: "2024-01-01", kaltmiete: "1", mieter: [{ name: "X" }] })],
    ["beendeMietverhaeltnis", (a) => mietverhaeltnisse.beendeMietverhaeltnis(a, f.mv2.id, 1, { ende: "2025-01-01" })],
    ["loescheMietverhaeltnis", (a) => mietverhaeltnisse.loescheMietverhaeltnis(a, f.mv2.id)],
    // Paket „mietkonto“
    ["listeMietstufen", (a) => mietstufen.listeMietstufen(a, f.mv2.id)],
    ["holeMietstufe", (a) => mietstufen.holeMietstufe(a, f.stufe.id)],
    ["legeMietstufeAn", (a) => mietstufen.legeMietstufeAn(a, f.mv2.id, { gueltigAb: "2030-01-01", kaltmiete: "1" })],
    ["aendereMietstufe", (a) => mietstufen.aendereMietstufe(a, f.stufe.id, 1, { gueltigAb: "2024-01-01", kaltmiete: "1" })],
    ["loescheMietstufe", (a) => mietstufen.loescheMietstufe(a, f.stufe.id)],
    ["holeMietkonto", (a) => mietkonto.holeMietkonto(a, f.mv2.id)],
    ["setzeSchonfrist (nur ADMIN)", (a) => mietkonto.setzeSchonfrist(a, { schonfristTage: "3" })],
    ["erfasseMietzahlung", (a) => mietkontoSchreiben.erfasseMietzahlung(a, f.mv2.id, { datum: "2024-05-01", betrag: "1" })],
    ["legeMonatsAnpassungAn", (a) => mietkontoSchreiben.legeMonatsAnpassungAn(a, f.mv2.id, { monat: "2024-05", kaltmiete: "0", nebenkostenVorauszahlung: "0", grund: "x" })],
    ["aendereMonatsAnpassung", (a) => mietkontoSchreiben.aendereMonatsAnpassung(a, f.anpassung.id, 1, { monat: "2024-03", kaltmiete: "1", nebenkostenVorauszahlung: "0", grund: "x" })],
    ["loescheMonatsAnpassung", (a) => mietkontoSchreiben.loescheMonatsAnpassung(a, f.anpassung.id)],
    ["vorschauKontoAb", (a) => mietkontoAltbestand.vorschauKontoAb(a, f.mv2.id, { kontoAb: "2024-06-01" })],
    ["setzeKontoAb", (a) => mietkontoAltbestand.setzeKontoAb(a, f.mv2.id, 1, { kontoAb: "2024-06-01" })],
    ["setzeMietkontoFuerMieter", (a) => mietkontoAltbestand.setzeMietkontoFuerMieter(a, f.mv2.id, 1, true)],
    ["setzeAbrechnungsVersand", (a) => abrechnungVersand.setzeAbrechnungsVersand(a, f.nebenkosten.id, 1, { versendetAm: "2025-01-01" })],
    ["setzeAbrechnungsNotiz", (a) => abrechnungFest.setzeAbrechnungsNotiz(a, f.nebenkosten.id, 1, { notiz: "x" })],
    // Paket „nebenkosten“
    ["erstelleNebenkostenabrechnung", (a) => nebenkosten.erstelleNebenkostenabrechnung(a, f.mv2.id, { jahr: "2023" })],
    ["holeNebenkostenStand", (a) => nebenkostenStand.holeNebenkostenStand(a, f.nebenkosten.id)],
    ["erzeugeNebenkostenPdf", (a) => nebenkostenPdf.erzeugeNebenkostenPdf(a, f.nebenkosten.id, {})],
    ["uebernimmKosten", (a) => nebenkosten.uebernimmKosten(a, f.nebenkosten.id, 1, { buchungen: [{ id: f.bu.id, an: "on", kostenart: "13" }] })],
    ["aktualisiereNebenkosten", (a) => nebenkosten.aktualisiereNebenkosten(a, f.nebenkosten.id, 1)],
    ["setzeNebenkostenPosten", (a) => nebenkosten.setzeNebenkostenPosten(a, f.nebenkosten.id, 1, { bezeichnung: "X", kostenart: "13", umlageschluessel: "DIREKT", gesamtbetrag: "1" })],
    ["entscheideStichtag", (a) => stichtage.entscheideStichtag(a, f.nebenkosten.id, 1, { postenId: "x", regel: "kabel-2024", entscheidung: "BESTAETIGT" })],
    ["entscheideHauspostenStichtag", (a) => stichtage.entscheideHauspostenStichtag(a, f.hauskosten.id, 1, { postenId: "x", regel: "kabel-2024", entscheidung: "BESTAETIGT" })],
    ["entscheideCo2Angaben", (a) => stichtage.entscheideCo2Angaben(a, f.nebenkosten.id, 1, { entscheidung: "ZURUECKNEHMEN" })],
    ["holeAbrechnungsHinweise", (a) => nebenkostenStand.holeAbrechnungsHinweise(a, f.nebenkosten.id)],
    ["holeFernablesung", (a) => fernablesung.holeFernablesung(a, f.o2.id)],
    ["setzeFernablesung", (a) => fernablesung.setzeFernablesung(a, f.o2.id, 1, { fernablesbar: "JA" })],
    ["entferneNebenkostenPosten", (a) => nebenkosten.entferneNebenkostenPosten(a, f.nebenkosten.id, 1, "x")],
    ["setzeNebenkostenVorauszahlungen", (a) => nebenkostenVorauszahlung.setzeNebenkostenVorauszahlungen(a, f.nebenkosten.id, 1, { grundlage: "SOLL" })],
    ["uebernimmNeueVorauszahlung", (a) => nebenkostenVorauszahlung.uebernimmNeueVorauszahlung(a, f.nebenkosten.id, 1, { gueltigAb: "2025-03-01", betrag: "1" })],
    ["holeHauskosten", (a) => hauskosten.holeHauskosten(a, f.hauskosten.id)],
    ["holeHauskosten (Hülle)", (a) => hauskosten.holeHauskosten(a, f.hauskostenMisch.id)],
    ["holeHauskostenStand", (a) => hauskosten.holeHauskostenStand(a, f.hauskosten.id)],
    ["legeHauskostenAn", (a) => hauskosten.legeHauskostenAn(a, f.o2.id, { jahr: "2025" })],
    ["legeHauskostenAn (Hülle)", (a) => hauskosten.legeHauskostenAn(a, b.eigen.o3.id, { jahr: "2025" })],
    ["aendereHauskosten", (a) => hauskosten.aendereHauskosten(a, f.hauskostenMisch.id, 1, { jahr: "2024" })],
    ["loescheHauskosten", (a) => hauskosten.loescheHauskosten(a, f.hauskosten.id)],
    ["uebernimmHauskostenBuchungen", (a) => hauskosten.uebernimmHauskostenBuchungen(a, f.hauskostenMisch.id, 1, { buchungen: [{ id: f.buO3.id, an: "on", kostenart: "13" }] })],
    ["erzeugeAbrechnungenAusHauskosten", (a) => hauskosten.erzeugeAbrechnungenAusHauskosten(a, f.hauskostenMisch.id)],
    ["vorschauMietzahlung", (a) => mietkontoSchreiben.vorschauMietzahlung(a, f.mv2.id, { datum: "2024-05-01", betrag: "1" })],
    ["mietbuchungenOhneMietverhaeltnis", (a) => mietkontoZuordnen.mietbuchungenOhneMietverhaeltnis(a, f.mv2.id)],
    ["ordneMietbuchungenZu", (a) => mietkontoZuordnen.ordneMietbuchungenZu(a, f.mv2.id)],
    ["holeMeinMietkonto", (a) => mieterportalMietkonto.holeMeinMietkonto(a, f.mv2.id)],
    ["listeKontakte", (a) => kontakte.listeKontakte(a, { art: "wohnobjekt", id: f.o2.id })],
    ["holeKontakt", (a) => kontakte.holeKontakt(a, f.kontaktMv.id)],
    ["legeKontaktAn", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektId: f.o2.id })],
    ["legeKontaktAn (Hülle)", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektId: b.eigen.o3.id })],
    ["aendereKontakt", (a) => kontakte.aendereKontakt(a, f.kontaktObjekt.id, 1, { rolle: "HAUSMEISTER", name: "X" })],
    ["loescheKontakt", (a) => kontakte.loescheKontakt(a, f.kontaktObjekt.id)],
    // Paket „kontakte“
    ["listeKontakte (Mietverhältnis)", (a) => kontakte.listeKontakte(a, { art: "mietverhaeltnis", id: f.mv2.id })],
    ["verlangeKontakt", (a) => kontakte.verlangeKontakt(a, f.kontaktObjekt.id, "lesen")],
    ["kontaktRechte", (a) => kontakte.kontaktRechte(a, f.kontaktMv.id)],
    ["legeKontaktAn (eigenes und fremdes Objekt)", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektIds: [b.eigen.o1.id, f.o2.id] })],
    ["legeKontaktAn (allgemein)", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", ort: "allgemein" })],
    ["verlangeKontaktLoeschen", (a) => kontakte.verlangeKontaktLoeschen(a, f.kontaktObjekt.id)],
    ["kontakteZumZusammenfuehren", (a) => kontaktZusammenfuehren.kontakteZumZusammenfuehren(a, f.kontaktObjekt.id)],
    ["holeKontaktZusammenfuehrung", (a) => kontaktZusammenfuehren.holeKontaktZusammenfuehrung(a, f.kontaktObjekt.id, f.kontaktMv.id)],
    ["fuehreKontakteZusammen", (a) => kontaktZusammenfuehren.fuehreKontakteZusammen(a, f.kontaktObjekt.id, f.kontaktMv.id, { bleibt: 1, weg: 1 })],
    ["ordneKontaktZu (fremder Kontakt)", (a) => kontaktObjekte.ordneKontaktZu(a, f.kontaktObjekt.id, b.eigen.o1.id)],
    ["loeseKontaktVonObjekt", (a) => kontaktObjekte.loeseKontaktVonObjekt(a, f.kontaktObjekt.id, f.o2.id)],
    ["setzeKontaktFreigabe", (a) => kontaktObjekte.setzeKontaktFreigabe(a, f.kontaktObjekt.id, f.o2.id, { fuerMieter: "ja" })],
    ["setzeKontaktFuerAlle", (a) => kontaktObjekte.setzeKontaktFuerAlle(a, f.kontaktObjekt.id, { fuerAlleObjekte: "ja" })],
    ["holeKontaktVerlauf", (a) => kontaktVerlauf.holeKontaktVerlauf(a, f.kontaktObjekt.id)],
    ["listeAdressbuch (fremdes Objekt)", (a) => adressbuch.listeAdressbuch(a, { ort: { art: "wohnobjekt", id: f.o2.id } })],
    ["listeAdressbuch (fremde Einheit in der Hülle)", (a) => adressbuch.listeAdressbuch(a, { ort: { art: "wohnung", id: f.w3b.id } })],
    ["holeAdressbuchEintrag (Kontakt)", (a) => adressbuch.holeAdressbuchEintrag(a, `kontakt:${f.kontaktMv.id}`)],
    ["holeAdressbuchEintrag (Mieter)", (a) => adressbuch.holeAdressbuchEintrag(a, `mieter:${f.mieter2.id}`)],
    ["holeAdressbuchEintrag (Eigentümer)", (a) => adressbuch.holeAdressbuchEintrag(a, `eigentuemer:${f.F.id}`)],
    ["holeAdressbuchEintrag (Hausverwaltung)", (a) => adressbuch.holeAdressbuchEintrag(a, `hausverwaltung:${f.hvFremd.id}`)],
    // Dokumente
    ["listeDokumente", (a) => dokumente.listeDokumente(a, { art: "wohnung", id: f.w2.id })],
    // Paket „dokumente2“: jede Quelle der Dokumentauswahl
    ...["vertrag", "kuendigung", "protokoll"].map((q): Aufruf => [`ladeAuswahlDokumente (${q})`, (a) => dokumentAuswahl.ladeAuswahlDokumente(a, `${q}:${f.mv2.id}`)]),
    ["ladeAuswahlDokumente (schaden)", (a) => dokumentAuswahl.ladeAuswahlDokumente(a, `schaden:${f.schaden.id}`)],
    ["sucheAuswahlDokumente (unterlage)", (a) => dokumentAuswahl.sucheAuswahlDokumente(a, `unterlage:${f.o2.id}`, { id: f.dokW2.id })],
    ["listeDokumente (Objekt der Hülle)", (a) => dokumente.listeDokumente(a, { art: "wohnobjekt", id: b.eigen.o3.id })],
    ["holeDokument", (a) => dokumente.holeDokument(a, f.dokW2.id)],
    ["holeDokumentAngaben", (a) => dokumente.holeDokumentAngaben(a, f.dokW2.id)],
    ["holeDokument (am Objekt der Hülle)", (a) => dokumente.holeDokument(a, f.dokO3.id)],
    ["legeDokumentAn", (a) => dokumente.legeDokumentAn(a, { kategorie: "SONSTIGES", wohnungId: f.w2.id }, txt("x.txt"))],
    ["aendereDokument", (a) => dokumente.aendereDokument(a, f.dokW2.id, 1, { titel: "x", kategorie: "SONSTIGES" })],
    ["aendereDokument (eigenes an fremden Ort umhängen)", (a) => dokumente.aendereDokument(a, b.eigen.dok1.id, 1, { titel: "x", kategorie: "SONSTIGES", wohnungId: f.w2.id })],
    ["loescheDokument", (a) => dokumente.loescheDokument(a, f.dokMv.id)],
    ["belegVerweiseAufDokument", (a) => dokumentVerweise.belegVerweiseAufDokument(a, f.dokMv.id)],
    ["ladeDokumentDatei", (a) => dokumente.ladeDokumentDatei(a, f.dokW2.id)],
    ["dokumentDateiAngaben", (a) => dokumente.dokumentDateiAngaben(a, f.dokW2.id)],
    ["ladeDokumentVorschau", (a) => dokumentVorschau.ladeDokumentVorschau(a, f.dokW2.id)],
    ["dokumentVorschauAngaben", (a) => dokumentVorschau.dokumentVorschauAngaben(a, f.dokW2.id)],
    ["sendeDokumentAnKi", (a) => dokumente.sendeDokumentAnKi(a, f.dokW2.id)],
    ["pruefeDokumentZiel", (a) => dokumente.pruefeDokumentZiel(a, { kategorie: "SONSTIGES", mietverhaeltnisId: f.mv2.id })],
    ["texterkennungStand", (a) => texterkennung.texterkennungStand(a)],
    ["ablageStand", (a) => wartung.ablageStand(a)],
    ["starteTexterkennungNachlauf", (a) => texterkennung.starteTexterkennungNachlauf(a)],
    ["starteTexterkennung", (a) => texterkennung.starteTexterkennung(a, f.dokW2.id)],
    // Abrechnungen
    ["holeAbrechnung", (a) => abrechnungen.holeAbrechnung(a, f.nebenkosten.id)],
    ["abrechnungsAuswahl", (a) => abrechnungen.abrechnungsAuswahl(a, f.w2.id)],
    ["legeAbrechnungAn", (a) => abrechnungen.legeAbrechnungAn(a, f.w2.id, { art: "HAUSGELD", jahr: 2025 })],
    ["aendereAbrechnung", (a) => abrechnungen.aendereAbrechnung(a, f.hausgeld.id, 1, { art: "HAUSGELD", jahr: 2024 })],
    ["setzeAbrechnungsStatus", (a) => abrechnungen.setzeAbrechnungsStatus(a, f.hausgeld.id, 1, { status: "ERLEDIGT" })],
    ["loescheAbrechnung", (a) => abrechnungen.loescheAbrechnung(a, f.hausgeld.id)],
    ["kiVorschlaegeFuerAbrechnung", (a) => abrechnungKi.kiVorschlaegeFuerAbrechnung(a, f.hausgeld.id)],
    ["uebernimmKiVorschlag", (a) => abrechnungKi.uebernimmKiVorschlag(a, f.hausgeld.id, 1, { dokumentId: f.dokW2.id })],
    ["grundsteuerVorschlag", (a) => abrechnungGrundsteuer.grundsteuerVorschlag(a, f.nebenkosten.id)],
    ["uebernimmGrundsteuer", (a) => abrechnungGrundsteuer.uebernimmGrundsteuer(a, f.nebenkosten.id, 1)],
    // Verwaltung (nur ADMIN)
    ["widerrufeApiKey (fremder Key)", async (a) => apiKeys.widerrufeApiKey(a, (await db.apiKey.findFirstOrThrow({ where: { nutzerId: { not: a.nutzer.id } } })).id)],
    ["listeAuditLog", (a) => auditAnsicht.listeAuditLog(a, {})],
    ["listeKiEndpunkte", (a) => kiEndpunkte.listeKiEndpunkte(a)],
    ["kiZustand", (a) => kiEndpunkte.kiZustand(a)],
    ["legeKiEndpunktAn", (a) => kiEndpunkte.legeKiEndpunktAn(a, { name: "X", art: "ANTHROPIC", modell: "m", apiKey: "k" })],
    ["aendereKiEndpunkt", (a) => kiEndpunkte.aendereKiEndpunkt(a, "x", 1, { name: "X", art: "ANTHROPIC", modell: "m" })],
    ["loescheKiEndpunkt", (a) => kiEndpunkte.loescheKiEndpunkt(a, "x")],
    ["schalteKiEndpunkt", (a) => kiEndpunkte.schalteKiEndpunkt(a, "x", true)],
    ["testeKiEndpunkt", (a) => kiEndpunkte.testeKiEndpunkt(a, "x")],
    ["listeBereinigungsKandidaten", (a) => mailBereinigung.listeBereinigungsKandidaten(a)],
    ["bereinigeDokumente", (a) => mailBereinigung.bereinigeDokumente(a, { art: "bilder", ids: [f.dokW2.id] })],
    ["listePersonen", (a) => nutzer.listePersonen(a)],
    ["ladeEin", (a) => nutzer.ladeEin(a, { email: "x@example.com", rolle: "EDITOR" })],
    ["aendereRolle", (a) => nutzer.aendereRolle(a, { email: "erna@zugang.test", rolle: "ADMIN" })],
    ["sperreAus", (a) => nutzer.sperreAus(a, { email: "editor@schnittstellen.test" })],
    ["holeZugang", (a) => zugang.holeZugang(a, "erna@zugang.test")],
    ["setzeZugang (sich selbst freigeben)", (a) => zugang.setzeZugang(a, "erna@zugang.test", 2, { eingeschraenkt: false })],
    ["zugaengeDesEigentuemers", (a) => zugang.zugaengeDesEigentuemers(a, f.F.id)],
    ["personenMitZugriff", (a) => zugang.personenMitZugriff(a, f.o2.id)],
    ["vermieterangaben: listeVermieterangaben", (a) => vermieterangaben.listeVermieterangaben(a)],
    ["legeVermieterangabenAn", (a) => vermieterangaben.legeVermieterangabenAn(a, { name: "X", anschrift: "X" })],
    ["aendereVermieterangaben", (a) => vermieterangaben.aendereVermieterangaben(a, "x", 1, { name: "X", anschrift: "X" })],
    ["loescheVermieterangaben", (a) => vermieterangaben.loescheVermieterangaben(a, "x")],
    // E-Mails, Regeln, Gmail
    ["holeEmail", (a) => emails.holeEmail(a, f.email.id)],
    ["holeEmail (nicht zugeordnet, fremde Verbindung)", (a) => emails.holeEmail(a, f.emailOffen.id)],
    ["listeEmails (fremder Ort)", (a) => emails.listeEmails(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["ortsVorschlaegeFuerEmail", (a) => emailVorschlag.ortsVorschlaegeFuerEmail(a, f.email.id)],
    ["ortsVorschlaegeFuerEmail (nicht zugeordnet, fremde Verbindung)", (a) => emailVorschlag.ortsVorschlaegeFuerEmail(a, f.emailOffen.id)],
    ["listeAnDerWohnung", (a) => mvWohnung.listeAnDerWohnung(a, f.mv2.id)],
    ["ordneEmailZu", (a) => emails.ordneEmailZu(a, f.email.id, 1, { wohnungId: b.eigen.w1.id })],
    ["ordneEmailZu (offene fremde in den eigenen Bereich ziehen)", (a) => emails.ordneEmailZu(a, f.emailOffen.id, 1, { wohnungId: b.eigen.w1.id })],
    ["loescheEmail", (a) => emails.loescheEmail(a, f.email.id)],
    ["listeRegeln", (a) => emailRegeln.listeRegeln(a)],
    ["legeRegelAn", (a) => emailRegeln.legeRegelAn(a, { muster: "x@example.com", wohnungId: b.eigen.w1.id })],
    ["aendereRegel", (a) => emailRegeln.aendereRegel(a, "x", 1, { muster: "x@example.com" })],
    ["loescheRegel", (a) => emailRegeln.loescheRegel(a, "x")],
    // Paket „mailversand“
    ...[f.mail, f.mailSchaden, f.mailAntwort, f.mailUnklar, f.mailTest, f.mailInteressent, f.mailDokument, f.mailObjekt].flatMap((m): Aufruf[] => [
      [`holeMail (${m.art} ${m.status})`, (a) => mailListen.holeMail(a, m.id)],
      [`holeZitatQuelle (${m.art})`, (a) => mailListen.holeZitatQuelle(a, m.id)],
      [`sendeMail (${m.art} ${m.status})`, (a) => mailVersand.sendeMail(a, m.id, m.version)],
      [`klaereMail (${m.art} ${m.status})`, (a) => mailVersand.klaereMail(a, m.id, m.version, true)],
      [`aendereMailEntwurf (${m.art})`, (a) => mailEntwuerfe.aendereMailEntwurf(a, m.id, m.version, { an: "a@example.com", betreff: "x", text: "x" })],
      [`haengeMailDokumentAn (${m.art})`, (a) => mailEntwuerfe.haengeMailDokumentAn(a, m.id, m.version, b.eigen.dok1.id)],
      [`entferneMailAnhang (${m.art})`, (a) => mailEntwuerfe.entferneMailAnhang(a, m.id, m.version, "x")],
      [`kopiereMailAlsEntwurf (${m.art} ${m.status})`, (a) => mailEntwuerfe.kopiereMailAlsEntwurf(a, m.id)],
      [`loescheMail (${m.art} ${m.status})`, (a) => mailEntwuerfe.loescheMail(a, m.id)],
      [`sucheAuswahlDokumente (Anhang: ${m.art})`, (a) => dokumentAuswahl.sucheAuswahlDokumente(a, `mail:${m.id}`)],
    ]),
    ["entwirfSchreibenMail", (a) => mailEntwuerfe.entwirfSchreibenMail(a, f.dokW2.id)],
    ["entwirfDokumentMail", (a) => mailEntwuerfeDokumente.entwirfDokumentMail(a, f.dokW2.id)],
    ["entwirfInteressentMail", (a) => mailEntwuerfeDokumente.entwirfInteressentMail(a, f.interessent.id, f.interessentSchreiben.id)],
    ["entwirfAuftragMail", (a) => mailEntwuerfe.entwirfAuftragMail(a, f.schaden.id, { beschreibung: "x" })],
    ["entwirfAntwortMail", (a) => mailEntwuerfe.entwirfAntwortMail(a, f.email.id)],
    ["sendeTestnachricht", (a) => mailVersand.sendeTestnachricht(a, f.versandweg.id)],
    // Paket „unterschrift“
    ["zeigeUnterschriftVorschau (fremder Eigentümer)", (a) => unterschriftsbild.zeigeUnterschriftVorschau(a, f.F.id, { datei: null, ohneHintergrund: true })],
    ["speichereUnterschriftsbild (fremder Eigentümer)", (a) => unterschriftsbild.speichereUnterschriftsbild(a, f.F.id, 1, { datei: null, ohneHintergrund: true, gezeigt: "" })],
    ["setzeUnterschriftVorgaben (fremder Eigentümer)", (a) => unterschriftsbild.setzeUnterschriftVorgaben(a, f.F.id, 1, {})],
    ["loescheUnterschriftsbild (fremder Eigentümer)", (a) => unterschriftsbild.loescheUnterschriftsbild(a, f.F.id)],
    ["unterschriftEinsetzer (fremder Eigentümer)", (a) => unterschriftEinsetzen.unterschriftEinsetzer(a, { einsetzen: true, eigentuemerId: f.F.id })!.lade("MAHNUNG", [{ id: f.F.id }])],
    ["holeUnterschriftWahl (fremde Einheit)", (a) => unterschriftEinsetzen.holeUnterschriftWahl(a, { wohnungId: f.w2.id })],
    ["legeVersandwegAn (fremder Eigentümer)", (a) => versandwege.legeVersandwegAn(a, f.F.id, { art: "SMTP", bezeichnung: "x", smtpHost: "smtp.example.com", smtpPort: "465", smtpSicherheit: "TLS", smtpAdresse: "a@example.com" })],
    ["aendereVersandweg", (a) => versandwege.aendereVersandweg(a, f.versandweg.id, 1, { bezeichnung: "x", smtpHost: "smtp.example.com", smtpPort: "465", smtpSicherheit: "TLS", smtpAdresse: "a@example.com" })],
    ["loescheVersandweg", (a) => versandwege.loescheVersandweg(a, f.versandweg.id)],
    ["holeObjektVersandweg", (a) => versandwege.holeObjektVersandweg(a, f.o2.id)],
    ["setzeObjektVersandweg", (a) => versandwege.setzeObjektVersandweg(a, f.o2.id, 1, null)],
    ["setzeObjektVersandweg (fremder Weg am eigenen Objekt)", (a) => versandwege.setzeObjektVersandweg(a, b.eigen.o1.id, 0, f.versandweg.id)],
    ["trenneGmailVerbindung", (a) => gmailVerbindung.trenneGmailVerbindung(a, "x")],
    ["setzeImportzeitraum", (a) => gmailVerbindung.setzeImportzeitraum(a, "x", 1, "12")],
    ["stosseGmailAbrufAn", (a) => gmailVerbindung.stosseGmailAbrufAn(a, "x")],
    // Mieter-Zugänge
    ["listeZugaenge", (a) => mieterZugang.listeZugaenge(a, f.mv2.id)],
    ["erzeugeMieterAnsicht", (a) => mieteransicht.erzeugeMieterAnsicht(a, f.mieter2.id)],
    ["holeMieterAdresse", (a) => mieteradresse.holeMieterAdresse(a)],
    ["erzeugeMieterEinladung", (a) => mieterZugang.erzeugeMieterEinladung(a, f.mieter2.id)],
    ["sperreMieterZugang", (a) => mieterZugang.sperreMieterZugang(a, f.mieter2.id)],
    ["entsperreMieterZugang", (a) => mieterZugang.entsperreMieterZugang(a, f.mieter2.id)],
    ["setzeZweitenFaktorZurueck", (a) => mieterZugang.setzeZweitenFaktorZurueck(a, f.mieter2.id)],
    ["entferneMieterZugang", (a) => mieterZugang.entferneMieterZugang(a, f.mieter2.id)],
    // Finanzen
    ["listeDarlehen", (a) => darlehen.listeDarlehen(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeDarlehen", (a) => darlehen.holeDarlehen(a, f.dl.id)],
    ["legeDarlehenAn", (a) => darlehen.legeDarlehenAn(a, { wohnungId: f.w2.id, bank: "X", betrag: "1" })],
    ["aendereDarlehen", (a) => darlehen.aendereDarlehen(a, f.dl.id, 1, { bank: "X", betrag: "1" })],
    ["loescheDarlehen", (a) => darlehen.loescheDarlehen(a, f.dl.id)],
    // Paket „steuer“
    ["listeAbschreibungen", (a) => abschreibungen.listeAbschreibungen(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeAbschreibung", (a) => abschreibungen.holeAbschreibung(a, f.afa.id)],
    ["legeAbschreibungAn", (a) => abschreibungen.legeAbschreibungAn(a, { wohnungId: f.w2.id, bezeichnung: "X", bemessung: "1", satz: "2", beginn: "2024-01-01" })],
    ["aendereAbschreibung", (a) => abschreibungen.aendereAbschreibung(a, f.afa.id, 1, { bezeichnung: "X", bemessung: "1", satz: "2", beginn: "2024-01-01" })],
    ["loescheAbschreibung", (a) => abschreibungen.loescheAbschreibung(a, f.afa.id)],
    // Paket „steuer2“: auch das Aufteilen einer eigenen Fahrt auf eine fremde Einheit und fremde Belege
    ["anfahrtVorgabe", (a) => anfahrten.anfahrtVorgabe(a, f.w2.id)],
    ["erfasseAnfahrt", (a) => anfahrten.erfasseAnfahrt(a, f.w2.id, { datum: "2024-05-01", grund: "BESICHTIGUNG", entfernung: "10" })],
    ["erfasseAnfahrt (fremde Einheit im Mischhaus mit aufgeteilt)", (a) => anfahrten.erfasseAnfahrt(a, b.eigen.w3a.id, { datum: "2024-05-01", grund: "BESICHTIGUNG", entfernung: "10", weitereEinheiten: [f.w3b.id] })],
    ["erfasseAnfahrt (Entfernung am Objekt der Hülle speichern)", (a) => anfahrten.erfasseAnfahrt(a, b.eigen.w3a.id, { datum: "2024-05-01", grund: "BESICHTIGUNG", entfernung: "10", entfernungSpeichern: "ja" })],
    ["legeAbschreibungAn (fremder Beleg)", (a) => abschreibungen.legeAbschreibungAn(a, { wohnungId: b.eigen.w1.id, art: "BEWEGLICH", bezeichnung: "X", bemessung: "1", nutzungsdauer: "10", beginn: "2024-01-01", dokumentId: f.dokW2.id })],
    ["setzeKilometersatz (nur ADMIN)", (a) => kilometersatz.setzeKilometersatz(a, { jahr: "2026", satz: "0,35" })],
    ["ladeSteuerberaterDaten (fremdes Objekt)", (a) => steuerberater.ladeSteuerberaterDaten(a, { jahr: 2024, wohnobjektId: f.o2.id })],
    ["erzeugeSteuerberaterPdf (fremder Eigentümer)", (a) => steuerberater.erzeugeSteuerberaterPdf(a, { jahr: 2024, eigentuemerId: f.F.id })],
    ["bereiteSteuerberaterZipVor (fremdes Objekt)", (a) => steuerberater.bereiteSteuerberaterZipVor(a, { jahr: 2024, wohnobjektId: f.o2.id })],
    ["legeSteuerberaterPdfAb (fremdes Objekt)", (a) => steuerberater.legeSteuerberaterPdfAb(a, { jahr: 2024, wohnobjektId: f.o2.id })],
    ["legeSteuerberaterPdfAb (Hülle)", (a) => steuerberater.legeSteuerberaterPdfAb(a, { jahr: 2024, wohnobjektId: b.eigen.o3.id })],
    ["abschreibungVorgabe", (a) => abschreibungen.abschreibungVorgabe(a, { art: "wohnung", id: f.w2.id })],
    ["setzeRuecklagenplan", (a) => ruecklagenplan.setzeRuecklagenplan(a, f.w2.id, 1, { jahr: "2025", betrag: "5" })],
    ["setzeVerteilungsRest", (a) => buchungen.setzeVerteilungsRest(a, f.buVerteilt.id, 1, 2024)],
    // Paket „hinweise“
    ["ohneAbschreibungStand", (a) => ohneAbschreibung.ohneAbschreibungStand(a, { art: "wohnung", id: f.w2.id })],
    ["ohneAbschreibungStand (fremdes Objekt)", (a) => ohneAbschreibung.ohneAbschreibungStand(a, { art: "wohnobjekt", id: f.w2.wohnobjektId })],
    ["setzeOhneAbschreibung", (a) => ohneAbschreibung.setzeOhneAbschreibung(a, f.w2.id, 1, { ohneAbschreibung: "ja" })],
    ["listeGrundsteuer", (a) => grundsteuer.listeGrundsteuer(a, { wohnungId: f.w2.id })],
    ["holeGrundsteuer", (a) => grundsteuer.holeGrundsteuer(a, f.gs.id)],
    ["legeGrundsteuerAn", (a) => grundsteuer.legeGrundsteuerAn(a, { wohnungId: f.w2.id, jahr: "2025", betrag: "1" })],
    ["aendereGrundsteuer", (a) => grundsteuer.aendereGrundsteuer(a, f.gs.id, 1, { jahr: "2024", betrag: "1" })],
    ["loescheGrundsteuer", (a) => grundsteuer.loescheGrundsteuer(a, f.gs.id)],
    ["listeBuchungen", (a) => buchungen.listeBuchungen(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["listeBuchungen (am Objekt der Hülle)", (a) => buchungen.listeBuchungen(a, { ort: { art: "wohnobjekt", id: b.eigen.o3.id } })],
    ["holeBuchung", (a) => buchungen.holeBuchung(a, f.bu.id)],
    ["holeBuchung (am Objekt der Hülle)", (a) => buchungen.holeBuchung(a, f.buO3.id)],
    ["legeBuchungAn", (a) => buchungen.legeBuchungAn(a, { ...bu, wohnungId: f.w2.id })],
    ["legeBuchungAn (am Objekt der Hülle)", (a) => buchungen.legeBuchungAn(a, { ...bu, wohnobjektId: b.eigen.o3.id })],
    ["legeBuchungAn (fremder Beleg)", (a) => buchungen.legeBuchungAn(a, { ...bu, wohnungId: b.eigen.w1.id, dokumentId: f.dokW2.id })],
    ["aendereBuchung", (a) => buchungen.aendereBuchung(a, f.bu.id, 1, bu)],
    ["loescheBuchung", (a) => buchungen.loescheBuchung(a, f.bu.id)],
    ["ladeSteuerReport (fremder Eigentümer)", (a) => steuerReport.ladeSteuerReport(a, 2024, f.F.id)],
    // Paket „auswertungen“
    ["ladeReportsFuerAuswertung (fremder Eigentümer)", (a) => steuerReport.ladeReportsFuerAuswertung(a, [2024], f.F.id)],
    ["ladeAuswertung (fremdes Objekt)", (a) => auswertungen.ladeAuswertung(a, { thema: "ueberschuss", von: 2024, bis: 2024, ort: { art: "wohnobjekt", id: f.o2.id }, eigentuemerId: null })],
    ["ladeAuswertung (fremde Einheit in der Hülle)", (a) => auswertungen.ladeAuswertung(a, { thema: "darlehen", von: 2024, bis: 2024, ort: { art: "wohnung", id: f.w3b.id }, eigentuemerId: null })],
    ["ladeAuswertung (fremder Eigentümer)", (a) => auswertungen.ladeAuswertung(a, { thema: "steuer", von: 2024, bis: 2024, ort: null, eigentuemerId: f.F.id })],
    ["ladeUmfang (fremde Einheit)", (a) => auswertungen.ladeUmfang(a, { ort: { art: "wohnung", id: f.w2.id }, eigentuemerId: null })],
    ["auswertungPdfAngaben (fremdes Objekt)", (a) => auswertungenPdf.auswertungPdfAngaben(a, ["ausgaben", "2024-2024", `wohnobjekt-${f.o2.id}`, "alle"])],
    ["erzeugeAuswertungPdf (fremde Einheit)", (a) => auswertungenPdf.erzeugeAuswertungPdf(a, ["ausgaben", "2024-2024", `wohnung-${f.w2.id}`, "alle"])],
    ["belegJahre (fremde Einheit)", (a) => belege.belegJahre(a, { art: "wohnung", id: f.w2.id }, "steuerlich")],
    ["ladeJahresmappe (fremdes Objekt)", (a) => belege.ladeJahresmappe(a, mappe({ art: "wohnobjekt", id: f.o2.id }))],
    ["bereiteBelegExportVor (fremde Einheit)", (a) => belege.bereiteBelegExportVor(a, mappe({ art: "wohnung", id: f.w2.id }), "zip")],
    // Eingang und Upload
    ["holeEingang (Eintrag einer anderen Person)", (a) => eingang.holeEingang(a, b.fremd.eingangId, true)],
    ["ladeEingangsDatei", (a) => eingang.ladeEingangsDatei(a, b.fremd.eingangId)],
    ["eingangsDateiAngaben", (a) => eingang.eingangsDateiAngaben(a, b.fremd.eingangId)],
    ["verwerfeEingang", (a) => eingang.verwerfeEingang(a, b.fremd.eingangId)],
    ["ordneEingangZu (fremdes Ziel)", async (a) => eingangZuordnen.ordneEingangZu(a, (await eingang.listeEingang(a))[0].id, { kategorie: "SONSTIGES", wohnungId: f.w2.id })],
    // Paket „fotos“
    ["fuegeEingangZusammen (Einträge einer anderen Person)", async (a) => fotosDokument.fuegeEingangZusammen(a, [(await eingang.listeEingang(a))[0].id, b.fremd.eingangId])],
    // Paket „beleg“
    ["legeBuchungMitBelegAn (fremder Ort)", (a) => belegBuchung.legeBuchungMitBelegAn(a, { ...bu, wohnungId: f.w2.id }, txt("beleg.txt", "Beleg fremd"))],
    ["legeBuchungMitBelegAn (fremder Beleg, ohne Datei)", (a) => belegBuchung.legeBuchungMitBelegAn(a, { ...bu, wohnungId: b.eigen.w1.id, dokumentId: f.dokW2.id }, null)],
    ["aendereBuchungMitBeleg", (a) => belegBuchung.aendereBuchungMitBeleg(a, f.bu.id, 1, bu, txt("beleg.txt", "Beleg fremd"))],
    ["bucheEingangAlsBeleg (fremdes Ziel)", async (a) => belegBuchung.bucheEingangAlsBeleg(a, (await eingang.listeEingang(a))[0].id, { ...bu, wohnungId: f.w2.id })],
    ["bucheEingangAlsBeleg (Eintrag einer anderen Person)", (a) => belegBuchung.bucheEingangAlsBeleg(a, b.fremd.eingangId, { ...bu, wohnungId: b.eigen.w1.id })],
    ["legeHochgeladeneDateiAb (fremdes Ziel)", (a) => uploadAdressen.legeHochgeladeneDateiAb(a, { wohnungId: f.w2.id }, txt("x.txt"))],
    ["legeUploadAdresseAn (fremdes Ziel)", () => uploadAdressen.legeUploadAdresseAn(ernaKey, { dateiname: "x.pdf", wohnungId: f.w2.id })],
    ["legeUploadAdresseAn (Foto an fremdem Protokoll)", () => uploadAdressen.legeUploadAdresseAn(ernaKey, { dateiname: "x.jpg", uebergabeprotokollId: f.up.id })],
    // Aufgaben, Verträge
    ["listeAufgaben (fremdes Mietverhältnis)", (a) => aufgaben.listeAufgaben(a, { mietverhaeltnisId: f.mv2.id })],
    ["listeAufgaben (fremder Ort)", (a) => aufgaben.listeAufgaben(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeAufgabe", (a) => aufgaben.holeAufgabe(a, f.au.id)],
    ["legeAufgabeAn", (a) => aufgaben.legeAufgabeAn(a, { wohnungId: f.w2.id, titel: "X" })],
    ["legeAufgabeAn (fremder Kontakt, fremde E-Mail)", (a) => aufgaben.legeAufgabeAn(a, { wohnungId: b.eigen.w1.id, titel: "X", kontaktId: f.kontaktObjekt.id })],
    ["legeAufgabeAn (fremde E-Mail als Anlass)", (a) => aufgaben.legeAufgabeAn(a, { wohnungId: b.eigen.w1.id, titel: "X", emailId: f.email.id })],
    ["aendereAufgabe", (a) => aufgaben.aendereAufgabe(a, f.au.id, 1, { titel: "X" })],
    ["setzeAufgabenStatus", (a) => aufgaben.setzeAufgabenStatus(a, f.au.id, 1, { status: "ERLEDIGT" })],
    ["loescheAufgabe", (a) => aufgaben.loescheAufgabe(a, f.au.id)],
    ["aufgabenAuswahl (fremder Ort)", (a) => aufgaben.aufgabenAuswahl(a, { art: "wohnung", id: f.w2.id })],
    ["aufgabenVorlageAusEmail", (a) => aufgaben.aufgabenVorlageAusEmail(a, f.email.id)],
    ["listeVertraege (fremder Ort)", (a) => vertraege.listeVertraege(a, { ort: { art: "wohnobjekt", id: f.o2.id } })],
    ["holeVertrag", (a) => vertraege.holeVertrag(a, f.ve.id)],
    ["holeVertrag (übergreifend)", (a) => vertraege.holeVertrag(a, f.veOhne.id)],
    ["legeVertragAn", (a) => vertraege.legeVertragAn(a, { wohnobjektId: f.o2.id, kategorie: "WARTUNG", name: "X" })],
    ["legeVertragAn (übergreifend)", (a) => vertraege.legeVertragAn(a, { kategorie: "WARTUNG", name: "X" })],
    ["aendereVertrag", (a) => vertraege.aendereVertrag(a, f.ve.id, 1, { kategorie: "WARTUNG", name: "X" })],
    ["setzeVertragsEntscheidung", (a) => vertragEntscheidung.setzeVertragsEntscheidung(a, f.ve.id, 1, { sollWeiterlaufen: "ja" })],
    ["loescheVertrag", (a) => vertraege.loescheVertrag(a, f.ve.id)],
    // Suche mit fremdem Ort
    ["suche (Ort fremdes Mietverhältnis)", (a) => suche.suche(a, { q: "Zacharias", ort: { art: "mietverhaeltnis", id: f.mv2.id } })],
    // Zähler und Übergabe
    ["listeZaehler", (a) => zaehler.listeZaehler(a, { art: "wohnung", id: f.w2.id })],
    ["holeZaehler", (a) => zaehler.holeZaehler(a, f.za.id)],
    ["legeZaehlerAn", (a) => zaehler.legeZaehlerAn(a, { wohnungId: f.w2.id, art: "GAS", nummer: "X" })],
    ["aendereZaehler", (a) => zaehler.aendereZaehler(a, f.za.id, 1, { art: "STROM", nummer: "X" })],
    ["loescheZaehler", (a) => zaehler.loescheZaehler(a, f.za.id)],
    ["listeZaehlerstaende", (a) => zaehlerstaende.listeZaehlerstaende(a, f.za.id)],
    ["holeZaehlerstand", (a) => zaehlerstaende.holeZaehlerstand(a, f.zs.id)],
    ["legeZaehlerstandAn", (a) => zaehlerstaende.legeZaehlerstandAn(a, f.za.id, { datum: "2024-02-01", stand: "2" })],
    ["aendereZaehlerstand", (a) => zaehlerstaende.aendereZaehlerstand(a, f.zs.id, 1, { datum: "2024-01-01", stand: "2" })],
    ["loescheZaehlerstand", (a) => zaehlerstaende.loescheZaehlerstand(a, f.zs.id)],
    // Paket „kaution“
    ["holeKaution", (a) => kaution.holeKaution(a, f.mv2.id)],
    ["holeKautionsbewegung", (a) => kaution.holeKautionsbewegung(a, f.kautionsbewegung.id)],
    ["listeKautionsbewegungen", (a) => kaution.listeKautionsbewegungen(a, f.mv2.id)],
    ["setzeKautionsangaben", (a) => kaution.setzeKautionsangaben(a, f.mv2.id, "1", { anlage: "KAUTIONSKONTO" })],
    ["legeKautionsbewegungAn", (a) => kaution.legeKautionsbewegungAn(a, f.mv2.id, { art: "EINZAHLUNG", datum: "2024-01-02", betrag: "1" })],
    ["erfasseKautionszahlung", (a) => kaution.erfasseKautionszahlung(a, { mietverhaeltnisId: f.mv2.id, datum: new Date("2024-01-03"), betragCent: 1, richtung: "EINGANG" })],
    ["aendereKautionsbewegung", (a) => kaution.aendereKautionsbewegung(a, f.kautionsbewegung.id, 1, { datum: "2024-01-01", betrag: "2" })],
    ["loescheKautionsbewegung", (a) => kaution.loescheKautionsbewegung(a, f.kautionsbewegung.id)],
    ["vorschlaegeKautionsabrechnung", (a) => kautionAbrechnung.vorschlaegeKautionsabrechnung(a, f.mv2.id)],
    ["rechneKautionAb", (a) => kautionAbrechnung.rechneKautionAb(a, f.mv2.id, {})],
    // Paket „kaution2“
    ["markiereKautionErledigt", (a) => kautionErledigung.markiereKautionErledigt(a, f.mv2.id, { datum: "2024-02-01", grund: "bar" })],
    ["nimmKautionErledigtZurueck", (a) => kautionErledigung.nimmKautionErledigtZurueck(a, f.mv2.id)],
    ["abrechnungenZurMietzeit", (a) => versandMietzeit.abrechnungenZurMietzeit(a, f.mv2.id)],
    // Paket „mieterhoehung“
    ["holeMietanpassung", (a) => mietanpassung.holeMietanpassung(a, f.mv2.id)],
    ["setzeMietanpassung", (a) => mietanpassung.setzeMietanpassung(a, f.mv2.id, 0, { art: "STAFFELMIETE" })],
    ["legeStaffelnAn", (a) => mietanpassung.legeStaffelnAn(a, f.mv2.id, { staffeln: [{ gueltigAb: "2030-01-01", kaltmiete: "900" }] })],
    ["listeMieterhoehungen", (a) => mieterhoehungen.listeMieterhoehungen(a, f.mv2.id)],
    ["holeMieterhoehung", (a) => mieterhoehungen.holeMieterhoehung(a, f.mieterhoehung.id)],
    ["pruefeMieterhoehung", (a) => mieterhoehungen.pruefeMieterhoehung(a, f.mv2.id, {})],
    ["erstelleVerlangen", (a) => mieterhoehungen.erstelleVerlangen(a, f.mv2.id, { neueMiete: "900", begruendung: "MIETSPIEGEL" })],
    ["erstelleIndexerklaerung", (a) => mieterhoehungen.erstelleIndexerklaerung(a, f.mv2.id, { indexMonat: "2026-11", indexWert: "108", indexBasisjahr: "2020" })],
    ["vermerkeErhoehungVersand", (a) => mieterhoehungen.vermerkeErhoehungVersand(a, f.mieterhoehung.id, 1, { versendetAm: "2024-02-11", versandWeg: "POST" })],
    ["uebernimmMieterhoehung", (a) => mieterhoehungen.uebernimmMieterhoehung(a, f.mieterhoehung.id, 1, { zustimmungAm: "2024-03-01", gueltigAb: "2024-05-01", kaltmiete: "900" })],
    ["setzeErhoehungErgebnis", (a) => mieterhoehungen.setzeErhoehungErgebnis(a, f.mieterhoehung.id, 1, { ergebnis: "ZURUECKGEZOGEN", datum: "2024-03-01" })],
    ["nimmErhoehungErgebnisZurueck", (a) => mieterhoehungen.nimmErhoehungErgebnisZurueck(a, f.mieterhoehung.id, 1)],
    ["setzeDaempfung (nur ADMIN)", (a) => mietanpassung.setzeDaempfung(a, { daempfungAb: "2027-01-01" })],
    ["listeMahnschreiben", (a) => mahnwesen.listeMahnschreiben(a, f.mv2.id)],
    ["holeMahnschreiben", (a) => mahnwesen.holeMahnschreiben(a, f.mahnschreiben.id)],
    ["holeMahnStand", (a) => mahnwesen.holeMahnStand(a, f.mv2.id)],
    ["erstelleMahnschreiben", (a) => mahnwesen.erstelleMahnschreiben(a, f.mv2.id, { art: "ERINNERUNG" })],
    ["vermerkeVersand", (a) => mahnwesen.vermerkeVersand(a, f.mahnschreiben.id, 1, { versendetAm: "2024-02-11", versandWeg: "POST" })],
    ["legeZaehlerstandMitFotoAn", (a) => zaehlerstandFoto.legeZaehlerstandMitFotoAn(a, f.za.id, { datum: "2024-02-02", stand: "2" }, { name: "f.png", inhalt: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) })],
    ["aendereZaehlerstandMitFoto", (a) => zaehlerstandFoto.aendereZaehlerstandMitFoto(a, f.zs.id, 1, { datum: "2024-01-01", stand: "2" }, null)],
    ["listeUebergabeprotokolle", (a) => uebergabeprotokolle.listeUebergabeprotokolle(a, f.mv2.id)],
    ["holeUebergabeprotokoll", (a) => uebergabeprotokolle.holeUebergabeprotokoll(a, f.up.id)],
    ["ladeUebergabeAnsicht", (a) => uebergabeAnsicht.ladeUebergabeAnsicht(a, f.up.id)],
    ["legeUebergabeprotokollAn", (a) => uebergabeprotokolle.legeUebergabeprotokollAn(a, f.mv2.id, { art: "AUSZUG" })],
    ["aendereUebergabeprotokoll", (a) => uebergabeprotokolle.aendereUebergabeprotokoll(a, f.up.id, 1, { anwesende: "X" })],
    ["schliesseUebergabeAb", (a) => uebergabeprotokolle.schliesseUebergabeAb(a, f.up.id, 1, { hinweis: "Papier" })],
    ["verwerfeUebergabeEntwurf", (a) => uebergabeprotokolle.verwerfeUebergabeEntwurf(a, f.up.id)],
    ["loescheUebergabeprotokoll", (a) => uebergabeprotokolle.loescheUebergabeprotokoll(a, f.up.id)],
    ["fuegeUebergabeFotoHinzu", (a) => uebergabeDateien.fuegeUebergabeFotoHinzu(a, f.up.id, bild, {})],
    ["pruefeFotoZiel", (a) => uebergabeDateien.pruefeFotoZiel(a, f.up.id, {}, "x.jpg")],
    ["entferneUebergabeFoto", (a) => uebergabeDateien.entferneUebergabeFoto(a, f.foto.id)],
    ["setzeUnterschrift", (a) => uebergabeDateien.setzeUnterschrift(a, f.up.id, 1, { rolle: "mieter", name: "X", bild: null })],
    ["ladeUebergabeFoto", (a) => uebergabeDateien.ladeUebergabeFoto(a, f.up.id, f.foto.id)],
    ["uebergabeFotoAngaben", (a) => uebergabeDateien.uebergabeFotoAngaben(a, f.up.id, f.foto.id)],
    ["ladeUebergabeUnterschrift", (a) => uebergabeDateien.ladeUebergabeUnterschrift(a, f.up.id, "mieter")],
    ["erzeugeUebergabePdf", (a) => uebergabePdf.erzeugeUebergabePdf(a, f.up.id)],
    ["listeMietvertraege", (a) => mietvertraege.listeMietvertraege(a, f.mv2.id)],
    ["holeMietvertragsentwurf", (a) => mietvertraege.holeMietvertragsentwurf(a, f.mve.id)],
    ["legeMietvertragsentwurfAn", (a) => mietvertraege.legeMietvertragsentwurfAn(a, f.mv2.id)],
    ["aendereMietvertragsentwurf", (a) => mietvertraege.aendereMietvertragsentwurf(a, f.mve.id, 1, { angaben: "{}" })],
    ["verwerfeMietvertragsentwurf", (a) => mietvertraege.verwerfeMietvertragsentwurf(a, f.mve.id)],
    ["kopiereMietvertragsentwurf", (a) => mietvertraege.kopiereMietvertragsentwurf(a, f.mve.id)],
    ["erzeugeMietvertrag", (a) => mietvertraege.erzeugeMietvertrag(a, f.mve.id, 1)],
    // Paket „vertrag“
    ["haengeVertragsdokumentAn", (a) => vertragsdokumente.haengeVertragsdokumentAn(a, { mietverhaeltnisId: f.mv2.id, dokumentId: f.dokMv.id, unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true, art: "ANLAGE", bezeichnung: "X" })],
    ["haengeVertragsdokumentAn (Entwurf)", (a) => vertragsdokumente.haengeVertragsdokumentAn(a, { mietvertragsentwurfId: f.mve.id, dokumentId: f.dokMv.id, unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true })],
    ["aendereVertragsdokument", (a) => vertragsdokumente.aendereVertragsdokument(a, f.vertragsdokument.id, 1, { unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true })],
    ["loeseVertragsdokument", (a) => vertragsdokumente.loeseVertragsdokument(a, f.vertragsdokument.id)],
    ["setzeUnterschriftErinnerung", (a) => vertragsdokumente.setzeUnterschriftErinnerung(a, f.mve.id, true)],
    ["listeVertragsdokumente", (a) => vertragsdokumente.listeVertragsdokumente(a, f.mv2.id)],
    ["holeVertragsdokument", (a) => vertragsdokumente.holeVertragsdokument(a, f.vertragsdokument.id)],
    ["waehlbareVertragsdokumente", (a) => vertragsdokumente.waehlbareVertragsdokumente(a, f.mv2.id)],
    // Paket „interessenten“
    ["listeInteressenten", (a) => interessenten.listeInteressenten(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeInteressent", (a) => interessenten.holeInteressent(a, f.interessent.id)],
    ["legeInteressentAn", (a) => interessenten.legeInteressentAn(a, f.w2.id, { personen: [{ vorname: "Ina", name: "X" }] })],
    ["aendereInteressent", (a) => interessenten.aendereInteressent(a, f.interessent.id, 1, { personen: [{ vorname: "Ina", name: "X" }] })],
    ["setzeInteressentStand", (a) => interessenten.setzeInteressentStand(a, f.interessent.id, 1, { stand: "ABGESAGT" })],
    ["sageUebrigenAb", (a) => interessenten.sageUebrigenAb(a, f.interessent.id)],
    ["zaehleUebrige", (a) => interessenten.zaehleUebrige(a, f.interessent.id)],
    ["uebernimmVorschlaege", (a) => interessentenVorschlaege.uebernimmVorschlaege(a, f.interessent.id, "1", ["eigen.iban"])],
    ["markiereGeprueft", (a) => interessentenVorschlaege.markiereGeprueft(a, f.interessent.id)],
    ["linkVorgaben", (a) => interessentenLinks.linkVorgaben(a, f.w2.id)],
    ["erzeugeInteressentLink", (a) => interessentenLinks.erzeugeInteressentLink(a, f.interessent.id, "ENTSCHEIDUNG", {})],
    ["erzeugeOffenenLink", (a) => interessentenLinks.erzeugeOffenenLink(a, f.w2.id, {})],
    ["widerrufeLink", (a) => interessentenLinks.widerrufeLink(a, f.interessentLink.id)],
    ["holeOffenenLink", (a) => interessentenLinks.holeOffenenLink(a, f.w2.id)],
    ["entsperreLink", (a) => interessentenLinks.entsperreLink(a, f.interessentLink.id)],
    ["neueLinkPin", (a) => interessentenLinks.neueLinkPin(a, f.interessentLink.id)],
    ["listeEinladungslinks", (a) => interessentenLinkliste.listeEinladungslinks(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeEinladungslink", (a) => interessentenLinkliste.holeEinladungslink(a, f.interessentLink.id)],
    ["loescheInteressent", (a) => interessentenLoeschen.loescheInteressent(a, f.interessent.id)],
    ["loeschePruefdaten", (a) => interessentenLoeschen.loeschePruefdaten(a, f.interessent.id)],
    ["setzeLoeschfrist", (a) => interessentenLoeschen.setzeLoeschfrist(a, f.interessent.id, 1, { loeschenAb: "2099-01-01" })],
    ["ladeNachweis", (a) => interessentenLoeschen.ladeNachweis(a, f.interessent.id, f.nachweis.id)],
    ["nachweisAngaben", (a) => interessentenLoeschen.nachweisAngaben(a, f.interessent.id, f.nachweis.id)],
    ["ladeKostenuebernahmeHoch", (a) => interessentenNachweise.ladeKostenuebernahmeHoch(a, f.interessent.id, [])],
    ["entferneInteressentNachweis", (a) => interessentenNachweise.entferneInteressentNachweis(a, f.interessent.id, f.nachweis.id)],
    // Paket „neuvermietung“
    ["listeNeuvermietungen", (a) => neuvermietungen.listeNeuvermietungen(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeNeuvermietung", (a) => neuvermietungen.holeNeuvermietung(a, f.neuvermietung.id)],
    ["neuvermietungAnEinheit", (a) => neuvermietungen.neuvermietungAnEinheit(a, f.w2.id)],
    ["neuvermietungAmMietverhaeltnis", (a) => neuvermietungen.neuvermietungAmMietverhaeltnis(a, f.mv2.id)],
    ["holeEinheitLeiste", (a) => einheitLeiste.holeEinheitLeiste(a, "mietverhaeltnisse", f.mv2.id)],
    ["holeHerkunft", (a) => mietverhaeltnisHerkunft.holeHerkunft(a, f.mv2.id)],
    ["bedingungenAdresse", (a) => mietverhaeltnisHerkunft.bedingungenAdresse(a, f.neuvermietung.id)],
    ["holeNeuvermietungsWeg", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "mietverhaeltnis", f.mv2.id)],
    ["holeNeuvermietungsWeg an der Neuvermietung", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "neuvermietung", f.neuvermietung.id)],
    ["holeNeuvermietungsWeg am Interessenten", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "interessent", f.interessent.id)],
    ["fehlendeVertragsangaben", (a) => mietvertraege.fehlendeVertragsangaben(a, f.mv2.id)],
    ["hebeStandAn", (a) => interessenten.hebeStandAn(a, f.interessent.id, 1, "WILL_ANMIETEN")],
    ["beginnVorgaben", (a) => neuvermietungen.beginnVorgaben(a, f.w2.id)],
    ["beginneNeuvermietung", (a) => neuvermietungen.beginneNeuvermietung(a, f.w2.id, {})],
    ["aendereAngebot", (a) => neuvermietungen.aendereAngebot(a, f.neuvermietung.id, 1, { kaltmiete: "1" })],
    ["schliesseNeuvermietungAb", (a) => neuvermietungen.schliesseNeuvermietungAb(a, f.neuvermietung.id, 1, {})],
    ["brichNeuvermietungAb", (a) => neuvermietungen.brichNeuvermietungAb(a, f.neuvermietung.id, 1)],
    ["sageOffenenAb", (a) => neuvermietungen.sageOffenenAb(a, f.neuvermietung.id)],
    ["holeNebenkostenErmittlung", (a) => neuvermietungErmittlung.holeNebenkostenErmittlung(a, f.neuvermietung.id)],
    // Paket „bedingungen“
    ["holeVertragsbedingungen", (a) => vertragsbedingungen.holeVertragsbedingungen(a, f.neuvermietung.id)],
    ["vertragsbedingungenStand", (a) => vertragsbedingungen.vertragsbedingungenStand(a, f.neuvermietung.id)],
    ["speichereVertragsbedingungen", (a) => vertragsbedingungen.speichereVertragsbedingungen(a, f.neuvermietung.id, 1, {})],
    ["holeUmlagevorgabe", (a) => umlagevorgabe.holeUmlagevorgabe(a, f.o2.id)],
    ["setzeUmlagevorgabe", (a) => umlagevorgabe.setzeUmlagevorgabe(a, f.o2.id, 1, null)],
    ["erzeugeMietangebot", (a) => interessentenSchreiben.erzeugeMietangebot(a, f.interessent.id, {})],
    ["erzeugeVertragsentwurf", (a) => interessentenSchreiben.erzeugeVertragsentwurf(a, f.interessent.id)],
    ["ladeInteressentSchreiben", (a) => interessentenSchreiben.ladeInteressentSchreiben(a, f.interessent.id, f.interessentSchreiben.id)],
    ["interessentSchreibenAngaben", (a) => interessentenSchreiben.interessentSchreibenAngaben(a, f.interessent.id, f.interessentSchreiben.id)],
    ["loescheInteressentSchreiben", (a) => interessentenSchreiben.loescheInteressentSchreiben(a, f.interessent.id, f.interessentSchreiben.id)],
    ["vertragsentwurfPdf", (a) => mietvertraege.vertragsentwurfPdf(a, f.w2.id, { beginn: null, kaltmieteCent: 1, nebenkostenVorauszahlungCent: null, kautionCent: null }, [])],
    ["uebernahmeVorgaben", (a) => interessentenUebernahme.uebernahmeVorgaben(a, f.interessent.id)],
    ["uebernimmAlsMieter", (a) => interessentenUebernahme.uebernimmAlsMieter(a, f.interessent.id, 1, { beginn: "2099-01-01", kaltmiete: "1", mieter: [{ name: "X" }] })],
    ["holeMieterBank", (a) => mieterBank.holeMieterBank(a, f.mv2.id)],
    ["setzeMieterBank", (a) => mieterBank.setzeMieterBank(a, f.mv2.id, { iban: "DE89370400440532013000" })],
    ["holeWohnungsgeber", (a) => wohnungsgeber.holeWohnungsgeber(a, f.mv2.id)],
    ["erzeugeWohnungsgeberbestaetigung", (a) => wohnungsgeber.erzeugeWohnungsgeberbestaetigung(a, f.mv2.id, { einzug: "2024-01-01" })],
    ["setzeWohnungsgeberStand", (a) => wohnungsgeber.setzeWohnungsgeberStand(a, f.mv2.id, 1, {})],
    ["erzeugeAuszugsbestaetigung", (a) => wohnungsgeber.erzeugeAuszugsbestaetigung(a, f.mv2.id, { auszug: "2024-01-01" })],
    ["widerrufeLink (offener Link)", (a) => interessentenLinks.widerrufeLink(a, f.offenerLink.id)],
    // Paket „schaeden“
    ["listeSchaeden", (a) => schaeden.listeSchaeden(a, { ort: { art: "wohnung", id: f.w2.id } })],
    ["holeSchaden", (a) => schaeden.holeSchaden(a, f.schaden.id)],
    ["legeSchadenAn", (a) => schaeden.legeSchadenAn(a, { titel: "X", wohnungId: f.w2.id })],
    ["aendereSchaden", (a) => schaeden.aendereSchaden(a, f.schaden.id, 1, { verlauf: { notiz: "x" } })],
    ["loescheSchaden", (a) => schaeden.loescheSchaden(a, f.schaden.id)],
    ["holeSchadenBezuege", (a) => schaedenBezuege.holeSchadenBezuege(a, f.schaden.id)],
    ["schadenAuswahl", (a) => schaedenBezuege.schadenAuswahl(a, f.schaden.id)],
    ["verknuepfeSchadenDokument", (a) => schaedenBezuege.verknuepfeSchadenDokument(a, f.schaden.id, f.dokW2.id)],
    ["vorgangsAuswahl (fremder Ort)", (a) => vorgaenge.vorgangsAuswahl(a, { ort: `wohnung:${f.w2.id}` })],
    ["vorgangsAuswahl (fremde E-Mail)", (a) => vorgaenge.vorgangsAuswahl(a, { ort: `wohnung:${b.eigen.w1.id}`, eintrag: { art: "email", id: f.email.id } })],
    ["vorgangsAuswahl (fremdes Dokument)", (a) => vorgaenge.vorgangsAuswahl(a, { ort: `wohnung:${b.eigen.w1.id}`, eintrag: { art: "dokument", id: f.dokW2.id } })],
    ...(["schaden", "neuvermietung", "interessent", "kuendigung"] as const).flatMap((art): Aufruf[] => [
      [`ladeVorgangsPost (${art})`, (a) => vorgaenge.ladeVorgangsPost(a, { art, id: f[art].id })],
      [`listeVorgangsPost (${art})`, (a) => vorgaenge.listeVorgangsPost(a, { art, id: f[art].id })],
      [`zaehleVorgangsPost (${art})`, (a) => vorgaenge.zaehleVorgangsPost(a, { art, id: f[art].id })],
      [`waehlbareVorgangsMails (${art})`, (a) => vorgaenge.waehlbareVorgangsMails(a, { art, id: f[art].id })],
      [`ordneVorgangZu (${art}, eigenes Dokument)`, (a) => vorgaenge.ordneVorgangZu(a, `${art}:${f[art].id}`, "dokument", b.eigen.dok1.id)],
      [`loeseVonVorgang (${art})`, (a) => vorgaenge.loeseVonVorgang(a, `${art}:${f[art].id}`, "dokument", f.dokW2.id)],
      [`legeVorgangsDokumentAn (${art})`, (a) => vorgaenge.legeVorgangsDokumentAn(a, `${art}:${f[art].id}`, { kategorie: "SONSTIGES" }, { name: "x.txt", inhalt: new TextEncoder().encode("x") })],
    ]),
    ["listeVorgangsPost (Aufgabe)", (a) => vorgaenge.listeVorgangsPost(a, { art: "aufgabe", id: f.au.id })],
    ["listeVorgangsPost (Abrechnung)", (a) => vorgaenge.listeVorgangsPost(a, { art: "abrechnung", id: f.nebenkosten.id })],
    ["ordneEmailZu (fremder Vorgang)", (a) => emails.ordneEmailZu(a, f.email.id, 1, { ort: `wohnung:${b.eigen.w1.id}`, vorgang: `schaden:${f.schaden.id}` })],
    ["aendereDokument (fremder Vorgang)", (a) => dokumente.aendereDokument(a, b.eigen.dok1.id, 1, { titel: "x", kategorie: "RECHNUNG", vorgang: `schaden:${f.schaden.id}` })],
    ["loeseSchadenDokument", (a) => schaedenBezuege.loeseSchadenDokument(a, f.schaden.id, f.dokW2.id)],
    ["legeSchadenDokumentAn", (a) => schaedenBezuege.legeSchadenDokumentAn(a, f.schaden.id, {}, { name: "x.txt", inhalt: new TextEncoder().encode("x") })],
    ["verknuepfeSchadenBuchung", (a) => schaedenBezuege.verknuepfeSchadenBuchung(a, f.schaden.id, f.bu.id)],
    ["loeseSchadenBuchung", (a) => schaedenBezuege.loeseSchadenBuchung(a, f.schaden.id, f.bu.id)],
    ["legeSchadenBuchungAn", (a) => schaedenBezuege.legeSchadenBuchungAn(a, f.schaden.id, { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "1", datum: "2024-01-01" }, null)],
    ["legeSchadenAufgabeAn", (a) => schaedenBezuege.legeSchadenAufgabeAn(a, f.schaden.id, { titel: "X" })],
    ["fuegeSchadenFotosHinzu", (a) => schaedenFotos.fuegeSchadenFotosHinzu(a, f.schaden.id, [])],
    ["entferneSchadenFoto", (a) => schaedenFotos.entferneSchadenFoto(a, f.schadenFoto.id)],
    ["ladeSchadenFoto", (a) => schaedenFotos.ladeSchadenFoto(a, f.schaden.id, f.schadenFoto.id)],
    ["schadenFotoAngaben", (a) => schaedenFotos.schadenFotoAngaben(a, f.schaden.id, f.schadenFoto.id)],
    ["schadenSchreibenVorgaben", (a) => schaedenSchreiben.schadenSchreibenVorgaben(a, f.schaden.id)],
    ["erzeugeHandwerkerauftrag", (a) => schaedenSchreiben.erzeugeHandwerkerauftrag(a, f.schaden.id, { beschreibung: "x" })],
    ["erzeugeTerminankuendigung", (a) => schaedenSchreiben.erzeugeTerminankuendigung(a, f.schaden.id, { anlass: "x" })],
    ["legeSchadenAn (Hülle)", (a) => schaeden.legeSchadenAn(a, { titel: "X", wohnobjektId: b.eigen.o3.id })],
    ["listeSchaeden (Mietverhältnis)", (a) => schaeden.listeSchaeden(a, { mietverhaeltnisId: f.mv2.id })],
    ["darfSchadenMelden", (a) => mieterportalSchaeden.darfSchadenMelden(a, f.mv2.id)],
    ["meldeSchaden", (a) => mieterportalSchaeden.meldeSchaden(a, f.mv2.id, { titel: "X", beschreibung: "X" })],
    ["ergaenzeSchaden", (a) => mieterportalSchaeden.ergaenzeSchaden(a, f.mv2.id, f.schaden.id, { text: "X" })],
    ["listeMeineSchaeden", (a) => mieterportalSchaeden.listeMeineSchaeden(a, f.mv2.id)],
    ["holeMeinenSchaden", (a) => mieterportalSchaeden.holeMeinenSchaden(a, f.mv2.id, f.schaden.id)],
    ["merkeSchadenGesehen", (a) => mieterportalSchaeden.merkeSchadenGesehen(a, f.mv2.id, f.schaden.id, "2030-01-01T00:00:00.000Z")],
    ["ladeMeinSchadenFoto", (a) => mieterportalSchaeden.ladeMeinSchadenFoto(a, f.schaden.id, f.schadenFoto.id)],
    ["meinSchadenFotoAngaben", (a) => mieterportalSchaeden.meinSchadenFotoAngaben(a, f.schaden.id, f.schadenFoto.id)],
    // Paket „kuendigung“
    ["haengeVertragsdokumentAn (Aufhebungsvertrag)", (a) => vertragsdokumente.haengeVertragsdokumentAn(a, { aufhebungsvertragId: f.aufhebungsvertrag.id, dokumentId: f.dokMv.id, unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true })],
    ["listeKuendigungen", (a) => kuendigungen.listeKuendigungen(a, f.mv2.id)],
    ["holeKuendigung", (a) => kuendigungen.holeKuendigung(a, f.kuendigung.id)],
    ["pruefeKuendigungsfrist", (a) => kuendigungen.pruefeKuendigungsfrist(a, f.mv2.id, KUENDIGUNG)],
    ["legeKuendigungAn", (a) => kuendigungen.legeKuendigungAn(a, f.mv2.id, KUENDIGUNG)],
    ["aendereKuendigung", (a) => kuendigungen.aendereKuendigung(a, f.kuendigung.id, 1, KUENDIGUNG)],
    ["loescheKuendigung", (a) => kuendigungen.loescheKuendigung(a, f.kuendigung.id)],
    ["setzeKuendigungsregeln", (a) => kuendigungen.setzeKuendigungsregeln(a, f.mv2.id, 1, {})],
    ["waehlbareKuendigungsDokumente", (a) => kuendigungen.waehlbareKuendigungsDokumente(a, f.mv2.id)],
    ["bestaetigeKuendigung", (a) => kuendigungAblauf.bestaetigeKuendigung(a, f.kuendigung.id, 1, {})],
    ["nimmKuendigungZurueck", (a) => kuendigungAblauf.nimmKuendigungZurueck(a, f.kuendigung.id, 1, {})],
    ["erzeugeKuendigungsbestaetigung", (a) => kuendigungAblauf.erzeugeKuendigungsbestaetigung(a, f.kuendigung.id, {})],
    ["holeAuszugAufgaben", (a) => auszugAufgaben.holeAuszugAufgaben(a, f.mv2.id)],
    ["legeAuszugAufgabenAn", (a) => auszugAufgaben.legeAuszugAufgabenAn(a, f.mv2.id, { aufgaben: [{ schritt: "TERMIN" }] })],
    ["listeAufhebungsvertraege", (a) => aufhebungsvertraege.listeAufhebungsvertraege(a, f.mv2.id)],
    ["holeAufhebungsvertrag", (a) => aufhebungsvertraege.holeAufhebungsvertrag(a, f.aufhebungsvertrag.id)],
    ["legeAufhebungsvertragAn", (a) => aufhebungsvertraege.legeAufhebungsvertragAn(a, f.mv2.id)],
    ["aendereAufhebungsvertrag", (a) => aufhebungsvertraege.aendereAufhebungsvertrag(a, f.aufhebungsvertrag.id, 1, {})],
    ["verwerfeAufhebungsvertrag", (a) => aufhebungsvertraege.verwerfeAufhebungsvertrag(a, f.aufhebungsvertrag.id)],
    ["kopiereAufhebungsvertrag", (a) => aufhebungsvertraege.kopiereAufhebungsvertrag(a, f.aufhebungsvertrag.id)],
    ["erzeugeAufhebungsvertrag", (a) => aufhebungsvertraege.erzeugeAufhebungsvertrag(a, f.aufhebungsvertrag.id, 1)],
    ["uebernimmAufhebungsende", (a) => aufhebungsvertraege.uebernimmAufhebungsende(a, f.aufhebungsvertrag.id, {})],
    ["ladeVertragsakte", (a) => vertragsakte.ladeVertragsakte(a, f.mv2.id)],
    // Eigentümer
    ["holeEigentuemer", (a) => eigentuemer.holeEigentuemer(a, f.F.id)],
    ["holeEigentuemerSteuerId", (a) => eigentuemer.holeEigentuemerSteuerId(a, b.eigen.E.id)],
    ["legeEigentuemerAn", (a) => eigentuemer.legeEigentuemerAn(a, { name: "X", anschrift: "X" })],
    ["aendereEigentuemer", (a) => eigentuemer.aendereEigentuemer(a, b.eigen.E.id, 1, { name: "X", anschrift: "X" })],
    ["loescheEigentuemer", (a) => eigentuemer.loescheEigentuemer(a, f.F.id)],
    ["zugaengeZumEigentuemer", (a) => eigentuemer.zugaengeZumEigentuemer(a, f.F.id)],
    ["holeEigentumAmOrt", (a) => eigentum.holeEigentumAmOrt(a, { wohnungId: f.w2.id })],
    ["setzeEigentumsanteile", (a) => eigentum.setzeEigentumsanteile(a, { wohnobjektId: b.eigen.o1.id }, "", [{ eigentuemerId: b.eigen.E.id, anteil: "100" }])],
    // Paket „schreiben2“: Ändern nur Administratoren
    ["holeBankverbindungAmOrt", (a) => bankverbindung.holeBankverbindungAmOrt(a, { wohnungId: f.w2.id })],
    ["setzeBankverbindungAmOrt", (a) => bankverbindung.setzeBankverbindungAmOrt(a, { wohnobjektId: b.eigen.o1.id }, "0", { iban: "DE89370400440532013000" })],
    // Exposé und Energieausweis
    ["holeExpose", (a) => expose.holeExpose(a, f.w2.id)],
    ["speichereExpose", (a) => expose.speichereExpose(a, f.w2.id, 1, { ueberschrift: "X" })],
    ["fuegeExposeDateiHinzu", (a) => expose.fuegeExposeDateiHinzu(a, f.w2.id, "FOTO", bild)],
    ["entferneExposeDatei", (a) => expose.entferneExposeDatei(a, f.w2.id, f.dokW2.id)],
    ["erzeugeExposePdf", (a) => expose.erzeugeExposePdf(a, f.w2.id)],
    ["holeEnergieausweis", (a) => energieausweise.holeEnergieausweis(a, f.ea.id)],
    ["legeEnergieausweisAn", (a) => energieausweise.legeEnergieausweisAn(a, { wohnungId: f.w2.id })],
    ["legeEnergieausweisAn (Hülle)", (a) => energieausweise.legeEnergieausweisAn(a, { wohnobjektId: b.eigen.o3.id, art: "BEDARF" })],
    ["aendereEnergieausweis", (a) => energieausweise.aendereEnergieausweis(a, f.ea.id, 1, { art: "VERBRAUCH" })],
    ["loescheEnergieausweis", (a) => energieausweise.loescheEnergieausweis(a, f.ea.id)],
    // Paket „sicher“
    ["listeUnbestaetigteEmails", (a) => emailBestaetigung.listeUnbestaetigteEmails(a)],
    ["bestaetigeEmailAdresse", (a) => emailBestaetigung.bestaetigeEmailAdresse(a, "mieter", f.mieter2.id)],
    ["darfHausverwaltungAendern", (a) => hausverwaltungen.darfHausverwaltungAendern(a, f.hvFremd.id)],
    // Mieterportal: nur für Mieter-Konten
    ["erlaubteMietverhaeltnisse", (a) => mieterportal.erlaubteMietverhaeltnisse(a)],
    ["mietverhaeltnisseMitNeuem", (a) => mieterportalSchaeden.mietverhaeltnisseMitNeuem(a)],
    ["listeMeineMietverhaeltnisse", (a) => mieterportal.listeMeineMietverhaeltnisse(a)],
    ["holeMeinMietverhaeltnis", (a) => mieterportal.holeMeinMietverhaeltnis(a, f.mv2.id)],
    ["listeMeineDokumente", (a) => mieterportal.listeMeineDokumente(a, f.mv2.id)],
    ["listeMeineAbrechnungen", (a) => mieterportal.listeMeineAbrechnungen(a, f.mv2.id)],
    ["holeMeineAbrechnung", (a) => mieterportal.holeMeineAbrechnung(a, f.mv2.id, f.nebenkosten.id)],
    ["listeMeineKontakte", (a) => mieterportal.listeMeineKontakte(a, f.mv2.id)],
    ["holeMeineVermieter", (a) => mieterportal.holeMeineVermieter(a, f.mv2.id)],
    ["ladeMeineDokumentDatei", (a) => mieterportal.ladeMeineDokumentDatei(a, f.dokMv.id)],
    ["meineDokumentDateiAngaben", (a) => mieterportal.meineDokumentDateiAngaben(a, f.dokMv.id)],
    ["listeMeineUebergaben", (a) => mieterportalUebergaben.listeMeineUebergaben(a, f.mv2.id)],
    ["holeMeineUebergabe", (a) => mieterportalUebergaben.holeMeineUebergabe(a, f.mv2.id, f.up.id)],
    ["ladeMeinUebergabeFoto", (a) => mieterportalUebergaben.ladeMeinUebergabeFoto(a, f.up.id, f.foto.id)],
    ["meinUebergabeFotoAngaben", (a) => mieterportalUebergaben.meinUebergabeFotoAngaben(a, f.up.id, f.foto.id)],
    ["ladeMeineUebergabeUnterschrift", (a) => mieterportalUebergaben.ladeMeineUebergabeUnterschrift(a, f.up.id, "mieter")],
    // Paket „erinnerungen“: Hinweis und Gerät einer anderen Person (des Admins), Schalter der Installation
    ["holeMeineErinnerung (fremde Person)", (a) => erinnerungen.holeMeineErinnerung(a, fremdeErinnerung.erinnerungId)],
    ["markiereErinnerungGelesen (fremde Person)", (a) => erinnerungen.markiereErinnerungGelesen(a, fremdeErinnerung.erinnerungId)],
    ["entferneGeraet (fremde Person)", (a) => erinnerungenGeraete.entferneGeraet(a, fremdeErinnerung.geraetId)],
    ["setzeMitteilungenErlaubt", (a) => erinnerungenGeraete.setzeMitteilungenErlaubt(a, false)],
    ["setzeMieterMitteilungenErlaubt", (a) => erinnerungenGeraete.setzeMieterMitteilungenErlaubt(a, false)],
    ["holeMeineMitteilungen", (a) => mieterportalMitteilungen.holeMeineMitteilungen(a)],
    ["meldeMeinGeraetAn", (a) => mieterportalMitteilungen.meldeMeinGeraetAn(a, {})],
    ["entferneMeinGeraet", (a) => mieterportalMitteilungen.entferneMeinGeraet(a, fremdeErinnerung.geraetId)],
    // Paket „konto“: fremde Importe, Umsätze, Regeln gibt es nicht; fremde Ziele lassen sich nicht wählen
    ["holeKontoimport", (a) => kontoabgleich.holeKontoimport(a, konto.importId)],
    ["holeKontoumsatz", (a) => kontoabgleichPruefliste.holeKontoumsatz(a, konto.umsatzId)],
    ["fuehreRestschuldOhneBuchungNach", (a) => kontoabgleichRestschuld.fuehreRestschuldOhneBuchungNach(a, konto.umsatzId)],
    ["bestaetigeKontoVorschlag", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlag(a, konto.umsatzId, {})],
    ["bestaetigeKontoVorschlag (eigener Umsatz, fremdes Mietverhältnis)", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlag(a, konto.ernaUmsatzId, {})],
    ["bestaetigeKontoVorschlag (andere Zuordnung an fremder Einheit)", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlag(a, konto.ernaUmsatzId, { zuordnung: { art: "BUCHUNG", wohnungId: f.w2.id, kategorie: "SONSTIGE" } })],
    ["bestaetigeKontoVorschlag (fremdes Darlehen)", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlag(a, konto.ernaAusgangId, { zuordnung: { art: "DARLEHEN", darlehenId: f.dl.id, zins: "1", tilgung: "8,99" } })],
    ["verknuepfeKontoumsatz", (a) => kontoabgleichPruefliste.verknuepfeKontoumsatz(a, konto.umsatzId, {})],
    // Paket „abgleich“
    ["verknuepfeKontoumsatz (eigener Umsatz, fremde Buchung)", (a) => kontoabgleichPruefliste.verknuepfeKontoumsatz(a, konto.ernaUmsatzId, { buchungen: [{ buchungId: f.bu.id }] })],
    ["waehlbareBuchungen (fremder Umsatz)", (a) => kontoabgleichVerknuepfen.waehlbareBuchungen(a, konto.umsatzId)],
    ["berechneKontoVorschlaegeNeu (fremder Import)", (a) => kontoabgleichNeuBerechnen.berechneKontoVorschlaegeNeu(a, { importId: konto.importId })],
    ["holeKontoZuordnung", (a) => kontoabgleichZuordnungen.holeKontoZuordnung(a, konto.zuordnungId)],
    ["holeKontoZuordnung (fremde Aufteilung)", (a) => kontoabgleichZuordnungen.holeKontoZuordnung(a, konto.aufteilungId)],
    ["legeKontoZuordnungAn (Aufteilung mit fremder Einheit)", (a) => kontoabgleichZuordnungen.legeKontoZuordnungAn(a, { art: "AUFGETEILT", schluessel: "501000000099", teile: [{ wohnungId: b.eigen.w1.id }, { wohnungId: f.w2.id }] })],
    ["uebergeheKontoumsatz", (a) => kontoabgleichPruefliste.uebergeheKontoumsatz(a, konto.umsatzId, {})],
    // Paket „konto3“: Zurücknehmen bestätigter Umsätze (eigener Dienst)
    ["nimmKontoumsatzZurueck", (a) => kontoabgleichZuruecknehmen.nimmKontoumsatzZurueck(a, konto.umsatzId)],
    ["planeKontoumsatzZuruecknehmen", (a) => kontoabgleichZuruecknehmen.planeKontoumsatzZuruecknehmen(a, konto.umsatzId)],
    ["legeKontoZuordnungAn (fremdes Mietverhältnis)", (a) => kontoabgleichZuordnungen.legeKontoZuordnungAn(a, { art: "MIETVERHAELTNIS", mietverhaeltnisId: f.mv2.id, iban: KONTO_IBAN_FREMD })],
    ["legeKontoZuordnungAn (fremdes Darlehen)", (a) => kontoabgleichZuordnungen.legeKontoZuordnungAn(a, { art: "DARLEHEN", darlehenId: f.dl.id, iban: KONTO_IBAN_FREMD })],
    ["legeKontoZuordnungAn (fremde Einheit)", (a) => kontoabgleichZuordnungen.legeKontoZuordnungAn(a, { art: "HAUSGELD", wohnungId: f.w2.id, schluessel: "1" })],
    ["loescheKontoZuordnung", (a) => kontoabgleichZuordnungen.loescheKontoZuordnung(a, konto.zuordnungId)],
    ["loescheKontoRegel", (a) => kontoabgleichZuordnungen.loescheKontoRegel(a, konto.regelId)],
    // Paket „aufteilen“: fremder Umsatz; eigener Umsatz mit einer fremden Einheit bzw. dem Objekt der Hülle; fremde
    // gemerkte Aufteilung
    ["pruefeKontoAufteilung", (a) => kontoabgleichAufteilen.pruefeKontoAufteilung(a, konto.umsatzId, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "450" }, { wohnungId: f.w2.id, betrag: "450" }] })],
    ["pruefeKontoAufteilung (eigener Umsatz, fremde Einheit)", (a) => kontoabgleichAufteilen.pruefeKontoAufteilung(a, konto.ernaUmsatzId, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "4,99" }, { wohnungId: f.w2.id, betrag: "5" }] })],
    ["teileKontoumsatzAuf (fremder Umsatz)", (a) => kontoabgleichAufteilen.teileKontoumsatzAuf(a, konto.umsatzId, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "450" }, { wohnungId: b.eigen.w3a.id, betrag: "450" }] })],
    ["teileKontoumsatzAuf (eigener Umsatz, fremde Einheit)", (a) => kontoabgleichAufteilen.teileKontoumsatzAuf(a, konto.ernaUmsatzId, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "4,99" }, { wohnungId: f.w2.id, betrag: "5" }] })],
    ["teileKontoumsatzAuf (eigener Umsatz, Objekt der Hülle)", (a) => kontoabgleichAufteilen.teileKontoumsatzAuf(a, konto.ernaUmsatzId, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.eigen.w1.id, betrag: "4,99" }, { wohnobjektId: b.eigen.o3.id, betrag: "5" }] })],
    ["aendereKontoAufteilung", (a) => kontoabgleichAufteilen.aendereKontoAufteilung(a, konto.aufteilungId, { kategorie: "GRUNDSTEUER", regel: "GLEICH" })],
    ["loescheKontoZuordnung (fremde Aufteilung)", (a) => kontoabgleichZuordnungen.loescheKontoZuordnung(a, konto.aufteilungId)],
  ];
}

/** Listen, Summen, Auswahl und Suche: müssen gelingen und dürfen nichts Fremdes enthalten. */
function listenAufrufe(b: Pruefbestand): Aufruf[] {
  const e = b.eigen;
  return [
    // Paket „konto“: Einlesen bucht nichts an fremden Orten und schlägt nichts Fremdes vor (Admin hat die IBAN am
    // fremden Mietverhältnis gemerkt); danach die eigenen Listen
    ["importiereKontoauszug", (a) => kontoabgleich.importiereKontoauszug(a, { dateiname: "k.csv", inhalt: kontoDatei() })],
    ["listeKontoVorschlaege", (a) => kontoabgleichPruefliste.listeKontoVorschlaege(a)],
    ["listeKontoimporte", (a) => kontoabgleich.listeKontoimporte(a)],
    ["waehlbareBuchungen", (a) => kontoabgleichVerknuepfen.waehlbareBuchungen(a, konto.ernaUmsatzId)],
    ["berechneKontoVorschlaegeNeu", (a) => kontoabgleichNeuBerechnen.berechneKontoVorschlaegeNeu(a)],
    ["listeKontoZuordnungen", (a) => kontoabgleichZuordnungen.listeKontoZuordnungen(a)],
    ["listeKontoRegeln", (a) => kontoabgleichZuordnungen.listeKontoRegeln(a)],
    ["ladeAufteilGrundlagen", (a) => kontoabgleichAufteilen.ladeAufteilGrundlagen(a, [2024, 2026])],
    ["listeHausverwaltungen", (a) => hausverwaltungen.listeHausverwaltungen(a)],
    ["holeHausverwaltung (Hülle: fremde Objekte nicht genannt)", (a) => hausverwaltungen.holeHausverwaltung(a, e.hvMisch.id)],
    ["darfHausverwaltungAendern (Hülle: nur lesbar)", (a) => hausverwaltungen.darfHausverwaltungAendern(a, e.hvMisch.id)],
    ["listeWohnobjekte", (a) => wohnobjekte.listeWohnobjekte(a)],
    ["listeWohnobjekte (alle Status)", (a) => wohnobjekte.listeWohnobjekte(a, "alle")],
    ["listeSzenarien", (a) => szenarien.listeSzenarien(a)],
    ["listeKaufkandidaten", (a) => kaufkandidaten.listeKaufkandidaten(a, "alle")],
    ["listeAuslesevorschlaege", (a) => auslesevorschlaege.listeAuslesevorschlaege(a)],
    ["listeSanierungen", (a) => sanierung.listeSanierungen(a)],
    ["listeUnterlagenlisten", (a) => unterlagen.listeUnterlagenlisten(a)],
    ["listeBesichtigungen", (a) => besichtigungen.listeBesichtigungen(a)],
    ["listeUnterlagenHinweise", (a) => unterlagenHinweise.listeUnterlagenHinweise(a)],
    ["listeRichtwerte", (a) => richtwerte.listeRichtwerte(a)],
    ["holeBestandSummen", (a) => bestandWirkung.holeBestandSummen(a)],
    ["ladeVergleich", (a) => kaufkandidaten.ladeVergleich(a)],
    ["ladeVergleich (fremde Szenarien: leer)", (a) => kaufkandidaten.ladeVergleich(a, [b.fremd.sz.id, b.fremd.kandSz.id])],
    ["holeWohnobjekt (Hülle)", (a) => wohnobjekte.holeWohnobjekt(a, e.o3.id)],
    ["listeWohnungen", (a) => wohnungen.listeWohnungen(a)],
    ["listeWohnungen (Hülle)", (a) => wohnungen.listeWohnungen(a, { wohnobjektId: e.o3.id })],
    ["listeWohnungenMitMietern", (a) => wohnungen.listeWohnungenMitMietern(a)],
    ["holeWohnung (eigene Einheit in der Hülle)", (a) => wohnungen.holeWohnung(a, e.w3a.id)],
    ["listeSelbstnutzungen", (a) => selbstnutzungen.listeSelbstnutzungen(a)],
    ["listeMietrueckstaende", (a) => mietkonto.listeMietrueckstaende(a)],
    ["nebenkostenFristen", (a) => nebenkostenFristen.nebenkostenFristen(a, new Date("2025-06-01"))],
    ["listeHauskosten", (a) => hauskosten.listeHauskosten(a)],
    ["listeHauskosten (fremdes Objekt: leer)", (a) => hauskosten.listeHauskosten(a, { wohnobjektId: b.fremd.o2.id })],
    ["listeKautionen", (a) => kaution.listeKautionen(a, {})],
    ["mietkontenKurz (fremde Ids: leer)", (a) => mietkonto.mietkontenKurz(a, [b.fremd.mv2.id, b.eigen.mv1.id]).then((m) => [...m])],
    ["holeMietkontoEinstellungen", (a) => mietkonto.holeMietkontoEinstellungen(a)],
    ["holeDaempfung", (a) => mietanpassung.holeDaempfung(a)],
    ["listeSelbstnutzungen (fremde Einheit: leer)", (a) => selbstnutzungen.listeSelbstnutzungen(a, { wohnungId: b.fremd.w3b.id })],
    ["listeMietverhaeltnisse", (a) => mietverhaeltnisse.listeMietverhaeltnisse(a)],
    ["listeKontakte (Hülle)", (a) => kontakte.listeKontakte(a, { art: "wohnobjekt", id: e.o3.id })],
    ["holeVerknuepftesDokument (fremd: null)", (a) => dokumentAuswahl.holeVerknuepftesDokument(a, b.fremd.dokW2.id)],
    ["sucheAuswahlDokumente (alle Belege)", (a) => dokumentAuswahl.sucheAuswahlDokumente(a, "beleg:")],
    ["sucheAuswahlDokumente (Belege fremder Einheit: leer)", (a) => dokumentAuswahl.sucheAuswahlDokumente(a, `beleg:wohnung:${b.fremd.w2.id}`)],
    ["fassungenFuer", async (a) => [...(await dokumente.fassungenFuer(a, (await dokumente.listeDokumenteGefiltert(a, {})).eintraege.map((d) => d.eintrag)))]],
    ["listeKontakte (allgemein)", (a) => kontakte.listeKontakte(a, { art: "allgemein" })],
    ["listeAdressbuch", (a) => adressbuch.listeAdressbuch(a, { fruehere: true, kandidaten: true, proSeite: 200 })],
    ["listeAdressbuch (Hülle)", (a) => adressbuch.listeAdressbuch(a, { ort: { art: "wohnobjekt", id: e.o3.id }, fruehere: true })],
    ["listeAdressbuch (Suche nach der Marke)", (a) => adressbuch.listeAdressbuch(a, { suche: MARKE, fruehere: true, kandidaten: true })],
    ["adressbuchOrte", (a) => adressbuch.adressbuchOrte(a, true)],
    ["kontaktObjektAuswahl", (a) => kontaktObjekte.kontaktObjektAuswahl(a)],
    ["moeglicheDubletten (gleicher Name wie ein fremder Kontakt)", (a) => kontaktDubletten.moeglicheDubletten(a, { rolle: "HAUSMEISTER", name: `Hausmeister ${MARKE}`, wohnobjektId: e.o1.id })],
    ["listeDokumenteGefiltert", (a) => dokumente.listeDokumenteGefiltert(a, {})],
    ["listeDokumenteGefiltert (Hülle mit Untergeordneten)", (a) => dokumente.listeDokumenteGefiltert(a, { ort: { art: "wohnobjekt", id: e.o3.id }, mitUntergeordneten: true })],
    ["listeDokumenteGefiltert (Jahr)", (a) => dokumente.listeDokumenteGefiltert(a, { jahr: new Date().getUTCFullYear() })],
    ["listeDokumenteGefiltert (ohne Belegdatum)", (a) => dokumente.listeDokumenteGefiltert(a, { ohneBelegdatum: true })],
    ["listeDokumenteGefiltert (für Mieter)", (a) => dokumente.listeDokumenteGefiltert(a, { fuerMieter: true })],
    ["listeOrte", (a) => dokumente.listeOrte(a)],
    ["listeAlleDokumente", (a) => dokumentUebersicht.listeAlleDokumente(a, { auchKandidaten: true })],
    ["listeAlleDokumente (fremder Ort: leer)", (a) => dokumentUebersicht.listeAlleDokumente(a, { ort: { art: "wohnung", id: b.fremd.w2.id } })],
    ["listeAlleDokumente (Hülle)", (a) => dokumentUebersicht.listeAlleDokumente(a, { ort: { art: "wohnobjekt", id: e.o3.id } })],
    ["listeAlleDokumente (Suche nach der Marke)", (a) => dokumentUebersicht.listeAlleDokumente(a, { suche: MARKE, auchKandidaten: true })],
    ["dokumentJahre", (a) => dokumentUebersicht.dokumentJahre(a)],
    ["listeAnDerWohnung", (a) => mvWohnung.listeAnDerWohnung(a, e.mv1.id)],
    ["listeAbrechnungen", (a) => abrechnungen.listeAbrechnungen(a, {})],
    ["listeOffeneAbrechnungen", (a) => abrechnungen.listeOffeneAbrechnungen(a)],
    ["listeApiKeys", (a) => apiKeys.listeApiKeys(a)],
    ["ladeUeberschussDiesesJahr", (a) => auswertungen.ladeUeberschussDiesesJahr(a)],
    ["ladeKennzahlen", (a) => uebersicht.ladeKennzahlen(a)],
    ["listeEmails", (a) => emails.listeEmails(a)],
    ["neuesteEmails", (a) => emails.neuesteEmails(a)],
    // Paket „mailversand“
    ["listeMails (Entwürfe)", (a) => mailListen.listeMails(a, { entwuerfe: true })],
    ["listeMails (gesendet)", (a) => mailListen.listeMails(a)],
    ["listeMails (fremder Bezug: leer)", (a) => mailListen.listeMails(a, { mietverhaeltnisId: b.fremd.mv2.id })],
    ["versandVermerke (fremdes Dokument: leer)", async (a) => [...(await mailListen.versandVermerke(a, [b.fremd.dokW2.id]))]],
    ["holeMailStand (fremdes Dokument: leer)", async (a) => [...(await mailListen.holeMailStand(a, [b.fremd.dokW2.id])).vermerke]],
    ["schreibenVermerke (fremdes Schreiben: leer)", async (a) => [...(await mailListen.schreibenVermerke(a, [b.fremd.interessentSchreiben.id]))]],
    ["holeDokumentMailBereit (fremdes Dokument: kein Knopf)", async (a) => [await mailListen.holeDokumentMailBereit(a, b.fremd.dokW2.id)]],
    ["mailbareSchreiben", async (a) => [...(await mailListen.mailbareSchreiben(a, [b.fremd.dokW2.id]))]],
    ["holeMailBereit (fremder Bezug)", (a) => mailListen.holeMailBereit(a, { mietverhaeltnisId: b.fremd.mv2.id })],
    ["holeMailBereit (ohne Zuordnung)", (a) => mailListen.holeMailBereit(a, {})],
    ["holeUnterschriftsbild (fremder Eigentümer: keine Karte)", (a) => unterschriftsbild.holeUnterschriftsbild(a, b.fremd.F.id)],
    ["holeUnterschriftsbild (eigener Eigentümer)", (a) => unterschriftsbild.holeUnterschriftsbild(a, e.E.id)],
    ["holeUnterschriftWahl (eigene Einheit in der Hülle)", (a) => unterschriftEinsetzen.holeUnterschriftWahl(a, { wohnungId: e.w3a.id })],
    ["holeVersandwege (fremder Eigentümer: keine Karte)", (a) => versandwege.holeVersandwege(a, b.fremd.F.id)],
    ["holeVersandwege (eigener Eigentümer)", (a) => versandwege.holeVersandwege(a, e.E.id)],
    ["holeObjektVersandweg (Hülle mit fremdem Standard)", (a) => versandwege.holeObjektVersandweg(a, e.o3.id)],
    ["listeDarlehen", (a) => darlehen.listeDarlehen(a)],
    ["listeAbschreibungen", (a) => abschreibungen.listeAbschreibungen(a)],
    ["listeGrundsteuer", (a) => grundsteuer.listeGrundsteuer(a)],
    ["grundsteuerSperrenFuer", (a) => grundsteuer.grundsteuerSperrenFuer(a, [b.fremd.gs.id])],
    ["listeBuchungen", (a) => buchungen.listeBuchungen(a)],
    // Paket „sperre“: Sperren nur für Buchungen im Bereich (die fremde verteilte Buchung ist für ADMIN gesperrt)
    ["buchungsSperrenFuer", (a) => buchungSperre.buchungsSperrenFuer(a, [b.fremd.buVerteilt.id, b.fremd.bu.id])],
    ["herkunftHinweiseFuer", (a) => buchungSperre.herkunftHinweiseFuer(a, [b.fremd.buVerteilt.id, b.fremd.bu.id])],
    ["vorauszahlungsHinweise", (a) => versandMietzeit.vorauszahlungsHinweise(a, [b.fremd.buVerteilt.id, b.fremd.bu.id])],
    ["vorauszahlungsHinweiseMitBezug", (a) => versandMietzeit.vorauszahlungsHinweiseMitBezug(a, [b.fremd.buVerteilt.id, b.fremd.bu.id])],
    ["vorauszahlungsHinweiseZumImport", (a) => versandMietzeit.vorauszahlungsHinweiseZumImport(a, [b.fremd.buVerteilt.id, b.fremd.bu.id])],
    ["finanzAuswahl", (a) => finanzAuswahl.finanzAuswahl(a)],
    ["finanzAuswahl (fremder Ort: leer)", (a) => finanzAuswahl.finanzAuswahl(a, { art: "wohnung", id: b.fremd.w2.id })],
    ["ladeSteuerReport", (a) => steuerReport.ladeSteuerReport(a, 2024)],
    // Paket „auswertungen“
    ["ladeReportsFuerAuswertung", (a) => steuerReport.ladeReportsFuerAuswertung(a, [2023, 2024])],
    ...THEMEN.flatMap((thema): [string, (a: Akteur) => Promise<unknown>][] => [
      [`ladeAuswertung ${thema}`, (a) => auswertungen.ladeAuswertung(a, { thema, von: 2023, bis: 2026, ort: null, eigentuemerId: null })],
      [`ladeAuswertung ${thema} (Hülle)`, (a) => auswertungen.ladeAuswertung(a, { thema, von: 2023, bis: 2026, ort: { art: "wohnobjekt", id: e.o3.id }, eigentuemerId: null })],
      [`ladeAuswertung ${thema} (eigener Eigentümer)`, (a) => auswertungen.ladeAuswertung(a, { thema, von: 2023, bis: 2026, ort: null, eigentuemerId: e.E.id })],
    ]),
    ["auswertungsOrte", (a) => auswertungen.auswertungsOrte(a, true)],
    ["auswertungsJahre", (a) => auswertungen.auswertungsJahre(a)],
    ["ladeUmfang", (a) => auswertungen.ladeUmfang(a, { ort: { art: "wohnobjekt", id: e.o1.id }, eigentuemerId: e.E.id })],
    ["auswertungPdfAngaben", (a) => auswertungenPdf.auswertungPdfAngaben(a, ["steuer", "2024-2024", `wohnobjekt-${e.o3.id}`, "alle"])],
    // Paket „steuer2“
    ["ladeSteuerberaterDaten", (a) => steuerberater.ladeSteuerberaterDaten(a, { jahr: 2024 })],
    ["ladeUeberleitung", async (a) => steuerberater.ladeUeberleitung(a, { jahr: 2024 }, await steuerReport.ladeSteuerReport(a, 2024))],
    ["ladeSteuerberaterDaten (Hülle)", (a) => steuerberater.ladeSteuerberaterDaten(a, { jahr: 2024, wohnobjektId: e.o3.id })],
    ["anfahrtVorgabe (eigene Einheit in der Hülle)", (a) => anfahrten.anfahrtVorgabe(a, e.w3a.id)],
    ["eigeneKilometersaetze", (a) => kilometersatz.eigeneKilometersaetze(a)],
    ["listeKilometersaetze", (a) => kilometersatz.listeKilometersaetze(a, 2026)],
    ["ladeSteuerReport (eigener Eigentümer)", (a) => steuerReport.ladeSteuerReport(a, 2024, e.E.id)],
    ["finanzJahre", (a) => steuerReport.finanzJahre(a, new Date("2026-06-01"))],
    ["belegJahre", (a) => belege.belegJahre(a, { art: "gesamt" }, "angefallen")],
    ["belegBereiche", (a) => belege.belegBereiche(a)],
    ["ladeJahresmappe (gesamt, steuerlich)", (a) => belege.ladeJahresmappe(a, mappe({ art: "gesamt" }))],
    ["ladeJahresmappe (gesamt, angefallen)", (a) => belege.ladeJahresmappe(a, mappe({ art: "gesamt" }, "angefallen"))],
    ["ladeJahresmappe (Hülle)", (a) => belege.ladeJahresmappe(a, mappe({ art: "wohnobjekt", id: e.o3.id }))],
    ["bereiteBelegExportVor (gesamt)", (a) => belege.bereiteBelegExportVor(a, mappe({ art: "gesamt" }), "zip")],
    ["listeEingang", (a) => eingang.listeEingang(a)],
    ["zaehleEingang", (a) => eingang.zaehleEingang(a)],
    ["listeAufgaben", (a) => aufgaben.listeAufgaben(a)],
    ["aufgabenAuswahl", (a) => aufgaben.aufgabenAuswahl(a)],
    ["aufgabenAuswahl (eigene Einheit in der Hülle)", (a) => aufgaben.aufgabenAuswahl(a, { art: "wohnung", id: e.w3a.id })],
    ["listeVertraege", (a) => vertraege.listeVertraege(a, {})],
    ["entscheidbareVertraege (fremde: leer)", (a) => vertragEntscheidung.entscheidbareVertraege(a, [b.fremd.ve.id, b.fremd.veOhne.id]).then((m) => [...m.values()])],
    ["listeVertraege (übergreifend)", (a) => vertraege.listeVertraege(a, { uebergreifend: true })],
    // Die Antwort wiederholt die Anfrage; geprüft werden die Treffer.
    ["suche (Marke)", (a) => suche.suche(a, { q: MARKE }).then((r) => r.gruppen)],
    ["suche (Mieter)", (a) => suche.suche(a, { q: "Zacharias", anzahl: 50 })],
    ["ladeAlsNaechstes", (a) => alsNaechstes.ladeAlsNaechstes(a).then((r) => ({ ...r, gezeigt: [...r.gezeigt].map(([q, ids]) => [q, ...ids]) }))],
    ["listeHinweiseMitBezug", (a) => erinnerungen.listeHinweiseMitBezug(a)],
    ["zaehleKontoVorschlaege", (a) => kontoabgleichPruefliste.zaehleKontoVorschlaege(a)],
    ["ladeWasStehtAn", (a) => alsNaechstes.ladeWasStehtAn(a)],
    ["schlageVor (Marke)", (a) => schnellsuche.schlageVor(a, MARKE)],
    ["schlageVor (Mieter)", (a) => schnellsuche.schlageVor(a, "Zacharias")],
    ["schlageVor (Funktion ohne Ort)", (a) => schnellsuche.schlageVor(a, "Schlüssel eintragen")],
    ["funktionenFuer (fremder Mieter)", (a) => schnellsuche.funktionenFuer(a, "Mietkonto Zacharias")],
    [
      "schnellzieleFuer (fremde Ids: leer)",
      (a) =>
        schnellsuche
          .schnellzieleFuer(a, [
            { quelle: "wohnungen", id: b.fremd.w2.id, ort: null },
            { quelle: "mieter", id: "x", ort: { art: "mietverhaeltnis", id: b.fremd.mv2.id } },
          ])
          .then((m) => [...m]),
    ],
    ["suche (Fritz)", (a) => suche.suche(a, { q: "Fritz" })],
    ["suche (Hülle als Ort)", (a) => suche.suche(a, { q: "Misch", ort: { art: "wohnobjekt", id: e.o3.id } })],
    ["listeEigentuemer", (a) => eigentuemer.listeEigentuemer(a)],
    ["holeEigentuemer (eigener)", (a) => eigentuemer.holeEigentuemer(a, e.E.id)],
    ["eigentuemerFilter (fremder)", (a) => eigentum.eigentuemerFilter(a, b.fremd.F.id)],
    ["holeEigentumAmOrt (Hülle)", (a) => eigentum.holeEigentumAmOrt(a, { wohnobjektId: e.o3.id })],
    ["holeEigentumAmOrt (eigene Einheit in der Hülle)", (a) => eigentum.holeEigentumAmOrt(a, { wohnungId: e.w3a.id })],
    ["holeBankverbindungAmOrt (Hülle)", (a) => bankverbindung.holeBankverbindungAmOrt(a, { wohnobjektId: e.o3.id })],
    ["listeExposes", (a) => expose.listeExposes(a)],
    ["listeNeuvermietungen (alle)", (a) => neuvermietungen.listeNeuvermietungen(a, { zustand: "alle" })],
    ["listeEnergieausweise", (a) => energieausweise.listeEnergieausweise(a)],
    ["vermieterZustand", (a) => vermieterangaben.vermieterZustand(a)],
    ["meinZugang", (a) => zugang.meinZugang(a)],
    // Eigenes Gmail-Postfach (Zusatzrecht): nur die eigene Verbindung, nur Adressen des Bereichs
    ["gmailZustand", (a) => gmailVerbindung.gmailZustand(a)],
    // Paket „erinnerungen“: erst die eigenen Hinweise abgleichen, dann lesen – keine Hinweise zu fremden Objekten
    ["aktualisiereMeineErinnerungen", (a) => erinnerungen.aktualisiereMeineErinnerungen(a)],
    // Paket „nachzug“: mit Merker derselbe Lauf für die Person – keine Hinweise zu fremden Objekten
    ["aktualisiereMeineErinnerungenVorgemerkt", (a) => erinnerungen.aktualisiereMeineErinnerungenVorgemerkt(a)],
    ["listeMeineErinnerungen", (a) => erinnerungen.listeMeineErinnerungen(a)],
    ["zaehleMeineErinnerungen", (a) => erinnerungen.zaehleMeineErinnerungen(a)],
    ["holeMitteilungsZustand", (a) => erinnerungenGeraete.holeMitteilungsZustand(a)],
    // Paket „einstieg“: Liste „Was noch fehlt“, Karte und erster Tag nur mit Funden aus dem Bereich (je Prüfung
    // ausdrücklich in einrichtung.db.test.ts)
    ["holeEinrichtung", (a) => einrichtung.holeEinrichtung(a)],
    ["einrichtungsKarte", (a) => einrichtung.einrichtungsKarte(a)],
    ["ladeErsteSchritte", (a) => einrichtung.ladeErsteSchritte(a)],
  ];

}

async function ergebnisVon(aufruf: () => Promise<unknown>): Promise<{ ok: true; wert: unknown } | { ok: false; fehler: unknown }> {
  try {
    return { ok: true, wert: await aufruf() };
  } catch (fehler) {
    return { ok: false, fehler };
  }
}

// Eigenes Zeitlimit: Diese Tests rufen jeden Dienst der App auf und wachsen mit jedem Paket; unter Last reichten die
// allgemeinen 5 Sekunden nicht mehr (Fehlschlag am 23.12.2026 nur durch das Zeitlimit).
describe.skipIf(!hatTestDatenbank)("Eingeschränkte Sicht in den Diensten (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();

  async function aufbau() {
    const b = await bauePruefbestand(n.admin.sitzung);
    // Ein eigener Eintrag im Eingang (zum Zuordnen an ein fremdes Ziel) und ein fremder API-Key.
    await eingang.legeInEingangAb(b.erna, [txt("eigen.txt", "eigen")], { titel: "Eigener Eingang" });
    await apiKeys.legeApiKeyAn(n.admin.sitzung, { name: "Admin-Key", scope: "READ" });
    // Paket „erinnerungen“: Hinweis (zum fremden Mietverhältnis) und Gerät des Admins
    fremdeErinnerung.erinnerungId = (
      await db.erinnerung.create({ data: { nutzerId: n.admin.id, schluessel: `rueckstand:${b.fremd.mv2.id}:2024-01-04`, anlass: "rueckstand", bezugId: b.fremd.mv2.id, datum: new Date("2024-01-04") } })
    ).id;
    fremdeErinnerung.geraetId = (await db.pushAbo.create({ data: { nutzerId: n.admin.id, endpunktHash: "h-admin", abo: "x", host: "fcm.googleapis.com", geraet: "Admin" } })).id;
    // Paket „konto“
    const imp = await db.kontoimport.create({ data: { nutzerId: n.admin.id, dateiname: "admin.csv", dateiSha256: "0", zeilen: 1 } });
    konto.importId = imp.id;
    konto.umsatzId = (
      await db.kontoumsatz.create({
        data: { importId: imp.id, nutzerId: n.admin.id, fingerabdruck: "fp-admin", datum: new Date("2026-12-01"), betragCent: 90000, status: "OFFEN", vorschlag: { art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: b.fremd.mv2.id }, gruende: [] } },
      })
    ).id;
    const ernaImp = await db.kontoimport.create({ data: { nutzerId: b.ernaId, dateiname: "erna.csv", dateiSha256: "0", zeilen: 1 } });
    konto.ernaUmsatzId = (
      await db.kontoumsatz.create({
        data: { importId: ernaImp.id, nutzerId: b.ernaId, fingerabdruck: "fp-erna", datum: new Date("2026-12-01"), betragCent: 999, status: "OFFEN", vorschlag: { art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: b.fremd.mv2.id }, gruende: [] } },
      })
    ).id;
    konto.ernaAusgangId = (
      await db.kontoumsatz.create({
        data: { importId: ernaImp.id, nutzerId: b.ernaId, fingerabdruck: "fp-erna-aus", datum: new Date("2026-12-01"), betragCent: -999, status: "OFFEN", vorschlag: { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] } },
      })
    ).id;
    konto.zuordnungId = (await kontoabgleichZuordnungen.legeKontoZuordnungAn(n.admin.sitzung, { art: "MIETVERHAELTNIS", mietverhaeltnisId: b.fremd.mv2.id, iban: KONTO_IBAN_FREMD })).id;
    await kontoabgleichZuordnungen.legeKontoZuordnungAn(n.admin.sitzung, { art: "HAUSGELD", wohnungId: b.fremd.w2.id, schluessel: "99.1", iban: "DE02100500000054540402" });
    konto.regelId = (await db.kontoRegel.create({ data: { nutzerId: n.admin.id, art: "STICHWORT", stichwort: "Zins", anzeige: "Zins" } })).id;
    // Paket „aufteilen“: gemerkte Aufteilung des Admins, erster Teil an Ernas Einheit, zweiter an einer fremden
    // (Gegenkonto wie die Hausgeld-Zeile der Datei: Ernas Import darf sie nicht anwenden, die Liste nicht zeigen)
    konto.aufteilungId = (
      await db.kontoZuordnung.create({
        data: {
          art: "AUFGETEILT",
          ibanHash: kontoIbanHash("DE02100500000054540402"),
          ibanMaske: "DE…0402",
          wohnungId: b.eigen.w1.id,
          kategorie: "HAUSGELD",
          regel: "GLEICH",
          erstelltVon: n.admin.id,
          teile: { create: [{ reihenfolge: 0, wohnungId: b.eigen.w1.id }, { reihenfolge: 1, wohnungId: b.fremd.w2.id }] },
        },
      })
    ).id;
    return b;
  }

  it("Fremdes wird abgelehnt (404/403/400), ohne AuditLog-Eintrag und ohne Änderung", async () => {
    const b = await aufbau();
    const ernaKey = ernaAkteur(b.ernaId, "key");
    const aufrufe = fremdeAufrufe(b, ernaKey);
    expect(aufrufe.length).toBeGreaterThan(180);
    const vorher = { audit: await db.auditLog.count(), stand: await fingerabdruck() };
    const durchgelassen: string[] = [];
    for (const [name, aufruf] of aufrufe) {
      const r = await ergebnisVon(() => aufruf(ernaAkteur(b.ernaId)));
      if (r.ok) durchgelassen.push(`${name}: gelang`);
      else if (!(r.fehler instanceof ZugriffsFehler) || ![400, 403, 404].includes(r.fehler.status)) durchgelassen.push(`${name}: ${String(r.fehler)}`);
      else if (r.fehler.message.includes(MARKE) || fremdesIn(r.fehler, b.fremdeIds).length > 0) durchgelassen.push(`${name}: Meldung verrät Fremdes`);
    }
    expect(durchgelassen).toEqual([]);
    expect(await db.auditLog.count()).toBe(vorher.audit);
    expect(await fingerabdruck()).toBe(vorher.stand);
  });

  it("Listen, Summen, Auswahl und Suche enthalten nichts Fremdes", async () => {
    const b = await aufbau();
    const funde: string[] = [];
    for (const [name, aufruf] of listenAufrufe(b)) {
      const r = await ergebnisVon(() => aufruf(ernaAkteur(b.ernaId)));
      if (!r.ok) funde.push(`${name}: ${String(r.fehler)}`);
      else {
        const fremd = fremdesIn(r.wert, b.fremdeIds);
        if (fremd.length > 0) funde.push(`${name}: ${fremd.join(", ")} in ${JSON.stringify(r.wert).slice(0, 3000)}`);
      }
    }
    expect(funde).toEqual([]);
  });

  it("dieselben Listen für ADMIN und uneingeschränkte Bearbeiter enthalten das Fremde (Gegenprobe)", async () => {
    const b = await aufbau();
    const leer: string[] = [];
    for (const [name, aufruf] of listenAufrufe(b).filter(([x]) => /^(listeWohnobjekte|listeBuchungen|listeDokumenteGefiltert|suche \(Marke\)|ladeKennzahlen|listeAdressbuch.*|adressbuchOrte|kontaktObjektAuswahl|moeglicheDubletten .*)$/.test(x))) {
      for (const a of [n.admin.sitzung, n.editor.sitzung]) {
        const wert = await aufruf(a);
        if (fremdesIn(wert, b.fremdeIds).length === 0 && name !== "ladeKennzahlen") leer.push(`${name} (${a.nutzer.rolle})`);
      }
    }
    expect(leer).toEqual([]);
    expect((await uebersicht.ladeKennzahlen(n.editor.sitzung)).wohnobjekte).toBe(3);
    expect((await uebersicht.ladeKennzahlen(ernaAkteur(b.ernaId))).wohnobjekte).toBe(2);
  });
});

// Vollständigkeit: Jede exportierte Funktion der Dienste steht oben in einem Aufruf (`modul.name(`) oder hier als
// begründete Ausnahme. Läuft ohne Datenbank (liest nur Quelltext). Positive Fälle stehen in sicht-positiv.db.test.ts.
const DIENSTE = join(process.cwd(), "src/server/dienste");

/** Ganze Dateien ohne ortsbezogene Dienstfunktionen. */
const AUSNAHME_DATEIEN: Record<string, string> = {
  "test-hilfe.ts": "Testhilfe",
  "mieter-test-hilfe.ts": "Testhilfe",
  "finanz-test-hilfe.ts": "Testhilfe",
  "sicht-test-hilfe.ts": "Testhilfe",
  "test-pdf.ts": "Testhilfe",
  "interessenten-test-hilfe.ts": "Testhilfe",
  "wissen.ts": "ohne Ort: Artikel und Notizen lesen alle Personen der Verwaltung, Schreiben nur uneingeschränkt (Test in wissen.db.test.ts)",
  "schemata.ts": "reine Eingabeprüfung (zod)",
  "dokument-schemata.ts": "reine Eingabeprüfung (zod)",
  "finanz-schemata.ts": "reine Eingabeprüfung (zod)",
  "zaehler-schemata.ts": "reine Eingabeprüfung (zod)",
  "uebergabe-schemata.ts": "reine Eingabeprüfung (zod)",
  "expose-schemata.ts": "reine Eingabeprüfung (zod)",
  "nebenkosten-aufstellung.ts": "Paket „schreiben2“: reine Umformung des geprüft geladenen Stands",
  "audit-filter.ts": "reine Filter-/Anzeigefunktionen; die AuditLog-Ansicht ist nur ADMIN (oben geprüft)",
  "interessenten-schemata.ts": "reine Eingabeprüfung (zod)",
  "neuvermietungen-schemata.ts": "reine Eingabeprüfung (zod) und Filter",
  "interessenten-filter.ts": "reine Filterfunktionen; Zugriff und Bereich prüft interessenten.ts",
  "interessentenportal.ts": "öffentlicher Weg der Interessenten ohne Akteur (nur mit gültigem Token), eigener Test interessentenportal.db.test.ts",
  "schaeden-schemata.ts": "reine Eingabeprüfung (zod)",
  "schaeden-filter.ts": "reine Filterfunktionen; den Bereich hängt schaeden.ts an",
  "aufgaben-filter.ts": "reine Filterfunktionen; den Bereich hängt aufgaben.ts an",
  "buchung-filter.ts": "reine Filterfunktionen; den Bereich hängt buchungen.ts an",
  "finanz-ort.ts": "Ort lesen/prüfen innerhalb der Finanz-Dienste, die vorher den Bereich prüfen",
  "expose-pdf-daten.ts": "Bilder und Angaben fürs Exposé-PDF; nur aus erzeugeExposePdf (prüft vorher die Rechte)",
  "gemeinsam.ts": "allgemeine Prüfhilfen (Version, Löschbarkeit)",
  "blatt.ts": "reine Hilfen zum Blättern (skip/take, Zählung, Seitenlage); den Zugriff prüfen die Dienste",
  "nutzer-regeln.ts": "reine Regeln",
  "uebergabe-gemeinsam.ts": "Hilfen der Übergabe-Dienste (Bereichsprüfung verlangeProtokollOrt), die oben über die Dienste geprüft werden",
  "konto.ts": "eigenes Konto (Passwort, zweiter Faktor): ohne Ort",
  "nebenkosten-gemeinsam.ts": "Hilfen innerhalb der Nebenkosten-Dienste (Version, Ergebnis, Plan), die vorher den Bereich prüfen",
  "nebenkosten-kontext.ts": "Ladehilfen der Nebenkosten-Dienste nach der Bereichsprüfung",
  "nebenkosten-plan.ts": "Rechenhilfen der Nebenkosten-Dienste nach der Bereichsprüfung",
  "schreiben-ablage.ts": "Paket „kaution“: Ablage eines Schreibens und Briefdaten, nur aus geprüften Diensten (Ort vorher über verlangeOrt)",
  "rechtliches.ts": "öffentliche Rechtsseiten: nur Betreiber-Angaben, ohne Ort",
};

/** Einzelne exportierte Funktionen, die keine eigenständigen Dienstfunktionen sind oder nichts Ortsbezogenes liefern. */
const AUSNAHME_FUNKTIONEN: Record<string, string> = {
  "unterschrift-einsetzen.ts:einsetzerAusFormular": "liest nur Haken und Id aus dem Formular; geprüft wird im Einsetzer (oben mit fremdem Eigentümer)",
  "unterschrift-einsetzen.ts:einsetzerAusWerten": "liest nur Haken und Id aus den Werten; geprüft wird im Einsetzer (oben mit fremdem Eigentümer)",
  "interessenten.ts:darfPruefung": "reine Rechteprüfung der Dienste (liefert nur ja oder nein)",
  "interessenten.ts:verlangeInteressent": "Transaktionshilfe: lädt und prüft das Recht an der Einheit",
  "interessenten.ts:wechsleStandInTx": "Transaktionshilfe der geprüften Dienste (Stand, Absage, Übernahme)",
  "mieter-bank.ts:setzeMieterBankInTx": "Transaktionshilfe von setzeMieterBank und uebernimmAlsMieter (bereits geprüft)",
  "mietverhaeltnisse.ts:legeMietverhaeltnisAnInTx": "Transaktionshilfe von legeMietverhaeltnisAn und uebernimmAlsMieter (bereits geprüft)",
  "wgb-aufgabe.ts:legeWgbAufgabeAnInTx": "Transaktionshilfe von legeMietverhaeltnisAn und uebernimmAlsMieter (bereits geprüft)",
  "kaution.ts:ladeKautionsDaten": "Ladehilfe (ohne Akteur) der geprüften Kautions-Dienste",
  "mietanpassung.ts:verlangeWebSchreiben": "reine Rechteprüfung der Dienste mietanpassung.ts und mieterhoehungen.ts",
  "kaution.ts:rechneKaution": "reine Umformung bereits geladener (geprüfter) Daten",
  "versand-mietzeit.ts:mietzeitBeimVersand": "Transaktionshilfe der geprüften Abrechnungs-Dienste (Status, Anlegen)",
  "versand-mietzeit.ts:verlangeMietzeitBestaetigung": "Transaktionshilfe von aendereMietverhaeltnis und beendeMietverhaeltnis (bereits geprüft)",
  "versand-mietzeit.ts:gezahlteVorauszahlungen": "Ladehilfe (ohne Akteur) der geprüften Abrechnungs-Dienste",
  "kaution.ts:sperreMv": "Zeilensperre (ohne Akteur) der geprüften Kautions-Dienste",
  "kaution.ts:legeBewegungAnInTx": "Transaktionshilfe (bereits geprüft)",
  "zaehlerstaende.ts:leseFotoVerweis": "reine Eingabeprüfung",
  "zaehlerstaende.ts:pruefeFoto": "Transaktionshilfe (prüft, dass das Foto am Ort des Zählers liegt)",
  "zaehlerstaende.ts:legeZaehlerstandAnInTx": "Transaktionshilfe (bereits geprüft)",
  "zaehlerstaende.ts:aendereZaehlerstandInTx": "Transaktionshilfe von aendereZaehlerstand (oben mit fremden Daten aufgerufen)",
  "beleg-buchung.ts:mitAbgelegterDatei": "Ablagehilfe der geprüften Dienste mit Datei",
  "belege.ts:exportUmfang": "reine Rechnung über eine bereits geladene (geprüfte) Mappe",
  "belegung.ts:pruefeBelegung": "Transaktionshilfe nach der Bereichsprüfung (Mietverhältnisse, Selbstnutzungen)",
  "mietstufen.ts:fuehreMieteNach": "Transaktionshilfe nach der Bereichsprüfung (Stufen, Mietverhältnis)",
  "mietstufen.ts:fuehreAlleMietenNach": "Worker, kein Akteur (SYSTEM)",
  "mietstufen.ts:gleicheStufenMitMietverhaeltnisAb": "Transaktionshilfe von legeMietverhaeltnisAn/aendereMietverhaeltnis (geprüft)",
  "abrechnungs-posten.ts:gleichePostenAb": "läuft in der Transaktion von aendereAbrechnung (bereits geprüft)",
  "abrechnungs-posten.ts:angabenAus": "reine Umformung der Posten-Angaben (Paket „nebenkosten“)",
  "mietstufen.ts:legeStufeInTx": "Transaktionshilfe von legeMietstufeAn und uebernimmNeueVorauszahlung (geprüft)",
  "nebenkosten-stand.ts:kostenVorschlaege": "Ladehilfe von holeNebenkostenStand/uebernimmKosten nach der Bereichsprüfung",
  "hauskosten.ts:hauskostenAusFormular": "reine Umformung der Formulardaten",
  "api-keys.ts:legeApiKeyAn": "eigener Key ohne Ort; der Key erbt die Einschränkung (Test in sicht-positiv.db.test.ts)",
  "api-keys.ts:pruefeApiKey": "Anmeldung per Key: erzeugt den Akteur (Einschränkung aus der Einladung, Test sicht-positiv)",
  "api-keys.ts:akteurAusApiKeyId": "erzeugt den Akteur aus dem Key der Upload-Adresse (wie pruefeApiKey)",
  "upload-adressen.ts:loeseUploadAdresseEin": "Einlösen per Token: Akteur aus dem Key neu, dann legeHochgeladeneDateiAb (oben geprüft)",
  "auslesevorschlaege.ts:legeKiVorschlagAn": "Transaktionshilfe der geprüften KI-Anstöße (Bereich prüfen die Aufrufer)",
  "dokument-ablage.ts:sperreDatei": "Transaktionshilfe",
  "buchung-sperre.ts:ladeBuchungsSperren": "Ladehilfe (ohne eigene Prüfung) von loescheBuchung, aendereBuchungInTx, dem Zurücknehmen und buchungsSperrenFuer (alle geprüft)",
  "buchung-sperre.ts:sperreAbrechnungenZuBuchungen": "Transaktionshilfe (Zeilensperren) von loescheBuchung, aendereBuchungInTx und dem Zurücknehmen (alle geprüft)",
  "buchung-sperre.ts:vermerkeHerkunftsverlust": "Transaktionshilfe von loescheBuchung und dem Zurücknehmen (geprüft)",
  "abrechnung-fest.ts:verlangeNichtFest": "reine Prüfung des Status in geprüften Diensten",
  "abrechnung-fest.ts:aendereFesteInTx": "läuft in der Transaktion von aendereAbrechnung (bereits geprüft)",
  "abrechnung-fest.ts:verlangeAbrechnungLoeschbar": "läuft in der Transaktion von loescheAbrechnung (bereits geprüft)",
  "abrechnung-fest.ts:ladeHauskostenSperre": "Ladehilfe von holeHauskostenStand und den schreibenden Hauskosten-Diensten (alle geprüft)",
  "abrechnung-fest.ts:sperreUndPruefeHauskosten": "Transaktionshilfe der schreibenden Hauskosten-Dienste (alle geprüft)",
  "abrechnung-fest.ts:ladeBeteiligung": "Ladehilfe von holeHauskostenStand (geprüft)",
  "abrechnung-fest.ts:sperreUndLadeBeteiligung": "Transaktionshilfe der schreibenden Hauskosten-Dienste (alle geprüft)",
  "abrechnung-fest.ts:ladeNachtragHinweis": "Ladehilfe von holeHauskostenStand (geprüft)",
  "abrechnung-fest.ts:ladeGrundsteuerSperren": "Ladehilfe von grundsteuerSperrenFuer und sperreUndPruefeGrundsteuer (geprüft)",
  "abrechnung-fest.ts:sperreUndPruefeGrundsteuer": "Transaktionshilfe von aendereGrundsteuer und loescheGrundsteuer (geprüft)",
  "abrechnungs-posten.ts:postenGeaendert": "läuft in der Transaktion von aendereAbrechnung (bereits geprüft)",
  "buchungen.ts:legeBuchungAnInTx": "Transaktionshilfe von legeBuchungAn und dem Paket „beleg“ (geprüft)",
  "buchungen.ts:aendereBuchungInTx": "Transaktionshilfe von aendereBuchung und aendereBuchungMitBeleg (geprüft)",
  "eingang.ts:verlangeEingang": "die Rechteprüfung des Eingangs selbst (ohne Ort; über die Eingangs-Dienste oben geprüft)",
  "eingang-zuordnen.ts:mitEingangsDatei": "Transaktionshilfe von ordneEingangZu und bucheEingangAlsBeleg (geprüft); prüft den eigenen Eingang selbst",
  "eingang-zuordnen.ts:pruefeZuschnitt": "prüft nur die Datei eines Zuschnitts (Rechte am Eintrag prüft der Aufrufer)",
  "eingang.ts:sperreEigenenEintrag": "Transaktionshilfe von ordneEingangZu und bucheEingangAlsBeleg (geprüft)",
  "dokumente.ts:verlangeDokumentImBereich": "die Bereichsprüfung selbst (über die Dienste oben geprüft)",
  "dokumente.ts:pruefeNeuesDokument": "reine Eingabeprüfung",
  "dokumente.ts:erzeugeDokument": "Transaktionshilfe; prüft das Ziel selbst (über legeDokumentAn und ordneEingangZu oben geprüft)",
  "dokument-ablage.ts:raeumeDateiAuf": "Aufräumen verwaister Dateien, kein Akteur",
  "dokumente.ts:loescheDokumentInTx": "Transaktionshilfe von loescheDokument (geprüft)",
  "dokument-verweise.ts:belegVerweisText": "reine Textbildung aus bereits geprüften Zahlen",
  "dokumente.ts:legeEmailAnhangAb": "nur aus dem E-Mail-Abruf des Workers (SYSTEM)",
  "eingang.ts:darfEingang": "reine Rechte-Abfrage für die Navigation",
  "fotos-dokument.ts:alsEineDatei": "ohne Ort: formt nur die mitgeschickten Dateien; den Ort prüfen die Ablage-Dienste danach",
  "eingang.ts:legeInEingangAb": "eigener Eingang ohne Ort (im Aufbau aufgerufen)",
  "eingang.ts:raeumeEingangAuf": "Aufräumjob des Workers, kein Akteur",
  "email-regeln.ts:leseZiel": "reine Eingabeprüfung",
  "emails.ts:emailBedingung": "reine Filterfunktion; den Bereich hängt listeEmails an",
  "vorgaenge.ts:vorgangVonEintrag": "nimmt eine schon geladene Zeile; fremde Vorgänge nennt sie nicht (vorgaenge.db.test.ts)",
  "emails.ts:gleicheAnhangVorgangAn": "Transaktionshilfe von ordneEmailZu (geprüft)",
  "emails.ts:verknuepfeMitAufgabeInTx": "Transaktionshilfe von legeAufgabeAn (geprüft); prüft das Recht an der E-Mail selbst",
  "emails.ts:haengeAnhaengeUm": "Transaktionshilfe von ordneEmailZu (geprüft)",
  "gmail-verbindung.ts:callbackAdresse": "reine Adressbildung",
  "gmail-verbindung.ts:schliesseGmailVerbindungAb":
    "speichert die eigene Verbindung (Zusatzrecht) nur mit dem OAuth-Cookie der Person selbst (pruefeCallback bindet an den Nutzer); ohne Google-Zugangsdaten im Test nicht ausführbar",
  "gmail-verbindung.ts:istSendenZweck": "liest nur den Zweck aus dem eigenen OAuth-Cookie",
  "gmail-verbindung.ts:beginneGmailVerbindung": "wie starteGmailVerbindung, nur für das eigene Postfach (Paket „mailversand“)",
  "gmail-verbindung.ts:starteGmailVerbindung": "startet nur den OAuth-Ablauf (ohne Daten); Speichern prüft schliesseGmailVerbindungAb (oben abgelehnt ohne passendes Cookie)",
  "hausverwaltungen.ts:legeHausverwaltungAn": "Anlegen ohne Ort ist erlaubt (Test in sicht-positiv.db.test.ts)",
  "kontakte.ts:leseKontaktZiel": "reine Eingabeprüfung",
  "mieter-zugang.ts:raeumeEinladungenAuf": "Aufräumen im Worker, kein Akteur (Test in mieteradresse.db.test.ts)",
  "mieter-zugang.ts:adresseFuerMieterGesperrt": "Prüfung bei Anmeldung/Einladung, kein Akteur",
  "mieter-zugang.ts:einladungTrifftFremdes": "Prüfung beim Einlösen eines Links, kein Akteur (Test in sicht-positiv.db.test.ts)",
  "wohnobjekte.ts:legeWohnobjektAn": "eigenes neues Objekt ist erlaubt (Test in sicht-positiv.db.test.ts)",
  "wohnobjekte.ts:legeHausAn": "eigenes neues Haus ist erlaubt (Test in sicht-positiv.db.test.ts)",
  "kaufkandidaten.ts:legeKandidatAn": "eigener neuer Kandidat ist erlaubt (Test in kaufrechner.db.test.ts)",
  "anzeige-abruf.ts:setzeAnzeigeAbrufer": "nur für Tests (ersetzt den Abruf), kein Akteur",
  "audit-ansicht.ts:vergissFilterAuswahl": "nur für Tests (vergisst die gemerkte Filterauswahl), kein Akteur",
  "uebergabe-dateien.ts:pruefeFoto": "reine Dateiprüfung",
  "uebergabe-pdf.ts:setzeProtokollPdf": "Hilfe von schliesseUebergabeAb (geprüft)",
  "uebergabe-pdf.ts:legeProtokollPdfAb": "Transaktionshilfe (geprüft)",
  "vertraege.ts:leseVertragsOrt": "reine Eingabeprüfung",
  "vertraege.ts:vertragsOrtVon": "reine Umformung",
  "vertraege.ts:leseVertragsFilter": "reine Eingabeprüfung",
  "zaehlerstaende.ts:sperreZaehler": "Transaktionshilfe",
  "ohne-abschreibung.ts:pruefeOhneAbschreibung": "Transaktionshilfe von setzeOhneAbschreibung und aendereWohnung (geprüft)",
  "ohne-abschreibung.ts:setzeOhneAbschreibungZurueck": "Transaktionshilfe von legeAbschreibungAn und uebernimmInBestand (geprüft)",
  "zugang.ts:schreibeZugang": "Transaktionshilfe von setzeZugang und ladeEin (nur ADMIN, geprüft)",
  // Paket „erinnerungen“: nur die eigene Person, ohne Ort (je Anlass mit fremden Objekten geprüft in
  // src/server/erinnerungen/erinnerungen.db.test.ts)
  "erinnerungen.ts:markiereErinnerungenGelesen": "eigene Hinweise, fremde Ids bleiben unberührt (als-naechstes.db.test.ts)",
  "erinnerungen.ts:markiereAlleGelesen": "eigene Hinweise, ohne Ort",
  "einrichtung.ts:blendePruefungAus": "eigener Stand der Liste, ohne Ort",
  "einrichtung.ts:blendePruefungEin": "eigener Stand der Liste, ohne Ort",
  "persoenlich.ts:speicherePersoenliches": "eigene Einstellungen der Oberfläche, ohne Ort",
  "einrichtung.ts:blendeKarteAus": "eigener Stand der Karte, ohne Ort (merkt nur Schlüssel aus dem Bereich)",
  "erinnerungen.ts:markiereUngelesen": "eigene Hinweise, ohne Ort; fremde Ids werden still übergangen (erinnerungen.db.test.ts)",
  "erinnerungen.ts:holeErinnerungsEinstellungen": "eigene Einstellungen, ohne Ort",
  "erinnerungen.ts:speichereErinnerungsEinstellungen": "eigene Einstellungen, ohne Ort",
  "erinnerungen-geraete.ts:meldeGeraetAn": "eigenes Gerät, ohne Ort",
  "erinnerungen-geraete.ts:sendeProbemitteilung": "an die eigenen Geräte, fester neutraler Text",
  "kaution.ts:erfasseKautionszahlungInTx": "Transaktionshilfe von erfasseKautionszahlung und dem Kontoabgleich (beide prüfen vorher den Ort)",
  "kaution.ts:loescheKautionsbewegungInTx": "Transaktionshilfe von loescheKautionsbewegung und dem Zurücknehmen im Kontoabgleich (beide prüfen vorher)",
  "mietkonto-schreiben.ts:bucheMietzahlungInTx": "Transaktionshilfe von erfasseMietzahlung und dem Kontoabgleich (beide prüfen vorher den Ort)",
  "mietverhaeltnisse.ts:setzeMietendeInTx": "Transaktionshilfe von beendeMietverhaeltnis, Kündigung und Aufhebungsvertrag (alle prüfen vorher den Ort)",
  "aufgaben.ts:legeAufgabeAnInTx": "Transaktionshilfe von legeAufgabeAn und legeAuszugAufgabenAn (beide prüfen vorher den Ort)",
  "aufgaben-erledigen.ts:erledigeAppAufgabenInTx": "Transaktionshilfe der Dienste zu Wohnungsgeber, Kaution, Übergabe und Abrechnung (alle prüfen vorher den Ort)",
  "kaution.ts:erledigeKautionsAufgabeInTx": "Transaktionshilfe der Kautionsdienste (alle prüfen vorher den Ort)",
  "kontoabgleich-zuordnungen.ts:legeKontoRegelAn": "eigene Regel ohne Ort (gilt nur für die eigenen Importe)",
  "buchungen.ts:kontoStandZuBuchungen": "zählt nur Anteile zu Ids aus einer schon geprüften Liste (listeBuchungen, holeBuchung); nennt weder Umsatz noch Ort",
  "kontoabgleich-pruefliste.ts:bestaetigeKontoVorschlaege": "ruft bestaetigeKontoVorschlag je Umsatz (oben mit fremden Daten geprüft) und meldet Fehler je Id",
};

function exportierteFunktionen(quelltext: string): string[] {
  const muster = /^export (?:async )?function\s+(\w+)|^export const (\w+)\s*=\s*(?:async\s*)?(?:\(|function)/gm;
  return [...quelltext.matchAll(muster)].map((t) => t[1] ?? t[2]);
}

describe("Sicht-Test vollständig", () => {
  const dateien = readdirSync(DIENSTE).filter((d) => d.endsWith(".ts") && !d.endsWith(".test.ts"));
  const test = readFileSync(join(DIENSTE, "sicht-rechte.db.test.ts"), "utf8");

  it("jede exportierte Funktion der Dienste wird mit fremden Daten aufgerufen oder steht begründet in einer Ausnahme", () => {
    const fehlend: string[] = [];
    for (const datei of dateien) {
      if (AUSNAHME_DATEIEN[datei]) continue;
      for (const name of exportierteFunktionen(readFileSync(join(DIENSTE, datei), "utf8"))) {
        if (AUSNAHME_FUNKTIONEN[`${datei}:${name}`]) continue;
        if (!new RegExp(`\\.${name}\\(`).test(test)) fehlend.push(`${datei}:${name}`);
      }
    }
    expect(fehlend).toEqual([]);
  });

  it("die Ausnahmelisten nennen nur vorhandene Dateien und Funktionen", () => {
    const veraltet = Object.keys(AUSNAHME_DATEIEN).filter((d) => !dateien.includes(d));
    for (const schluessel of Object.keys(AUSNAHME_FUNKTIONEN)) {
      const [datei, name] = schluessel.split(":");
      if (!dateien.includes(datei) || !exportierteFunktionen(readFileSync(join(DIENSTE, datei), "utf8")).includes(name)) veraltet.push(schluessel);
    }
    expect(veraltet).toEqual([]);
  });
});
