// Rechte der Datenbank-Rolle des Mieter-Images (Paket „mieteradresse“), abschließend: je Tabelle die Spalten, die es lesen, anlegen und
// ändern darf, und die Zeilen, die es überhaupt sieht. Namen wie in der Datenbank (`@map`). Gesetzt von einrichten.ts bei jedem Start des Workers.
//
// - Neue Tabelle oder Spalte im Prisma-Schema: rechte.test.ts verlangt hier einen Eintrag. Braucht das Mieter-Image sie nicht, gehört die Spalte
//   nach `gesperrt`, die Tabelle nach OHNE_ZUGRIFF. Zugänge, Geheimnisse, Bankverbindungen und Notizen der Verwaltung nie freigeben.
// - Braucht das Mieter-Image mehr, meldet mieter-rolle.db.test.ts „permission denied“. Meist fehlt dann ein `select` im Dienst: Prisma liest ohne
//   ihn alle Spalten, auch beim Anlegen, Ändern und Löschen.
// - `zeilen` ist eine Bedingung in SQL für Lesen und Schreiben (Row Level Security); sie gilt nur für diese Rolle.
//
// - `neueZeilen` gilt beim Anlegen statt `zeilen`. Uploads legt das Mieter-Image nur mit `imEingang` an: Ein erfundener Hash zeigte sonst auf eine
//   Datei der Verwaltung, die dann in der Freigabe landete (src/server/mieter-ablage/).
//
// Die Dateien trennt nicht die Datenbank, sondern der Stack: Das Mieter-Image hat eigene Ordner (docs/betrieb/mieter-image.md).

export interface TabellenRechte {
  lesen: readonly string[];
  /** bewusst nicht lesbar */
  gesperrt?: readonly string[];
  anlegen?: readonly string[];
  aendern?: readonly string[];
  loeschen?: true;
  zeilen?: string;
  neueZeilen?: string;
}

export const RECHTE: Record<string, TabellenRechte> = {
  Abrechnung: {
    lesen: ["id", "art", "jahr", "zeitraumVon", "zeitraumBis", "mietverhaeltnisId", "status", "gesamtCent", "umlagefaehigCent", "nichtUmlagefaehigCent", "vorauszahlungenCent", "ergebnisCent", "co2KostenCent", "co2AnteilVermieterProzent", "co2AnteilVermieterCent", "versendetAm", "ergebnisFaelligAm", "geaendertAm"],
    gesperrt: ["wohnungId", "grundlageId", "messdienst", "co2AusnahmeGrund", "co2AusnahmeText", "versandMietzeitVon", "versandMietzeitBis", "personen", "vorauszahlungGrundlage", "vorauszahlungStufeId", "ruecklageZufuehrungCent", "ruecklageEntnahmeCent", "ruecklageStandCent", "notiz", "version", "erstelltAm"],
    zeilen: `art = 'NEBENKOSTEN' AND status IN ('VERSENDET', 'ERLEDIGT')`,
  },
  Abrechnungsposten: {
    lesen: ["id", "abrechnungId", "bezeichnung", "betragCent", "umlagefaehig", "schluessel", "reihenfolge"],
    gesperrt: ["dokumentId", "grundsteuerId", "steuerermaessigung", "lohnanteilCent", "kostenart", "umlageschluessel", "gesamtbetragCent", "anteilZaehler", "anteilNenner", "aufteilung", "zeitZaehler", "zeitNenner", "aufteilungVermerk", "einheitBetragCent", "mengenEinheit", "zeitEinheit", "buchungId", "hauskostenpostenId", "grundlagePostenId", "stichtagBestaetigt", "umlagefaehigBis", "version", "erstelltAm", "geaendertAm"],
  },
  // Nur schreiben; lesen nur, was zum Zählen der Anmeldungen nötig ist (`details` nie).
  AuditLog: {
    lesen: ["id", "zeitpunkt", "nutzerId", "aktion", "objektArt"],
    gesperrt: ["kanal", "keyPraefix", "objektId", "details"],
    anlegen: ["id", "zeitpunkt", "nutzerId", "kanal", "keyPraefix", "aktion", "objektArt", "objektId", "details"],
    zeilen: `"objektArt" IN ('Interessent', 'Mieter', 'PushAbo', 'Schaden', 'User')`,
  },
  Buchung: {
    lesen: ["id", "mietverhaeltnisId", "art", "kategorie", "betragCent", "datum"],
    gesperrt: ["wohnobjektId", "wohnungId", "beschreibung", "steuerrelevant", "steuerermaessigung", "lohnanteilCent", "verteilungJahre", "restAnsetzenJahr", "dokumentId", "version", "erstelltAm", "geaendertAm", "schadenId", "schadenRolle"],
  },
  // Nur Freigegebenes. Deshalb darf das Mieter-Image nie selbst entscheiden, ob eine Datei noch gebraucht wird (dienste/dokument-ablage.ts).
  Dokument: {
    lesen: ["id", "titel", "kategorie", "datum", "dateiname", "mimeTyp", "groesse", "sha256", "wohnobjektId", "mietverhaeltnisId", "abrechnungId", "fuerMieter", "mitUnterschriftsbild", "erstelltAm", "schadenId"],
    gesperrt: ["text", "notiz", "kiStatus", "kiErgebnis", "kiZusammenfassung", "kiFehler", "kiAuswerter", "kiGrundlage", "textQuelle", "ocrStatus", "ocrSeiten", "ocrSeitenGesamt", "ocrFehler", "ocrAm", "wohnungId", "emailId", "geschuetzt", "loeschenAb", "abrechnungsRolle", "version", "geaendertAm", "schadenRolle", "aufgabeId", "neuvermietungId", "interessentId", "kuendigungId"],
    zeilen: `"fuerMieter"`,
  },
  Eigentuemer: {
    lesen: ["id", "name", "personenart", "anschrift", "vertretenDurch", "email", "telefon"],
    gesperrt: ["iban", "kontoinhaber", "bank", "steuerIdVerschluesselt", "notiz", "version", "erstelltAm", "geaendertAm"],
  },
  Eigentumsanteil: {
    lesen: ["id", "eigentuemerId", "wohnobjektId", "wohnungId", "anteilProzent"],
    gesperrt: ["erstelltAm"],
  },
  MieterImageAngaben: {
    lesen: ["id", "rechtliches", "mitteilungen", "vapidOeffentlich", "aboSchluessel", "schonfristTage", "geaendertAm"],
  },
  Interessent: {
    lesen: ["id", "stand", "amtZahlt"],
    gesperrt: ["wohnungId", "standSeit", "notiz", "besichtigungAm", "besichtigungUm", "wunschtermine", "erwachsene", "kinder", "iban", "kontoinhaber", "notfallName", "notfallTelefon", "notfallBeziehung", "angabenNeuAm", "geprueftAm", "loeschenAb", "pruefdatenLoeschenAb", "pruefdatenGeloeschtAm", "mietverhaeltnisId", "offenerLinkId", "neuvermietungId", "version", "erstelltAm", "geaendertAm"],
    anlegen: ["id", "wohnungId", "stand", "standSeit", "wunschtermine", "angabenNeuAm", "offenerLinkId", "neuvermietungId", "amtZahlt", "version", "erstelltAm", "geaendertAm"],
    aendern: ["angabenNeuAm", "geaendertAm"],
  },
  InteressentEingang: {
    lesen: ["id", "linkId", "erstelltAm"],
    anlegen: ["id", "linkId", "erstelltAm"],
  },
  InteressentLink: {
    lesen: ["id", "wohnungId", "interessentId", "phase", "tokenHash", "einstellungen", "laeuftAbAm", "widerrufenAm", "angaben", "angabenAm", "angabenFassung", "pinHash", "pinFehlversuche", "pinGesperrtAm", "pinFassung", "zuletztGeoeffnetAm", "neuvermietungId", "erstelltAm"],
    gesperrt: ["erstelltVonId"],
    aendern: ["angaben", "angabenAm", "angabenFassung", "pinFehlversuche", "pinGesperrtAm", "zuletztGeoeffnetAm"],
  },
  InteressentPerson: {
    lesen: ["id"],
    gesperrt: ["interessentId", "reihenfolge", "anrede", "vorname", "name", "geburtsdatum", "anschrift", "telefon", "email"],
    anlegen: ["id", "interessentId", "reihenfolge", "vorname", "name", "anschrift", "telefon", "email"],
  },
  InteressentUnterlage: {
    lesen: ["id", "interessentId", "linkId", "art", "mimeTyp", "sha256", "erstelltAm"],
    gesperrt: ["dateiname", "groesse", "imEingang"],
    anlegen: ["id", "interessentId", "linkId", "art", "dateiname", "mimeTyp", "groesse", "sha256", "erstelltAm", "imEingang"],
    loeschen: true,
    // Von der Verwaltung hochgeladene Nachweise (ohne Link) sieht und löscht es nicht.
    zeilen: `"linkId" IS NOT NULL`,
    neueZeilen: `"imEingang" AND "linkId" IS NOT NULL`,
  },
  InteressentVerlauf: {
    lesen: ["id"],
    gesperrt: ["interessentId", "vonStand", "nachStand", "notiz", "nutzerId", "ueberKey", "erstelltAm"],
    anlegen: ["id", "interessentId", "nachStand", "ueberKey", "erstelltAm"],
  },
  // Sonst ließen sich dem Worker beliebige Aufträge geben, z. B. ein Dokument an die KI zu senden.
  Job: {
    lesen: ["id", "typ", "nutzlast", "status"],
    gesperrt: ["versuche", "naechsterVersuchAm", "gesperrtBis", "fehler", "erstelltAm", "geaendertAm"],
    anlegen: ["id", "typ", "nutzlast", "status", "versuche", "naechsterVersuchAm", "erstelltAm", "geaendertAm"],
    zeilen: `typ IN ('erinnerungen', 'datei-aufraeumen')`,
  },
  Kontakt: {
    lesen: ["id", "rolle", "bezeichnung", "name", "firma", "email", "telefon", "mobil", "anschrift", "mietverhaeltnisId"],
    gesperrt: ["notiz", "gewerke", "bevorzugt", "fuerAlleObjekte", "wohnobjektId", "fuerMieter", "emailUnbestaetigtVon", "version", "erstelltAm", "geaendertAm"],
  },
  KontaktObjekt: {
    lesen: ["kontaktId", "wohnobjektId", "fuerMieter"],
    gesperrt: ["erstelltAm"],
  },
  Mieter: {
    lesen: ["id", "mietverhaeltnisId", "name", "email", "erstelltAm"],
    gesperrt: ["telefon", "emailUnbestaetigtVon", "anrede", "anredeNachname", "anredeFrei", "geburtsdatum", "bisherigeAnschrift", "version", "geaendertAm"],
  },
  MieterAnsicht: {
    lesen: ["id", "mieterId", "tokenHash", "laeuftAbAm", "eingeloestAm", "sitzungHash", "sitzungBis", "erstelltVonId"],
    gesperrt: ["erstelltAm"],
    aendern: ["eingeloestAm", "sitzungHash", "sitzungBis"],
  },
  MieterEinladung: {
    lesen: ["id", "mieterId", "tokenHash", "laeuftAbAm", "eingeloestAm", "erstelltVonId", "eingeschraenktErstellt", "bekannteZugaenge"],
    gesperrt: ["erstelltAm"],
    aendern: ["eingeloestAm"],
  },
  MieterZugang: {
    lesen: ["id", "userId", "mieterId", "gesperrtAm"],
    gesperrt: ["erstelltAm"],
    anlegen: ["id", "userId", "mieterId", "erstelltAm"],
  },
  MietkontoAnpassung: {
    lesen: ["id", "mietverhaeltnisId", "monat", "kaltmieteCent", "nebenkostenVorauszahlungCent", "version", "erstelltAm", "geaendertAm"],
    gesperrt: ["grund"],
  },
  Mietstufe: {
    lesen: ["id", "mietverhaeltnisId", "gueltigAb", "kaltmieteCent", "nebenkostenVorauszahlungCent", "version", "erstelltAm", "geaendertAm"],
    gesperrt: ["grund", "notiz"],
  },
  Mietverhaeltnis: {
    lesen: ["id", "wohnungId", "beginn", "ende", "kaltmieteCent", "nebenkostenVorauszahlungCent", "kautionCent", "kontoAb", "kontoAnfangssaldoCent", "mietkontoFuerMieter"],
    gesperrt: ["notiz", "personen", "anschriftNachAuszugStrasse", "anschriftNachAuszugPlz", "anschriftNachAuszugOrt", "version", "erstelltAm", "geaendertAm", "kuendigungsfristMieterMonate", "kuendigungsausschlussBis", "wgbAusgestelltAm", "wgbWeg", "wgbZuordnungsmerkmal"],
  },
  Mietvertragsentwurf: {
    lesen: ["id", "dokumentId"],
    gesperrt: ["mietverhaeltnisId", "angaben", "vorlageVersion", "status", "erzeugtAm", "unterschriftErinnerungAus", "version", "erstelltAm", "geaendertAm"],
  },
  Neuvermietung: {
    lesen: ["id", "anfragen"],
    gesperrt: ["wohnungId", "begonnenAm", "abgeschlossenAm", "abschluss", "mietverhaeltnisId", "kaltmieteCent", "kalteNebenkostenCent", "heizkostenCent", "haushaltsstromCent", "aufteilungPruefen", "kautionCent", "freiAb", "tiere", "linkAnschrift", "linkZimmer", "linkFlaeche", "einkommensFrage", "schwelleCent", "vertragsbedingungen", "notiz", "version", "erstelltAm", "geaendertAm"],
    aendern: ["anfragen", "geaendertAm"],
  },
  ProtokollFoto: {
    lesen: ["id", "protokollId", "raumIndex", "beschriftung", "dateiname", "mimeTyp", "groesse", "sha256", "reihenfolge", "erstelltAm"],
  },
  // Die Abonnements selbst (`abo`) kann das Mieter-Image nur schreiben, versiegelt.
  PushAbo: {
    lesen: ["id", "nutzerId", "endpunktHash", "host", "geraet", "fuerMieter", "erstelltAm", "zuletztAm"],
    gesperrt: ["abo"],
    anlegen: ["id", "nutzerId", "endpunktHash", "abo", "host", "geraet", "fuerMieter", "erstelltAm"],
    aendern: ["nutzerId", "abo", "host", "geraet", "fuerMieter", "erstelltAm", "zuletztAm"],
    loeschen: true,
    zeilen: `"fuerMieter"`,
  },
  Schaden: {
    lesen: ["id", "mietverhaeltnisId", "titel", "beschreibung", "raum", "gemeldetAm", "gemeldetVon", "status", "neuesFuerMieterAm", "terminAm", "terminVon", "terminBis", "erstelltAm"],
    gesperrt: ["wohnobjektId", "wohnungId", "dringlichkeit", "kategorie", "abgeschlossenAm", "bewegtAm", "notfallGemeldet", "vorgangAm", "kontaktId", "beauftragtAm", "kostenschaetzungCent", "kostentraeger", "kostentraegerNotiz", "forderungCent", "forderungNotiz", "versicherungStatus", "versicherungVertragId", "versicherungName", "schadennummer", "versicherungGemeldetAm", "erstattungErwartetCent", "version", "geaendertAm"],
    anlegen: ["id", "wohnungId", "mietverhaeltnisId", "titel", "beschreibung", "raum", "gemeldetAm", "gemeldetVon", "dringlichkeit", "kategorie", "status", "bewegtAm", "notfallGemeldet", "kostentraeger", "version", "erstelltAm", "geaendertAm"],
    aendern: ["bewegtAm", "geaendertAm"],
  },
  SchadenFoto: {
    lesen: ["id", "schadenId", "vomMieter", "dateiname", "mimeTyp", "sha256", "reihenfolge"],
    gesperrt: ["groesse", "erstelltAm", "imEingang"],
    anlegen: ["id", "schadenId", "vomMieter", "dateiname", "mimeTyp", "groesse", "sha256", "reihenfolge", "erstelltAm", "imEingang"],
    zeilen: "true",
    neueZeilen: `"imEingang" AND "vomMieter"`,
  },
  SchadenGesehen: {
    lesen: ["schadenId", "nutzerId", "bisAm"],
    anlegen: ["schadenId", "nutzerId", "bisAm"],
    aendern: ["bisAm"],
  },
  SchadenVerlauf: {
    lesen: ["id", "schadenId", "vonStatus", "nachStatus", "mitteilung", "ergaenzung", "fotos", "erstelltAm"],
    gesperrt: ["notiz", "nutzerId", "ueberKey"],
    anlegen: ["id", "schadenId", "nachStatus", "ergaenzung", "fotos", "nutzerId", "ueberKey", "erstelltAm"],
  },
  // Der Sitzungsschlüssel steht im Klartext in der Tabelle: Ohne diese Regel ließe sich eine Sitzung der Verwaltung übernehmen oder anlegen.
  Session: {
    lesen: ["sessionToken", "userId", "expires", "createdAt", "updatedAt", "zweiterFaktorBestaetigtAm"],
    anlegen: ["sessionToken", "userId", "expires", "createdAt", "updatedAt", "zweiterFaktorBestaetigtAm"],
    // sessionToken: Auth.js schreibt ihn beim Verlängern unverändert mit
    aendern: ["sessionToken", "expires", "updatedAt", "zweiterFaktorBestaetigtAm"],
    loeschen: true,
    zeilen: `EXISTS (SELECT 1 FROM "User" u WHERE u.id = "userId" AND u.rolle = 'MIETER')`,
  },
  Uebergabeprotokoll: {
    lesen: ["id", "mietverhaeltnisId", "art", "datum", "status", "anwesende", "schluessel", "raeume", "zaehlerangaben", "keineZaehler", "bemerkungen", "unterschriftVermieterSha", "unterschriftVermieterName", "unterschriftMieterSha", "unterschriftMieterName", "abgeschlossenAm", "abgeschlossenVonId", "dokumentId", "papierUnterschriftAm", "papierUnterschriftHinweis", "papierUnterschriftDokumentId", "version", "erstelltAm", "geaendertAm"],
    zeilen: `status = 'ABGESCHLOSSEN'`,
  },
  // Konten der Verwaltung sind unsichtbar; anlegen geht nur mit Rolle MIETER, die Rolle ändern nie.
  User: {
    lesen: ["id", "name", "email", "emailVerified", "image", "rolle", "createdAt", "updatedAt", "passwortHash", "fehlversuche", "gesperrtBis", "totpGeheimnisVerschluesselt", "totpAktivSeit", "totpLetzterSchritt", "letzteAnmeldungAm", "erinnerungsEinstellungen", "hinweiseVorgemerktAm", "ansicht", "zuschnittVorschlagen"],
    anlegen: ["id", "name", "email", "rolle", "createdAt", "updatedAt", "passwortHash", "fehlversuche", "hinweiseVorgemerktAm", "ansicht", "zuschnittVorschlagen"],
    aendern: ["updatedAt", "passwortHash", "fehlversuche", "gesperrtBis", "totpGeheimnisVerschluesselt", "totpAktivSeit", "totpLetzterSchritt", "letzteAnmeldungAm"],
    zeilen: `rolle = 'MIETER'`,
  },
  Vermieterangaben: {
    lesen: ["id", "wohnobjektId", "name", "personenart", "anschrift", "vertretenDurch", "email", "telefon"],
    gesperrt: ["iban", "kontoinhaber", "bank", "version", "erstelltAm", "geaendertAm"],
  },
  Vertragsunterschrift: {
    lesen: ["id", "art", "dokumentId", "unterschriebenAm"],
    gesperrt: ["mietverhaeltnisId", "mietvertragsentwurfId", "bezeichnung", "vermieterUnterschrieben", "mieterUnterschrieben", "gueltigAb", "notiz", "version", "erstelltAm", "geaendertAm", "aufhebungsvertragId"],
  },
  WiederherstellungsCode: {
    lesen: ["userId", "hash", "benutztAm"],
    gesperrt: ["id", "erstelltAm"],
    anlegen: ["id", "userId", "hash", "erstelltAm"],
    aendern: ["benutztAm"],
    loeschen: true,
    zeilen: `EXISTS (SELECT 1 FROM "User" u WHERE u.id = "userId" AND u.rolle = 'MIETER')`,
  },
  Wohnobjekt: {
    lesen: ["id", "name", "strasse", "plz", "ort", "status"],
    gesperrt: ["baujahr", "hausverwaltungId", "weg", "notiz", "bundesland", "angebotspreisCent", "anzeigeUrl", "vergleichsmieteVonCent", "vergleichsmieteBisCent", "vergleichsmieteMittelCent", "vergleichsmieteQuelle", "vergleichsmieteStand", "vergleichsmieteDokumentId", "mietpreisbremse", "kappungsgrenze15", "kappungsgrenzeQuelle", "kappungsgrenzeBis", "vergleichsmieteBegruendung", "entfernungZehntelKm", "version", "erstelltAm", "geaendertAm", "meldebehoerdeUrl", "umlageVorgabe", "fernablesbar", "fernablesbarAm", "fernablesbarQuelle", "fernablesbarNotiz", "verbrauchsinfo", "verbrauchsinfoVon"],
  },
  Wohnung: {
    lesen: ["id", "wohnobjektId", "art", "bezeichnung", "lage", "wohnflaecheQm", "zimmer", "anschriftStrasse", "anschriftZusatz"],
    gesperrt: ["wegNummer", "miteigentumsanteil", "grundstuecksflaecheQm", "kaufdatum", "kaufpreisCent", "notar", "grundbuch", "notiz", "vergleichsmieteVonCent", "vergleichsmieteBisCent", "vergleichsmieteMittelCent", "vergleichsmieteQuelle", "vergleichsmieteStand", "vergleichsmieteDokumentId", "vergleichsmieteBegruendung", "ohneAbschreibung", "ohneAbschreibungGrund", "schluessel", "version", "erstelltAm", "geaendertAm"],
  },
  Zaehlerstand: {
    lesen: ["id", "zaehlerId", "datum", "stand", "uebergabeprotokollId", "notiz"],
    gesperrt: ["quelle", "dokumentId", "version", "erstelltAm", "geaendertAm"],
  },
};

/** Tabellen, die das Mieter-Image nie braucht (eine je Zeile). */
export const OHNE_ZUGRIFF: readonly string[] = [
  "Account",
  "VerificationToken",
  "Einladung",
  "EinladungEigentuemer",
  "ObjektFreigabe",
  "ApiKey",
  "Systemzustand",
  "Hausverwaltung",
  "Selbstnutzung",
  "Hauskosten",
  "Hauskostenposten",
  "GmailVerbindung",
  "EmailRegel",
  "Email",
  "KiEndpunkt",
  "Darlehen",
  "Grundsteuer",
  "EingangsDatei",
  "UploadAdresse",
  "Aufgabe",
  "Vertrag",
  "Zaehler",
  "Bankverbindung",
  "Unterschriftsbild",
  "Kuendigung",
  "Aufhebungsvertrag",
  "Energieausweis",
  "Expose",
  "Szenario",
  "Auslesevorschlag",
  "BauteilZustand",
  "RichtwertAnpassung",
  "Besichtigung",
  "Unterlage",
  "UnterlagenHinweis",
  "Erinnerung",
  "MieterMitteilung",
  "Abschreibung",
  "KilometersatzAnpassung",
  "Ruecklagenplan",
  "EinrichtungAusblendung",
  "Kontoimport",
  "Kontoumsatz",
  "KontoumsatzAnteil",
  "KontoZuordnung",
  "KontoZuordnungTeil",
  "KontoRegel",
  "KontoProfil",
  "Kaution",
  "KautionErledigung",
  "Kautionsbewegung",
  "Mahnschreiben",
  "Mietanpassung",
  "Mieterhoehung",
  "InteressentSchreiben",
  "MieterBankverbindung",
  "Versandweg",
  "ObjektVersandweg",
  "AusgehendeMail",
  "AusgehenderAnhang",
  "WissenNotiz",
  // zählt nur über die Funktion unten, damit sich kein Zähler lesen, zurücksetzen oder löschen lässt
  "Anmeldeversuch",
];

/**
 * Datenbank-Funktionen, die das Mieter-Image aufrufen darf. Sie laufen mit den Rechten des Eigentümers (SECURITY DEFINER) und prüfen selbst,
 * was die Rolle damit darf: `zaehle_anmeldeversuch` zählt nur aufwärts und für sie nur Bereiche mit der Vorsilbe „mieter-“.
 * `mieter_eingang_bytes` liefert nur zwei Summen: was insgesamt und was von einem Absender auf die Übernahme wartet.
 */
export const FUNKTIONEN: readonly string[] = ["zaehle_anmeldeversuch(text, text)", "mieter_eingang_bytes(text, text)"];

const spalten = (liste: readonly string[]) => liste.map((x) => `"${x}"`).join(", ");

/** Befehle in Reihenfolge; `rolle` ist schon als Bezeichner maskiert (quote_ident). */
export function rechteBefehle(rolle: string): string[] {
  const befehle = [`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${rolle}`, `REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${rolle}`, `GRANT USAGE ON SCHEMA public TO ${rolle}`];
  for (const [tabelle, r] of Object.entries(RECHTE)) {
    befehle.push(`GRANT SELECT (${spalten(r.lesen)}) ON "${tabelle}" TO ${rolle}`);
    if (r.anlegen) befehle.push(`GRANT INSERT (${spalten(r.anlegen)}) ON "${tabelle}" TO ${rolle}`);
    if (r.aendern) befehle.push(`GRANT UPDATE (${spalten(r.aendern)}) ON "${tabelle}" TO ${rolle}`);
    if (r.loeschen) befehle.push(`GRANT DELETE ON "${tabelle}" TO ${rolle}`);
    if (r.zeilen) {
      befehle.push(`ALTER TABLE "${tabelle}" ENABLE ROW LEVEL SECURITY`, `DROP POLICY IF EXISTS mieter_image ON "${tabelle}"`, `CREATE POLICY mieter_image ON "${tabelle}" USING (${r.zeilen}) WITH CHECK (${r.neueZeilen ?? r.zeilen})`);
    }
  }
  // PUBLIC jedes Mal neu entziehen: Ein eingespielter Dump enthält keine Rechte, und dann dürfte jede Rolle.
  for (const f of FUNKTIONEN) befehle.push(`REVOKE ALL ON FUNCTION public.${f} FROM PUBLIC`, `GRANT EXECUTE ON FUNCTION public.${f} TO ${rolle}`);
  return befehle;
}
