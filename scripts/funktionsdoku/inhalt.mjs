// Inhalt der Funktionsdoku: was die App kann, für Außenstehende. Jede Aussage muss zum Stand passen
// (CHANGELOG.md, Hilfe unter src/app/(app)/hilfe) – bei neuen Funktionen hier nachtragen.

/** @param {ReturnType<typeof import("./pdf.mjs").neuesDokument>} s @param {{ version: string, stand: string }} o */
export function schreibeInhalt(s, { version, stand }) {
  const { doc, RAND, FARBE } = s;

  // ── Titelseite ────────────────────────────────────────────────────────────
  doc.rect(0, 0, doc.page.width, 210).fill(FARBE.akzent);
  doc.font("Helvetica-Bold").fontSize(30).fillColor("#ffffff").text("Immobilienverwaltung", RAND, 86);
  doc.font("Helvetica").fontSize(14).fillColor("#d1fae5").text("Was die App kann – ein kurzer Rundgang", RAND, 128);
  doc.font("Helvetica").fontSize(10).fillColor("#d1fae5").text(`Version ${version} · ${stand}`, RAND, 152);
  doc.y = 240;
  s.absatz(
    "Die Immobilienverwaltung ist eine selbst betriebene Web-App für private Vermieter. Sie bündelt alles rund um die eigenen Wohnungen an einem Ort: Häuser und Wohnungen, Mieter und Mietverhältnisse, Abrechnungen, Dokumente, die E-Mails der Hausverwaltung, Finanzen und Fristen.",
  );
  s.absatz(
    "Sie läuft im Browser, lässt sich wie eine App auf dem Handy installieren und hat eine Schnittstelle für KI-Assistenten, die Unterlagen hochladen, lesen und einsortieren können. Dateien öffnen sich dort in einer eigenen Ansicht mit „Zurück“ und „Herunterladen“. Alle Bilder in diesem Dokument zeigen erfundene Beispieldaten.",
  );
  s.bild("start", 400);
  s.unterschrift("Die Übersicht: oben das Dringendste mit direktem Knopf, darunter Bestand, Abrechnungen, Aufgaben und E-Mails.");

  // ── Bestand ───────────────────────────────────────────────────────────────
  doc.addPage();
  s.block(() => {
    s.titel("1  Häuser, Wohnungen und Mieter");
    s.absatz(
      "Ganz oben steht das Wohnobjekt, also das Haus, mit seiner Hausverwaltung. Darunter liegen die Wohnungen mit ihren Kaufdaten, und zu jeder Wohnung gibt es die Mietverhältnisse im Zeitverlauf: wer von wann bis wann dort gewohnt hat.",
    );
    s.punkte([
      "Ansprechpartner je Haus und je Mietverhältnis: WEG-Verwaltung, Hausmeister, Beirat, Handwerker, Bürgen. Ein Kontakt kann für mehrere Häuser gelten oder allgemein für alle, auf Wunsch zusätzlich an einem bestimmten Haus.",
      "Adressbuch: Kontakte, Mieter, Eigentümer und Hausverwaltungen in einer Liste, durchsuchbar nach Name, Firma, Telefonnummer und E-Mail; Anruf und E-Mail mit einem Tipp. Zwei doppelte Kontakte lassen sich nach einer Vorschau von Hand vereinen.",
      "Handwerker mit Gewerk und dem Kennzeichen „bevorzugt“: Bei einem Schaden stehen die passenden oben. Auf der Kontaktkarte steht, welche Schäden, Aufgaben und E-Mails mit ihnen laufen.",
      "Eigene Listen über alle Häuser hinweg: alle Wohnungen mit aktuellem Mieter und Wohnfläche, alle Mieter mit Zeitraum und Kaltmiete – sortier- und filterbar.",
      "Zähler je Wohnung mit Ständen und berechnetem Verbrauch; zu jedem Stand auf Wunsch ein Foto der Ablesung, am Handy direkt mit der Kamera.",
      "Neben Wohnungen auch Häuser (in einer WEG oder selbstständig, in einem Schritt angelegt) und Stellplätze; selbst genutzte Zeiträume werden getrennt von Mietverhältnissen erfasst und zählen nicht zum Steuer-Report für Vermietung.",
      "Mehrere Eigentümer, auch für Immobilien Dritter (etwa der Eltern): Anteile in Prozent je Haus oder je Wohnung, die Eigentümer stehen als Vermieter in Mietvertrag, Exposé und Mieterbereich; Listen, Finanzen und Steuer-Report lassen sich je Eigentümer filtern und anteilig rechnen.",
      "Unterschriftsbild je Eigentümer: Beim Erzeugen eines Schreibens setzt ein Haken das hinterlegte Bild über den Namen – nur bei Schreiben ohne gesetzliche Schriftform (im Mietvertrag nur unbefristet und ohne Staffel- oder Indexmiete) und nie von selbst.",
      "Eigener Zugang für Eigentümer und Miteigentümer: Sie sehen und pflegen nur ihre eigenen Objekte und einzeln freigegebene (je Objekt nur lesen oder auch bearbeiten); an eigenen Objekten dürfen sie auch löschen, Mieter-Zugänge einrichten, die KI-Auswertung nutzen und ihr eigenes Gmail-Postfach verbinden. Alles andere bleibt für sie unsichtbar – auch in Suche, Summen und Exporten.",
      "Ein schlankes Menü mit elf Punkten (Objekte, Mieter, Kontakte, Buchungen, Abrechnungen, Auswertungen, Steuer, Aufgaben, Post & Dokumente, Kaufkandidaten und die Übersicht); Verwandtes wie Wohnobjekte und Einheiten oder Postfach und Eingang liegt als Reiter nebeneinander. Wohnobjekt, Wohnung und Mietverhältnis haben dieselben Reiter in derselben Reihenfolge: Übersicht, dann Einheiten, Vermietung oder Vertrag, Geld, Dokumente & Post, Vorgänge und dahinter, was es nur dort gibt (Zähler, Zustand, Exposé). Eine gemeinsame Kopfzeile wechselt mit einem Klick zwischen Wohnung, Mieter, Mietvertrag, Mietkonto und Neuvermietung.",
    ]);
    s.bild("wohnobjekt", 430);
  });

  s.block(() => {
    s.titel("2  Das Mietverhältnis");
    s.absatz(
      "Die Seite eines Mietverhältnisses zeigt alles, was zu diesem Mieter gehört: Miete, Vorauszahlung und Kaution, die Mieter selbst, Nebenkostenabrechnungen, Vertrag und Schriftverkehr, Übergabeprotokolle und die E-Mails, die mit ihm gewechselt wurden. Sie ist in Reiter geteilt: Übersicht, Vertrag, Geld (mit den Abrechnungen), Dokumente & Post, Vorgänge.",
    );
    s.punkte([
      "Übersicht: was offen ist – Rückstand, Mahnung, Kündigung, fällige Abrechnung, Schäden, Aufgaben – mit Link an die Stelle, dazu Saldo, nächste Fälligkeit und die Mieter mit Kontakt.",
      "Mietverlauf: Kaltmiete und Vorauszahlung gelten je Stufe ab einem Datum, mit Grund (Mietspiegel, Index, Staffel …). Eine Mieterhöhung überschreibt die alte Miete nicht.",
      "Mieterhöhung: Die App prüft nach den eingetragenen Werten Wartefrist, Kappungsgrenze (20 oder 15 %) und ortsübliche Vergleichsmiete, zeigt den Rechenweg und erzeugt das Mieterhöhungsverlangen mit vorbereiteter Zustimmungserklärung als PDF. Bei Indexmiete rechnet sie aus zwei Ständen des Verbraucherpreisindex die neue Miete samt Schreiben; Staffeln stehen als künftige Mietstufen bereit. Die beschlossene, noch nicht geltende Begrenzung über 3 % ist vorbereitet und abgeschaltet. Die Miete ändert sich erst nach Zustimmung bzw. Übernahme; Muster ohne Rechtsberatung.",
      "Mietkonto: je Monat die fällige Miete (am dritten Werktag, Ein- und Auszug taggenau), was bezahlt ist, und der Saldo. Zahlungen werden automatisch mit dem ältesten offenen Monat verrechnet; Nachzahlungen und Guthaben versendeter Nebenkostenabrechnungen stehen mit darin.",
      "„Mietzahlung erfassen“: Datum und Betrag genügen, die App teilt die Überweisung in Miete und Nebenkosten-Vorauszahlung. Ein KI-Assistent kann Zahlungen aus einem Kontoauszug eintragen.",
      "Rückstände nach einer einstellbaren Schonfrist erscheinen auf der Startseite und in der Mieterliste; für Altbestand „Konto führen ab …“.",
      "Kaution: vereinbarter Betrag, die drei Raten mit Fälligkeit, Anlage bei der Bank, Zinsen, Einbehalte und Rückzahlung; ein Hinweis, wenn eine Rate fehlt. Beim Auszug führt „Kaution abrechnen“ durch die Abrechnung (Vorschläge aus dem Mietkonto, Mängel aus dem Auszugsprotokoll als Erinnerung) und erzeugt das Schreiben als PDF. Ist alles zurückgezahlt, gilt sie auch ohne Schreiben als erledigt; bar zurückgegebene Kautionen lassen sich mit Begründung als erledigt markieren. Die Kaution ist kein Mietertrag und bleibt aus Mietkonto und Steuer-Report heraus.",
      "Zahlungserinnerung und Mahnung: bei einem Rückstand eine freundliche Erinnerung und danach eine Mahnung mit Frist als PDF, mit Verlauf und „erledigt durch Zahlung am …“. Von selbst verschickt die App nichts; sie rechnet keine Gebühren und keine Zinsen; Muster ohne Rechtsberatung.",
      "Schreiben sprechen den Mieter mit „Sehr geehrte Frau …“ bzw. „Sehr geehrter Herr …“ an (oder mit einer eigenen Zeile), in der Ich-Form bei einer einzelnen Person als Vermieter; Hausnummer, Appartement und ein abweichendes Konto lassen sich je Einheit hinterlegen.",
      "Schreiben nach dem Auszug gehen an die „Anschrift nach Auszug“ des Mietverhältnisses (Hinweis, wenn sie fehlt). Eine Mahnung folgt erst nach der Frist der Erinnerung (früher nur mit Bestätigung); die Kautionsabrechnung vor dem Auszug nennt Rückgabe und Überweisung als bevorstehend.",
    ]);
    s.bild("mietverhaeltnis", 430);
    s.bild("mietverhaeltnis-geld", 430);
  });

  // ── Exposé ────────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("2a  Exposé für die Neuvermietung");
    s.absatz(
      "Wird eine Wohnung oder ein Haus frei, entsteht das Exposé direkt an der Einheit: Fotos in der gewünschten Reihenfolge mit Titelbild, Grundriss, Beschreibung, Ausstattung, Lage, Miete und Kontakt. Daraus setzt die App ein PDF zum Weitergeben; einen öffentlichen Link gibt es nicht.",
    );
    s.punkte([
      "Fotos vom Handy aus Kamera oder Galerie, mehrere auf einmal; im PDF werden sie verkleinert.",
      "Energieausweis-Angaben (Pflichtangaben für Anzeigen) am Gebäude; fehlen sie, weist die App vor dem Erzeugen deutlich darauf hin.",
      "Ein virtueller 3D-Rundgang erscheint als Link und QR-Code; Miete und Kontakt schlägt die App aus den vorhandenen Daten vor.",
      "Ein KI-Assistent kann den Beschreibungstext aus den Daten vorschlagen und eintragen; Angaben zu Mietern kommen nie ins Exposé.",
    ]);
    s.bild("expose", 430);
  });

  // ── Abrechnungen ──────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("3  Abrechnungen");
    s.absatz(
      "Jedes Jahr kommen die Hausgeldabrechnung der Verwaltung und die Heizkostenabrechnung des Messdienstes, und daraus entsteht die Nebenkostenabrechnung für den Mieter. Die App führt beide Seiten zusammen.",
    );
    s.punkte([
      "Eine Abrechnung kann aus mehreren Dokumenten bestehen, etwa Hausgeldabrechnung plus Heizkostenabrechnung des Messdienstes.",
      "Die CO2-Kosten werden mit dem Anteil des Vermieters geführt; dieser Anteil wird in der Nebenkostenabrechnung abgezogen. Fehlen die CO2-Angaben bei Heizkosten, weist die App darauf hin.",
      "Gesetzliche Stichtage: Kabelgebühren sind nur bis 30.06.2024 umlagefähig; die App weist darauf hin und schlägt für das Übergangsjahr die Aufteilung nach Tagen vor. Am Wohnobjekt steht, ob die Verbrauchserfassung fernablesbar ist (Pflicht bis 31.12.2026). Entschieden wird immer von Hand.",
      "Eine KI kann die Posten aus dem PDF vorschlagen; übernommen wird erst nach Bestätigung. Die Grundsteuer schlägt die App als Posten vor.",
      "Welche KI auswertet, legt ein Administrator fest: Anthropic oder ein anderes bzw. lokales Modell über eine OpenAI-kompatible Adresse (z. B. Ollama, LM Studio).",
      "Nebenkostenabrechnung für Mieter als geführter Weg in fünf Schritten: Kosten aus der Hausgeldabrechnung (Eigentumswohnung), aus den Buchungen (Haus, Stellplatz) oder aus den Hauskosten eines Mehrparteienhauses; Kostenarten nach Betriebskostenverordnung, Schlüssel wie Wohnfläche, Personen oder Verbrauch, jede Zahl mit „So gerechnet“.",
      "Mieterwechsel im Jahr: verbrauchsabhängige Kosten nach Zählerständen, ersatzweise Heizkosten nach Gradtagen, feste Kosten nach Tagen; Leerstand trägt der Vermieter.",
      "Das Schreiben an den Mieter als PDF (eigener Mustertext, ohne Rechtsberatung) mit Aufstellung, CO2-Aufteilung und Anlage zu § 35a, auf Wunsch mit den gewählten Seiten der Messdienst-Abrechnung; das Zahlungsziel gilt auch im Mietkonto; die Frist steht auf der Startseite, die neue Vorauszahlung übernimmt ein Knopf als Mietstufe.",
    ]);
    s.bild("abrechnung", 400);
  });

  // ── Dokumente, Eingang, Suche ─────────────────────────────────────────────
  s.block(() => {
    s.titel("4  Dokumente, Eingang und Suche");
    s.absatz(
      "Dokumente hängen dort, wo sie hingehören: am Haus, an der Wohnung, am Mietverhältnis oder an der Abrechnung. Der Text von PDFs wird ausgelesen und ist durchsuchbar; gescannte PDFs, Fotos von Briefen und TIFF-Scans (auch mehrseitig, mit Vorschau der ersten Seite) liest eine Texterkennung auf dem eigenen Server (Deutsch), der erkannte Text ist als solcher gekennzeichnet. Kann ein lokales KI-Modell keine Dateien lesen, bekommt es den erkannten Text – mit Hinweis vor dem Senden und am Ergebnis. Für ältere Dokumente ohne Text holt ein Knopf in den Einstellungen das nach.",
    );
    s.punkte([
      "Eingang: Dateien, die man vom Handy an die App teilt oder die ein Assistent hochlädt, landen in einem persönlichen Eingang und werden von dort zugeordnet. Fotos von Blättern schneidet die App dabei auf Wunsch zu.",
      "Mehrere Fotos eines Schreibens werden beim Hochladen ein PDF: Seiten am Handy nacheinander aufnehmen, Reihenfolge ändern, fertig.",
      "Fotografierte Blätter und Belege schneidet die App auf Vorschlag zu und entzerrt sie; die Ecken lassen sich mit dem Finger nachziehen, das Original bleibt auf Wunsch.",
      "Suche von jeder Seite: Schon beim Tippen erscheinen Wohnungen, Mieter und Kontakte mit kurzen Wegen zu Mietkonto, Mietvertrag und Dokumenten, dazu Funktionen der App – „Schlüssel WE 1“ führt direkt an die richtige Stelle.",
      "Volltext über Dokumente (auch ihren Text), E-Mails, Bestand, Mietinteressenten, Abrechnungen, Buchungen, Aufgaben, Verträge und Wissen.",
      "Wissen: kurze Fachartikel fürs Vermieten (Leistungsbezieher und Wohngeld, Vertrag und Kündigung, Mieterhöhung, Nebenkosten, Kaution) mit Stand und Quellen, dazu eigene Notizen, etwa örtliche Tabellen mit Prüfdatum. Eine Einordnung, keine Rechtsberatung.",
      "E-Mails und Dokumente gehören zusätzlich zum Ort auf Wunsch zu einem Vorgang – Schaden, Aufgabe, Neuvermietung, Interessent, Kündigung – und stehen dort gesammelt in einer Liste. Die App schlägt den passenden vor, zugeordnet wird von Hand.",
      "Alle Dokumente in einer Liste, gleich an welchem Ort sie liegen: filtern nach Titel, Ort, Art, Jahr, Freigabe und fehlendem Belegdatum.",
      "Einzelne Dokumente lassen sich für den Mieter freigeben.",
      "Die Dokumente eines Mietverhältnisses stehen in Abschnitten, Abrechnungen je Jahr, ältere Fassungen eingeklappt; lange Listen zeigen die neuesten Einträge und klappen den Rest auf. Beim Ablegen schlägt die App einen lesbaren Titel vor.",
    ]);
    s.bild("suche", 430);
  });

  // ── E-Mails ───────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("5  E-Mails der Hausverwaltung");
    s.absatz(
      "Auf Wunsch liest die App ein Gmail-Postfach mit – nur lesend und nur die Nachrichten von hinterlegten Adressen wie Hausverwaltung, Mietern und Ansprechpartnern. Die E-Mails erscheinen beim passenden Haus oder Mietverhältnis, Anhänge werden als Dokumente abgelegt – Signaturbilder und Logos nicht, und ein schon vorhandenes Dokument nicht ein zweites Mal. Altbestand räumt ein Administrator unter „Postfach › Bereinigen“ auf: mit Vorschau, Auswahl und Bestätigung, nichts geschieht automatisch. Adressen, die Miteigentümer mit eigenem Zugang eintragen, gelten für das Postfach des Administrators erst nach seiner Bestätigung – so landet keine fremde Post im falschen Objekt.",
    );
    s.punkte([
      "Schreiben an Mieter, Aufträge an Handwerker (mit Fotos des Schadens) und Antworten lassen sich per E-Mail senden, ebenso Nebenkostenabrechnungen, Mietangebote und Vertragsentwürfe an Interessenten und jedes abgelegte Dokument – über Versandwege, die je Eigentümer hinterlegt sind: das eigene Gmail-Postfach oder ein Mailserver (SMTP). Am Haus lässt sich ein Standard festlegen.",
      "Jede E-Mail beginnt als Entwurf, zeigt in einer Vorschau Absender, Empfänger, Text und Anhänge und geht erst mit einem Klick hinaus, nie von selbst. Am Schreiben steht danach, wann, von wem und an wen es gesendet wurde.",
    ]);
    s.bild("postfach", 430);
  });

  // ── Finanzen ──────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("6  Finanzen und Steuer-Report");
    s.absatz(
      "Darlehen mit Zins und Tilgung, Grundsteuer und alle Buchungen je Wohnung oder Haus. Daraus entsteht je Jahr ein Steuer-Report mit Einnahmen und Ausgaben (auch als CSV), der zeigt, zu welchen Buchungen noch ein Beleg fehlt. Selbst genutzte Zeiträume zählen taggenau anteilig heraus – bei einem selbstständigen Haus auch die Buchungen am Objekt –, und Handwerkerrechnungen oder haushaltsnahe Dienstleistungen für die eigene Nutzung (§ 35a EStG, z. B. die Montage einer PV-Anlage) stehen mit Lohnanteil in einem eigenen Teil. Er gliedert in Anlehnung an die Anlage V (ohne Zeilennummern), zieht die Zuführung zur Erhaltungsrücklage vom Hausgeld ab und setzt die aus der Rücklage bezahlte Erhaltung an (BFH IX R 19/24), rechnet die Abschreibung aus Stammdaten je Einheit und verteilt größere Erhaltungsaufwendungen auf Wunsch auf zwei bis fünf Jahre; oben steht „Bitte prüfen“ mit Fundstellen, gleichartige Hinweise gebündelt in einer Zeile; eine Einheit ohne eigenen Gebäudeanteil (z. B. ein Stellplatz) lässt sich als „bewusst ohne Abschreibung“ vermerken. Steuern rechnet er nicht aus – ein Überschlag, keine Steuerberatung.",
    );
    s.absatz(
      "Möbel, Einbauküche und Geräte schreibt die App getrennt vom Gebäude ab: Kaufpreis, Datum und Nutzungsdauer genügen, Vorschläge kommen aus den amtlichen Tabellen. Eine Anfahrt zur Wohnung ist mit Tag und Grund erfasst; der Betrag ergibt sich aus der am Haus hinterlegten Entfernung und dem Kilometersatz des Jahres und lässt sich auf mehrere Wohnungen aufteilen.",
    );
    s.absatz(
      "Für den Steuerberater gibt es je Jahr ein PDF mit einer Summe: Einnahmen und Werbungskosten je Wohnung, Abschreibungen, offene Punkte, alle Buchungen mit Beleg-Kennung und eine Überleitung, die den Unterschied zu den vollen Belegbeträgen erklärt – auf Wunsch als ZIP zusammen mit den Belegen.",
    );
    s.absatz(
      "Auswertungen zeigen mehrere Jahre in Grafiken: Einnahmen, Ausgaben und Überschuss je Wohnung mit Mietrendite und Leerstand, Ausgaben nach Kategorie, die Summen des Steuer-Reports und den Verlauf der Restschuld gegenüber dem Kaufpreis. Fehlt bei einzelnen Wohnungen eine Angabe, rechnet die App mit den übrigen und sagt, über wie viele, statt zu schätzen. Die gewählte Auswertung gibt es als PDF für Bank oder Steuerberater.",
    );
    s.bild("finanzen", 430);
    s.absatz(
      "Den Beleg lädt man direkt beim Buchen hoch – am Handy als Foto mit der Kamera: Die App legt ihn als Rechnung an der Wohnung oder am Haus ab und verknüpft ihn mit der Buchung; dieselbe Datei wird nicht doppelt abgelegt. Ausgaben ohne Beleg lassen sich herausfiltern und mit „Beleg hinzufügen“ nachreichen, und ein Foto von unterwegs im Eingang wird mit „Als Beleg buchen“ in einem Schritt zur Buchung mit Beleg.",
    );
    s.absatz(
      "Unter „Steuer › Jahresmappe“ liegen je Jahr die Belege – für alle Objekte, ein Haus oder eine einzelne Einheit: Buchungen, Rechnungen, Abrechnungen, Bescheide und Korrespondenz nach Art und Datum, mit Summen, § 35a-Beträgen samt Lohnanteil und Hinweisen auf Lücken wie Ausgaben ohne Beleg. Zwei Sichten lassen sich oben umschalten: „Steuerlich“ ordnet nach der Zahlung (die Rechnung vom Dezember, bezahlt im Januar, steht im neuen Jahr; die Nachzahlung zur Hausgeldabrechnung 2025 zählt 2026, die Abrechnung steht dort als Nachweis noch einmal), „Angefallen“ nach Belegdatum und Abrechnungsjahr. Belege ohne erfasste Zahlung werden vermerkt. Für den Steuerberater gibt es die Auswahl als ZIP (Ordner je Art, Übersicht als PDF und CSV) oder als ein Sammel-PDF mit Deckblatt, Übersicht und allen Belegen.",
    );
    s.bild("belege", 400);
  });

  // ── Kaufkandidaten und Kaufrechner ───────────────────────────────────────
  s.block(() => {
    s.titel("6a  Kaufkandidaten und Kaufrechner");
    s.absatz(
      "Bevor ein Objekt gekauft ist, lässt es sich als Kaufkandidat anlegen – mit Status von „zu prüfen“ bis „Angebot abgegeben“, Link zur Anzeige, Unterlagen, Makler-Kontakt und Besichtigungstermin. Kandidaten zählen in keiner Auswertung des Bestands. Der Kaufrechner beantwortet die Kernfragen: Wie lange dauert die Finanzierung bei welchen Rahmendaten, welche Miete bräuchte man, welcher Kaufpreis passt höchstens?",
    );
    s.punkte([
      "Kaufnebenkosten mit der Grunderwerbsteuer des Bundeslands, Notar, Makler und Renovierung; Eigenkapital und mehrere Darlehen mit Zinsbindung, Sondertilgung, tilgungsfreier Zeit und Anschlusszins.",
      "Für Vermietung: Kaufpreisfaktor, Renditen, Überschuss vor und nach Steuern mit Abschreibung und persönlichem Grenzsteuersatz; für Eigennutzung: Belastung im Vergleich zur bisherigen Miete.",
      "Stresstest (höherer Anschlusszins, Leerstand, doppelte Instandhaltung), Tilgungsverlauf als Diagramm und CSV, mehrere Szenarien je Objekt und ein Vergleich mehrerer Kandidaten nebeneinander.",
      "Nach dem Kauf übernimmt ein Klick das Objekt in den Bestand – mit Kaufpreis, Kaufdatum und den gewählten Darlehen. Alles ist eine Überschlagsrechnung, keine Steuer- oder Finanzberatung.",
    ]);
    s.bild("kaufrechner", 430);
    s.bild("vergleich", 300);
    s.absatz(
      "Angaben aus einem Verkaufs-Exposé muss niemand abtippen: Das Exposé als PDF hochladen, vom Handy teilen oder von einem KI-Assistenten eintragen lassen; die KI liest Anschrift, Fläche, Kaufpreis, Hausgeld, Miete, Energieangaben und Anbieter aus. Jede Angabe erscheint mit ihrer Fundstelle neben dem heutigen Wert und wird erst übernommen, wenn ein Mensch sie ankreuzt. Ein hinterlegter Anzeige-Link lässt sich auf Knopfdruck abrufen – ehrlich gekennzeichnet und nur, wo die Seite es erlaubt.",
    );
    s.bild("expose-pruefen", 430);
    s.punkte([
      "Ortsübliche Vergleichsmiete als Spanne am Objekt oder an der Einheit, von Hand oder per KI aus einem hochgeladenen Mietspiegel.",
      "Im Rechner: geplante Miete je m² gegenüber der Spanne, zulässige Miete nach der Mietpreisbremse mit Warnung, bei vermietet gekauften Objekten die Kappungsgrenze und ab wann die nötige Miete erreichbar wäre. Überschlag, keine Rechtsberatung.",
    ]);
    s.absatz(
      "Was nach dem Kauf zu tun wäre und was es etwa kostet: Je Bauteil – Heizung, Fenster, Dach, Bad, Böden und weitere – den Zustand festhalten; die App schlägt ihn aus dem Alter vor und schätzt die Kosten aus groben, anpassbaren Richtwerten als Spanne, getrennt nach dem, was der Käufer selbst zahlt, und dem, was die Eigentümergemeinschaft trägt. Die fälligen Maßnahmen wandern auf Knopfdruck als Investition in den Kaufrechner, der die 15-Prozent-Grenze für anschaffungsnahe Kosten mit Ampel zeigt.",
    );
    s.bild("zustand", 430);
    s.punkte([
      "Besichtigung am Handy: je Bauteil Zustand antippen, Notiz, Fotos, dazu eine Fragenliste; beim Abschließen gehen die Zustände in die Schätzung.",
      "Unterlagenliste je Kandidat mit Fortschritt; Protokolle der Eigentümerversammlung prüft die KI auf Sonderumlagen, Streit und Rückstände – jeder Fund mit Zitat, übernommen nur nach Prüfung.",
      "„Mit diesem Kauf“: der eigene Bestand heute gegenüber dem Stand nach dem Kauf; dazu eine Finanzierungsübersicht als PDF für die Bank.",
    ]);
  });

  // ── Aufgaben, Verträge ────────────────────────────────────────────────────
  s.block(() => {
    s.titel("7  Aufgaben, Versorger und Wartung");
    s.absatz(
      "Aufgaben mit Fälligkeit und Priorität, etwa die Wartung der Rauchmelder oder ein gemeldeter Mangel. Unter „Versorger & Wartung“ Versicherungen, Versorger und Wartungsverträge mit Laufzeit und Kündigungsfrist; die Übersicht warnt, bevor ein Kündigungstermin verstreicht – außer bei Verträgen, die weiterlaufen sollen, dauerhaft oder nur für diesen Termin.",
    );
    s.punkte([
      "Eigene Mieter-Adresse auf Wunsch: Mieter und Interessenten arbeiten getrennt von der Verwaltung unter einer eigenen Adresse. Der Vermieter kann den Bereich eines Mieters von der Verwaltung aus für 15 Minuten ansehen, nur zum Lesen.",
      "Schäden und Reparaturen: Mieter melden im Mieterbereich mit Fotos und sehen den Stand; der Vermieter hält Verlauf, Handwerker, Termin, Kosten, Kostenträger und Versicherungsfall fest. Interne Notizen und Kosten sieht der Mieter nicht, wohl aber den Termin und einen Hinweis auf Neues, auf Wunsch auch als Mitteilung auf seinem Gerät (ohne Inhalt). Ein vom Mieter gemeldeter Notfall kommt sofort als Mitteilung aufs Gerät, auch in der Ruhezeit, und erinnert täglich, bis jemand reagiert.",
      "Aus dem Schaden entstehen der Auftrag an den Handwerker und die Terminankündigung an den Mieter als PDF; verschickt wird nichts von selbst.",
    ]);
    s.bild("aufgaben", 400);
  });

  // ── Interessenten (Paket „interessenten“) ──────────────────────────────────
  s.block(() => {
    s.titel("7a  Interessenten und Neuvermietung");
    s.absatz(
      "Anfragen zu einer freien Einheit vom ersten Kontakt bis zum Vertrag: Stand, Besichtigungstermin, Notizen und Verlauf an einer Stelle. Die Selbstauskunft füllt der Interessent selbst aus – über einen Link, ohne Konto, am Handy.",
    );
    s.punkte([
      "Ein Vorgang je Einheit bündelt Angebot, Exposé, Besichtigungen, Interessenten und Links. Miete, Nebenkosten und Kaution stehen einmal im Angebot; Links, Exposé und die Übernahme als Mieter sind daraus vorbelegt. Kalte Nebenkosten und Heizkosten schlägt die App aus der letzten Nebenkostenabrechnung vor, mit Rechenweg.",
      "Eine Schrittleiste führt vom Angebot bis zur Übergabe: Sie zeigt, was erledigt ist, was fehlt und was als Nächstes kommt, und jeder Schritt führt mit einem Knopf an die richtige Stelle. Was dem Mietvertrag später fehlen würde, steht früh da.",
      "Vertragsbedingungen wie Zustand, Reparaturen, Schlüssel und Umlageschlüssel stehen schon vor der Übernahme fest. Die Schlüssel pflegt man einmal an der Wohnung; Bedingungen und Übergabeprotokoll schlagen sie vor. Vertragsentwurf und Mietvertrag entstehen aus derselben Quelle; weicht der Vertrag davon ab, zeigt die App das an.",
      "Kommt der Strom der Wohnung aus einer Anlage des Hauses, etwa einem Blockheizkraftwerk, kann der Vertrag ihn auf Wunsch in die Vorauszahlung auf Betriebskosten aufnehmen, mit Hinweis auf das rechtliche Risiko.",
      "Übernimmt eine öffentliche Stelle die Miete, entstehen ein Mietangebot zum Vorlegen und ein Vertragsentwurf (der Vertragstext, gekennzeichnet und ohne Unterschrift), bevor es einen Vertrag gibt; die Zahl der einziehenden Personen lässt sich dabei anpassen. Den Bescheid lädt die Person über ihren Link hoch oder der Vermieter selbst.",
      "Drei Links für drei Zeitpunkte: vor der Besichtigung nur Name und Kontakt, bei Anmietungsinteresse Beruf, Einkommen und Haushalt, nach der Entscheidung Nachweise und Vertragsdaten. Grundlage ist die Orientierungshilfe der Datenschutzkonferenz; unzulässige Fragen stellt die App nicht. Auf Wunsch schützt eine PIN den Link; eine Übersicht zeigt alle offenen Links.",
      "Eingaben sind Vorschläge. Der Vermieter übernimmt je Feld, und aus dem ausgewählten Interessenten entsteht nach einer Prüfung das Mietverhältnis, mit Selbstauskunft und Nachweisen als geschützten Dokumenten und einem vorbelegten Entwurf des Mietvertrags.",
      "Nach einer Absage und nach dem Vertragsschluss erinnert die App daran, nicht mehr nötige Daten zu löschen.",
      "Zum Einzug entsteht die Wohnungsgeberbestätigung als PDF; für den Onlinedienst der Meldebehörde stehen die Angaben zum Kopieren bereit.",
    ]);
  });

  // ── Erinnerungen ──────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("7b  Erinnerungen: die App meldet sich");
    s.absatz(
      "Was ansteht, muss man nicht suchen: Eine Glocke zeigt die Zahl neuer Hinweise, die Seite „Was steht an“ ordnet sie nach überfällig, diese Woche und später. Jede Person stellt selbst ein, woran sie erinnert werden will, und bekommt nur Hinweise zu den Objekten, die sie sieht.",
    );
    s.punkte([
      "„Als Nächstes“ auf der Übersicht zeigt die fünf dringendsten Punkte über alle Bereiche: Fristen mit Rechtsfolge zuerst, dann Rückstände, überfällige Aufgaben und was bald fällig ist, dazu offene Kontoumsätze. Ein Knopf führt an die Stelle, Aufgaben hakt man direkt ab.",
      "Gleichartige Hinweise stehen in einer aufklappbaren Zeile, etwa „15 Nebenkostenabrechnungen mit Frist 31.12.“.",
      "Anlässe: fällige und überfällige Aufgaben, Kündigungstermine von Verträgen (Vorlauf einstellbar), Mietrückstände nach der Schonfrist und wann sie ausgeglichen sind, Ende der Zinsbindung, Ablauf des Energieausweises, Ende befristeter Mietverhältnisse, Frist der Nebenkostenabrechnung, Schadensmeldungen von Mietern und offene Schäden, montags eine Wochenübersicht. Zum selben Anlass steht nur ein Hinweis da, nicht Frist und Aufgabe nebeneinander.",
      "Auf Wunsch als Mitteilung am Handy oder Computer – auch auf dem iPhone, wenn die App installiert ist. Nachts ist Ruhe, danach kommen die Hinweise gebündelt. Die Texte nennen weder Mieter noch Beträge; Einzelheiten stehen in der App.",
      "Ein KI-Assistent kann fragen „Was steht an?“ und bekommt dieselbe Liste.",
    ]);
    s.bild("was-steht-an", 400);
  });

  // ── Einrichten (Paket „einstieg“) ───────────────────────────────────────────
  s.block(() => {
    s.titel("7c  Einrichten: was noch fehlt");
    s.absatz(
      "Neue Vermieter führt die Übersicht in fünf Schritten vom ersten Wohnobjekt zur ersten Mietzahlung. Danach zeigt die Seite „Einrichten“, welche Angaben noch fehlen, damit Abrechnungen, Mietkonto und Steuer-Report stimmen – etwa Wohnfläche, Kaution, Personenzahl, Abschreibung oder der Rücklagenanteil im Hausgeld – mit dem Nutzen in einem Satz und einem Link direkt zur Stelle, an der man es nachträgt.",
    );
    s.punkte([
      "Fortschritt der nötigen Punkte; was man nicht braucht, blendet jede Person für sich aus. Eine Karte auf der Übersicht erinnert, solange Nötiges fehlt.",
      "Jede Person sieht nur Punkte zu ihren Objekten; ein KI-Assistent kann fragen „Was fehlt noch?“ und gezielt nachpflegen.",
      // Paket „einstieg2“
      "Personen mit eingeschränktem Zugriff bekommen beim Einladen gleich ihren Eigentümer bzw. freigegebene Objekte; leere Seiten sagen, was dorthin gehört, in welcher Reihenfolge es angelegt wird und wer fehlende Rechte einrichtet.",
      "Alte Mietverhältnisse nachtragen: Liegt der Beginn länger zurück, fragt das Formular „Mietkonto führen ab …“ (Vorgabe laufender Monat, optional ein Anfangsstand) – frühere Monate erscheinen dann nicht als Rückstand.",
      "Jede Person wählt ihre Ansicht: Eigenheim, Vermietung oder beides. Wer nur das eigene Haus verwaltet, sieht keine Mieter, kein Mietkonto und keine Nebenkostenabrechnung. Ausgeblendet wird nur die Anzeige; Daten und Rechte bleiben gleich.",
    ]);
  });

  // ── Kontoabgleich (Paket „konto“) ─────────────────────────────────────────────
  s.block(() => {
    s.titel("7d  Kontoabgleich");
    s.absatz(
      "Statt jede Zahlung von Hand zu erfassen, lädt man den Kontoauszug als CSV-Datei aus dem Online-Banking hoch – die App hat keinen Zugang zum Konto. Sie erkennt Mieten, Darlehensraten, Hausgeld und Grundsteuer und bucht sichere Treffer sofort; alles andere legt sie mit Vorschlag und Begründung zur Prüfung vor.",
    );
    s.punkte([
      "Sicher ist nur, was zu einer bestätigten IBAN gehört und dessen Betrag passt: Warmmiete laut Mietkonto, Zins plus Tilgung der Rate, bisheriges Hausgeld, Grundsteuer-Rate.",
      "Einmal bestätigen und „Zuordnung merken“ – ab dann geht es von selbst, auch wenn eine andere Person für den Mieter zahlt. Private Umsätze blendet eine Regel aus.",
      "Nichts doppelt: dieselbe Datei erneut einlesen ist unbedenklich, schon von Hand erfasste Zahlungen werden verknüpft statt neu gebucht, jede automatische Buchung lässt sich zurücknehmen.",
      "Schon erfasste Mieten verknüpft die App beim Einlesen selbst, wenn Betrag, Mietverhältnis und Monat eindeutig passen – gebucht wird dabei nichts, und jede Verknüpfung lässt sich zurücknehmen.",
      "Jahresbuchungen zählen mit: Zwölf Raten teilen sich die Jahresbuchungen für Zinsen und Tilgung, vier Lastschriften die Grundsteuer zweier Wohnungen. Die App zeigt, wie viel einer Buchung noch offen ist, und warnt bis dahin vor dem doppelten Buchen.",
      "Darlehensraten führen die Restschuld nach; der Rücklagenanteil im Hausgeld fließt vorläufig in den Steuer-Report.",
      "Eine Lastschrift für mehrere Einheiten (z. B. die Grundsteuer zweier Wohnungen) lässt sich aufteilen – auf Wunsch nach der erfassten Jahres-Grundsteuer, sodass über das Jahr jede Einheit genau ihren Betrag trägt; gemerkt kommt die nächste Rate schon ausgerechnet.",
      "Eine gemeinsame Grundsteuer-Lastschrift erkennt die App schon beim ersten Mal und schlägt die Aufteilung vor („Betrag entspricht den Raten von WE 2 und WE 3“) – gebucht wird erst nach Prüfung.",
      "Jeder bestätigte Umsatz lässt sich zurücknehmen: Was er angelegt hat, wird gelöscht, vorher vorhandene Buchungen bleiben; die Rückfrage nennt beides, die Restschuld eines Darlehens geht auf den Stand davor.",
      "Buchungen, die in einer versendeten Nebenkostenabrechnung stehen oder steuerlich verteilt sind (erstes Jahr vorbei), sind gegen Löschen und Ändern von Betrag und Datum gesperrt; die App nennt Grund und Weg (Abrechnung auf Entwurf zurücksetzen bzw. Verteilung aufheben).",
      "Eine versendete Nebenkostenabrechnung ist fest, ebenso die abgerechneten Hauskosten-Posten und die Grundsteuer dahinter: Zum Berichtigen setzt man sie auf Entwurf zurück, ihr Ergebnis verschwindet so lange aus dem Mietkonto.",
      "Nachzügler-Rechnungen lassen sich in den Hauskosten auch nach dem Versand ergänzen: Sie zählen nur für noch offene Abrechnungen, der Anteil schon abgerechneter Mieter bleibt beim Vermieter. Betrifft ein Posten eine abgerechnete Einheit nicht, lässt sie sich mit einer Begründung ausnehmen.",
    ]);
  });

  // ── Mietvertrag, Übergabe ─────────────────────────────────────────────────
  s.block(() => {
    s.titel("8  Mietvertrag und Übergabeprotokoll");
    s.punkte([
      "Mietvertrag erstellen: Ein Formular wird aus den vorhandenen Daten vorbelegt (auch Anschrift und Konto der Einheit), die App prüft die Angaben und erzeugt den Wohnraummietvertrag als PDF – für Häuser mit Grundstück und wählbaren Regelungen zu Garten, Winterdienst und Wartung. Der Vertrag regelt auch die Belegung, auf Wunsch mit der Zahl der Personen bei Einzug, dazu Namensschilder, weitere Schlüssel und Teppichböden, und nennt auf Wunsch E-Mail und Telefon der Mieter. Umlageschlüssel gelten je Kostenart oder wie in der Eigentümergemeinschaft, mit einer Vorgabe am Wohnobjekt; die Nebenkostenabrechnung weist auf Abweichungen hin. Nach dem Erzeugen öffnet sich das PDF.",
      "Der fertige Vertrag ist ein PDF ohne Beiblatt zum direkten Weitergeben: auf Wunsch mit dem Unterschriftsbild des Vermieters (nur unbefristet, ohne Staffel- oder Indexmiete und ohne langen Kündigungsverzicht, weil das Gesetz sonst die Schriftform verlangt; nie vorausgewählt) und mit einem Klick als E-Mail-Entwurf an die Mieter; gesendet wird erst nach der Vorschau.",
      "Unterschriebenes Exemplar: Scan oder Foto des unterschriebenen Vertrags anhängen (mit Datum und wer unterschrieben hat), dazu Nachträge und Anlagen; am Mietverhältnis steht, welcher Vertrag gilt – auch für ältere, außerhalb der App erstellte Verträge. Fehlt das Exemplar 14 Tage nach dem Erzeugen, erinnert die App.",
      "Kündigung und Auszug: Kündigung erfassen, die App rechnet Frist und Mietende mit Rechenweg, erzeugt die Bestätigung an die Mieter und schlägt Aufgaben zum Auszug vor. Ist etwas getan, etwa die Kaution abgerechnet oder das Protokoll abgeschlossen, hakt die App ihre Aufgabe dazu selbst ab. Kündigen beide Seiten, gilt das frühere Ende. Für ein Ende im Einvernehmen gibt es einen Aufhebungsvertrag als Muster mit Unterschriften. Ein Kündigungsschreiben erzeugt die App nicht.",
      "Übergabeprotokoll bei Ein- und Auszug am Handy: Zustand je Raum, Mängel mit Fotos, Schlüssel, Zählerstände und Unterschriften mit dem Finger. Abgeschlossen wird daraus ein unveränderliches PDF.",
      "Alte Papierprotokolle lassen sich nachtragen – auch durch einen KI-Assistenten als Entwurf – und mit dem Vermerk „auf Papier unterschrieben“ abschließen. Abschließen bleibt Sache des Menschen.",
    ]);
    s.bilderReihe(
      [
        { name: "uebergabe-handy", anteil: 1, text: "Übergabeprotokoll am Handy" },
        { name: "mietvertrag", anteil: 2.6, text: "Mietvertrag: vorbelegtes Formular" },
      ],
      330,
    );
  });

  // ── Mieter ────────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("9  Zugang für Mieter");
    s.absatz(
      "Mieter bekommen auf Einladung einen eigenen, kleinen Bereich mit E-Mail und Passwort, auf Wunsch mit zweitem Faktor. Sie sehen nur ihr eigenes Mietverhältnis und nur das, was der Vermieter freigibt: Eckdaten, freigegebene Dokumente, ihre Nebenkostenabrechnungen, Ansprechpartner im Haus, abgeschlossene Übergabeprotokolle und – wenn der Vermieter es einschaltet – ihr Mietkonto. Freigeben kann nur ein Mensch in der App, kein Programm.",
    );
    s.bilderReihe(
      [
        { name: "mieterportal", anteil: 2.3, text: "Der Bereich der Mieterin: Eckdaten von Vertrag und Wohnung" },
        { name: "mieterportal-dokumente", anteil: 1, text: "Freigegebene Dokumente am Handy" },
      ],
      300,
    );
  });

  // ── Handy ─────────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("10  Am Handy und als App");
    s.seitlich(
      (textBreite) => {
        s.absatz(
          "Alle Seiten sind für das Handy gebaut. Die App lässt sich über einen Knopf auf dem Startbildschirm ablegen und öffnet sich dann in einem eigenen Fenster.",
          textBreite,
        );
        s.punkte(
          [
            "Leiste am unteren Rand: Start, Wohnungen, Hinzufügen (Beleg fotografieren, Mietzahlung, Aufgabe, Schaden, Zählerstand, Anfahrt), Suche und Menü.",
            "Kurze Wege zum Inhalt: oben nur die passende Aktion, alles Weitere hinter drei Punkten; ein Knopf für alle Filter.",
            "Teilen an die App: Ein PDF oder Foto aus einer anderen App landet per Teilen-Menü direkt im Eingang (Android).",
            "Übergabeprotokoll vor Ort aufnehmen, mit Kamera und Unterschrift.",
            "Lange Beschreibungen und Notizen in Listen sind auf drei Zeilen gekürzt und lassen sich mit „mehr anzeigen“ aufklappen.",
            "Formulare füllen am Handy den Bildschirm; am Rechner stehen sie neben der Liste, große auf einer eigenen Seite.",
            "Listen erscheinen am Handy als Karten; Objekte und Einheiten wählt man in einem Blatt von unten, mit Suche.",
            "Helles und dunkles Erscheinungsbild.",
          ],
          textBreite,
        );
      },
      "start-handy",
      140,
      230,
    );
  });

  // ── KI ────────────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("11  Für KI-Assistenten und Programme");
    s.absatz(
      "Die App bringt eine Schnittstelle für KI-Assistenten (MCP) und eine klassische Programmierschnittstelle (REST) mit. Der Zugang läuft über persönliche Schlüssel, die nur lesen oder auch schreiben dürfen und nie mehr können als die Person selbst.",
    );
    s.punkte([
      "Ein Assistent kann fragen und nachschlagen: „Wer wohnt in WE 2 und wie hoch ist die Kaltmiete?“",
      "Er kann Dokumente hochladen, ihren Text lesen und sie selbst dem richtigen Haus, Mietverhältnis oder der Abrechnung zuordnen.",
      "Er kann ein Übergabeprotokoll aus einem Scan als Entwurf eintragen, mit Räumen, Schlüsseln, Zählerständen und Fotos. Prüfen und abschließen bleibt Sache des Menschen.",
      "Die KI-Auswertung einer Abrechnung oder eines Dokuments lässt sich über REST mit Schreib-Schlüssel anstoßen, über MCP nicht.",
      "Löschen, Verwaltung und Freigaben für Mieter gehen über diese Schnittstellen bewusst nicht.",
    ]);
  });

  // ── Sicherheit ────────────────────────────────────────────────────────────
  s.block(() => {
    s.titel("12  Sicherheit und Betrieb");
    s.punkte([
      "Anmeldung für die Verwaltung über GitHub oder Google, nur auf Einladung; zweiter Faktor für alle Konten möglich. Rollen: Betrachter, Bearbeiter, Administrator.",
      "Jede Änderung steht im Protokoll: wer, wann, was und über welchen Weg.",
      "Selbst gehostet als Docker-Stack; die Daten bleiben auf dem eigenen Server. Der Stack sichert die Datenbank regelmäßig (Standard alle 24 Stunden) und vor jeder Änderung des Datenbankschemas.",
      "Öffentliche Seiten für Datenschutz, Nutzungsbedingungen und Impressum, deren Text sich nach dem richtet, was tatsächlich eingerichtet ist.",
    ]);
    s.unterschrift(`Stand: Version ${version}, ${stand}. Erfundene Beispieldaten in allen Abbildungen.`);
  });
}
