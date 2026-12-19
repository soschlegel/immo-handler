// Datenbank-Test: Jeder Dienst des Verwaltungsbereichs lehnt Mieter ab (403), mit echten Ids eines anderen
// Mietverhältnisses. Neue Dienste hier ergänzen.

import { describe, expect, it } from "vitest";
import { VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import * as abrechnungGrundsteuer from "./abrechnung-grundsteuer";
import * as abrechnungKi from "./abrechnung-ki";
import * as abrechnungen from "./abrechnungen";
import * as apiKeys from "./api-keys";
import * as auditAnsicht from "./audit-ansicht";
import * as aufgaben from "./aufgaben";
import * as buchungen from "./buchungen";
import * as darlehen from "./darlehen";
import * as dokumente from "./dokumente";
import * as eingang from "./eingang";
import * as emailRegeln from "./email-regeln";
import * as emails from "./emails";
import * as finanzAuswahl from "./finanz-auswahl";
import * as gmailVerbindung from "./gmail-verbindung";
import * as grundsteuer from "./grundsteuer";
import * as hausverwaltungen from "./hausverwaltungen";
import * as kiEndpunkte from "./ki-endpunkte";
import * as kontakte from "./kontakte";
import { mitFrischenBegrenzungen, zugangFuer, zweiMietverhaeltnisse } from "./mieter-test-hilfe";
import * as mietvertraege from "./mietvertraege";
import * as mieterZugang from "./mieter-zugang";
import * as mietverhaeltnisse from "./mietverhaeltnisse";
import * as nutzer from "./nutzer";
import * as steuerReport from "./steuer-report";
import * as suche from "./suche";
import * as uebergabeAnsicht from "./uebergabe-ansicht";
import * as uebergabeDateien from "./uebergabe-dateien";
import * as uebergabePdf from "./uebergabe-pdf";
import * as uebergabeprotokolle from "./uebergabeprotokolle";
import { hatTestDatenbank } from "./test-hilfe";
import * as uebersicht from "./uebersicht";
import * as vermieterangaben from "./vermieterangaben";
import * as vertraege from "./vertraege";
import * as wohnobjekte from "./wohnobjekte";
import * as wohnungen from "./wohnungen";
import * as zaehler from "./zaehler";
import * as zaehlerstaende from "./zaehlerstaende";

describe.skipIf(!hatTestDatenbank)("Mieter in den Diensten der Verwaltung (Datenbank)", () => {
  const n = mitNutzern();
  mitFrischenBegrenzungen();

  it("jeder Dienst lehnt Rolle MIETER mit 403 ab", async () => {
    const b = await zweiMietverhaeltnisse(n.admin.sitzung);
    const hv = await hausverwaltungen.legeHausverwaltungAn(n.admin.sitzung, { name: "HV" });
    const nk = await abrechnungen.legeAbrechnungAn(n.admin.sitzung, b.wohnungB.id, { art: "NEBENKOSTEN", jahr: 2024, mietverhaeltnisId: b.mvB.id });
    const kontakt = await kontakte.legeKontaktAn(n.admin.sitzung, { rolle: "HAUSMEISTER", name: "H", wohnobjektId: b.objekt.id });
    const dl = await darlehen.legeDarlehenAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, bank: "Bank", betrag: "1000" });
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
    const { akteur: m } = await zugangFuer(n.admin.sitzung, b.mieterA.id);
    const eigene = { art: "mietverhaeltnis" as const, id: b.mvA.id };
    const datei = { name: "x.txt", inhalt: new TextEncoder().encode("hallo") };

    const aufrufe: [string, (a: Akteur) => Promise<unknown>][] = [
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
      ["listeWohnungen", (a) => wohnungen.listeWohnungen(a)],
      ["holeWohnung", (a) => wohnungen.holeWohnung(a, b.wohnungA.id)],
      ["legeWohnungAn", (a) => wohnungen.legeWohnungAn(a, b.objekt.id, { bezeichnung: "X" })],
      ["aendereWohnung", (a) => wohnungen.aendereWohnung(a, b.wohnungA.id, 1, { bezeichnung: "X" })],
      ["loescheWohnung", (a) => wohnungen.loescheWohnung(a, b.wohnungA.id)],
      ["listeMietverhaeltnisse", (a) => mietverhaeltnisse.listeMietverhaeltnisse(a)],
      ["holeMietverhaeltnis (eigenes)", (a) => mietverhaeltnisse.holeMietverhaeltnis(a, b.mvA.id)],
      ["holeMietverhaeltnis (fremdes)", (a) => mietverhaeltnisse.holeMietverhaeltnis(a, b.mvB.id)],
      ["legeMietverhaeltnisAn", (a) => mietverhaeltnisse.legeMietverhaeltnisAn(a, b.wohnungA.id, {})],
      ["aendereMietverhaeltnis", (a) => mietverhaeltnisse.aendereMietverhaeltnis(a, b.mvA.id, 1, {})],
      ["beendeMietverhaeltnis", (a) => mietverhaeltnisse.beendeMietverhaeltnis(a, b.mvA.id, 1, { ende: "2025-01-01" })],
      ["loescheMietverhaeltnis", (a) => mietverhaeltnisse.loescheMietverhaeltnis(a, b.mvB.id)],
      ["listeKontakte", (a) => kontakte.listeKontakte(a, { art: "wohnobjekt", id: b.objekt.id })],
      ["holeKontakt", (a) => kontakte.holeKontakt(a, kontakt.id)],
      ["legeKontaktAn", (a) => kontakte.legeKontaktAn(a, { rolle: "HAUSMEISTER", name: "X", wohnobjektId: b.objekt.id })],
      ["aendereKontakt", (a) => kontakte.aendereKontakt(a, kontakt.id, 1, { rolle: "HAUSMEISTER", name: "X" })],
      ["loescheKontakt", (a) => kontakte.loescheKontakt(a, kontakt.id)],
      ["listeDokumente", (a) => dokumente.listeDokumente(a, eigene)],
      ["holeDokument", (a) => dokumente.holeDokument(a, "x")],
      ["legeDokumentAn", (a) => dokumente.legeDokumentAn(a, { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id }, datei)],
      ["aendereDokument", (a) => dokumente.aendereDokument(a, "x", 1, { titel: "x", kategorie: "SONSTIGES" })],
      ["loescheDokument", (a) => dokumente.loescheDokument(a, "x")],
      ["ladeDokumentDatei", (a) => dokumente.ladeDokumentDatei(a, "x")],
      ["sendeDokumentAnKi", (a) => dokumente.sendeDokumentAnKi(a, "x")],
      ["listeOrte", (a) => dokumente.listeOrte(a)],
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
      ["listeRegeln", (a) => emailRegeln.listeRegeln(a)],
      ["legeRegelAn", (a) => emailRegeln.legeRegelAn(a, { muster: "x@example.com" })],
      ["loescheRegel", (a) => emailRegeln.loescheRegel(a, "unbekannt")],
      ["gmailZustand", (a) => gmailVerbindung.gmailZustand(a)],
      ["trenneGmailVerbindung", (a) => gmailVerbindung.trenneGmailVerbindung(a, "unbekannt")],
      ["setzeImportzeitraum", (a) => gmailVerbindung.setzeImportzeitraum(a, "unbekannt", 1, "12")],
      ["stosseGmailAbrufAn", (a) => gmailVerbindung.stosseGmailAbrufAn(a, "unbekannt")],
      ["listePersonen", (a) => nutzer.listePersonen(a)],
      ["ladeEin", (a) => nutzer.ladeEin(a, { email: "x@example.com", rolle: "ADMIN" })],
      ["aendereRolle", (a) => nutzer.aendereRolle(a, { email: n.viewer.email, rolle: "ADMIN" })],
      ["sperreAus", (a) => nutzer.sperreAus(a, { email: n.viewer.email })],
      ["listeZugaenge", (a) => mieterZugang.listeZugaenge(a, b.mvA.id)],
      ["erzeugeMieterEinladung", (a) => mieterZugang.erzeugeMieterEinladung(a, b.mieterB.id)],
      ["sperreMieterZugang", (a) => mieterZugang.sperreMieterZugang(a, b.mieterA.id)],
      ["entsperreMieterZugang", (a) => mieterZugang.entsperreMieterZugang(a, b.mieterA.id)],
      ["entferneMieterZugang", (a) => mieterZugang.entferneMieterZugang(a, b.mieterA.id)],
      ["listeDarlehen", (a) => darlehen.listeDarlehen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeDarlehen", (a) => darlehen.holeDarlehen(a, dl.id)],
      ["legeDarlehenAn", (a) => darlehen.legeDarlehenAn(a, { wohnungId: b.wohnungA.id, bank: "X", betrag: "1" })],
      ["aendereDarlehen", (a) => darlehen.aendereDarlehen(a, dl.id, 1, { bank: "X", betrag: "1" })],
      ["loescheDarlehen", (a) => darlehen.loescheDarlehen(a, dl.id)],
      ["listeGrundsteuer", (a) => grundsteuer.listeGrundsteuer(a, { wohnungId: b.wohnungA.id })],
      ["holeGrundsteuer", (a) => grundsteuer.holeGrundsteuer(a, gs.id)],
      ["legeGrundsteuerAn", (a) => grundsteuer.legeGrundsteuerAn(a, { wohnungId: b.wohnungA.id, jahr: "2025", betrag: "1" })],
      ["aendereGrundsteuer", (a) => grundsteuer.aendereGrundsteuer(a, gs.id, 1, { jahr: "2024", betrag: "1" })],
      ["loescheGrundsteuer", (a) => grundsteuer.loescheGrundsteuer(a, gs.id)],
      ["listeBuchungen", (a) => buchungen.listeBuchungen(a, { ort: { art: "wohnung", id: b.wohnungA.id } })],
      ["holeBuchung", (a) => buchungen.holeBuchung(a, bu.id)],
      ["legeBuchungAn", (a) => buchungen.legeBuchungAn(a, { ...buchungDaten, wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id })],
      ["aendereBuchung", (a) => buchungen.aendereBuchung(a, bu.id, 1, buchungDaten)],
      ["loescheBuchung", (a) => buchungen.loescheBuchung(a, bu.id)],
      ["finanzAuswahl", (a) => finanzAuswahl.finanzAuswahl(a)],
      ["ladeSteuerReport", (a) => steuerReport.ladeSteuerReport(a, 2024)],
      ["finanzJahre", (a) => steuerReport.finanzJahre(a, new Date())],
      [
        "erzeugeMieterEinladung (zweiten Faktor entfernen)",
        (a) => mieterZugang.erzeugeMieterEinladung(a, b.mieterA.id, { zweitenFaktorEntfernen: true }),
      ],
      ["legeInEingangAb", (a) => eingang.legeInEingangAb(a, [datei], { titel: "x" })],
      ["listeEingang", (a) => eingang.listeEingang(a)],
      ["ladeEingangsDatei", (a) => eingang.ladeEingangsDatei(a, "x")],
      ["ordneEingangZu", (a) => eingang.ordneEingangZu(a, "x", { kategorie: "SONSTIGES", mietverhaeltnisId: b.mvA.id })],
      ["verwerfeEingang", (a) => eingang.verwerfeEingang(a, "x")],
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
      ["loescheVertrag", (a) => vertraege.loescheVertrag(a, ve.id)],
      ["grundsteuerVorschlag", (a) => abrechnungGrundsteuer.grundsteuerVorschlag(a, nk.id)],
      ["uebernimmGrundsteuer", (a) => abrechnungGrundsteuer.uebernimmGrundsteuer(a, nk.id, 1)],
      ["listeDokumenteGefiltert", (a) => dokumente.listeDokumenteGefiltert(a, { ort: eigene })],
      ["suche", (a) => suche.suche(a, { q: "Erika" })],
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
      ["entferneUebergabeFoto", (a) => uebergabeDateien.entferneUebergabeFoto(a, uf.foto.id)],
      ["setzeUnterschrift", (a) => uebergabeDateien.setzeUnterschrift(a, up.id, 1, { rolle: "mieter", name: "X", bild: null })],
      ["ladeUebergabeFoto", (a) => uebergabeDateien.ladeUebergabeFoto(a, up.id, uf.foto.id)],
      ["ladeUebergabeUnterschrift", (a) => uebergabeDateien.ladeUebergabeUnterschrift(a, up.id, "mieter")],
      ["erzeugeUebergabePdf", (a) => uebergabePdf.erzeugeUebergabePdf(a, up.id)],
      ["vermieterZustand", (a) => vermieterangaben.vermieterZustand(a)],
      ["listeVermieterangaben", (a) => vermieterangaben.listeVermieterangaben(a)],
      ["legeVermieterangabenAn", (a) => vermieterangaben.legeVermieterangabenAn(a, { name: "X", anschrift: "X", wohnobjektId: b.objekt.id })],
      ["aendereVermieterangaben", (a) => vermieterangaben.aendereVermieterangaben(a, vermieter.id, 1, { name: "X", anschrift: "X" })],
      ["loescheVermieterangaben", (a) => vermieterangaben.loescheVermieterangaben(a, vermieter.id)],
      ["listeMietvertraege (eigenes)", (a) => mietvertraege.listeMietvertraege(a, b.mvA.id)],
      ["holeMietvertragsentwurf (eigenes)", (a) => mietvertraege.holeMietvertragsentwurf(a, mvEntwurf.id)],
      ["legeMietvertragsentwurfAn", (a) => mietvertraege.legeMietvertragsentwurfAn(a, b.mvA.id)],
      ["aendereMietvertragsentwurf", (a) => mietvertraege.aendereMietvertragsentwurf(a, mvEntwurf.id, 1, { angaben: "{}" })],
      ["verwerfeMietvertragsentwurf", (a) => mietvertraege.verwerfeMietvertragsentwurf(a, mvEntwurf.id)],
      ["kopiereMietvertragsentwurf", (a) => mietvertraege.kopiereMietvertragsentwurf(a, mvEntwurf.id)],
      ["erzeugeMietvertrag", (a) => mietvertraege.erzeugeMietvertrag(a, mvEntwurf.id, 1)],
    ];

    const vorher = await db.auditLog.count();
    const durchgelassen: string[] = [];
    for (const [name, aufruf] of aufrufe) {
      const fehler = await aufruf(m).then(
        () => null,
        (e: unknown) => e,
      );
      if (!(fehler instanceof VerbotenFehler)) durchgelassen.push(`${name}: ${String(fehler)}`);
    }
    expect(durchgelassen).toEqual([]);
    expect(await db.auditLog.count()).toBe(vorher);
    expect(await db.mieterZugang.count({ where: { gesperrtAm: null } })).toBe(1);
  });
});
