// Datenbank-Test: Jeder Dienst des Verwaltungsbereichs lehnt Mieter ab (403), mit echten Ids eines anderen
// Mietverhältnisses. Neue Dienste hier ergänzen. Dieselbe Liste prüft, dass schreibende Dienste Betrachter und
// READ-Keys ablehnen; ein Test ohne Datenbank prüft, dass jede exportierte Dienstfunktion hier vorkommt.

import * as einheitReiter from "./einheit-reiter";
import * as objektReiter from "./objekt-reiter";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import * as abrechnungGrundsteuer from "./abrechnung-grundsteuer";
import * as abrechnungKi from "./abrechnung-ki";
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
import * as kuendigungen from "./kuendigungen";
import * as kuendigungAblauf from "./kuendigung-ablauf";
import * as auszugAufgaben from "./auszug-aufgaben";
import * as aufhebungsvertraege from "./aufhebungsvertraege";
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
import * as dokumente from "./dokumente";
import * as dokumentAuswahl from "./dokument-auswahl";
import * as dokumentVerweise from "./dokument-verweise";
import * as dokumentVorschau from "./dokument-vorschau";
import * as eigentum from "./eigentum";
import * as eigentuemer from "./eigentuemer";
import * as eingang from "./eingang";
import * as eingangZuordnen from "./eingang-zuordnen";
import * as fotosDokument from "./fotos-dokument";
import * as emailBestaetigung from "./email-bestaetigung";
import * as emailRegeln from "./email-regeln";
import * as energieausweise from "./energieausweise";
import * as expose from "./expose";
import * as emails from "./emails";
import * as dokumentUebersicht from "./dokument-uebersicht";
import * as emailVorschlag from "./email-vorschlag";
import * as mvWohnung from "./mietverhaeltnis-wohnung";
import * as alsNaechstes from "./als-naechstes";
import * as erinnerungen from "./erinnerungen";
import * as erinnerungenGeraete from "./erinnerungen-geraete";
import * as einrichtung from "./einrichtung";
import * as persoenlich from "./persoenlich";
import * as finanzAuswahl from "./finanz-auswahl";
import * as gmailVerbindung from "./gmail-verbindung";
import * as grundsteuer from "./grundsteuer";
import * as hausverwaltungen from "./hausverwaltungen";
import * as wissen from "./wissen";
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
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import * as mietvertraege from "./mietvertraege";
import * as mieterZugang from "./mieter-zugang";
import * as mieteransicht from "./mieteransicht";
import * as mieteradresse from "./mieteradresse";
import * as mietverhaeltnisse from "./mietverhaeltnisse";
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
import * as nutzer from "./nutzer";
import * as steuerReport from "./steuer-report";
import * as selbstnutzungen from "./selbstnutzungen";
import * as suche from "./suche";
import * as schnellsuche from "./schnellsuche";
import * as szenarien from "./szenarien";
import * as texterkennung from "./texterkennung";
import * as wartung from "./wartung";
import * as uebergabeAnsicht from "./uebergabe-ansicht";
import * as uebergabeDateien from "./uebergabe-dateien";
import * as uebergabePdf from "./uebergabe-pdf";
import * as uebergabeprotokolle from "./uebergabeprotokolle";
import { hatTestDatenbank } from "./test-hilfe";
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

type Aufruf = [string, (a: Akteur) => Promise<unknown>];

/** Schreibende Dienstfunktionen (am Namen erkannt): Betrachter und READ-Keys müssen hier abgelehnt werden. */
const SCHREIBEND =
  /^(lege|aendere|loesche|setze|beende|uebernimm|ordne|verwerfe|schliesse|fuege|entferne|erzeuge|kopiere|sperre|entsperre|widerrufe|trenne|stosse|schalte|teste|sende|ladeEin|starte|speichere|bestaetige|rufe|erfasse|erstelle|aktualisiere|buche|importiere|verknuepfe|uebergehe|nimm|fuehre|loeseKontakt|entwirf|haenge|klaere)/;

// Eigenes Zeitlimit: Diese Tests rufen jeden Dienst der App auf und wachsen mit jedem Paket; unter Last reichten die
// allgemeinen 5 Sekunden nicht mehr (Fehlschlag am 23.12.2026 nur durch das Zeitlimit).
describe.skipIf(!hatTestDatenbank)("Mieter in den Diensten der Verwaltung (Datenbank)", { timeout: 60_000 }, () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();

  /** Legt Bestand an und liefert den Mieter-Akteur sowie je Dienstfunktion mindestens einen Aufruf. */
  async function aufbau(): Promise<{ m: Akteur; aufrufe: Aufruf[] }> {
    const b =await zweiMietverhaeltnisse(n.admin.sitzung);
    const hv = await hausverwaltungen.legeHausverwaltungAn(n.admin.sitzung, { name: "HV" });
    const nk = await abrechnungen.legeAbrechnungAn(n.admin.sitzung, b.wohnungB.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvB.id });
    const kontakt = await kontakte.legeKontaktAn(n.admin.sitzung, { rolle: "HAUSMEISTER", name: "H", wohnobjektId: b.objekt.id });
    const dl = await darlehen.legeDarlehenAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, bank: "Bank", betrag: "1000" });
    const afa = await abschreibungen.legeAbschreibungAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, bezeichnung: "Kauf", bemessung: "1000", satz: "2", beginn: "2024-01-01" });
    const gs = await grundsteuer.legeGrundsteuerAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, jahr: "2024", betrag: "100" });
    const bu = await buchungen.legeBuchungAn(n.admin.sitzung, {
      wohnungId: b.wohnungA.id,
      mietverhaeltnisId: b.mvA.id,
      art: "EINNAHME",
      kategorie: "MIETE",
      betrag: "800",
      datum: "2024-02-01",
    });
    const buchungDaten = { art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2024-01-01" };
    const stufe = await db.mietstufe.findFirstOrThrow({ where: { mietverhaeltnisId: b.mvA.id } });
    const hk = await db.hauskosten.create({ data: { wohnobjektId: b.objekt.id, jahr: 2024, zeitraumVon: new Date("2024-01-01"), zeitraumBis: new Date("2024-12-31") } });
    const anpassung = await db.mietkontoAnpassung.create({
      data: { mietverhaeltnisId: b.mvA.id, monat: new Date("2024-02-01"), kaltmieteCent: 0, nebenkostenVorauszahlungCent: 0, grund: "Test" },
    });
    const au = await aufgaben.legeAufgabeAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, titel: "Aufgabe A" });
    const ve = await vertraege.legeVertragAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, kategorie: "WARTUNG", name: "Vertrag A" });
    const za = await zaehler.legeZaehlerAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, art: "STROM", nummer: "Z-A" });
    const zs = await zaehlerstaende.legeZaehlerstandAn(n.admin.sitzung, za.id, { datum: "2024-01-01", stand: "1" });
    const up = await uebergabeprotokolle.legeUebergabeprotokollAn(n.admin.sitzung, b.mvA.id, { art: "EINZUG" });
    const bild = { name: "f.jpg", inhalt: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) };
    // Foto direkt anlegen (ohne Datei in der Ablage): geprüft wird nur, dass Mieter abgelehnt werden.
    const uf = { foto: await db.protokollFoto.create({ data: { protokollId: up.id, dateiname: "f.jpg", mimeTyp: "image/jpeg", groesse: 5, sha256: "0".repeat(64), reihenfolge: 1 } }) };
    const mvEntwurf = await mietvertraege.legeMietvertragsentwurfAn(n.admin.sitzung, b.mvA.id);
    const vermieter = await vermieterangaben.legeVermieterangabenAn(n.admin.sitzung, { name: "V", anschrift: "A" });
    const eig = await eigentuemer.legeEigentuemerAn(n.admin.sitzung, { name: "E", anschrift: "A", steuerId: "123" });
    // Paket „erinnerungen“: ein Hinweis und ein Gerät des Admins
    const erin = await db.erinnerung.create({ data: { nutzerId: n.admin.id, schluessel: "aufgabe:x", anlass: "aufgabe", datum: new Date("2024-01-01") } });
    const geraet = await db.pushAbo.create({ data: { nutzerId: n.admin.id, endpunktHash: "h", abo: "x", host: "fcm.googleapis.com", geraet: "G" } });
    const ea = await energieausweise.legeEnergieausweisAn(n.admin.sitzung, { wohnobjektId: b.objekt.id, art: "BEDARF" });
    const exFoto = await db.dokument.create({
      data: { titel: "F", kategorie: "FOTO", wohnungId: b.wohnungA.id, dateiname: "f.jpg", mimeTyp: "image/jpeg", groesse: 5, sha256: "1".repeat(64) },
    });
    const sz = await szenarien.legeSzenarioAn(n.admin.sitzung, { wohnobjektId: b.objekt.id, name: "Anschluss" });
    const kand = await kaufkandidaten.legeKandidatAn(n.admin.sitzung, { name: "Kandidat", strasse: "W", plz: "12345", ort: "O", kaufpreis: "100000" });
    const kandDok = await db.dokument.create({
      data: { titel: "Exposé", kategorie: "KAUFEXPOSE", wohnobjektId: kand.wohnobjekt.id, dateiname: "e.txt", mimeTyp: "text/plain", groesse: 1, sha256: "3".repeat(64) },
    });
    const spiegel = await db.dokument.create({
      data: { titel: "Mietspiegel", kategorie: "MIETSPIEGEL", wohnobjektId: b.objekt.id, dateiname: "m.txt", mimeTyp: "text/plain", groesse: 1, sha256: "4".repeat(64) },
    });
    const exV = await db.auslesevorschlag.create({ data: { art: "EXPOSE", quelle: "ASSISTENT", status: "OFFEN", wohnobjektId: kand.wohnobjekt.id, daten: { kaufpreisCent: 1 } } });
    const vmV = await db.auslesevorschlag.create({
      data: { art: "VERGLEICHSMIETE", quelle: "KI", status: "OFFEN", wohnobjektId: b.objekt.id, daten: { vonCent: 1, bisCent: 2, mittelCent: null, quelle: null, stand: null, zitat: null, hinweis: null } },
    });
    // Paket „kauf3“: Zustand, Besichtigung, Hinweis, Vorschläge und Protokoll am Kandidaten
    const kid = kand.wohnobjekt.id;
    await db.bauteilZustand.create({ data: { wohnobjektId: kid, bauteil: "bad", zustand: "FAELLIG" } });
    const besich = await db.besichtigung.create({ data: { wohnobjektId: kid, datum: new Date("2026-12-01"), positionen: [], fragen: [] } });
    const hinweis = await db.unterlagenHinweis.create({ data: { wohnobjektId: kid, art: "SONDERUMLAGE", text: "Dach", betragCent: 100 } });
    const saV = await db.auslesevorschlag.create({ data: { art: "SANIERUNG", quelle: "ASSISTENT", status: "OFFEN", wohnobjektId: kid, daten: { bauteile: [], hinweis: null } } });
    const wegV = await db.auslesevorschlag.create({ data: { art: "WEG_PRUEFUNG", quelle: "KI", status: "OFFEN", wohnobjektId: kid, daten: { funde: [], hinweis: null } } });
    const protokoll = await db.dokument.create({
      data: { titel: "Protokoll", kategorie: "PROTOKOLL", wohnobjektId: kid, dateiname: "p.txt", mimeTyp: "text/plain", groesse: 1, sha256: "5".repeat(64) },
    });
    // Paket „konto“: ein offener Umsatz und eine Zuordnung des Admins
    const kImport = await db.kontoimport.create({ data: { nutzerId: n.admin.id, dateiname: "k.csv", dateiSha256: "0", zeilen: 1 } });
    const kUmsatz = await db.kontoumsatz.create({
      data: { importId: kImport.id, nutzerId: n.admin.id, fingerabdruck: "fp-mieter", datum: new Date("2026-01-01"), betragCent: 100, status: "OFFEN", vorschlag: { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] } },
    });
    const kZuordnung = await db.kontoZuordnung.create({ data: { art: "HAUSGELD", schluessel: "1", wohnungId: b.wohnungA.id, erstelltVon: n.admin.id } });
    const kRegel = await db.kontoRegel.create({ data: { nutzerId: n.admin.id, art: "STICHWORT", stichwort: "Zins", anzeige: "Zins" } });
    const kDatei = new TextEncoder().encode("Datum;Betrag\n01.01.2026;1,00\n");
    // Paket „kaution“: Bewegung und Schreiben direkt anlegen (geprüft wird nur, dass Mieter abgelehnt werden)
    const kb = await db.kautionsbewegung.create({ data: { mietverhaeltnisId: b.mvA.id, datum: new Date("2024-01-01"), art: "EINZAHLUNG", betragCent: 100 } });
    const me = await db.mieterhoehung.create({ data: { mietverhaeltnisId: b.mvA.id, art: "VERGLEICHSMIETE", datum: new Date("2024-02-10"), zugangAngenommen: new Date("2024-02-13"), wirksamAb: new Date("2024-05-01"), fristBis: new Date("2024-04-30"), bisherCent: 100, neuCent: 110, grundlage: {} } });
    // Paket „kuendigung“
    const KUENDIGUNG = { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: "2024-03-04" };
    const kuendigung = await db.kuendigung.create({ data: { mietverhaeltnisId: b.mvA.id, von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", zugangAm: new Date("2024-03-04") } });
    const aufhebung = await db.aufhebungsvertrag.create({ data: { mietverhaeltnisId: b.mvA.id, angaben: {}, vorlageVersion: "1.0" } });
    const neuvermietung = await db.neuvermietung.create({ data: { wohnungId: b.wohnungA.id, begonnenAm: new Date("2024-02-10"), kaltmieteCent: 1 } });
    const interessent = await db.interessent.create({ data: { wohnungId: b.wohnungA.id, neuvermietungId: neuvermietung.id, stand: "AUSGEWAEHLT", standSeit: new Date("2024-02-10"), personen: { create: { reihenfolge: 0, vorname: "Ina", name: "X" } } } });
    const interessentLink = await db.interessentLink.create({ data: { wohnungId: b.wohnungA.id, interessentId: interessent.id, phase: "ENTSCHEIDUNG", tokenHash: "8".repeat(64), einstellungen: {}, laeuftAbAm: new Date(Date.now() + 86_400_000) } });
    const schreiben = await db.interessentSchreiben.create({ data: { interessentId: interessent.id, art: "MIETANGEBOT", dateiname: "m.pdf", groesse: 1, sha256: "7".repeat(64) } });
    const nachweis = await db.interessentUnterlage.create({ data: { interessentId: interessent.id, linkId: interessentLink.id, art: "EINKOMMEN", dateiname: "x.pdf", mimeTyp: "application/pdf", groesse: 1, sha256: "5".repeat(64) } });
    // Paket „schaeden“: auch die eigene Meldung ist über die Dienste der Verwaltung nicht erreichbar
    const schaden = await db.schaden.create({ data: { titel: "X", wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, gemeldetVon: "MIETERBEREICH", gemeldetAm: new Date("2024-02-10") } });
    const mail = await db.ausgehendeMail.create({ data: { art: "AUFTRAG", schadenId: schaden.id, an: ["a@example.com"], betreff: "x", text: "x" } });
    const schadenFoto = await db.schadenFoto.create({ data: { schadenId: schaden.id, vomMieter: true, dateiname: "foto-1.jpg", mimeTyp: "image/jpeg", groesse: 1, sha256: "7".repeat(64), reihenfolge: 1 } });
    const ms = await db.mahnschreiben.create({ data: { mietverhaeltnisId: b.mvA.id, art: "ERINNERUNG", datum: new Date("2024-02-10"), fristBis: new Date("2024-02-20"), rueckstandCent: 100 } });
    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const eigene = { art: "mietverhaeltnis" as const, id: b.mvA.id };
    const datei = { name: "x.txt", inhalt: new TextEncoder().encode("hallo") };

    const aufrufe: Aufruf[] = [
      ["listeHausverwaltungen", (a) => hausverwaltungen.listeHausverwaltungen(a)],
      ["holeHausverwaltung", (a) => hausverwaltungen.holeHausverwaltung(a, hv.id)],
      ["legeHausverwaltungAn", (a) => hausverwaltungen.legeHausverwaltungAn(a, { name: "X" })],
      ["aendereHausverwaltung", (a) => hausverwaltungen.aendereHausverwaltung(a, hv.id, 1, { name: "X" })],
      ["loescheHausverwaltung", (a) => hausverwaltungen.loescheHausverwaltung(a, hv.id)],
      ["listeWohnobjekte", (a) => wohnobjekte.listeWohnobjekte(a)],
      ["holeWohnobjekt", (a) => wohnobjekte.holeWohnobjekt(a, b.objekt.id)],
      ["legeWohnobjektAn", (a) => wohnobjekte.legeWohnobjektAn(a, { name: "X", strasse: "X", plz: "1", ort: "X" })],
      ["aendereWohnobjekt", (a) => wohnobjekte.aendereWohnobjekt(a, b.objekt.id, 1, { name: "X" })],
      ["loescheWohnobjekt", (a) => wohnobjekte.loescheWohnobjekt(a, b.objekt.id)],
      ["mitgeloeschtMitWohnobjekt", (a) => wohnobjekte.mitgeloeschtMitWohnobjekt(a, b.objekt.id)],
      ["listeWohnungen", (a) => wohnungen.listeWohnungen(a)],
      ["listeWohnungenMitMietern", (a) => wohnungen.listeWohnungenMitMietern(a)],
      ["holeWohnung", (a) => wohnungen.holeWohnung(a, b.wohnungA.id)],
      ["legeWohnungAn", (a) => wohnungen.legeWohnungAn(a, b.objekt.id, { bezeichnung: "X" })],
      ["holeSchluesselVorschlag", (a) => schluesselVorschlag.holeSchluesselVorschlag(a, b.wohnungA.id)],
      ["aendereWohnung", (a) => wohnungen.aendereWohnung(a, b.wohnungA.id, 1, { bezeichnung: "X" })],
      ["loescheWohnung", (a) => wohnungen.loescheWohnung(a, b.wohnungA.id)],
      ["legeHausAn", (a) => wohnobjekte.legeHausAn(a, { name: "X", strasse: "X", plz: "12345", ort: "X" })],
      ["listeSelbstnutzungen", (a) => selbstnutzungen.listeSelbstnutzungen(a, { wohnungId: b.wohnungA.id })],
      ["holeSelbstnutzung", (a) => selbstnutzungen.holeSelbstnutzung(a, "x")],
      ["legeSelbstnutzungAn", (a) => selbstnutzungen.legeSelbstnutzungAn(a, b.wohnungA.id, { beginn: "2030-01-01" })],
      ["aendereSelbstnutzung", (a) => selbstnutzungen.aendereSelbstnutzung(a, "x", 1, { beginn: "2030-01-01" })],
      ["loescheSelbstnutzung", (a) => selbstnutzungen.loescheSelbstnutzung(a, "x")],
      ["listeMietverhaeltnisse", (a) => mietverhaeltnisse.listeMietverhaeltnisse(a)],
      ["holeMietverhaeltnis (eigenes)", (a) => mietverhaeltnisse.holeMietverhaeltnis(a, b.mvA.id)],
      ["holeMietverhaeltnis (fremdes)", (a) => mietverhaeltnisse.holeMietverhaeltnis(a, b.mvB.id)],
      ["legeMietverhaeltnisAn", (a) => mietverhaeltnisse.legeMietverhaeltnisAn(a, b.wohnungA.id, {})],
      ["aendereMietverhaeltnis", (a) => mietverhaeltnisse.aendereMietverhaeltnis(a, b.mvA.id, 1, {})],
      ["beendeMietverhaeltnis", (a) => mietverhaeltnisse.beendeMietverhaeltnis(a, b.mvA.id, 1, { ende: "2025-01-01" })],
      ["loescheMietverhaeltnis", (a) => mietverhaeltnisse.loescheMietverhaeltnis(a, b.mvB.id)],
      // Paket „mietkonto“
      ["listeMietstufen", (a) => mietstufen.listeMietstufen(a, b.mvA.id)],
      ["holeMietstufe", (a) => mietstufen.holeMietstufe(a, stufe.id)],
      ["legeMietstufeAn", (a) => mietstufen.legeMietstufeAn(a, b.mvA.id, { gueltigAb: "2030-01-01", kaltmiete: "900" })],
      ["aendereMietstufe", (a) => mietstufen.aendereMietstufe(a, stufe.id, 1, { gueltigAb: "2024-01-01", kaltmiete: "900" })],
      ["loescheMietstufe", (a) => mietstufen.loescheMietstufe(a, stufe.id)],
      ["holeMietkonto", (a) => mietkonto.holeMietkonto(a, b.mvA.id)],
      ["mietkontenKurz", (a) => mietkonto.mietkontenKurz(a, [b.mvA.id])],
      ["listeMietrueckstaende", (a) => mietkonto.listeMietrueckstaende(a)],
      ["holeMietkontoEinstellungen", (a) => mietkonto.holeMietkontoEinstellungen(a)],
      ["setzeSchonfrist", (a) => mietkonto.setzeSchonfrist(a, { schonfristTage: "3" })],
      ["erfasseMietzahlung", (a) => mietkontoSchreiben.erfasseMietzahlung(a, b.mvA.id, { datum: "2024-01-01", betrag: "100" })],
      ["legeMonatsAnpassungAn", (a) => mietkontoSchreiben.legeMonatsAnpassungAn(a, b.mvA.id, { monat: "2024-03", kaltmiete: "0", nebenkostenVorauszahlung: "0", grund: "x" })],
      ["aendereMonatsAnpassung", (a) => mietkontoSchreiben.aendereMonatsAnpassung(a, anpassung.id, 1, { monat: "2024-02", kaltmiete: "0", nebenkostenVorauszahlung: "0", grund: "x" })],
      ["loescheMonatsAnpassung", (a) => mietkontoSchreiben.loescheMonatsAnpassung(a, anpassung.id)],
      ["vorschauKontoAb", (a) => mietkontoAltbestand.vorschauKontoAb(a, b.mvA.id, { kontoAb: "2024-06-01" })],
      ["setzeKontoAb", (a) => mietkontoAltbestand.setzeKontoAb(a, b.mvA.id, 1, { kontoAb: "2024-06-01" })],
      ["setzeMietkontoFuerMieter", (a) => mietkontoAltbestand.setzeMietkontoFuerMieter(a, b.mvA.id, 1, true)],
      ["setzeAbrechnungsVersand", (a) => abrechnungVersand.setzeAbrechnungsVersand(a, nk.id, 1, { versendetAm: "2025-01-01" })],
      ["setzeAbrechnungsNotiz", (a) => abrechnungFest.setzeAbrechnungsNotiz(a, nk.id, 1, { notiz: "x" })],
      // Paket „nebenkosten“
      ["erstelleNebenkostenabrechnung", (a) => nebenkosten.erstelleNebenkostenabrechnung(a, b.mvA.id, { jahr: "2024" })],
      ["holeNebenkostenStand", (a) => nebenkostenStand.holeNebenkostenStand(a, nk.id)],
      ["erzeugeNebenkostenPdf", (a) => nebenkostenPdf.erzeugeNebenkostenPdf(a, nk.id, {})],
      ["uebernimmKosten", (a) => nebenkosten.uebernimmKosten(a, nk.id, 1, { buchungen: [] })],
      ["aktualisiereNebenkosten", (a) => nebenkosten.aktualisiereNebenkosten(a, nk.id, 1)],
      ["setzeNebenkostenPosten", (a) => nebenkosten.setzeNebenkostenPosten(a, nk.id, 1, { bezeichnung: "X", kostenart: "13", umlageschluessel: "DIREKT", gesamtbetrag: "1" })],
      ["entscheideStichtag", (a) => stichtage.entscheideStichtag(a, nk.id, 1, { postenId: "x", regel: "kabel-2024", entscheidung: "BESTAETIGT" })],
      ["entscheideHauspostenStichtag", (a) => stichtage.entscheideHauspostenStichtag(a, hk.id, 1, { postenId: "x", regel: "kabel-2024", entscheidung: "BESTAETIGT" })],
      ["entscheideCo2Angaben", (a) => stichtage.entscheideCo2Angaben(a, nk.id, 1, { entscheidung: "ZURUECKNEHMEN" })],
      ["holeAbrechnungsHinweise", (a) => nebenkostenStand.holeAbrechnungsHinweise(a, nk.id)],
      ["holeFernablesung", (a) => fernablesung.holeFernablesung(a, b.objekt.id)],
      ["setzeFernablesung", (a) => fernablesung.setzeFernablesung(a, b.objekt.id, 1, { fernablesbar: "JA" })],
      ["entferneNebenkostenPosten", (a) => nebenkosten.entferneNebenkostenPosten(a, nk.id, 1, "x")],
      ["setzeNebenkostenVorauszahlungen", (a) => nebenkostenVorauszahlung.setzeNebenkostenVorauszahlungen(a, nk.id, 1, { grundlage: "SOLL" })],
      ["uebernimmNeueVorauszahlung", (a) => nebenkostenVorauszahlung.uebernimmNeueVorauszahlung(a, nk.id, 1, { gueltigAb: "2025-03-01", betrag: "1" })],
      ["nebenkostenFristen", (a) => nebenkostenFristen.nebenkostenFristen(a)],
      ["listeHauskosten", (a) => hauskosten.listeHauskosten(a)],
      ["holeHauskosten", (a) => hauskosten.holeHauskosten(a, hk.id)],
      ["holeHauskostenStand", (a) => hauskosten.holeHauskostenStand(a, hk.id)],
      ["legeHauskostenAn", (a) => hauskosten.legeHauskostenAn(a, b.objekt.id, { jahr: "2025" })],
      ["aendereHauskosten", (a) => hauskosten.aendereHauskosten(a, hk.id, 1, { jahr: "2024" })],
      ["loescheHauskosten", (a) => hauskosten.loescheHauskosten(a, hk.id)],
      ["uebernimmHauskostenBuchungen", (a) => hauskosten.uebernimmHauskostenBuchungen(a, hk.id, 1, { buchungen: [] })],
      ["erzeugeAbrechnungenAusHauskosten", (a) => hauskosten.erzeugeAbrechnungenAusHauskosten(a, hk.id)],
      ["vorschauMietzahlung", (a) => mietkontoSchreiben.vorschauMietzahlung(a, b.mvA.id, { datum: "2024-05-01", betrag: "1" })],
      ["mietbuchungenOhneMietverhaeltnis", (a) => mietkontoZuordnen.mietbuchungenOhneMietverhaeltnis(a, b.mvA.id)],
      ["ordneMietbuchungenZu", (a) => mietkontoZuordnen.ordneMietbuchungenZu(a, b.mvA.id)],
      // Paket „erinnerungen“
      ["listeMeineErinnerungen", (a) => erinnerungen.listeMeineErinnerungen(a)],
      ["listeHinweiseMitBezug", (a) => erinnerungen.listeHinweiseMitBezug(a)],
      // Paket „startseite“
      ["ladeAlsNaechstes", (a) => alsNaechstes.ladeAlsNaechstes(a)],
      ["ladeWasStehtAn", (a) => alsNaechstes.ladeWasStehtAn(a)],
      ["zaehleKontoVorschlaege", (a) => kontoabgleichPruefliste.zaehleKontoVorschlaege(a)],
      ["holeMeineErinnerung", (a) => erinnerungen.holeMeineErinnerung(a, erin.id)],
      ["zaehleMeineErinnerungen", (a) => erinnerungen.zaehleMeineErinnerungen(a)],
      ["markiereErinnerungGelesen", (a) => erinnerungen.markiereErinnerungGelesen(a, erin.id)],
      ["markiereErinnerungenGelesen", (a) => erinnerungen.markiereErinnerungenGelesen(a, [erin.id])],
      ["markiereAlleGelesen", (a) => erinnerungen.markiereAlleGelesen(a)],
      ["markiereUngelesen", (a) => erinnerungen.markiereUngelesen(a, [erin.id])],
      // Paket „einstieg“
      ["holeEinrichtung", (a) => einrichtung.holeEinrichtung(a)],
      ["einrichtungsKarte", (a) => einrichtung.einrichtungsKarte(a)],
      ["ladeErsteSchritte", (a) => einrichtung.ladeErsteSchritte(a)],
      ["blendePruefungAus", (a) => einrichtung.blendePruefungAus(a, { pruefung: "kaution" })],
      ["blendePruefungEin", (a) => einrichtung.blendePruefungEin(a, { pruefung: "kaution" })],
      ["blendeKarteAus", (a) => einrichtung.blendeKarteAus(a)],
      ["speicherePersoenliches", (a) => persoenlich.speicherePersoenliches(a, { ansicht: "EIGENHEIM" })],
      ["aktualisiereMeineErinnerungen", (a) => erinnerungen.aktualisiereMeineErinnerungen(a)],
      // Paket „nachzug“: „Was steht an“ mit Merker (wie „Jetzt prüfen“, nur eigene Web-Sitzung)
      ["aktualisiereMeineErinnerungenVorgemerkt", (a) => erinnerungen.aktualisiereMeineErinnerungenVorgemerkt(a)],
      ["holeErinnerungsEinstellungen", (a) => erinnerungen.holeErinnerungsEinstellungen(a)],
      ["speichereErinnerungsEinstellungen", (a) => erinnerungen.speichereErinnerungsEinstellungen(a, {})],
      ["holeMitteilungsZustand", (a) => erinnerungenGeraete.holeMitteilungsZustand(a)],
      ["meldeGeraetAn", (a) => erinnerungenGeraete.meldeGeraetAn(a, {})],
      ["entferneGeraet", (a) => erinnerungenGeraete.entferneGeraet(a, geraet.id)],
      ["sendeProbemitteilung", (a) => erinnerungenGeraete.sendeProbemitteilung(a)],
      ["setzeMitteilungenErlaubt", (a) => erinnerungenGeraete.setzeMitteilungenErlaubt(a, true)],
      ["setzeMieterMitteilungenErlaubt", (a) => erinnerungenGeraete.setzeMieterMitteilungenErlaubt(a, true)],
      ["listeKontakte", (a) => kontakte.listeKontakte(a, { art: "wohnobjekt", id: b.objekt.id })],
      ["holeKontakt", (a) => kontakte.holeKontakt(a, kontakt.id)],
      ["legeKontaktAn", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektId: b.objekt.id })],
      ["aendereKontakt", (a) => kontakte.aendereKontakt(a, kontakt.id, 1, { rolle: "HAUSMEISTER", name: "X" })],
      ["loescheKontakt", (a) => kontakte.loescheKontakt(a, kontakt.id)],
      // Paket „kontakte“
      ["listeKontakte (allgemein)", (a) => kontakte.listeKontakte(a, { art: "allgemein" })],
      ["verlangeKontakt", (a) => kontakte.verlangeKontakt(a, kontakt.id, "lesen")],
      ["kontaktRechte", (a) => kontakte.kontaktRechte(a, kontakt.id)],
      ["verlangeKontaktLoeschen", (a) => kontakte.verlangeKontaktLoeschen(a, kontakt.id)],
      ["kontakteZumZusammenfuehren", (a) => kontaktZusammenfuehren.kontakteZumZusammenfuehren(a, kontakt.id)],
      ["holeKontaktZusammenfuehrung", (a) => kontaktZusammenfuehren.holeKontaktZusammenfuehrung(a, kontakt.id, kontakt.id)],
      ["fuehreKontakteZusammen", (a) => kontaktZusammenfuehren.fuehreKontakteZusammen(a, kontakt.id, kontakt.id, { bleibt: 1, weg: 1 })],
      ["ordneKontaktZu", (a) => kontaktObjekte.ordneKontaktZu(a, kontakt.id, b.objekt.id)],
      ["loeseKontaktVonObjekt", (a) => kontaktObjekte.loeseKontaktVonObjekt(a, kontakt.id, b.objekt.id)],
      ["setzeKontaktFreigabe", (a) => kontaktObjekte.setzeKontaktFreigabe(a, kontakt.id, b.objekt.id, { fuerMieter: "ja" })],
      ["setzeKontaktFuerAlle", (a) => kontaktObjekte.setzeKontaktFuerAlle(a, kontakt.id, { fuerAlleObjekte: "ja" })],
      ["kontaktObjektAuswahl", (a) => kontaktObjekte.kontaktObjektAuswahl(a)],
      ["holeKontaktVerlauf", (a) => kontaktVerlauf.holeKontaktVerlauf(a, kontakt.id)],
      ["moeglicheDubletten", (a) => kontaktDubletten.moeglicheDubletten(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektId: b.objekt.id })],
      ["listeAdressbuch", (a) => adressbuch.listeAdressbuch(a)],
      ["holeAdressbuchEintrag", (a) => adressbuch.holeAdressbuchEintrag(a, `kontakt:${kontakt.id}`)],
      ["adressbuchOrte", (a) => adressbuch.adressbuchOrte(a)],
      ["listeDokumente", (a) => dokumente.listeDokumente(a, eigene)],
      ["holeDokument", (a) => dokumente.holeDokument(a, "x")],
      ["holeDokumentAngaben", (a) => dokumente.holeDokumentAngaben(a, "x")],
      ["legeDokumentAn", (a) => dokumente.legeDokumentAn(a, { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id }, datei)],
      ["aendereDokument", (a) => dokumente.aendereDokument(a, "x", 1, { titel: "x", kategorie: "SONSTIGES" })],
      ["loescheDokument", (a) => dokumente.loescheDokument(a, "x")],
      ["belegVerweiseAufDokument", (a) => dokumentVerweise.belegVerweiseAufDokument(a, "x")],
      ["ladeDokumentDatei", (a) => dokumente.ladeDokumentDatei(a, "x")],
      ["dokumentDateiAngaben", (a) => dokumente.dokumentDateiAngaben(a, "x")],
      ["ladeDokumentVorschau", (a) => dokumentVorschau.ladeDokumentVorschau(a, "x")],
      ["dokumentVorschauAngaben", (a) => dokumentVorschau.dokumentVorschauAngaben(a, "x")],
      ["sendeDokumentAnKi", (a) => dokumente.sendeDokumentAnKi(a, "x")],
      ["listeOrte", (a) => dokumente.listeOrte(a)],
      ["listeAlleDokumente", (a) => dokumentUebersicht.listeAlleDokumente(a)],
      ["dokumentJahre", (a) => dokumentUebersicht.dokumentJahre(a)],
      ["listeAnDerWohnung", (a) => mvWohnung.listeAnDerWohnung(a, b.mvA.id)],
      ["ortsVorschlaegeFuerEmail", (a) => emailVorschlag.ortsVorschlaegeFuerEmail(a, "unbekannt")],
      ["texterkennungStand", (a) => texterkennung.texterkennungStand(a)],
      ["ablageStand", (a) => wartung.ablageStand(a)],
      ["starteTexterkennungNachlauf", (a) => texterkennung.starteTexterkennungNachlauf(a)],
      ["starteTexterkennung", (a) => texterkennung.starteTexterkennung(a, "x")],
      ["listeAbrechnungen", (a) => abrechnungen.listeAbrechnungen(a, { mietverhaeltnisId: b.mvA.id })],
      ["listeOffeneAbrechnungen", (a) => abrechnungen.listeOffeneAbrechnungen(a)],
      ["holeAbrechnung", (a) => abrechnungen.holeAbrechnung(a, nk.id)],
      ["abrechnungsAuswahl", (a) => abrechnungen.abrechnungsAuswahl(a, b.wohnungA.id)],
      ["legeAbrechnungAn", (a) => abrechnungen.legeAbrechnungAn(a, b.wohnungA.id, { art: "HAUSGELD", jahr: 2024 })],
      ["aendereAbrechnung", (a) => abrechnungen.aendereAbrechnung(a, nk.id, 1, {})],
      ["setzeAbrechnungsStatus", (a) => abrechnungen.setzeAbrechnungsStatus(a, nk.id, 1, { status: "ERLEDIGT" })],
      ["loescheAbrechnung", (a) => abrechnungen.loescheAbrechnung(a, nk.id)],
      ["kiVorschlaegeFuerAbrechnung", (a) => abrechnungKi.kiVorschlaegeFuerAbrechnung(a, nk.id)],
      ["uebernimmKiVorschlag", (a) => abrechnungKi.uebernimmKiVorschlag(a, nk.id, 1, {})],
      [
        "uebernimmKiVorschlag (mit Dokument, Ersetzen, Rolle)",
        (a) => abrechnungKi.uebernimmKiVorschlag(a, nk.id, 1, { dokumentId: "x", postenErsetzen: "ja", rolleSetzen: "ja" }),
      ],
      [
        "aendereDokument (Rolle in der Abrechnung)",
        (a) => dokumente.aendereDokument(a, "x", 1, { titel: "x", kategorie: "ABRECHNUNG", abrechnungsRolle: "HEIZKOSTENABRECHNUNG" }),
      ],
      [
        "legeDokumentAn (mit Rolle)",
        (a) => dokumente.legeDokumentAn(a, { kategorie: "ABRECHNUNG", abrechnungId: nk.id, abrechnungsRolle: "BELEG" }, datei),
      ],
      [
        "aendereAbrechnung (CO2 und Posten mit Herkunft)",
        (a) =>
          abrechnungen.aendereAbrechnung(a, nk.id, 1, {
            art: "NEBENKOSTEN",
            jahr: 2024,
            mietverhaeltnisId: b.mvB.id,
            co2Kosten: "10",
            posten: [{ bezeichnung: "x", betrag: "1", dokumentId: "x" }],
          }),
      ],
      ["listeApiKeys", (a) => apiKeys.listeApiKeys(a)],
      ["legeApiKeyAn", (a) => apiKeys.legeApiKeyAn(a, { name: "x", scope: "READ" })],
      ["widerrufeApiKey", (a) => apiKeys.widerrufeApiKey(a, "x")],
      ["listeAuditLog", (a) => auditAnsicht.listeAuditLog(a, {})],
      ["ladeKennzahlen", (a) => uebersicht.ladeKennzahlen(a)],
      ["listeKiEndpunkte", (a) => kiEndpunkte.listeKiEndpunkte(a)],
      ["kiZustand", (a) => kiEndpunkte.kiZustand(a)],
      ["legeKiEndpunktAn", (a) => kiEndpunkte.legeKiEndpunktAn(a, { name: "X", art: "ANTHROPIC", modell: "m", apiKey: "k" })],
      ["aendereKiEndpunkt", (a) => kiEndpunkte.aendereKiEndpunkt(a, "unbekannt", 1, { name: "X", art: "ANTHROPIC", modell: "m" })],
      ["loescheKiEndpunkt", (a) => kiEndpunkte.loescheKiEndpunkt(a, "unbekannt")],
      ["schalteKiEndpunkt", (a) => kiEndpunkte.schalteKiEndpunkt(a, "unbekannt", true)],
      ["testeKiEndpunkt", (a) => kiEndpunkte.testeKiEndpunkt(a, "unbekannt")],
      ["listeEmails", (a) => emails.listeEmails(a)],
      ["neuesteEmails", (a) => emails.neuesteEmails(a)],
      ["holeEmail", (a) => emails.holeEmail(a, "unbekannt")],
      ["ordneEmailZu", (a) => emails.ordneEmailZu(a, "unbekannt", 1, {})],
      ["loescheEmail", (a) => emails.loescheEmail(a, "unbekannt")],
      ["listeBereinigungsKandidaten", (a) => mailBereinigung.listeBereinigungsKandidaten(a)],
      ["bereinigeDokumente", (a) => mailBereinigung.bereinigeDokumente(a, { art: "bilder", ids: ["x"] })],
      ["listeRegeln", (a) => emailRegeln.listeRegeln(a)],
      ["legeRegelAn", (a) => emailRegeln.legeRegelAn(a, { muster: "x@example.com" })],
    ["aendereRegel", (a) => emailRegeln.aendereRegel(a, "unbekannt", 1, { muster: "x@example.com" })],
      ["loescheRegel", (a) => emailRegeln.loescheRegel(a, "unbekannt")],
      ["gmailZustand", (a) => gmailVerbindung.gmailZustand(a)],
      // Paket „unterschrift“
      ["holeUnterschriftsbild", (a) => unterschriftsbild.holeUnterschriftsbild(a, "x")],
      ["zeigeUnterschriftVorschau", (a) => unterschriftsbild.zeigeUnterschriftVorschau(a, "x", { datei: null, ohneHintergrund: true })],
      ["speichereUnterschriftsbild", (a) => unterschriftsbild.speichereUnterschriftsbild(a, "x", 0, { datei: null, ohneHintergrund: true, gezeigt: "" })],
      ["setzeUnterschriftVorgaben", (a) => unterschriftsbild.setzeUnterschriftVorgaben(a, "x", 1, {})],
      ["loescheUnterschriftsbild", (a) => unterschriftsbild.loescheUnterschriftsbild(a, "x")],
      ["holeUnterschriftWahl", (a) => unterschriftEinsetzen.holeUnterschriftWahl(a, { wohnungId: b.wohnungA.id })],
      // Paket „mailversand“
      ["beginneGmailVerbindung", (a) => gmailVerbindung.beginneGmailVerbindung(a, "http://localhost", true)],
      ["holeVersandwege", (a) => versandwege.holeVersandwege(a, "x")],
      ["legeVersandwegAn", (a) => versandwege.legeVersandwegAn(a, "x", { art: "SMTP" })],
      ["aendereVersandweg", (a) => versandwege.aendereVersandweg(a, "x", 1, {})],
      ["loescheVersandweg", (a) => versandwege.loescheVersandweg(a, "x")],
      ["holeObjektVersandweg", (a) => versandwege.holeObjektVersandweg(a, "x")],
      ["setzeObjektVersandweg", (a) => versandwege.setzeObjektVersandweg(a, "x", 0, null)],
      ["holeMailBereit", (a) => mailListen.holeMailBereit(a, {})],
      ["entwirfSchreibenMail", (a) => mailEntwuerfe.entwirfSchreibenMail(a, exFoto.id)],
      ["entwirfAuftragMail", (a) => mailEntwuerfe.entwirfAuftragMail(a, schaden.id, { beschreibung: "x" })],
      ["entwirfDokumentMail", (a) => mailEntwuerfeDokumente.entwirfDokumentMail(a, exFoto.id)],
      ["entwirfInteressentMail", (a) => mailEntwuerfeDokumente.entwirfInteressentMail(a, "x", "x")],
      ["schreibenVermerke", (a) => mailListen.schreibenVermerke(a, ["x"])],
      ["holeDokumentMailBereit", (a) => mailListen.holeDokumentMailBereit(a, exFoto.id)],
      ["entwirfAntwortMail", (a) => mailEntwuerfe.entwirfAntwortMail(a, "x")],
      ["aendereMailEntwurf", (a) => mailEntwuerfe.aendereMailEntwurf(a, mail.id, 1, { an: "a@example.com", betreff: "x", text: "x" })],
      ["haengeMailDokumentAn", (a) => mailEntwuerfe.haengeMailDokumentAn(a, mail.id, 1, exFoto.id)],
      ["entferneMailAnhang", (a) => mailEntwuerfe.entferneMailAnhang(a, mail.id, 1, "x")],
      ["loescheMail", (a) => mailEntwuerfe.loescheMail(a, mail.id)],
      ["kopiereMailAlsEntwurf", (a) => mailEntwuerfe.kopiereMailAlsEntwurf(a, mail.id)],
      ["listeMails", (a) => mailListen.listeMails(a)],
      ["holeMail", (a) => mailListen.holeMail(a, mail.id)],
      ["holeZitatQuelle", (a) => mailListen.holeZitatQuelle(a, mail.id)],
      ["versandVermerke", (a) => mailListen.versandVermerke(a, [exFoto.id])],
      ["mailbareSchreiben", (a) => mailListen.mailbareSchreiben(a, [exFoto.id])],
      ["holeMailStand", (a) => mailListen.holeMailStand(a, [exFoto.id])],
      ["sendeMail", (a) => mailVersand.sendeMail(a, mail.id, 1)],
      ["sendeTestnachricht", (a) => mailVersand.sendeTestnachricht(a, "x")],
      ["klaereMail", (a) => mailVersand.klaereMail(a, mail.id, 1, true)],
      ["trenneGmailVerbindung", (a) => gmailVerbindung.trenneGmailVerbindung(a, "unbekannt")],
      ["setzeImportzeitraum", (a) => gmailVerbindung.setzeImportzeitraum(a, "unbekannt", 1, "12")],
      ["stosseGmailAbrufAn", (a) => gmailVerbindung.stosseGmailAbrufAn(a, "unbekannt")],
      ["starteGmailVerbindung", async (a) => gmailVerbindung.starteGmailVerbindung(a, "http://localhost")],
      [
        "schliesseGmailVerbindungAb",
        (a) => gmailVerbindung.schliesseGmailVerbindungAb(a, { code: "c", state: "s", fehler: null, cookie: undefined, basis: "http://localhost" }),
      ],
      ["listePersonen", (a) => nutzer.listePersonen(a)],
      ["ladeEin", (a) => nutzer.ladeEin(a, { email: "x@example.com", rolle: "ADMIN" })],
      ["aendereRolle", (a) => nutzer.aendereRolle(a, { email: n.viewer.email, rolle: "ADMIN" })],
      ["sperreAus", (a) => nutzer.sperreAus(a, { email: n.viewer.email })],
      ["listeZugaenge", (a) => mieterZugang.listeZugaenge(a, b.mvA.id)],
      ["erzeugeMieterAnsicht", (a) => mieteransicht.erzeugeMieterAnsicht(a, b.mieterA.id)],
      ["holeMieterAdresse", (a) => mieteradresse.holeMieterAdresse(a)],
      ["erzeugeMieterEinladung", (a) => mieterZugang.erzeugeMieterEinladung(a, b.mieterB.id)],
      ["sperreMieterZugang", (a) => mieterZugang.sperreMieterZugang(a, b.mieterA.id)],
      ["entsperreMieterZugang", (a) => mieterZugang.entsperreMieterZugang(a, b.mieterA.id)],
      ["setzeZweitenFaktorZurueck", (a) => mieterZugang.setzeZweitenFaktorZurueck(a, b.mieterA.id)],
      ["entferneMieterZugang", (a) => mieterZugang.entferneMieterZugang(a, b.mieterA.id)],
      ["listeDarlehen", (a) => darlehen.listeDarlehen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeDarlehen", (a) => darlehen.holeDarlehen(a, dl.id)],
      ["legeDarlehenAn", (a) => darlehen.legeDarlehenAn(a, { wohnungId: b.wohnungA.id, bank: "X", betrag: "1" })],
      ["aendereDarlehen", (a) => darlehen.aendereDarlehen(a, dl.id, 1, { bank: "X", betrag: "1" })],
      ["loescheDarlehen", (a) => darlehen.loescheDarlehen(a, dl.id)],
      // Paket „steuer“
      ["listeAbschreibungen", (a) => abschreibungen.listeAbschreibungen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeAbschreibung", (a) => abschreibungen.holeAbschreibung(a, afa.id)],
      ["legeAbschreibungAn", (a) => abschreibungen.legeAbschreibungAn(a, { wohnungId: b.wohnungA.id, bezeichnung: "X", bemessung: "1", satz: "2", beginn: "2024-01-01" })],
      ["aendereAbschreibung", (a) => abschreibungen.aendereAbschreibung(a, afa.id, 1, { bezeichnung: "X", bemessung: "1", satz: "2", beginn: "2024-01-01" })],
      ["loescheAbschreibung", (a) => abschreibungen.loescheAbschreibung(a, afa.id)],
      // Paket „steuer2“
      ["anfahrtVorgabe", (a) => anfahrten.anfahrtVorgabe(a, b.wohnungA.id)],
      ["erfasseAnfahrt", (a) => anfahrten.erfasseAnfahrt(a, b.wohnungA.id, { datum: "2024-05-01", grund: "BESICHTIGUNG", entfernung: "10" })],
      ["eigeneKilometersaetze", (a) => kilometersatz.eigeneKilometersaetze(a)],
      ["listeKilometersaetze", (a) => kilometersatz.listeKilometersaetze(a, 2026)],
      ["setzeKilometersatz", (a) => kilometersatz.setzeKilometersatz(a, { jahr: "2026", satz: "0,35" })],
      ["ladeSteuerberaterDaten", (a) => steuerberater.ladeSteuerberaterDaten(a, { jahr: 2024 })],
      ["ladeUeberleitung", (a) => steuerberater.ladeUeberleitung(a, { jahr: 2024 }, {} as never)],
      ["Download: erzeugeSteuerberaterPdf (ab VIEWER)", (a) => steuerberater.erzeugeSteuerberaterPdf(a, { jahr: 2024 })],
      ["bereiteSteuerberaterZipVor", (a) => steuerberater.bereiteSteuerberaterZipVor(a, { jahr: 2024 })],
      ["legeSteuerberaterPdfAb", (a) => steuerberater.legeSteuerberaterPdfAb(a, { jahr: 2024, wohnobjektId: b.objekt.id })],
      ["abschreibungVorgabe", (a) => abschreibungen.abschreibungVorgabe(a, { art: "wohnung", id: b.wohnungA.id })],
      ["setzeRuecklagenplan", (a) => ruecklagenplan.setzeRuecklagenplan(a, b.wohnungA.id, "", { jahr: "2024", betrag: "100" })],
      ["setzeVerteilungsRest", (a) => buchungen.setzeVerteilungsRest(a, bu.id, 1, null)],
      // Paket „hinweise“
      ["ohneAbschreibungStand", (a) => ohneAbschreibung.ohneAbschreibungStand(a, { art: "wohnung", id: b.wohnungA.id })],
      ["setzeOhneAbschreibung", (a) => ohneAbschreibung.setzeOhneAbschreibung(a, b.wohnungA.id, 1, { ohneAbschreibung: "ja" })],
      ["listeGrundsteuer", (a) => grundsteuer.listeGrundsteuer(a, { wohnungId: b.wohnungA.id })],
      ["holeGrundsteuer", (a) => grundsteuer.holeGrundsteuer(a, gs.id)],
      ["legeGrundsteuerAn", (a) => grundsteuer.legeGrundsteuerAn(a, { wohnungId: b.wohnungA.id, jahr: "2025", betrag: "1" })],
      ["aendereGrundsteuer", (a) => grundsteuer.aendereGrundsteuer(a, gs.id, 1, { jahr: "2024", betrag: "1" })],
      ["loescheGrundsteuer", (a) => grundsteuer.loescheGrundsteuer(a, gs.id)],
      ["grundsteuerSperrenFuer", (a) => grundsteuer.grundsteuerSperrenFuer(a, [gs.id])],
      ["listeBuchungen", (a) => buchungen.listeBuchungen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeBuchung", (a) => buchungen.holeBuchung(a, bu.id)],
      ["legeBuchungAn", (a) => buchungen.legeBuchungAn(a, { ...buchungDaten, wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id })],
      ["aendereBuchung", (a) => buchungen.aendereBuchung(a, bu.id, 1, buchungDaten)],
      ["buchungsSperrenFuer", (a) => buchungSperre.buchungsSperrenFuer(a, [bu.id])],
      ["herkunftHinweiseFuer", (a) => buchungSperre.herkunftHinweiseFuer(a, [bu.id])],
      ["loescheBuchung", (a) => buchungen.loescheBuchung(a, bu.id)],
      ["finanzAuswahl", (a) => finanzAuswahl.finanzAuswahl(a)],
      ["ladeSteuerReport", (a) => steuerReport.ladeSteuerReport(a, 2024)],
      // Paket „auswertungen“
      ["ladeReportsFuerAuswertung", (a) => steuerReport.ladeReportsFuerAuswertung(a, [2024])],
      ["ladeUeberschussDiesesJahr", (a) => auswertungen.ladeUeberschussDiesesJahr(a)],
      ["ladeAuswertung", (a) => auswertungen.ladeAuswertung(a, { thema: "ueberschuss", von: 2024, bis: 2024, ort: null, eigentuemerId: null })],
      ["ladeUmfang", (a) => auswertungen.ladeUmfang(a, { ort: null, eigentuemerId: null })],
      ["auswertungsJahre", (a) => auswertungen.auswertungsJahre(a)],
      ["auswertungsOrte", (a) => auswertungen.auswertungsOrte(a)],
      ["auswertungPdfAngaben", (a) => auswertungenPdf.auswertungPdfAngaben(a, ["ueberschuss", "2024-2024", "alle", "alle"])],
      ["Download: erzeugeAuswertungPdf (ab VIEWER)", (a) => auswertungenPdf.erzeugeAuswertungPdf(a, ["ueberschuss", "2024-2024", "alle", "alle"])],
      ["finanzJahre", (a) => steuerReport.finanzJahre(a, new Date())],
      ["belegJahre", (a) => belege.belegJahre(a, { art: "gesamt" }, "steuerlich")],
      ["belegBereiche", (a) => belege.belegBereiche(a)],
      ["ladeJahresmappe", (a) => belege.ladeJahresmappe(a, { jahr: 2024, sicht: "steuerlich", bereich: { art: "wohnung", id: b.wohnungA.id }, steuer: "alle", art: null })],
      ["bereiteBelegExportVor", (a) => belege.bereiteBelegExportVor(a, { jahr: 2024, sicht: "steuerlich", bereich: { art: "gesamt" }, steuer: "alle", art: null }, "zip")],
      [
        "erzeugeMieterEinladung (zweiten Faktor entfernen)",
        (a) => mieterZugang.erzeugeMieterEinladung(a, b.mieterA.id, { zweitenFaktorEntfernen: true }),
      ],
      ["legeInEingangAb", (a) => eingang.legeInEingangAb(a, [datei], { titel: "x" })],
      ["listeEingang", (a) => eingang.listeEingang(a)],
      ["holeEingang", (a) => eingang.holeEingang(a, "x", true)],
      ["legeHochgeladeneDateiAb", (a) => uploadAdressen.legeHochgeladeneDateiAb(a, {}, datei)],
      ["legeUploadAdresseAn", (a) => uploadAdressen.legeUploadAdresseAn(a, { dateiname: "x.pdf" })],
      ["pruefeDokumentZiel", (a) => dokumente.pruefeDokumentZiel(a, { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id })],
      ["ladeEingangsDatei", (a) => eingang.ladeEingangsDatei(a, "x")],
      ["eingangsDateiAngaben", (a) => eingang.eingangsDateiAngaben(a, "x")],
      ["ordneEingangZu", (a) => eingangZuordnen.ordneEingangZu(a, "x", { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id })],
      ["verwerfeEingang", (a) => eingang.verwerfeEingang(a, "x")],
      // Paket „fotos“
      ["alsEineDatei", (a) => fotosDokument.alsEineDatei(a, [{ name: "x.txt", groesse: 5, lese: async () => datei.inhalt }])],
      ["fuegeEingangZusammen", (a) => fotosDokument.fuegeEingangZusammen(a, ["x", "y"])],
      // Paket „beleg“
      ["legeBuchungMitBelegAn", (a) => belegBuchung.legeBuchungMitBelegAn(a, { ...buchungDaten, wohnungId: b.wohnungA.id }, datei)],
      ["aendereBuchungMitBeleg", (a) => belegBuchung.aendereBuchungMitBeleg(a, bu.id, 1, buchungDaten, datei)],
      ["bucheEingangAlsBeleg", (a) => belegBuchung.bucheEingangAlsBeleg(a, "x", { ...buchungDaten, wohnungId: b.wohnungA.id })],
      ["listeAufgaben", (a) => aufgaben.listeAufgaben(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeAufgabe", (a) => aufgaben.holeAufgabe(a, au.id)],
      ["legeAufgabeAn", (a) => aufgaben.legeAufgabeAn(a, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, titel: "X" })],
      ["aendereAufgabe", (a) => aufgaben.aendereAufgabe(a, au.id, 1, { titel: "X" })],
      ["setzeAufgabenStatus", (a) => aufgaben.setzeAufgabenStatus(a, au.id, 1, { status: "ERLEDIGT" })],
      ["loescheAufgabe", (a) => aufgaben.loescheAufgabe(a, au.id)],
      ["aufgabenAuswahl", (a) => aufgaben.aufgabenAuswahl(a)],
      ["aufgabenVorlageAusEmail", (a) => aufgaben.aufgabenVorlageAusEmail(a, "unbekannt")],
      ["listeVertraege", (a) => vertraege.listeVertraege(a, { handeln: true })],
      ["holeVertrag", (a) => vertraege.holeVertrag(a, ve.id)],
      ["legeVertragAn", (a) => vertraege.legeVertragAn(a, { wohnungId: b.wohnungA.id, kategorie: "WARTUNG", name: "X" })],
      ["aendereVertrag", (a) => vertraege.aendereVertrag(a, ve.id, 1, { kategorie: "WARTUNG", name: "X" })],
      ["setzeVertragsEntscheidung", (a) => vertragEntscheidung.setzeVertragsEntscheidung(a, ve.id, 1, { sollWeiterlaufen: "ja" })],
      ["entscheidbareVertraege", (a) => vertragEntscheidung.entscheidbareVertraege(a, [ve.id])],
      ["loescheVertrag", (a) => vertraege.loescheVertrag(a, ve.id)],
      ["grundsteuerVorschlag", (a) => abrechnungGrundsteuer.grundsteuerVorschlag(a, nk.id)],
      ["uebernimmGrundsteuer", (a) => abrechnungGrundsteuer.uebernimmGrundsteuer(a, nk.id, 1)],
      // Paket „dokumente2“
      ["ladeAuswahlDokumente (eigenes)", (a) => dokumentAuswahl.ladeAuswahlDokumente(a, `vertrag:${b.mvA.id}`)],
      ["holeVerknuepftesDokument", (a) => dokumentAuswahl.holeVerknuepftesDokument(a, "x")],
      ["sucheAuswahlDokumente (Belege)", (a) => dokumentAuswahl.sucheAuswahlDokumente(a, "beleg:", { suche: "x" })],
      ["fassungenFuer", (a) => dokumente.fassungenFuer(a, [])],
      ["listeDokumenteGefiltert", (a) => dokumente.listeDokumenteGefiltert(a, { ort: eigene })],
      ["listeDokumenteGefiltert (für Mieter)", (a) => dokumente.listeDokumenteGefiltert(a, { jahr: 2025, ohneBelegdatum: true, fuerMieter: true })],
      ["suche", (a) => suche.suche(a, { q: "Erika" })],
      // Paket „suche“
      ["schlageVor", (a) => schnellsuche.schlageVor(a, "Erika")],
      ["funktionenFuer", (a) => schnellsuche.funktionenFuer(a, "Mietkonto Erika")],
      ["schnellzieleFuer", (a) => schnellsuche.schnellzieleFuer(a, [{ quelle: "wohnungen", id: b.wohnungA.id, ort: null }])],
      ["suche (Ort eigenes Mietverhältnis)", (a) => suche.suche(a, { q: "Erika", ort: { art: "mietverhaeltnis", id: b.mvA.id } })],
      ["listeZaehler", (a) => zaehler.listeZaehler(a, { art: "wohnung", id: b.wohnungA.id })],
      ["holeZaehler", (a) => zaehler.holeZaehler(a, za.id)],
      ["legeZaehlerAn", (a) => zaehler.legeZaehlerAn(a, { wohnungId: b.wohnungA.id, art: "GAS", nummer: "X" })],
      ["aendereZaehler", (a) => zaehler.aendereZaehler(a, za.id, 1, { art: "STROM", nummer: "X" })],
      ["loescheZaehler", (a) => zaehler.loescheZaehler(a, za.id)],
      ["listeZaehlerstaende", (a) => zaehlerstaende.listeZaehlerstaende(a, za.id)],
      ["holeZaehlerstand", (a) => zaehlerstaende.holeZaehlerstand(a, zs.id)],
      ["legeZaehlerstandAn", (a) => zaehlerstaende.legeZaehlerstandAn(a, za.id, { datum: "2024-02-01", stand: "2" })],
      ["aendereZaehlerstand", (a) => zaehlerstaende.aendereZaehlerstand(a, zs.id, 1, { datum: "2024-01-01", stand: "2" })],
      ["loescheZaehlerstand", (a) => zaehlerstaende.loescheZaehlerstand(a, zs.id)],
      ["listeUebergabeprotokolle", (a) => uebergabeprotokolle.listeUebergabeprotokolle(a, b.mvA.id)],
      ["holeUebergabeprotokoll", (a) => uebergabeprotokolle.holeUebergabeprotokoll(a, up.id)],
      ["ladeUebergabeAnsicht", (a) => uebergabeAnsicht.ladeUebergabeAnsicht(a, up.id)],
      ["legeUebergabeprotokollAn", (a) => uebergabeprotokolle.legeUebergabeprotokollAn(a, b.mvA.id, { art: "AUSZUG" })],
      ["aendereUebergabeprotokoll", (a) => uebergabeprotokolle.aendereUebergabeprotokoll(a, up.id, 1, { anwesende: "X" })],
      ["schliesseUebergabeAb", (a) => uebergabeprotokolle.schliesseUebergabeAb(a, up.id, 1)],
      ["verwerfeUebergabeEntwurf", (a) => uebergabeprotokolle.verwerfeUebergabeEntwurf(a, up.id)],
      ["loescheUebergabeprotokoll", (a) => uebergabeprotokolle.loescheUebergabeprotokoll(a, up.id)],
      ["fuegeUebergabeFotoHinzu", (a) => uebergabeDateien.fuegeUebergabeFotoHinzu(a, up.id, bild, {})],
      // Paket „Protokoll über MCP“: Foto-Ziel der Upload-Adresse, Abschluss mit Unterschriften auf Papier.
      ["pruefeFotoZiel", (a) => uebergabeDateien.pruefeFotoZiel(a, up.id, {}, "x.jpg")],
      ["legeUploadAdresseAn (Foto am Protokoll)", (a) => uploadAdressen.legeUploadAdresseAn(a, { dateiname: "x.jpg", uebergabeprotokollId: up.id })],
      ["schliesseUebergabeAb (Papier)", (a) => uebergabeprotokolle.schliesseUebergabeAb(a, up.id, 1, { hinweis: "Papier" })],
      ["entferneUebergabeFoto", (a) => uebergabeDateien.entferneUebergabeFoto(a, uf.foto.id)],
      ["setzeUnterschrift", (a) => uebergabeDateien.setzeUnterschrift(a, up.id, 1, { rolle: "mieter", name: "X", bild: null })],
      ["ladeUebergabeFoto", (a) => uebergabeDateien.ladeUebergabeFoto(a, up.id, uf.foto.id)],
      ["uebergabeFotoAngaben", (a) => uebergabeDateien.uebergabeFotoAngaben(a, up.id, uf.foto.id)],
      ["ladeUebergabeUnterschrift", (a) => uebergabeDateien.ladeUebergabeUnterschrift(a, up.id, "mieter")],
      ["erzeugeUebergabePdf", (a) => uebergabePdf.erzeugeUebergabePdf(a, up.id)],
      ["vermieterZustand", (a) => vermieterangaben.vermieterZustand(a)],
      ["listeVermieterangaben", (a) => vermieterangaben.listeVermieterangaben(a)],
      ["legeVermieterangabenAn", (a) => vermieterangaben.legeVermieterangabenAn(a, { name: "X", anschrift: "X" })],
      ["aendereVermieterangaben", (a) => vermieterangaben.aendereVermieterangaben(a, vermieter.id, 1, { name: "X", anschrift: "X" })],
      ["loescheVermieterangaben", (a) => vermieterangaben.loescheVermieterangaben(a, vermieter.id)],
      ["listeMietvertraege (eigenes)", (a) => mietvertraege.listeMietvertraege(a, b.mvA.id)],
      ["holeMietvertragsentwurf (eigenes)", (a) => mietvertraege.holeMietvertragsentwurf(a, mvEntwurf.id)],
      ["legeMietvertragsentwurfAn", (a) => mietvertraege.legeMietvertragsentwurfAn(a, b.mvA.id)],
      ["aendereMietvertragsentwurf", (a) => mietvertraege.aendereMietvertragsentwurf(a, mvEntwurf.id, 1, { angaben: "{}" })],
      ["verwerfeMietvertragsentwurf", (a) => mietvertraege.verwerfeMietvertragsentwurf(a, mvEntwurf.id)],
      ["kopiereMietvertragsentwurf", (a) => mietvertraege.kopiereMietvertragsentwurf(a, mvEntwurf.id)],
      ["erzeugeMietvertrag", (a) => mietvertraege.erzeugeMietvertrag(a, mvEntwurf.id, 1)],
      // Paket „vertrag“
      ["haengeVertragsdokumentAn", (a) => vertragsdokumente.haengeVertragsdokumentAn(a, { mietverhaeltnisId: b.mvA.id, dokumentId: "x", unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true })],
      ["aendereVertragsdokument", (a) => vertragsdokumente.aendereVertragsdokument(a, "x", 1, { unterschriebenAm: "2024-01-01", vermieterUnterschrieben: true })],
      ["loeseVertragsdokument", (a) => vertragsdokumente.loeseVertragsdokument(a, "x")],
      ["setzeUnterschriftErinnerung", (a) => vertragsdokumente.setzeUnterschriftErinnerung(a, mvEntwurf.id, true)],
      ["listeVertragsdokumente (eigenes)", (a) => vertragsdokumente.listeVertragsdokumente(a, b.mvA.id)],
      ["holeVertragsdokument", (a) => vertragsdokumente.holeVertragsdokument(a, "x")],
      ["waehlbareVertragsdokumente (eigenes)", (a) => vertragsdokumente.waehlbareVertragsdokumente(a, b.mvA.id)],
      // Paket „interessenten“ (auch am eigenen Mietverhältnis: Der Mieterbereich zeigt nichts davon)
      ["listeInteressenten", (a) => interessenten.listeInteressenten(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeInteressent", (a) => interessenten.holeInteressent(a, interessent.id)],
      ["legeInteressentAn", (a) => interessenten.legeInteressentAn(a, b.wohnungA.id, { personen: [{ vorname: "Ina", name: "X" }] })],
      ["aendereInteressent", (a) => interessenten.aendereInteressent(a, interessent.id, 1, { personen: [{ vorname: "Ina", name: "X" }] })],
      ["setzeInteressentStand", (a) => interessenten.setzeInteressentStand(a, interessent.id, 1, { stand: "ABGESAGT" })],
      ["sageUebrigenAb", (a) => interessenten.sageUebrigenAb(a, interessent.id)],
      ["zaehleUebrige", (a) => interessenten.zaehleUebrige(a, interessent.id)],
      ["uebernimmVorschlaege", (a) => interessentenVorschlaege.uebernimmVorschlaege(a, interessent.id, "1", ["eigen.iban"])],
      ["markiereGeprueft", (a) => interessentenVorschlaege.markiereGeprueft(a, interessent.id)],
      ["linkVorgaben", (a) => interessentenLinks.linkVorgaben(a, b.wohnungA.id)],
      ["erzeugeInteressentLink", (a) => interessentenLinks.erzeugeInteressentLink(a, interessent.id, "ENTSCHEIDUNG", {})],
      ["erzeugeOffenenLink", (a) => interessentenLinks.erzeugeOffenenLink(a, b.wohnungA.id, {})],
      ["widerrufeLink", (a) => interessentenLinks.widerrufeLink(a, interessentLink.id)],
      ["holeOffenenLink", (a) => interessentenLinks.holeOffenenLink(a, b.wohnungA.id)],
      ["entsperreLink", (a) => interessentenLinks.entsperreLink(a, interessentLink.id)],
      ["neueLinkPin", (a) => interessentenLinks.neueLinkPin(a, interessentLink.id)],
      ["listeEinladungslinks", (a) => interessentenLinkliste.listeEinladungslinks(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeEinladungslink", (a) => interessentenLinkliste.holeEinladungslink(a, interessentLink.id)],
      ["loescheInteressent", (a) => interessentenLoeschen.loescheInteressent(a, interessent.id)],
      ["loeschePruefdaten", (a) => interessentenLoeschen.loeschePruefdaten(a, interessent.id)],
      ["setzeLoeschfrist", (a) => interessentenLoeschen.setzeLoeschfrist(a, interessent.id, 1, { loeschenAb: "2099-01-01" })],
      ["ladeNachweis", (a) => interessentenLoeschen.ladeNachweis(a, interessent.id, nachweis.id)],
      ["nachweisAngaben", (a) => interessentenLoeschen.nachweisAngaben(a, interessent.id, nachweis.id)],
      ["ladeKostenuebernahmeHoch", (a) => interessentenNachweise.ladeKostenuebernahmeHoch(a, interessent.id, [])],
      ["entferneInteressentNachweis", (a) => interessentenNachweise.entferneInteressentNachweis(a, interessent.id, nachweis.id)],
      // Paket „neuvermietung“
      ["listeNeuvermietungen", (a) => neuvermietungen.listeNeuvermietungen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeNeuvermietung", (a) => neuvermietungen.holeNeuvermietung(a, neuvermietung.id)],
      ["neuvermietungAnEinheit", (a) => neuvermietungen.neuvermietungAnEinheit(a, b.wohnungA.id)],
      ["neuvermietungAmMietverhaeltnis", (a) => neuvermietungen.neuvermietungAmMietverhaeltnis(a, b.mvA.id)],
      ["holeEinheitLeiste", (a) => einheitLeiste.holeEinheitLeiste(a, "mietverhaeltnisse", b.mvA.id)],
      ["holeHerkunft", (a) => mietverhaeltnisHerkunft.holeHerkunft(a, b.mvA.id)],
      ["bedingungenAdresse", (a) => mietverhaeltnisHerkunft.bedingungenAdresse(a, neuvermietung.id)],
      ["holeNeuvermietungsWeg", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "mietverhaeltnis", b.mvA.id)],
      ["holeNeuvermietungsWeg an der Neuvermietung", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "neuvermietung", neuvermietung.id)],
      ["holeNeuvermietungsWeg am Interessenten", (a) => neuvermietungWeg.holeNeuvermietungsWeg(a, "interessent", interessent.id)],
      ["fehlendeVertragsangaben", (a) => mietvertraege.fehlendeVertragsangaben(a, b.mvA.id)],
      ["hebeStandAn", (a) => interessenten.hebeStandAn(a, interessent.id, 1, "WILL_ANMIETEN")],
      ["beginnVorgaben", (a) => neuvermietungen.beginnVorgaben(a, b.wohnungA.id)],
      ["beginneNeuvermietung", (a) => neuvermietungen.beginneNeuvermietung(a, b.wohnungA.id, {})],
      ["aendereAngebot", (a) => neuvermietungen.aendereAngebot(a, neuvermietung.id, 1, { kaltmiete: "1" })],
      ["schliesseNeuvermietungAb", (a) => neuvermietungen.schliesseNeuvermietungAb(a, neuvermietung.id, 1, {})],
      ["brichNeuvermietungAb", (a) => neuvermietungen.brichNeuvermietungAb(a, neuvermietung.id, 1)],
      ["sageOffenenAb", (a) => neuvermietungen.sageOffenenAb(a, neuvermietung.id)],
      ["holeNebenkostenErmittlung", (a) => neuvermietungErmittlung.holeNebenkostenErmittlung(a, neuvermietung.id)],
      // Paket „bedingungen“
      ["holeVertragsbedingungen", (a) => vertragsbedingungen.holeVertragsbedingungen(a, neuvermietung.id)],
      ["vertragsbedingungenStand", (a) => vertragsbedingungen.vertragsbedingungenStand(a, neuvermietung.id)],
      ["speichereVertragsbedingungen", (a) => vertragsbedingungen.speichereVertragsbedingungen(a, neuvermietung.id, 1, {})],
      ["holeUmlagevorgabe", (a) => umlagevorgabe.holeUmlagevorgabe(a, b.objekt.id)],
      ["setzeUmlagevorgabe", (a) => umlagevorgabe.setzeUmlagevorgabe(a, b.objekt.id, 1, null)],
      ["erzeugeMietangebot", (a) => interessentenSchreiben.erzeugeMietangebot(a, interessent.id, {})],
      ["erzeugeVertragsentwurf", (a) => interessentenSchreiben.erzeugeVertragsentwurf(a, interessent.id)],
      ["ladeInteressentSchreiben", (a) => interessentenSchreiben.ladeInteressentSchreiben(a, interessent.id, schreiben.id)],
      ["interessentSchreibenAngaben", (a) => interessentenSchreiben.interessentSchreibenAngaben(a, interessent.id, schreiben.id)],
      ["loescheInteressentSchreiben", (a) => interessentenSchreiben.loescheInteressentSchreiben(a, interessent.id, schreiben.id)],
      ["vertragsentwurfPdf", (a) => mietvertraege.vertragsentwurfPdf(a, b.wohnungA.id, { beginn: null, kaltmieteCent: 1, nebenkostenVorauszahlungCent: null, kautionCent: null }, [])],
      ["uebernahmeVorgaben", (a) => interessentenUebernahme.uebernahmeVorgaben(a, interessent.id)],
      ["uebernimmAlsMieter", (a) => interessentenUebernahme.uebernimmAlsMieter(a, interessent.id, 1, { beginn: "2099-01-01", kaltmiete: "1", mieter: [{ name: "X" }] })],
      ["holeMieterBank", (a) => mieterBank.holeMieterBank(a, b.mvA.id)],
      ["setzeMieterBank", (a) => mieterBank.setzeMieterBank(a, b.mvA.id, { iban: "DE89370400440532013000" })],
      ["holeWohnungsgeber", (a) => wohnungsgeber.holeWohnungsgeber(a, b.mvA.id)],
      ["erzeugeWohnungsgeberbestaetigung", (a) => wohnungsgeber.erzeugeWohnungsgeberbestaetigung(a, b.mvA.id, { einzug: "2024-01-01" })],
      ["setzeWohnungsgeberStand", (a) => wohnungsgeber.setzeWohnungsgeberStand(a, b.mvA.id, 1, {})],
      ["erzeugeAuszugsbestaetigung", (a) => wohnungsgeber.erzeugeAuszugsbestaetigung(a, b.mvA.id, { auszug: "2024-01-01" })],
      // Paket „schaeden“
      ["listeSchaeden", (a) => schaeden.listeSchaeden(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeSchaden", (a) => schaeden.holeSchaden(a, schaden.id)],
      ["legeSchadenAn", (a) => schaeden.legeSchadenAn(a, { titel: "X", wohnungId: b.wohnungA.id })],
      ["aendereSchaden", (a) => schaeden.aendereSchaden(a, schaden.id, 1, { verlauf: { notiz: "x" } })],
      ["loescheSchaden", (a) => schaeden.loescheSchaden(a, schaden.id)],
      ["holeSchadenBezuege", (a) => schaedenBezuege.holeSchadenBezuege(a, schaden.id)],
      ["schadenAuswahl", (a) => schaedenBezuege.schadenAuswahl(a, schaden.id)],
      ["verknuepfeSchadenDokument", (a) => schaedenBezuege.verknuepfeSchadenDokument(a, schaden.id, "x")],
      ["vorgangsAuswahl", (a) => vorgaenge.vorgangsAuswahl(a, { ort: "" })],
      ["ladeVorgangsPost", (a) => vorgaenge.ladeVorgangsPost(a, { art: "schaden", id: schaden.id })],
      ["listeVorgangsPost", (a) => vorgaenge.listeVorgangsPost(a, { art: "schaden", id: schaden.id })],
      ["zaehleVorgangsPost", (a) => vorgaenge.zaehleVorgangsPost(a, { art: "schaden", id: schaden.id })],
      ["vorgangVonEintrag", (a) => vorgaenge.vorgangVonEintrag(a, { id: "x", schadenId: schaden.id })],
      ["waehlbareVorgangsMails", (a) => vorgaenge.waehlbareVorgangsMails(a, { art: "schaden", id: schaden.id })],
      ["ordneVorgangZu", (a) => vorgaenge.ordneVorgangZu(a, `schaden:${schaden.id}`, "email", "x")],
      ["loeseVonVorgang", (a) => vorgaenge.loeseVonVorgang(a, `schaden:${schaden.id}`, "email", "x")],
      ["legeVorgangsDokumentAn", (a) => vorgaenge.legeVorgangsDokumentAn(a, `schaden:${schaden.id}`, { kategorie: "SONSTIGES" }, { name: "x.txt", inhalt: new TextEncoder().encode("x") })],
      ["loeseSchadenDokument", (a) => schaedenBezuege.loeseSchadenDokument(a, schaden.id, "x")],
      ["legeSchadenDokumentAn", (a) => schaedenBezuege.legeSchadenDokumentAn(a, schaden.id, {}, { name: "x.txt", inhalt: new TextEncoder().encode("x") })],
      ["verknuepfeSchadenBuchung", (a) => schaedenBezuege.verknuepfeSchadenBuchung(a, schaden.id, "x")],
      ["loeseSchadenBuchung", (a) => schaedenBezuege.loeseSchadenBuchung(a, schaden.id, "x")],
      ["legeSchadenBuchungAn", (a) => schaedenBezuege.legeSchadenBuchungAn(a, schaden.id, { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "1", datum: "2024-01-01" }, null)],
      ["legeSchadenAufgabeAn", (a) => schaedenBezuege.legeSchadenAufgabeAn(a, schaden.id, { titel: "X" })],
      ["fuegeSchadenFotosHinzu", (a) => schaedenFotos.fuegeSchadenFotosHinzu(a, schaden.id, [])],
      ["entferneSchadenFoto", (a) => schaedenFotos.entferneSchadenFoto(a, schadenFoto.id)],
      ["ladeSchadenFoto", (a) => schaedenFotos.ladeSchadenFoto(a, schaden.id, schadenFoto.id)],
      ["schadenFotoAngaben", (a) => schaedenFotos.schadenFotoAngaben(a, schaden.id, schadenFoto.id)],
      ["schadenSchreibenVorgaben", (a) => schaedenSchreiben.schadenSchreibenVorgaben(a, schaden.id)],
      ["erzeugeHandwerkerauftrag", (a) => schaedenSchreiben.erzeugeHandwerkerauftrag(a, schaden.id, { beschreibung: "x" })],
      ["erzeugeTerminankuendigung", (a) => schaedenSchreiben.erzeugeTerminankuendigung(a, schaden.id, { anlass: "x" })],
      // Paket „kuendigung“ (auch am eigenen Mietverhältnis: im Mieter-Bereich erscheint nichts davon)
      ["listeKuendigungen (eigenes)", (a) => kuendigungen.listeKuendigungen(a, b.mvA.id)],
      ["holeKuendigung", (a) => kuendigungen.holeKuendigung(a, kuendigung.id)],
      ["pruefeKuendigungsfrist (eigenes)", (a) => kuendigungen.pruefeKuendigungsfrist(a, b.mvA.id, KUENDIGUNG)],
      ["legeKuendigungAn (eigenes)", (a) => kuendigungen.legeKuendigungAn(a, b.mvA.id, KUENDIGUNG)],
      ["aendereKuendigung", (a) => kuendigungen.aendereKuendigung(a, kuendigung.id, 1, KUENDIGUNG)],
      ["loescheKuendigung", (a) => kuendigungen.loescheKuendigung(a, kuendigung.id)],
      ["setzeKuendigungsregeln (eigenes)", (a) => kuendigungen.setzeKuendigungsregeln(a, b.mvA.id, 1, {})],
      ["waehlbareKuendigungsDokumente (eigenes)", (a) => kuendigungen.waehlbareKuendigungsDokumente(a, b.mvA.id)],
      ["bestaetigeKuendigung", (a) => kuendigungAblauf.bestaetigeKuendigung(a, kuendigung.id, 1, {})],
      ["nimmKuendigungZurueck", (a) => kuendigungAblauf.nimmKuendigungZurueck(a, kuendigung.id, 1, {})],
      ["erzeugeKuendigungsbestaetigung", (a) => kuendigungAblauf.erzeugeKuendigungsbestaetigung(a, kuendigung.id, {})],
      ["holeAuszugAufgaben (eigenes)", (a) => auszugAufgaben.holeAuszugAufgaben(a, b.mvA.id)],
      ["legeAuszugAufgabenAn (eigenes)", (a) => auszugAufgaben.legeAuszugAufgabenAn(a, b.mvA.id, { aufgaben: [{ schritt: "TERMIN" }] })],
      ["listeAufhebungsvertraege (eigenes)", (a) => aufhebungsvertraege.listeAufhebungsvertraege(a, b.mvA.id)],
      ["holeAufhebungsvertrag", (a) => aufhebungsvertraege.holeAufhebungsvertrag(a, aufhebung.id)],
      ["legeAufhebungsvertragAn (eigenes)", (a) => aufhebungsvertraege.legeAufhebungsvertragAn(a, b.mvA.id)],
      ["aendereAufhebungsvertrag", (a) => aufhebungsvertraege.aendereAufhebungsvertrag(a, aufhebung.id, 1, {})],
      ["verwerfeAufhebungsvertrag", (a) => aufhebungsvertraege.verwerfeAufhebungsvertrag(a, aufhebung.id)],
      ["kopiereAufhebungsvertrag", (a) => aufhebungsvertraege.kopiereAufhebungsvertrag(a, aufhebung.id)],
      ["erzeugeAufhebungsvertrag", (a) => aufhebungsvertraege.erzeugeAufhebungsvertrag(a, aufhebung.id, 1)],
      ["uebernimmAufhebungsende", (a) => aufhebungsvertraege.uebernimmAufhebungsende(a, aufhebung.id, {})],
      ["ladeVertragsakte (eigenes)", (a) => vertragsakte.ladeVertragsakte(a, b.mvA.id)],
      // Paket „wissen“
      ["listeWissenArtikel", (a) => wissen.listeWissenArtikel(a)],
      ["holeWissenArtikel", (a) => wissen.holeWissenArtikel(a, "kaution")],
      ["listeWissenNotizen", (a) => wissen.listeWissenNotizen(a)],
      ["holeWissenNotiz", (a) => wissen.holeWissenNotiz(a, "x")],
      ["legeWissenNotizAn", (a) => wissen.legeWissenNotizAn(a, { titel: "X", text: "X" })],
      ["aendereWissenNotiz", (a) => wissen.aendereWissenNotiz(a, "x", 1, { titel: "X", text: "X" })],
      ["loescheWissenNotiz", (a) => wissen.loescheWissenNotiz(a, "x")],
      // Paket „eigentuemer“
      ["listeEigentuemer", (a) => eigentuemer.listeEigentuemer(a)],
      ["holeEigentuemer", (a) => eigentuemer.holeEigentuemer(a, eig.id)],
      ["holeEigentuemerSteuerId", (a) => eigentuemer.holeEigentuemerSteuerId(a, eig.id)],
      ["legeEigentuemerAn", (a) => eigentuemer.legeEigentuemerAn(a, { name: "X", anschrift: "X" })],
      ["aendereEigentuemer", (a) => eigentuemer.aendereEigentuemer(a, eig.id, 1, { name: "X", anschrift: "X" })],
      ["loescheEigentuemer", (a) => eigentuemer.loescheEigentuemer(a, eig.id)],
      ["zugaengeZumEigentuemer", (a) => eigentuemer.zugaengeZumEigentuemer(a, eig.id)],
      ["eigentuemerFilter", (a) => eigentum.eigentuemerFilter(a, eig.id)],
      ["holeEigentumAmOrt", (a) => eigentum.holeEigentumAmOrt(a, { wohnobjektId: b.objekt.id })],
      ["setzeEigentumsanteile", (a) => eigentum.setzeEigentumsanteile(a, { wohnobjektId: b.objekt.id }, "", [{ eigentuemerId: eig.id, anteil: "100" }])],
      // Paket „schreiben2“
      ["holeBankverbindungAmOrt", (a) => bankverbindung.holeBankverbindungAmOrt(a, { wohnobjektId: b.objekt.id })],
      ["setzeBankverbindungAmOrt", (a) => bankverbindung.setzeBankverbindungAmOrt(a, { wohnobjektId: b.objekt.id }, "0", { iban: "DE89370400440532013000" })],
      // Paket „Exposé“
      ["holeExpose", (a) => expose.holeExpose(a, b.wohnungA.id)],
      ["listeExposes", (a) => expose.listeExposes(a)],
      ["speichereExpose", (a) => expose.speichereExpose(a, b.wohnungA.id, 0, { ueberschrift: "X" })],
      ["fuegeExposeDateiHinzu", (a) => expose.fuegeExposeDateiHinzu(a, b.wohnungA.id, "FOTO", bild)],
      ["entferneExposeDatei", (a) => expose.entferneExposeDatei(a, b.wohnungA.id, exFoto.id)],
      ["erzeugeExposePdf", (a) => expose.erzeugeExposePdf(a, b.wohnungA.id)],
      ["listeEnergieausweise", (a) => energieausweise.listeEnergieausweise(a)],
      ["holeEnergieausweis", (a) => energieausweise.holeEnergieausweis(a, ea.id)],
      ["legeEnergieausweisAn", (a) => energieausweise.legeEnergieausweisAn(a, { wohnungId: b.wohnungB.id })],
      ["aendereEnergieausweis", (a) => energieausweise.aendereEnergieausweis(a, ea.id, 1, { art: "VERBRAUCH" })],
      ["loescheEnergieausweis", (a) => energieausweise.loescheEnergieausweis(a, ea.id)],
      // Paket „zugang“
      ["holeZugang", (a) => zugang.holeZugang(a, n.editor.email)],
      ["setzeZugang", (a) => zugang.setzeZugang(a, n.editor.email, 1, { eingeschraenkt: true })],
      ["zugaengeDesEigentuemers", (a) => zugang.zugaengeDesEigentuemers(a, eig.id)],
      ["personenMitZugriff", (a) => zugang.personenMitZugriff(a, b.objekt.id)],
      ["meinZugang", (a) => zugang.meinZugang(a)],
      // Paket „sicher“
      ["listeUnbestaetigteEmails", (a) => emailBestaetigung.listeUnbestaetigteEmails(a)],
      ["bestaetigeEmailAdresse", (a) => emailBestaetigung.bestaetigeEmailAdresse(a, "mieter", b.mieterA.id)],
      ["darfHausverwaltungAendern", (a) => hausverwaltungen.darfHausverwaltungAendern(a, hv.id)],
      // Paket „kaufrechner“
      ["legeKandidatAn", (a) => kaufkandidaten.legeKandidatAn(a, { name: "K", strasse: "W", plz: "12345", ort: "O" })],
      ["listeKaufkandidaten", (a) => kaufkandidaten.listeKaufkandidaten(a)],
      ["setzeKandidatStatus", (a) => kaufkandidaten.setzeKandidatStatus(a, kand.wohnobjekt.id, 1, { status: "BESICHTIGT" })],
      ["ladeVergleich", (a) => kaufkandidaten.ladeVergleich(a)],
      ["uebernimmInBestand", (a) => kaufkandidatenUebernahme.uebernimmInBestand(a, kand.wohnobjekt.id, 1, { szenarioId: kand.szenario.id, kaufdatum: "2025-01-01" })],
      ["abschreibungsVorschlaege", (a) => kaufkandidatenUebernahme.abschreibungsVorschlaege(a, kand.wohnobjekt.id)],
      ["holeRechenrahmen", (a) => szenarien.holeRechenrahmen(a, b.objekt.id)],
      ["listeSzenarien", (a) => szenarien.listeSzenarien(a)],
      ["holeSzenario", (a) => szenarien.holeSzenario(a, sz.id)],
      ["legeSzenarioAn", (a) => szenarien.legeSzenarioAn(a, { wohnobjektId: b.objekt.id, name: "X" })],
      ["aendereSzenario", (a) => szenarien.aendereSzenario(a, sz.id, 1, { name: "X" })],
      ["kopiereSzenario", (a) => szenarien.kopiereSzenario(a, sz.id)],
      ["loescheSzenario", (a) => szenarien.loescheSzenario(a, sz.id)],
      // Paket „kauf2“
      ["listeAuslesevorschlaege", (a) => auslesevorschlaege.listeAuslesevorschlaege(a)],
      ["holeAuslesevorschlag", (a) => auslesevorschlaege.holeAuslesevorschlag(a, exV.id)],
      ["legeExposeVorschlagAn", (a) => auslesevorschlaege.legeExposeVorschlagAn(a, { wohnobjektId: kand.wohnobjekt.id, daten: {} })],
      ["verwerfeAuslesevorschlag", (a) => auslesevorschlaege.verwerfeAuslesevorschlag(a, exV.id, 1)],
      ["starteExposeAuslesen", (a) => auslesevorschlaege.starteExposeAuslesen(a, kandDok.id)],
      ["starteVergleichsmieteVorschlag", (a) => auslesevorschlaege.starteVergleichsmieteVorschlag(a, spiegel.id, {})],
      ["holeExposePruefung", (a) => exposeUebernahme.holeExposePruefung(a, exV.id)],
      ["uebernimmExposeVorschlag", (a) => exposeUebernahme.uebernimmExposeVorschlag(a, exV.id, 1, { felder: ["kaufpreis"] })],
      ["holeVergleichsmietePruefung", (a) => vergleichsmieteUebernahme.holeVergleichsmietePruefung(a, vmV.id)],
      ["uebernimmVergleichsmieteVorschlag", (a) => vergleichsmieteUebernahme.uebernimmVergleichsmieteVorschlag(a, vmV.id, 1, { felder: ["spanne"], zielVersion: 1 })],
      ["setzeVergleichsmiete", (a) => vergleichsmiete.setzeVergleichsmiete(a, { wohnobjektId: b.objekt.id }, 1, { vergleichsmieteVon: "8", vergleichsmieteBis: "9" })],
      ["holeMieteImVergleich", (a) => vergleichsmiete.holeMieteImVergleich(a, b.wohnungA.id)],
      ["rufeAnzeigeAb", (a) => anzeigeAbruf.rufeAnzeigeAb(a, kand.wohnobjekt.id)],
      ["legeKandidatAusExposeAn", (a) => kandidatAusExpose.legeKandidatAusExposeAn(a, {}, datei)],
      // Paket „kauf3“
      ["holeSanierung", (a) => sanierung.holeSanierung(a, kid)],
      ["listeSanierungen", (a) => sanierung.listeSanierungen(a)],
      ["setzeBauteilZustand", (a) => sanierung.setzeBauteilZustand(a, kid, "dach", 0, { zustand: "GUT" })],
      ["listeRichtwerte", (a) => richtwerte.listeRichtwerte(a)],
      ["setzeRichtwert", (a) => richtwerte.setzeRichtwert(a, { bauteil: "bad", von: "1", bis: "2" })],
      ["holeUnterlagen", (a) => unterlagen.holeUnterlagen(a, kid)],
      // Paket „kaution“
      ["holeKaution", (a) => kaution.holeKaution(a, b.mvA.id)],
      ["holeKautionsbewegung", (a) => kaution.holeKautionsbewegung(a, kb.id)],
      ["listeKautionen", (a) => kaution.listeKautionen(a, {})],
      ["listeKautionsbewegungen", (a) => kaution.listeKautionsbewegungen(a, b.mvA.id)],
      ["setzeKautionsangaben", (a) => kaution.setzeKautionsangaben(a, b.mvA.id, "0", { anlage: "KAUTIONSKONTO" })],
      ["legeKautionsbewegungAn", (a) => kaution.legeKautionsbewegungAn(a, b.mvA.id, { art: "EINZAHLUNG", datum: "2024-01-02", betrag: "1" })],
      ["erfasseKautionszahlung", (a) => kaution.erfasseKautionszahlung(a, { mietverhaeltnisId: b.mvA.id, datum: new Date("2024-01-03"), betragCent: 1, richtung: "EINGANG" })],
      ["aendereKautionsbewegung", (a) => kaution.aendereKautionsbewegung(a, kb.id, 1, { datum: "2024-01-01", betrag: "2" })],
      ["loescheKautionsbewegung", (a) => kaution.loescheKautionsbewegung(a, kb.id)],
      ["vorschlaegeKautionsabrechnung", (a) => kautionAbrechnung.vorschlaegeKautionsabrechnung(a, b.mvA.id)],
      ["rechneKautionAb", (a) => kautionAbrechnung.rechneKautionAb(a, b.mvA.id, {})],
      // Paket „kaution2“
      ["markiereKautionErledigt", (a) => kautionErledigung.markiereKautionErledigt(a, b.mvA.id, { datum: "2024-02-01", grund: "bar" })],
      ["nimmKautionErledigtZurueck", (a) => kautionErledigung.nimmKautionErledigtZurueck(a, b.mvA.id)],
      ["abrechnungenZurMietzeit", (a) => versandMietzeit.abrechnungenZurMietzeit(a, b.mvA.id)],
      ["vorauszahlungsHinweise", (a) => versandMietzeit.vorauszahlungsHinweise(a, ["x"])],
      ["vorauszahlungsHinweiseMitBezug", (a) => versandMietzeit.vorauszahlungsHinweiseMitBezug(a, ["x"])],
      ["vorauszahlungsHinweiseZumImport", (a) => versandMietzeit.vorauszahlungsHinweiseZumImport(a, ["x"])],
      // Paket „mieterhoehung“
      ["holeMietanpassung", (a) => mietanpassung.holeMietanpassung(a, b.mvA.id)],
      ["setzeMietanpassung", (a) => mietanpassung.setzeMietanpassung(a, b.mvA.id, 0, { art: "STAFFELMIETE" })],
      ["legeStaffelnAn", (a) => mietanpassung.legeStaffelnAn(a, b.mvA.id, { staffeln: [{ gueltigAb: "2030-01-01", kaltmiete: "900" }] })],
      ["listeMieterhoehungen", (a) => mieterhoehungen.listeMieterhoehungen(a, b.mvA.id)],
      ["holeMieterhoehung", (a) => mieterhoehungen.holeMieterhoehung(a, me.id)],
      ["pruefeMieterhoehung", (a) => mieterhoehungen.pruefeMieterhoehung(a, b.mvA.id, {})],
      ["erstelleVerlangen", (a) => mieterhoehungen.erstelleVerlangen(a, b.mvA.id, { neueMiete: "900", begruendung: "MIETSPIEGEL" })],
      ["erstelleIndexerklaerung", (a) => mieterhoehungen.erstelleIndexerklaerung(a, b.mvA.id, { indexMonat: "2026-11", indexWert: "108", indexBasisjahr: "2020" })],
      ["vermerkeErhoehungVersand", (a) => mieterhoehungen.vermerkeErhoehungVersand(a, me.id, 1, { versendetAm: "2024-02-11", versandWeg: "POST" })],
      ["uebernimmMieterhoehung", (a) => mieterhoehungen.uebernimmMieterhoehung(a, me.id, 1, { zustimmungAm: "2024-03-01", gueltigAb: "2024-05-01", kaltmiete: "900" })],
      ["setzeErhoehungErgebnis", (a) => mieterhoehungen.setzeErhoehungErgebnis(a, me.id, 1, { ergebnis: "ZURUECKGEZOGEN", datum: "2024-03-01" })],
      ["nimmErhoehungErgebnisZurueck", (a) => mieterhoehungen.nimmErhoehungErgebnisZurueck(a, me.id, 1)],
      ["holeDaempfung", (a) => mietanpassung.holeDaempfung(a)],
      ["setzeDaempfung", (a) => mietanpassung.setzeDaempfung(a, { daempfungAb: "2027-01-01" })],
      ["listeMahnschreiben", (a) => mahnwesen.listeMahnschreiben(a, b.mvA.id)],
      ["holeMahnschreiben", (a) => mahnwesen.holeMahnschreiben(a, ms.id)],
      ["holeMahnStand", (a) => mahnwesen.holeMahnStand(a, b.mvA.id)],
      ["erstelleMahnschreiben", (a) => mahnwesen.erstelleMahnschreiben(a, b.mvA.id, { art: "ERINNERUNG" })],
      ["vermerkeVersand", (a) => mahnwesen.vermerkeVersand(a, ms.id, 1, { versendetAm: "2024-02-11", versandWeg: "POST" })],
      ["legeZaehlerstandMitFotoAn", (a) => zaehlerstandFoto.legeZaehlerstandMitFotoAn(a, za.id, { datum: "2024-01-05", stand: "2" }, bild)],
      ["aendereZaehlerstandMitFoto", (a) => zaehlerstandFoto.aendereZaehlerstandMitFoto(a, zs.id, 1, { datum: "2024-01-01", stand: "1" }, bild)],
      // Paket „schnell“
      ["kaufInhaltAmObjekt", (a) => kaufReiter.kaufInhaltAmObjekt(a, kid)],
      ["zaehleObjektReiter", (a) => objektReiter.zaehleObjektReiter(a, kid)],
      ["zaehleEinheitReiter", (a) => einheitReiter.zaehleEinheitReiter(a, b.wohnungA.id)],
      ["zaehleMietverhaeltnisReiter", (a) => mietverhaeltnisReiter.zaehleMietverhaeltnisReiter(a, b.mvA.id)],
      ["listeUnterlagenlisten", (a) => unterlagen.listeUnterlagenlisten(a)],
      ["setzeUnterlage", (a) => unterlagen.setzeUnterlage(a, kid, 0, { schluessel: "grundbuch", status: "LIEGT_VOR" })],
      ["listeBesichtigungen", (a) => besichtigungen.listeBesichtigungen(a)],
      ["holeBesichtigung", (a) => besichtigungen.holeBesichtigung(a, besich.id)],
      ["legeBesichtigungAn", (a) => besichtigungen.legeBesichtigungAn(a, kid, { datum: "2026-12-01" })],
      ["aendereBesichtigung", (a) => besichtigungen.aendereBesichtigung(a, besich.id, 1, { eindruck: "X" })],
      ["loescheBesichtigung", (a) => besichtigungen.loescheBesichtigung(a, besich.id)],
      ["fuegeBesichtigungsFotoHinzu", (a) => besichtigungAbschluss.fuegeBesichtigungsFotoHinzu(a, besich.id, "bad", bild)],
      ["entferneBesichtigungsFoto", (a) => besichtigungAbschluss.entferneBesichtigungsFoto(a, besich.id, exFoto.id)],
      ["schliesseBesichtigungAb", (a) => besichtigungAbschluss.schliesseBesichtigungAb(a, besich.id, 1, { bauteile: [] })],
      ["holeBestandSummen", (a) => bestandWirkung.holeBestandSummen(a)],
      ["erzeugeFinanzierungsuebersicht", (a) => finanzierungsuebersicht.erzeugeFinanzierungsuebersicht(a, sz.id, {})],
      ["starteSanierungsVorschlag", (a) => sanierungVorschlaege.starteSanierungsVorschlag(a, kandDok.id)],
      ["starteWegPruefung", (a) => sanierungVorschlaege.starteWegPruefung(a, protokoll.id)],
      ["legeSanierungsVorschlagAn", (a) => sanierungVorschlaege.legeSanierungsVorschlagAn(a, { wohnobjektId: kid, daten: { bauteile: [{ bauteil: "bad", zustand: "GUT", begruendung: "x", fundstelle: "x" }] } })],
      ["holeSanierungsPruefung", (a) => sanierungVorschlaege.holeSanierungsPruefung(a, saV.id)],
      ["uebernimmSanierungsVorschlag", (a) => sanierungVorschlaege.uebernimmSanierungsVorschlag(a, saV.id, 1, { bauteile: ["bad"], versionen: {} })],
      ["holeWegPruefung", (a) => sanierungVorschlaege.holeWegPruefung(a, wegV.id)],
      ["uebernimmWegPruefung", (a) => sanierungVorschlaege.uebernimmWegPruefung(a, wegV.id, 1, { funde: [] })],
      ["listeUnterlagenHinweise", (a) => unterlagenHinweise.listeUnterlagenHinweise(a)],
      ["holeUnterlagenHinweis", (a) => unterlagenHinweise.holeUnterlagenHinweis(a, hinweis.id)],
      ["setzeHinweisStatus", (a) => unterlagenHinweise.setzeHinweisStatus(a, hinweis.id, 1, { status: "GELESEN" })],
      ["uebernimmHinweisInSzenario", (a) => unterlagenHinweise.uebernimmHinweisInSzenario(a, hinweis.id, { szenarioId: kand.szenario.id, ziel: "sonstige", szenarioVersion: 1 })],
      ["importiereKontoauszug", (a) => kontoabgleich.importiereKontoauszug(a, { dateiname: "k.csv", inhalt: kDatei })],
      ["listeKontoimporte", (a) => kontoabgleich.listeKontoimporte(a)],
      ["holeKontoimport", (a) => kontoabgleich.holeKontoimport(a, kImport.id)],
      ["listeKontoVorschlaege", (a) => kontoabgleichPruefliste.listeKontoVorschlaege(a)],
      ["holeKontoumsatz", (a) => kontoabgleichPruefliste.holeKontoumsatz(a, kUmsatz.id)],
      ["fuehreRestschuldOhneBuchungNach", (a) => kontoabgleichRestschuld.fuehreRestschuldOhneBuchungNach(a, kUmsatz.id)],
      ["bestaetigeKontoVorschlag", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlag(a, kUmsatz.id, {})],
      ["bestaetigeKontoVorschlaege", (a) => kontoabgleichPruefliste.bestaetigeKontoVorschlaege(a, [kUmsatz.id], false)],
      ["verknuepfeKontoumsatz", (a) => kontoabgleichPruefliste.verknuepfeKontoumsatz(a, kUmsatz.id, {})],
      // Paket „abgleich“
      ["waehlbareBuchungen", (a) => kontoabgleichVerknuepfen.waehlbareBuchungen(a, kUmsatz.id)],
      ["berechneKontoVorschlaegeNeu", (a) => kontoabgleichNeuBerechnen.berechneKontoVorschlaegeNeu(a)],
      ["holeKontoZuordnung", (a) => kontoabgleichZuordnungen.holeKontoZuordnung(a, kZuordnung.id)],
      ["kontoStandZuBuchungen", (a) => buchungen.kontoStandZuBuchungen(a, [])],
      ["uebergeheKontoumsatz", (a) => kontoabgleichPruefliste.uebergeheKontoumsatz(a, kUmsatz.id, {})],
      // Paket „konto3“
      ["nimmKontoumsatzZurueck", (a) => kontoabgleichZuruecknehmen.nimmKontoumsatzZurueck(a, kUmsatz.id)],
      ["planeKontoumsatzZuruecknehmen", (a) => kontoabgleichZuruecknehmen.planeKontoumsatzZuruecknehmen(a, kUmsatz.id)],
      ["listeKontoZuordnungen", (a) => kontoabgleichZuordnungen.listeKontoZuordnungen(a)],
      ["legeKontoZuordnungAn", (a) => kontoabgleichZuordnungen.legeKontoZuordnungAn(a, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "2" })],
      ["loescheKontoZuordnung", (a) => kontoabgleichZuordnungen.loescheKontoZuordnung(a, kZuordnung.id)],
      ["listeKontoRegeln", (a) => kontoabgleichZuordnungen.listeKontoRegeln(a)],
      ["legeKontoRegelAn", (a) => kontoabgleichZuordnungen.legeKontoRegelAn(a, { art: "STICHWORT", wert: "Habenzins" })],
      ["loescheKontoRegel", (a) => kontoabgleichZuordnungen.loescheKontoRegel(a, kRegel.id)],
      // Paket „aufteilen“
      ["pruefeKontoAufteilung", (a) => kontoabgleichAufteilen.pruefeKontoAufteilung(a, kUmsatz.id, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "1" }, { wohnungId: b.wohnungB.id, betrag: "1" }] })],
      ["teileKontoumsatzAuf", (a) => kontoabgleichAufteilen.teileKontoumsatzAuf(a, kUmsatz.id, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "1" }, { wohnungId: b.wohnungB.id, betrag: "1" }] })],
      ["ladeAufteilGrundlagen", (a) => kontoabgleichAufteilen.ladeAufteilGrundlagen(a, [2026])],
      ["aendereKontoAufteilung", (a) => kontoabgleichAufteilen.aendereKontoAufteilung(a, kZuordnung.id, { kategorie: "GRUNDSTEUER", regel: "GLEICH" })],
    ];
    return { m, aufrufe };
  }

  /** Ruft alle auf; liefert die Aufrufe, die nicht mit VerbotenFehler (403) abgelehnt wurden. */
  async function durchgelassen(akteur: Akteur, aufrufe: Aufruf[]): Promise<string[]> {
    const liste: string[] = [];
    for (const [name, aufruf] of aufrufe) {
      const fehler = await aufruf(akteur).then(
        () => null,
        (e: unknown) => e,
      );
      if (!(fehler instanceof VerbotenFehler)) liste.push(`${name}: ${String(fehler)}`);
    }
    return liste;
  }

  it("jeder Dienst lehnt Rolle MIETER mit 403 ab", async () => {
    const { m, aufrufe } = await aufbau();
    const vorher = await db.auditLog.count();
    expect(await durchgelassen(m, aufrufe)).toEqual([]);
    expect(await db.auditLog.count()).toBe(vorher);
    expect(await db.mieterZugang.count({ where: { gesperrtAm: null } })).toBe(1);
  });

  it("schreibende Dienste lehnen Betrachter und READ-Key (auch eines Admins) mit 403 ab, ohne AuditLog-Eintrag", async () => {
    const { aufrufe } = await aufbau();
    const schreibend = aufrufe.filter(([name]) => SCHREIBEND.test(name));
    expect(schreibend.length).toBeGreaterThan(80);
    const readKey: Akteur = { art: "key", nutzer: n.admin.sitzung.nutzer, scope: "READ", keyPraefix: "test" };
    // Eigene API-Keys darf jede Sitzung der Verwaltung anlegen und widerrufen (Scope höchstens wie die Rolle);
    // ein Key selbst darf das nie — deshalb nur für den READ-Key geprüft.
    // Paket „erinnerungen“: Eigene Einstellungen, Geräte und Probemitteilung darf jede Sitzung der Verwaltung (auch
    // Betrachter, nur für sich selbst); ein Key nie.
    const eigeneKeys = new Set(["legeApiKeyAn", "widerrufeApiKey", "speichereErinnerungsEinstellungen", "entferneGeraet", "sendeProbemitteilung", "aktualisiereMeineErinnerungen", "aktualisiereMeineErinnerungenVorgemerkt", "speicherePersoenliches"]);
    const vorher = await db.auditLog.count();
    expect(await durchgelassen(n.viewer.sitzung, schreibend.filter(([name]) => !eigeneKeys.has(name)))).toEqual([]);
    expect(await durchgelassen(readKey, schreibend)).toEqual([]);
    expect(await db.auditLog.count()).toBe(vorher);
    expect(await db.mieterZugang.count({ where: { gesperrtAm: null } })).toBe(1);
  });
});

// Vollständigkeit: Jede exportierte Funktion der Dienste steht oben in einem Aufruf (`modul.name(`) oder hier
// als begründete Ausnahme. Läuft ohne Datenbank (liest nur Quelltext).
const DIENSTE = join(process.cwd(), "src/server/dienste");

/** Ganze Dateien ohne Dienstfunktionen (kein Akteur, kein Zugriff von außen). */
const AUSNAHME_DATEIEN: Record<string, string> = {
  "test-hilfe.ts": "Testhilfe",
  "mieter-test-hilfe.ts": "Testhilfe",
  "finanz-test-hilfe.ts": "Testhilfe",
  "sicht-test-hilfe.ts": "Testhilfe",
  "test-pdf.ts": "Testhilfe",
  "interessenten-test-hilfe.ts": "Testhilfe",
  "schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "dokument-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "finanz-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "steuer-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "mieterhoehung-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "zaehler-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "uebergabe-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "expose-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "audit-filter.ts": "reine Filter-/Anzeigefunktionen, Zugriff prüft audit-ansicht.ts",
  "interessenten-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "neuvermietungen-schemata.ts": "reine Eingabeprüfung (zod) und Filter, kein Datenzugriff",
  "interessenten-filter.ts": "reine Filterfunktionen; Zugriff und Bereich prüft interessenten.ts",
  "interessentenportal.ts": "öffentlicher Weg der Interessenten ohne Akteur (nur mit gültigem Token), eigener Test interessentenportal.db.test.ts",
  "schaeden-schemata.ts": "reine Eingabeprüfung (zod), kein Datenzugriff",
  "schaeden-filter.ts": "reine Filterfunktionen, Zugriff prüft schaeden.ts",
  "mieterportal-schaeden.ts": "Mieterportal: für Mieter bestimmt, eigener Test mieterportal-schaeden.db.test.ts",
  "mieterportal-mitteilungen.ts": "Mieterportal: für Mieter bestimmt, eigener Test mieterportal-mitteilungen.db.test.ts",
  "aufgaben-filter.ts": "reine Filterfunktionen, Zugriff prüft aufgaben.ts",
  "buchung-filter.ts": "reine Filterfunktionen, Zugriff prüft buchungen.ts",
  "finanz-ort.ts": "Ort lesen/prüfen innerhalb der Finanz-Dienste, die vorher den Zugriff prüfen",
  "expose-pdf-daten.ts": "Bilder und Angaben fürs Exposé-PDF; nur aus erzeugeExposePdf (prüft vorher die Rechte)",
  "gemeinsam.ts": "allgemeine Prüfhilfen (Version, Löschbarkeit) für die Dienste",
  "blatt.ts": "reine Hilfen zum Blättern (skip/take, Zählung, Seitenlage); den Zugriff prüfen die Dienste",
  "nutzer-regeln.ts": "reine Regeln, Zugriff prüft nutzer.ts",
  "uebergabe-gemeinsam.ts": "Hilfen innerhalb der Übergabe-Dienste (Sperre, Entwurf, Aufräumen), die vorher den Zugriff prüfen",
  "mieterportal.ts": "Mieterportal: für Mieter bestimmt, eigener Test mieterportal.db.test.ts",
  "mieterportal-uebergaben.ts": "Mieterportal: für Mieter bestimmt, eigener Test mieterportal.db.test.ts",
  "mieterportal-mietkonto.ts": "Mieterportal: für Mieter bestimmt (nur eigenes, nur mit Freigabe), Test mietkonto.db.test.ts",
  "konto.ts": "eigenes Konto (Passwort, zweiter Faktor) – auch für Mieter erlaubt, Tests in mieter-zweiter-faktor.db.test.ts",
  "nebenkosten-gemeinsam.ts": "Hilfen innerhalb der Nebenkosten-Dienste (Version, Ergebnis, Plan), die vorher die Rechte prüfen",
  "nebenkosten-kontext.ts": "Ladehilfen der Nebenkosten-Dienste (ohne Akteur), nach der Rechteprüfung aufgerufen",
  "nebenkosten-plan.ts": "Rechenhilfen der Nebenkosten-Dienste (ohne Akteur), nach der Rechteprüfung aufgerufen",
  "nebenkosten-aufstellung.ts": "Paket „schreiben2“: reine Umformung des geprüft geladenen Stands (holeNebenkostenStand)",
  "schreiben-ablage.ts": "Paket „kaution“: Ablage eines Schreibens und Briefdaten, nur aus den geprüften Diensten (rechneKautionAb, erstelleMahnschreiben)",
};

/** Einzelne exportierte Funktionen, die keine eigenständigen Dienstfunktionen sind. */
const AUSNAHME_FUNKTIONEN: Record<string, string> = {
  "unterschrift-einsetzen.ts:unterschriftEinsetzer": "liefert nur den Einsetzer; beim Laden des Bilds prüft er alles selbst (Test unterschriftsbild.db.test.ts)",
  "unterschrift-einsetzen.ts:einsetzerAusFormular": "liest nur Haken und Id aus dem Formular (siehe unterschriftEinsetzer)",
  "unterschrift-einsetzen.ts:einsetzerAusWerten": "liest nur Haken und Id aus den Werten (siehe unterschriftEinsetzer)",
  "wissen.ts:darfWissenNotizen": "reine Rechte-Abfrage für die Knöpfe",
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
  "kaution.ts:legeBewegungAnInTx": "Transaktionshilfe von legeKautionsbewegungAn, erfasseKautionszahlung und rechneKautionAb (bereits geprüft)",
  "zaehlerstaende.ts:leseFotoVerweis": "reine Eingabeprüfung (dokumentId)",
  "zaehlerstaende.ts:pruefeFoto": "Transaktionshilfe der geprüften Zählerstand-Dienste",
  "zaehlerstaende.ts:legeZaehlerstandAnInTx": "Transaktionshilfe von legeZaehlerstandAn und legeZaehlerstandMitFotoAn (bereits geprüft)",
  "zaehlerstaende.ts:aendereZaehlerstandInTx": "Transaktionshilfe von aendereZaehlerstand und aendereZaehlerstandMitFoto (prüft Ort und Recht selbst)",
  "beleg-buchung.ts:mitAbgelegterDatei": "Ablagehilfe (Paket „kaution“ exportiert) der geprüften Dienste mit Datei",
  "ohne-abschreibung.ts:pruefeOhneAbschreibung": "Transaktionshilfe von setzeOhneAbschreibung und aendereWohnung (bereits geprüft)",
  "ohne-abschreibung.ts:setzeOhneAbschreibungZurueck": "Transaktionshilfe von legeAbschreibungAn und uebernimmInBestand (bereits geprüft)",
  "belege.ts:exportUmfang": "reine Rechnung über eine bereits geladene (geprüfte) Mappe",
  "auslesevorschlaege.ts:legeKiVorschlagAn": "Transaktionshilfe der geprüften KI-Anstöße (starteKi, Sanierung/WEG-Prüfung)",
  "belegung.ts:pruefeBelegung": "Transaktionshilfe der geprüften Dienste (Mietverhältnisse, Selbstnutzungen)",
  "mietstufen.ts:fuehreMieteNach": "Transaktionshilfe der geprüften Dienste (Stufen, Mietverhältnis): Felder = heute gültige Stufe",
  "mietstufen.ts:fuehreAlleMietenNach": "Worker (Stufen ab heute nachführen), kein Akteur; AuditLog als SYSTEM",
  "mietstufen.ts:gleicheStufenMitMietverhaeltnisAb": "Transaktionshilfe von legeMietverhaeltnisAn/aendereMietverhaeltnis (bereits geprüft)",
  "abrechnungs-posten.ts:gleichePostenAb": "läuft in der Transaktion von aendereAbrechnung (bereits geprüft)",
  "abrechnungs-posten.ts:angabenAus": "reine Umformung der Posten-Angaben (Paket „nebenkosten“)",
  "mietstufen.ts:legeStufeInTx": "Transaktionshilfe von legeMietstufeAn und uebernimmNeueVorauszahlung (geprüft)",
  "nebenkosten-stand.ts:kostenVorschlaege": "Ladehilfe von holeNebenkostenStand/uebernimmKosten (geprüft)",
  "hauskosten.ts:hauskostenAusFormular": "reine Umformung der Formulardaten",
  "api-keys.ts:pruefeApiKey": "Anmeldung per Key: erzeugt erst den Akteur",
  "api-keys.ts:akteurAusApiKeyId": "Einlösen einer Upload-Adresse: erzeugt erst den Akteur aus dem Key der Anforderung",
  "upload-adressen.ts:loeseUploadAdresseEin":
    "Einlösen per Token ohne Akteur; der Akteur wird aus dem Key der Anforderung neu aufgebaut, die Dienste prüfen erneut (Test upload-adressen.db.test.ts)",
  "anzeige-abruf.ts:setzeAnzeigeAbrufer": "nur für Tests (ersetzt den Abruf), kein Akteur",
  "audit-ansicht.ts:vergissFilterAuswahl": "nur für Tests (vergisst die gemerkte Filterauswahl), kein Akteur",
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
  "eingang.ts:verlangeEingang": "die Rechteprüfung des Eingangs selbst (über die Eingangs-Dienste oben geprüft)",
  "eingang-zuordnen.ts:mitEingangsDatei": "Transaktionshilfe von ordneEingangZu und bucheEingangAlsBeleg (geprüft); prüft den eigenen Eingang selbst",
  "eingang-zuordnen.ts:pruefeZuschnitt": "prüft nur die Datei eines Zuschnitts (Rechte am Eintrag prüft der Aufrufer)",
  "eingang.ts:sperreEigenenEintrag": "Transaktionshilfe von ordneEingangZu und bucheEingangAlsBeleg (geprüft)",
  "dokumente.ts:verlangeDokumentImBereich": "Bereichsprüfung (Paket „zugang“) innerhalb der geprüften Dienste",
  "dokumente.ts:pruefeNeuesDokument": "reine Eingabeprüfung",
  "dokumente.ts:erzeugeDokument": "Transaktionshilfe der geprüften Dienste (legeDokumentAn, Eingang, E-Mail)",
  "dokument-ablage.ts:raeumeDateiAuf": "Aufräumen verwaister Dateien, kein Akteur",
  "dokumente.ts:loescheDokumentInTx": "Transaktionshilfe von loescheDokument (bereits geprüft)",
  "dokument-verweise.ts:belegVerweisText": "reine Textbildung aus bereits geprüften Zahlen",
  "dokumente.ts:legeEmailAnhangAb": "nur aus ordneEmailZu bzw. dem E-Mail-Abruf des Workers",
  "eingang.ts:darfEingang": "reine Rechte-Abfrage für die Navigation",
  "eingang.ts:zaehleEingang": "liefert für Unberechtigte null statt 403 (Zähler in der Navigation)",
  "eingang.ts:raeumeEingangAuf": "Aufräumjob des Workers, kein Akteur",
  "email-regeln.ts:leseZiel": "reine Eingabeprüfung",
  "emails.ts:emailBedingung": "reine Filterfunktion",
  "emails.ts:gleicheAnhangVorgangAn": "Transaktionshilfe von ordneEmailZu (bereits geprüft)",
  "emails.ts:verknuepfeMitAufgabeInTx": "Transaktionshilfe von legeAufgabeAn (bereits geprüft); prüft das Recht an der E-Mail selbst",
  "emails.ts:haengeAnhaengeUm": "Transaktionshilfe von ordneEmailZu (bereits geprüft)",
  "gmail-verbindung.ts:callbackAdresse": "reine Adressbildung",
  "gmail-verbindung.ts:istSendenZweck": "liest nur den Zweck aus dem eigenen OAuth-Cookie",
  "kontakte.ts:leseKontaktZiel": "reine Eingabeprüfung",
  "mieter-zugang.ts:raeumeEinladungenAuf": "Aufräumen im Worker, kein Akteur (Test in mieteradresse.db.test.ts)",
  "mieter-zugang.ts:adresseFuerMieterGesperrt": "Prüfung bei Anmeldung/Einladung, kein Akteur",
  "mieter-zugang.ts:einladungTrifftFremdes": "Prüfung beim Einlösen eines Links, kein Akteur (Test in sicht-positiv.db.test.ts)",
  "rechtliches.ts:oeffentlicheAngaben":
    "öffentliche Rechtsseiten ohne Anmeldung: nur lesend, nur die dort veröffentlichten Felder (Test rechtliches.db.test.ts)",
  "uebergabe-dateien.ts:pruefeFoto": "reine Dateiprüfung",
  "uebergabe-pdf.ts:setzeProtokollPdf": "Hilfe von schliesseUebergabeAb (bereits geprüft)",
  "uebergabe-pdf.ts:legeProtokollPdfAb": "Transaktionshilfe von schliesseUebergabeAb/erzeugeUebergabePdf (bereits geprüft)",
  "vertraege.ts:leseVertragsOrt": "reine Eingabeprüfung",
  "vertraege.ts:vertragsOrtVon": "reine Umformung",
  "vertraege.ts:leseVertragsFilter": "reine Eingabeprüfung",
  "zaehlerstaende.ts:sperreZaehler": "Transaktionshilfe",
  "zugang.ts:schreibeZugang": "Transaktionshilfe von setzeZugang und ladeEin (nur ADMIN, geprüft)",
  "kaution.ts:erfasseKautionszahlungInTx": "Transaktionshilfe von erfasseKautionszahlung und dem Kontoabgleich (beide prüfen vorher den Ort)",
  "kaution.ts:loescheKautionsbewegungInTx": "Transaktionshilfe von loescheKautionsbewegung und dem Zurücknehmen im Kontoabgleich (beide prüfen vorher)",
  "mietkonto-schreiben.ts:bucheMietzahlungInTx": "Transaktionshilfe von erfasseMietzahlung und dem Kontoabgleich (beide prüfen vorher)",
  "mietverhaeltnisse.ts:setzeMietendeInTx": "Transaktionshilfe von beendeMietverhaeltnis, Kündigung und Aufhebungsvertrag (alle prüfen vorher den Ort)",
  "aufgaben.ts:legeAufgabeAnInTx": "Transaktionshilfe von legeAufgabeAn und legeAuszugAufgabenAn (beide prüfen vorher den Ort)",
  "aufgaben-erledigen.ts:erledigeAppAufgabenInTx": "Transaktionshilfe der Dienste zu Wohnungsgeber, Kaution, Übergabe und Abrechnung (alle prüfen vorher den Ort)",
  "kaution.ts:erledigeKautionsAufgabeInTx": "Transaktionshilfe der Kautionsdienste (alle prüfen vorher den Ort)",
};

/** Exportierte Funktionen einer Datei (`export [async] function name` und `export const name = [async] (`). */
function exportierteFunktionen(quelltext: string): string[] {
  const muster = /^export (?:async )?function\s+(\w+)|^export const (\w+)\s*=\s*(?:async\s*)?(?:\(|function)/gm;
  return [...quelltext.matchAll(muster)].map((t) => t[1] ?? t[2]);
}

describe("Rechte-Test vollständig", () => {
  const dateien = readdirSync(DIENSTE).filter((d) => d.endsWith(".ts") && !d.endsWith(".test.ts"));
  const test = readFileSync(join(DIENSTE, "mieter-rechte.db.test.ts"), "utf8");

  it("jede exportierte Funktion der Dienste steht im Rechte-Test oder in einer begründeten Ausnahme", () => {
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
      if (!dateien.includes(datei) || !exportierteFunktionen(readFileSync(join(DIENSTE, datei), "utf8")).includes(name)) {
        veraltet.push(schluessel);
      }
    }
    expect(veraltet).toEqual([]);
  });

  it("erkennt exportierte Funktionen", () => {
    const beispiel = "export async function a(x) {}\nexport function b() {}\nexport const c = async (x) => x;\nexport const D = 1;\nfunction e() {}";
    expect(exportierteFunktionen(beispiel)).toEqual(["a", "b", "c"]);
  });
});
