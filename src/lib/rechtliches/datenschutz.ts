// Text der Datenschutzerklärung (/datenschutz). Reine Funktion des Kontexts (kontext.ts); jede Aussage muss zum Code
// passen. Ändert sich, was die App verarbeitet oder wohin Daten gehen, hier im selben Commit anpassen und
// RECHTLICHES_FASSUNG erhöhen (AGENTS.md).

import { anschriftEinzeilig, kontaktWeg, wer, type RechtlicherKontext, type RechtsAbschnitt } from "./kontext";

function liste(werte: string[]): string {
  return werte.length ? ` (${werte.join(", ")})` : "";
}

/** Empfänger „KI-Auswertung“ – nur mit wirksamem Endpunkt, nur die Art (src/lib/rechtliches/ki-art.ts). */
function kiEmpfaenger(ki: RechtlicherKontext["ki"]): string[] {
  if (!ki) return [];
  const was =
    "Wählt eine berechtigte Person bei einem Dokument oder einer Abrechnung „An die KI senden“, bei einem Verkaufs-Exposé „Exposé auslesen“ oder bei einem Mietspiegel „Vergleichsmiete vorschlagen“, bei einem Exposé oder Foto „Zustand vorschlagen“ oder bei einem Protokoll, Wirtschaftsplan oder einer Hausgeldabrechnung „Auf Warnzeichen prüfen“ (oder löst sie das über die Programmierschnittstelle mit einem Key mit Schreibrecht aus), wird genau dieses Dokument übertragen – die Datei (PDF oder Bild) bzw. ihr ausgelesener Text – zusammen mit einer festen Arbeitsanweisung; beim Mietspiegel zusätzlich Ort, Baujahr, Fläche, Zimmerzahl und Lage der Einheit, beim Zustand Baujahr, Art des Objekts und die schon erfassten Zustände der Bauteile (keine Angaben zu Personen). Protokolle von Eigentümerversammlungen können Namen anderer Eigentümer enthalten; die KI ist angewiesen, sie nicht in ihr Ergebnis zu übernehmen. Andere Daten gehen nicht dorthin, und ohne diesen Auftrag geschieht nichts. Das Ergebnis wird hier gespeichert und ist nur ein Vorschlag; übernommen wird es erst nach Bestätigung.";
  if (ki === "fremd") {
    return [
      `KI-Auswertung durch einen fremden Dienst: Der Betreiber hat einen externen KI-Dienst (Sprachmodell eines Anbieters) eingerichtet. ${was} Für die Übertragung gelten zusätzlich die Bedingungen und Datenschutzbestimmungen des Anbieters. Dokumente können personenbezogene Daten enthalten, etwa Namen und Anschriften in Abrechnungen.`,
    ];
  }
  return [`KI-Auswertung im eigenen Netz: Der Betreiber hat ein Sprachmodell auf einem Rechner in seinem eigenen Netz eingerichtet. ${was} Das Dokument verlässt dabei das Netz des Betreibers nicht.`];
}

/** Paket „mailversand“: was die App sendet, wer es auslöst und was gespeichert wird. */
function versandAbschnitt(versand: RechtlicherKontext["versand"]): RechtsAbschnitt[] {
  if (!versand) return [];
  const gespeichert =
    "Gespeichert werden je gesendeter E-Mail Empfänger, Betreff, Text, Namen und Größe der Anhänge (als Verweis auf das Dokument oder Foto), Absender, Versandweg, Zeitpunkt, wer sie gesendet hat, Nachrichtenkennung und ob der Server sie angenommen hat; ebenso nicht gesendete Entwürfe. Sie bleiben, bis eine berechtigte Person sie löscht; E-Mails an Mietinteressenten löscht die App spätestens zusammen mit deren Kontaktdaten.";
  if (versand === "frueher") return [{ titel: "Gesendete E-Mails", absaetze: ["Derzeit sendet die App keine E-Mails.", gespeichert] }];
  return [
    {
      titel: "Gesendete E-Mails",
      absaetze: [
        "Personen der Verwaltung können aus der App E-Mails senden: Schreiben zum Mietverhältnis als PDF an die Mieter (auch die Nebenkostenabrechnung), Mietangebot und Vertragsentwurf an Mietinteressenten, Aufträge mit Beschreibung, Anschrift und Fotos eines Schadens an Handwerker, Antworten auf eingegangene E-Mails und abgelegte Dokumente an Empfänger, die die Person selbst einträgt (etwa Hausverwaltung, Bank oder Steuerberatung). Jede einzelne E-Mail sieht sich eine Person vorher an und sendet sie selbst; von allein, durch Zeitpläne, Programme oder KI-Assistenten geht keine hinaus. Zweck sind vorvertragliche Maßnahmen, die Durchführung des Mietverhältnisses und die Verwaltung der Immobilie (Art. 6 Abs. 1 lit. b und f DSGVO).",
      ],
      punkte: [
        "Name und Telefonnummer eines Mieters gehen an einen Handwerker nur, wenn die Person der Verwaltung das für diesen Auftrag ausdrücklich auswählt oder selbst hineinschreibt.",
        "Selbstauskünfte und Nachweise von Mietern lassen sich nicht anhängen.",
        gespeichert,
        "E-Mails werden auf dem Weg zum Anbieter verschlüsselt übertragen (TLS), der Inhalt selbst ist nicht Ende-zu-Ende verschlüsselt. Die App misst nicht, ob eine E-Mail geöffnet wurde.",
      ],
    },
  ];
}

/** Wer die gesendeten E-Mails verarbeitet. */
function versandEmpfaenger(versand: RechtlicherKontext["versand"]): string[] {
  const danach = "Von dort gehen sie an den E-Mail-Anbieter der Empfänger. Übermittelt werden Absender, Empfänger, Betreff, Text und Anhänge. Es gelten zusätzlich die Datenschutzbestimmungen des Anbieters.";
  if (!versand || versand === "frueher") return [];
  const wege: string[] = [];
  if (versand.gmail) wege.push(`Google (Gmail) beim Senden: E-Mails, die eine Person der Verwaltung aus der App sendet, übergibt der Server an Google; sie liegen auch im Ordner „Gesendet“ des verbundenen Postfachs. ${danach}`);
  if (versand.smtp) wege.push(`E-Mail-Anbieter des Betreibers beim Senden: E-Mails, die eine Person der Verwaltung aus der App sendet, übergibt der Server verschlüsselt an den dafür eingetragenen Mailserver (SMTP); je Eigentümer kann das ein anderer sein. ${danach} Welcher Anbieter das ist, nennt der Betreiber auf Anfrage.`);
  return wege;
}

function gmailAbschnitt(gmail: RechtlicherKontext["gmail"], sendet: boolean): RechtsAbschnitt[] {
  if (!gmail) return [];
  const limitedUse =
    `Die über Google-Schnittstellen erhaltenen Daten werden ausschließlich verwendet, um die Korrespondenz in dieser Installation anzuzeigen, zuzuordnen${sendet ? ", zu beantworten" : ""} und durchsuchbar zu machen. Sie werden nicht verkauft, nicht für Werbung genutzt und von dieser App nicht zum Trainieren von KI-Modellen verwendet. An andere gehen sie nur, soweit eine berechtigte Person es für eine Funktion dieser App ausdrücklich veranlasst (etwa einen Anhang an die KI-Auswertung schickt oder die Daten mit ihrem eigenen Key abruft). Die Nutzung entspricht der Google API Services User Data Policy einschließlich der Anforderungen zur eingeschränkten Nutzung (Limited Use).`;
  if (gmail === "getrennt") {
    return [
      {
        titel: "E-Mails aus Gmail",
        absaetze: [
          "Derzeit ist kein Gmail-Postfach verbunden; es werden keine E-Mails abgerufen. Früher abgerufene E-Mails (Absender, Empfänger, Betreff, Datum, Text) und ihre Anhänge bleiben gespeichert, bis eine berechtigte Person sie löscht.",
          limitedUse,
        ],
      },
    ];
  }
  return [
    {
      titel: "E-Mails aus Gmail",
      absaetze: [
        "Ein Administrator hat sein Gmail-Postfach verbunden, damit die Korrespondenz mit Hausverwaltungen, Mietern und Ansprechpartnern hier abgelegt wird. Die App erhält dafür von Google nur das Recht, das Postfach zu lesen (gmail.readonly).",
        ...(sendet ? ["Zusätzlich hat die Person, der das Postfach gehört, Google ausdrücklich erlaubt, dass die App daraus sendet (gmail.send); senden kann darüber nur sie selbst, mehr dazu unter „Gesendete E-Mails“."] : []),
      ],
      punkte: [
        "Abgerufen wird alle 15 Minuten und auf Knopfdruck. Die App fragt bei Google nur nach Nachrichten, deren Absender oder Empfänger eine hier hinterlegte Adresse ist (Hausverwaltungen, Ansprechpartner, Mieter, Regeln). Andere Nachrichten des Postfachs ruft sie nicht ab und speichert sie nicht.",
        "Gespeichert werden je Nachricht Absender, Empfänger (auch Kopie), Betreff, Datum, Nachrichtenkennung und der Text; Anhänge werden als Dokumente abgelegt. HTML-Inhalte werden zu Text umgewandelt, nichts aus der E-Mail wird nachgeladen.",
        sendet ? "Die App ändert, markiert oder löscht nichts im Postfach; gesendete E-Mails legt Gmail dort selbst ab." : "Über das Postfach sendet die App keine E-Mails und ändert, markiert oder löscht dort nichts.",
        "Der Zugang zum Postfach (Refresh-Token) liegt verschlüsselt in der Datenbank. Beim Trennen wird er bei Google widerrufen und hier gelöscht; die bereits abgelegten E-Mails bleiben, bis eine berechtigte Person sie löscht.",
      ],
      danach: [limitedUse],
    },
  ];
}

export function datenschutzAbschnitte(k: RechtlicherKontext): RechtsAbschnitt[] {
  const b = k.betreiber;
  const kontakt = kontaktWeg(b);
  return [
    {
      titel: "Worum es geht",
      absaetze: [
        "Diese Installation der Immobilienverwaltung ist ein privat betriebenes, nicht öffentliches Werkzeug, mit dem ein Vermieter seine Einheiten (Wohnungen, Häuser, Stellplätze), Mietverhältnisse, Abrechnungen und Unterlagen verwaltet. Anmelden kann sich nur, wer eingeladen wurde: Personen, die bei der Verwaltung helfen, Eigentümer und Miteigentümer für die Daten ihrer eigenen oder für sie freigegebenen Objekte, und Mieter für ihren eigenen Bereich. Wer sich für eine Einheit interessiert, kann über einen Link, den der Vermieter weitergibt, ohne Anmeldung Angaben machen (siehe „Für Mietinteressenten“). Diese Erklärung beschreibt, welche Daten diese Installation verarbeitet – für die Personen, die sie nutzen, und für die Mieter und Mietinteressenten, deren Angaben hier verwaltet werden.",
      ],
    },
    {
      titel: "Verantwortlich",
      absaetze: [
        `Verantwortlich ist ${wer(b)}.${b?.vertretenDurch ? ` Vertreten durch: ${b.vertretenDurch}.` : ""}${b?.anschrift ? ` Anschrift: ${anschriftEinzeilig(b.anschrift)}.` : ""} Fragen zum Datenschutz und alle unten genannten Anliegen richten Sie ${kontakt}.`,
      ],
    },
    {
      titel: "Welche Daten verarbeitet werden",
      punkte: [
        "Verwaltung des Bestands: Wohnobjekte und Einheiten (Lage, Flächen, Kaufunterlagen), Hausverwaltungen, Mietverhältnisse (Beginn, Ende, Miete, Vorauszahlung, Kaution, Verlauf der Miete mit Grund der Änderung, abweichende Beträge einzelner Monate mit Grund, ein daraus gerechnetes Mietkonto mit fälligen Beträgen, Zahlungen und Rückständen; die Kaution mit Art der Anlage, Bank und Konto der Anlage, Einzahlungen, Zinsen, Einbehalten mit Grund und Rückzahlung; der Verlauf erstellter Zahlungserinnerungen und Mahnungen mit Datum, Frist, offenem Betrag und Versandweg; die vereinbarte Art der Mietanpassung mit Indexstand und der Verlauf der Mieterhöhungsverlangen und Indexerklärungen mit bisheriger und neuer Miete, Versand, Zugang und Ergebnis; Kündigungen mit Zugang, Form, angegebenem Grund und Mietende sowie Aufhebungsverträge mit den Vereinbarungen und einer etwaigen Ausgleichszahlung), Mieter (Name und, soweit angegeben, E-Mail-Adresse, Telefon und die Anrede für Schreiben), abweichende Bankverbindungen für Mietzahlungen je Objekt oder Einheit (IBAN, Kontoinhaber, Bank), Zähler und Zählerstände (auf Wunsch mit einem Foto der Ablesung), Aufgaben und Verträge, Schäden an Objekten und Einheiten (Beschreibung, Fotos, Verlauf mit Zeitpunkt und Person, beauftragter Handwerker, Termin, Kosten, wer sie nach Entscheidung des Vermieters trägt, Angaben zu einem Versicherungsfall).",
        "Eigentümer, deren Immobilien hier verwaltet werden (auch Dritte wie Angehörige oder Miteigentümer): Name oder Firma, ob natürliche Person oder Gesellschaft, Anschrift, vertreten durch, E-Mail, Telefon, Bankverbindung, Notizen, ihre Anteile an Objekten und Einheiten sowie, soweit eingetragen, die Steuer-Identifikationsnummer bzw. Steuernummer (verschlüsselt gespeichert, nur Administratoren sichtbar, nie über Schnittstellen ausgegeben), und, soweit hinterlegt, ein Bild ihrer Unterschrift (sichtbar nur für Administratoren und Personen, deren Zugang mit dem Eigentümer verknüpft ist; nie über Schnittstellen ausgegeben; es kommt nur auf Klick einer dieser Personen in ein Schreiben und ist jederzeit löschbar, schon erzeugte Schreiben behalten es). Zweck: Verwaltung und Vermietung ihrer Immobilien, Angabe als Vermieter in Mietverträgen und Exposés, Auswertungen und Steuer-Report je Eigentümer (Art. 6 Abs. 1 lit. b und f DSGVO). Mieter sehen von ihnen nur Name, Anschrift, E-Mail und Telefon. Ein Administrator kann Personen (etwa Eigentümern oder Miteigentümern) einen eigenen, eingeschränkten Zugang geben: Sie sehen und bearbeiten dann die Daten der Objekte, an denen ihr Eigentümer beteiligt ist oder die für sie freigegeben sind – einschließlich der Mieter, Unterlagen und Zahlungen dieser Objekte; von anderen Eigentümern sehen sie nur den Namen und den Anteil. Ein Eigentümer mit eigenem Zugang kann zudem sein eigenes Gmail-Postfach verbinden; abgerufen wird dann nur Post zu Adressen seiner Objekte.",
        "Ansprechpartner: Name, Firma, E-Mail, Telefon, Anschrift und Notizen zu Personen wie Hausmeistern, Handwerkern oder Mitgliedern des Beirats, soweit eingetragen.",
        "Eigene Notizen im Bereich „Wissen“: Titel, Text (zum Beispiel die zuständige Stelle mit Ansprechpartner), ein Prüfdatum und wer sie angelegt hat; alle Personen der Verwaltung können sie lesen, Mieter nicht.",
        "Dokumente: hochgeladene oder geteilte Dateien (zum Beispiel Abrechnungen, Verträge, Korrespondenz) samt dem daraus ausgelesenen Text; erzeugte Mietverträge; Übergabeprotokolle mit Raumzustand, Zählerständen, Schlüsseln, Fotos und den am Gerät gezeichneten Unterschriften; Fotos und Grundrisse der Einheiten sowie Angaben für ein Exposé zur Neuvermietung und die daraus erzeugten Exposés (PDF). Fotos einer bewohnten Einheit können Einrichtung und Gegenstände der Bewohner zeigen. Ein Exposé enthält keine Angaben zu Mietern, aber die Kontaktangaben des Vermieters; die App veröffentlicht es nicht – weitergegeben wird es nur durch den Vermieter selbst. Der Text wird auf diesem Server ausgelesen und durchsuchbar gemacht; bei gescannten PDFs und Fotos von Schriftstücken gewinnt ihn eine Texterkennung, die ebenfalls nur auf diesem Server läuft – dafür geht nichts nach außen.",
        "Finanzdaten: Abrechnungen mit Posten, Buchungen, Darlehen und Grundsteuer; daraus ein Steuer-Report. Für Objekte, deren Kauf erwogen wird, Angebotsdaten, ein Link zur Anzeige, Verkaufs-Exposés und die daraus ausgelesenen Angaben (mit den Kontaktdaten des Anbieters, etwa eines Maklers), Rechenszenarien des Kaufrechners mit Kaufpreis, Finanzierung, Miete und dem dort angenommenen persönlichen Grenzsteuersatz sowie die ortsübliche Vergleichsmiete (auch aus einem hochgeladenen Mietspiegel); dazu der Zustand der Bauteile mit Notizen, Besichtigungen mit Teilnehmern, Eindruck, Antworten und Fotos, die Liste der angeforderten Unterlagen und Hinweise aus Unterlagen der Eigentümergemeinschaft; eine erzeugte Finanzierungsübersicht für die Bank wird als Dokument gespeichert und nur von der Person selbst weitergegeben. Berechnet wird nur in dieser Installation.",
        "Kontoumsätze (Kontoabgleich): Lädt eine Person der Verwaltung den Kontoauszug ihres Bankkontos als Datei hoch (kein Zugriff auf das Konto selbst), liest die App Datum, Betrag, Name der Gegenseite, Verwendungszweck und IBAN jeder Zeile. Die Datei selbst wird nicht gespeichert, nur Dateiname, Zeitpunkt, Zahl der Zeilen, Zeitraum und eine Prüfsumme. Von erledigten (gebuchten, verknüpften) Umsätzen bleiben nur ein Fingerabdruck, Datum, Betrag, Status und der Verweis auf die Buchung (beim Hausgeld der Rücklagenanteil), von übergangenen nur der Fingerabdruck. Für noch offene Vorschläge bleiben zusätzlich Name der Gegenseite, Verwendungszweck und die IBAN – das sind auch Namen und Kontodaten Dritter, etwa von Mietern oder Personen, die für sie zahlen –, bis der Umsatz erledigt ist, höchstens 90 Tage. IBANs werden nie im Klartext gespeichert, sondern nur als Schlüssel, der sich ohne den Schlüssel der Installation nicht zurückrechnen lässt, und angezeigt nur gekürzt (Länderkennung und letzte vier Stellen). Bestätigt die Person eine Zuordnung, merkt sich die App diesen Schlüssel am Mietverhältnis, Darlehen bzw. an der Einheit, bis die Zuordnung gelöscht wird. Importe und offene Vorschläge sieht nur die Person, die eingelesen hat.",
        "Konten der Verwaltung: E-Mail-Adresse, Name und, soweit übermittelt, die Adresse des Profilbilds, wie sie der Anmeldedienst bei der Anmeldung übermittelt, die Kennung des Kontos dort und die bei der Anmeldung ausgegebenen Zugangsdaten des Dienstes; dazu Rolle und Zeitpunkt der letzten Anmeldung. Ein Passwort für diese Konten erhält die App nicht.",
        "Sitzungen: ein Sitzungs-Cookie und der zugehörige Eintrag in der Datenbank mit Ablaufzeit; ist ein zweiter Faktor eingerichtet, sein Geheimnis (verschlüsselt) und die Wiederherstellungscodes (nur als Prüfwert).",
        "API-Keys: Name, Rechte, Ablauf und Zeitpunkt der letzten Nutzung; der Key selbst nur als Prüfwert.",
        "Protokoll (AuditLog): wer wann was angelegt, geändert oder gelöscht hat, über welchen Weg (Web, API-Key oder Hintergrundaufgabe), dazu Anmeldeereignisse wie fehlgeschlagene Passwort-Anmeldungen. Es lässt sich in der App weder ändern noch löschen.",
        "Erinnerungen der Verwaltung: je Person, woran die App erinnert hat (Art des Anlasses, Verweis auf den Eintrag, Stichtag, bei Mietrückständen der offene Betrag), wann der Hinweis entstand, gelesen und als Mitteilung gesendet wurde, sowie die eigenen Einstellungen dazu (Anlässe, Vorlauf, Ruhezeit, Mitteilungen mit oder ohne Einzelheiten). Schaltet eine Person Mitteilungen auf einem Gerät ein, speichert die App das Abonnement dieses Browsers (Adresse beim Push-Dienst und Schlüssel, verschlüsselt), den Namen des Geräts aus dem Browser (etwa „Chrome auf Android“) und wann es zuletzt benutzt wurde. Mieter bekommen keine Erinnerungen der Verwaltung; Mitteilungen zu ihren Schadensmeldungen stehen unter „Für Mieterinnen und Mieter“.",
        "Persönlicher Eingang: Dateien, die jemand an die App teilt, dort ablegt oder von einem Programm bzw. KI-Assistenten mit seinem Key hochladen lässt, bis sie zugeordnet oder verworfen werden – höchstens 30 Tage, danach entfernt die App sie automatisch.",
      ],
    },
    {
      titel: "Für Mieterinnen und Mieter",
      absaetze: [
        "Ihr Vermieter verwaltet hier Ihr Mietverhältnis. Gespeichert sind die Angaben dazu (siehe oben), Ihr Name und, soweit angegeben, Ihre E-Mail-Adresse, Telefonnummer, Geburtsdatum und bisherige Anschrift (für den Mietvertrag) und die Anrede für Schreiben an Sie, der Mietvertrag, gegebenenfalls Ihre Selbstauskunft und Nachweise aus der Zeit vor dem Vertrag (siehe „Für Mietinteressenten“), die Übergabeprotokolle mit Fotos und Unterschriften, Ihre Nebenkostenabrechnungen, Buchungen und Dokumente zu Ihrem Mietverhältnis sowie die Korrespondenz mit Ihnen. Aus der vereinbarten Miete (mit ihrem Verlauf) und den erfassten Zahlungen rechnet die App ein Mietkonto: je Monat die fällige Miete, was davon bezahlt ist, und ob ein Rückstand besteht. Es wird nicht gespeichert, sondern bei jedem Aufruf neu gerechnet. Zu Ihrer Kaution sind die Eingänge, Zinsen, Einbehalte mit Grund und die Rückzahlung gespeichert, außerdem, wenn Ihr Vermieter sie als erledigt markiert, das Datum und seine Begründung; schreibt Ihnen Ihr Vermieter eine Zahlungserinnerung, eine Mahnung, ein Mieterhöhungsverlangen, eine Anpassung der Indexmiete oder die Abrechnung der Kaution aus der App, liegt das Schreiben als Dokument bei Ihrem Mietverhältnis; bei einem Mieterhöhungsverlangen hält Ihr Vermieter außerdem fest, ob und wann Sie zugestimmt haben. Endet Ihr Mietverhältnis durch Kündigung oder Aufhebungsvertrag, sind dazu das Schreiben bzw. der Vertrag, der Zugang, ein angegebener Grund, das Mietende und die Aufgaben zum Auszug gespeichert. Eine Bankverbindung, die Ihr Vermieter für die Rückzahlung der Kaution angibt, steht im Schreiben; außerdem kann Ihr Vermieter die Bankverbindung, die Sie ihm für Guthaben und die Rückzahlung der Kaution nennen, bei Ihrem Mietverhältnis speichern (sichtbar nur für Personen der Verwaltung mit Bearbeitungsrecht, nie über Schnittstellen). Für die Anmeldung bei der Meldebehörde kann Ihr Vermieter eine Wohnungsgeberbestätigung erzeugen (§ 19 Bundesmeldegesetz, Art. 6 Abs. 1 lit. c DSGVO): Sie enthält die Namen der einziehenden Personen, Einzugsdatum und Anschrift und liegt als Dokument bei Ihrem Mietverhältnis, dazu wann und wie sie ausgestellt wurde und ein Zuordnungsmerkmal der Behörde. Die App übermittelt sie nicht selbst. Gleicht Ihr Vermieter seinen Kontoauszug mit der App ab, merkt sie sich Ihre IBAN nur als Schlüssel (nicht im Klartext), um Ihre Zahlungen künftig zuzuordnen; Ihr Name und der Verwendungszweck bleiben nur, solange eine Zahlung noch zu prüfen ist, höchstens 90 Tage.",
        "Zweck ist die Durchführung des Mietverhältnisses (Art. 6 Abs. 1 lit. b DSGVO), die Erfüllung gesetzlicher Pflichten, insbesondere Aufbewahrungspflichten für Abrechnungs- und Steuerunterlagen (Art. 6 Abs. 1 lit. c DSGVO), und das berechtigte Interesse an einer geordneten Verwaltung und an Nachweisen, etwa zum Zustand der gemieteten Einheit bei Übergabe (Art. 6 Abs. 1 lit. f DSGVO).",
      ],
      punkte: [
        "Mieter-Zugang: Lädt Ihr Vermieter Sie ein, melden Sie sich mit E-Mail-Adresse und Passwort an. Gespeichert werden die Adresse, das Passwort nur als Prüfwert (Argon2id), Fehlversuche und eine vorübergehende Sperre nach fünf Fehlversuchen, der Zeitpunkt der letzten Anmeldung und, wenn Sie ihn einrichten, Ihr zweiter Faktor (Geheimnis verschlüsselt, Wiederherstellungscodes als Prüfwert). Eine Sitzung gilt 7 Tage. Gegen das Durchprobieren zählt die App außerdem Anmeldeversuche, Aufrufe von Einladungslinks und Eingaben des zweiten Faktors, je E-Mail-Adresse, Absender (IP-Adresse), Konto und Sitzung. In der Datenbank steht davon nur ein Prüfwert mit Zeitpunkt und Anzahl; er wird nach etwa 15 Minuten gelöscht.",
        "Schadensmeldungen: Melden Sie in Ihrem Bereich einen Schaden, speichert die App Titel, Beschreibung, Ort in der Mietsache, Dringlichkeit, Ihre Fotos und spätere Ergänzungen, jeweils mit Zeitpunkt und Ihrem Konto. Die Fotos werden vor dem Speichern neu berechnet; Angaben zu Aufnahmeort und Gerät gehen dabei verloren, das Original wird nicht aufbewahrt. Zweck ist, den Mangel zu beheben und den Ablauf nachzuhalten (Art. 6 Abs. 1 lit. b und f DSGVO). Die Meldung sehen die Personen der Verwaltung Ihrer Mietsache und Mitmieter mit eigenem Zugang. Tag und Zeitfenster eines Handwerkertermins sehen Sie an der Meldung. Die Verwaltung ergänzt dazu interne Angaben (Notizen, Handwerker, Kosten, Versicherung), die Ihnen dort nicht angezeigt werden. Ändert die Verwaltung den Stand oder den Termin oder schreibt sie Ihnen eine Nachricht, weist Ihr Bereich darauf hin, bis Sie die Meldung geöffnet haben; dafür speichert die App je Konto, bis zu welchem Zeitpunkt Neues zu einer Meldung gesehen wurde. Die Verwaltung bekommt diesen Lesestand nicht angezeigt. Eine Mitteilung auf Ihr Gerät bekommen Sie dazu nur, wenn Sie das selbst einschalten (siehe „Mitteilungen auf Ihr Gerät“); E-Mails schickt die App Ihnen nicht. Melden Sie einen Notfall, bekommen Personen der Verwaltung mit eingeschalteten Mitteilungen sofort eine neutrale Mitteilung auf ihr Gerät, auch in ihrer Ruhezeit (siehe „Empfänger“, Push-Dienste); Ihr Text steht nicht darin. Einem beauftragten Handwerker gibt Ihr Vermieter die Beschreibung und ausgewählte Fotos weiter, Ihren Namen und Ihre Telefonnummer aus der App nur, wenn er das im Einzelfall ausdrücklich auswählt; an eine Versicherung oder andere sendet die App nichts. Ändern oder löschen können Sie eine Meldung dort nicht selbst; wenden Sie sich dafür an den Betreiber.",
        "Mitteilungen auf Ihr Gerät (freiwillig): Schalten Sie sie unter „Konto“ ein, speichert die App das Abonnement dieses Browsers (Adresse beim Push-Dienst und Schlüssel, verschlüsselt), den Namen des Geräts aus dem Browser (etwa „Chrome auf Android“), wann es angemeldet und wann es zuletzt benutzt wurde, höchstens fünf Geräte. Ändert die Verwaltung den Stand oder den Termin einer Ihrer Schadensmeldungen oder schreibt sie Ihnen dazu, übermittelt der Server eine Mitteilung an den Push-Dienst Ihres Browser-Herstellers (siehe „Empfänger“, Push-Dienste). Der Text ist immer derselbe („Zu Ihrer Schadensmeldung gibt es eine Neuigkeit.“) und nennt weder Titel noch Inhalt, Termin, Namen oder Anschrift. Zu jeder Mitteilung merkt sich die App 90 Tage, zu welcher Meldung und welchem Mietverhältnis sie wann gesendet wurde, um mehrere Änderungen zu bündeln und die Zahl zu begrenzen. Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG); Sie widerrufen sie jederzeit für die Zukunft, indem Sie Mitteilungen auf dem Gerät oder unter „Konto“ ausschalten. Das Abonnement wird dann gelöscht, ebenso, wenn Ihr Zugang gesperrt wird oder Sie über einen Link ein neues Passwort setzen.",
        "Im Bereich „Mein Mietverhältnis“ sehen Sie nur Ihr eigenes Mietverhältnis und nur, was Ihr Vermieter freigibt: Eckdaten, freigegebene Dokumente, Nebenkostenabrechnungen, Ansprechpartner im Haus, abgeschlossene Übergabeprotokolle, Ihre Schadensmeldungen mit Stand und Nachrichten dazu und – nur wenn Ihr Vermieter es für Ihr Mietverhältnis freischaltet – Ihr Mietkonto (fällige Beträge, Zahlungen, Kontostand; ohne Gründe und Notizen). Notizen, Kaufdaten und andere Mietverhältnisse sehen Sie nicht. Um Ihnen zu helfen oder zu prüfen, was Sie sehen, kann Ihr Vermieter diesen Bereich so öffnen, wie Sie ihn sehen: höchstens 15 Minuten, nur zum Lesen, ohne Ihre Kontoeinstellungen; wer das wann getan hat, wird protokolliert.",
        "Ihre Daten sehen die eingeladenen Personen der Verwaltung entsprechend ihrer Rolle; Eigentümer oder Miteigentümer mit eigenem Zugang sehen sie, wenn Ihre Mietsache zu ihren Objekten gehört oder für sie freigegeben ist. Andere Mieter sehen sie nicht.",
        "Die App löscht Daten zu Mietverhältnissen nicht von selbst. Sie bleiben gespeichert, solange sie für das Mietverhältnis, seine Abwicklung und gesetzliche Aufbewahrungspflichten gebraucht werden, und werden vom Betreiber gelöscht, wenn das nicht mehr der Fall ist.",
      ],
    },
    // Paket „interessenten“: Fragen und Zeitpunkte in src/lib/interessenten/fragen.ts, Fristen in src/lib/interessenten/regeln.ts
    {
      titel: "Für Mietinteressenten",
      absaetze: [
        "Fragen Sie nach einer Einheit, hält der Vermieter Ihren Namen, eine Kontaktangabe, den Stand Ihrer Anfrage, einen Besichtigungstermin und eigene Notizen fest. Gibt er Ihnen einen Link, machen Sie weitere Angaben selbst, ohne Konto. Ist der Link mit einer PIN geschützt, setzt die App nach der richtigen PIN ein technisch notwendiges Cookie (siehe „Cookies und Speicher im Browser“), sonst keines. Gefragt wird nur, was zum jeweiligen Zeitpunkt nötig ist: vor der Besichtigung Name und eine Kontaktangabe (Art. 6 Abs. 1 lit. f DSGVO, Vereinbarung des Termins); wenn Sie die Einheit mieten möchten, künftige Vertragspartner mit Beruf und Arbeitgeber, Zahl der einziehenden Erwachsenen und Kinder, Einkommen als Betrag oder nur, ob ein genannter Betrag erreicht wird, zustimmungsbedürftige Haustiere, ein laufendes Insolvenzverfahren und Räumungstitel der letzten fünf Jahre; erst nach der Entscheidung für Sie Nachweise über Einkommen und Bonität bzw. die Kostenübernahme einer öffentlichen Stelle, Fragen zu erheblichen Mietrückständen und einer festgestellten Kündigung sowie die Angaben für den Vertrag: Anrede, Name, Geburtsdatum, bisherige Anschrift, Kontakt, Bankverbindung und, freiwillig, ein Notfallkontakt (jeweils Art. 6 Abs. 1 lit. b DSGVO, vorvertragliche Maßnahmen). Möchten Sie die Einheit mieten, kann der Vermieter für Sie ein Mietangebot oder einen nicht unterschriebenen Vertragsentwurf erzeugen, zum Beispiel zur Vorlage bei einer öffentlichen Stelle, und dazu festhalten, dass eine solche Stelle die Miete zahlen soll. Beides enthält Ihren Namen, das Mietangebot die Zahl der einziehenden Personen, der Entwurf, soweit bekannt, Geburtsdatum und bisherige Anschrift; Sie bekommen es vom Vermieter selbst, auf Papier oder als Datei, auch per E-Mail; von allein verschickt die App nichts. Eine Einwilligung wird nicht verlangt, und Sie sind nicht verpflichtet, Fragen vorab zu beantworten.",
      ],
      punkte: [
        "Ihre Eingaben sehen nur Personen der Verwaltung mit Bearbeitungsrecht für diese Einheit. Der Link zeigt Ihnen Ihre eigenen Angaben, bis er abläuft (14, höchstens 30 Tage) oder widerrufen wird; wer den Link hat, sieht sie ebenfalls – geben Sie ihn nicht weiter. Vom Link und von einer PIN speichert die App nur einen Prüfwert, dazu, wann der Link zuletzt geöffnet wurde und wie oft die PIN falsch eingegeben wurde; nach fünf falschen Eingaben ist der Link gesperrt. Ein öffentlich ausgehängter Link zeigt nie frühere Anfragen.",
        "Hochgeladene Nachweise prüft die App auf Dateityp und schädliche Inhalte; Fotos werden neu berechnet, Angaben zu Aufnahmeort und Gerät gehen dabei verloren. Sie werden nicht ausgelesen, nicht durchsuchbar gemacht, gehen nicht an eine KI und sind über Schnittstellen nicht abrufbar. Hat der Vermieter den Bescheid über die Kostenübernahme schon von Ihnen oder der öffentlichen Stelle, kann er ihn auch selbst hochladen, unter Umständen vor der Entscheidung für Sie; dafür gilt dasselbe. Jeder Abruf durch die Verwaltung wird protokolliert.",
        "Gegen Missbrauch zählt die App, wie oft über einen Link gespeichert wird, und Aufrufe je Absender (IP-Adresse; gespeichert nur als Prüfwert, gelöscht nach etwa 15 Minuten).",
        "Kommt kein Vertrag zustande, merkt die App alle Angaben zum Löschen vor, spätestens sechs Monate nach der Absage oder Ihrem Rückzug (mögliche Ansprüche nach dem Allgemeinen Gleichbehandlungsgesetz). Kommt ein Vertrag zustande, gehen Name, Anrede, Geburtsdatum, bisherige Anschrift, Kontakt, Bankverbindung und Notfallkontakt ins Mietverhältnis. Ihre Antworten auf die Prüffragen werden dort als Niederschrift (Selbstauskunft, ohne Bankverbindung und Notfallkontakt) für die Dauer des Mietverhältnisses abgelegt, Ihre Nachweise mit einem Löschdatum, in der Regel ein Jahr nach Mietbeginn. Nachweise, die der Vermieter nicht übernimmt, merkt die App in der Regel nach vier Wochen zum Löschen vor; das letzte Mietangebot kann der Vermieter als Beleg zum Mietverhältnis nehmen, ältere und ein Vertragsentwurf werden dabei gelöscht, und von Ihrer Anfrage bleiben sonst nur Name, Stand und Verlauf. Selbstauskunft und Nachweise sind Ihnen im Mieterbereich nicht zugänglich, werden nicht ausgelesen oder durchsuchbar gemacht, gehen nicht an eine KI und sind über Schnittstellen nur als Tatsache sichtbar. Die App erinnert an die Löschtermine; gelöscht wird nach Bestätigung durch eine Person, nie von selbst. Im Protokoll bleibt dann nur, dass gelöscht wurde, ohne Ihren Namen.",
        "Eine automatisierte Entscheidung oder Bewertung findet nicht statt, ein Abgleich mit früheren Anfragen auch nicht.",
      ],
    },
    ...gmailAbschnitt(k.gmail, k.versand !== null && k.versand !== "frueher" && k.versand.gmail),
    ...versandAbschnitt(k.versand),
    {
      titel: "Empfänger",
      punkte: [
        ...(k.anmeldewege.length
          ? [
              `Anmeldedienste${liste(k.anmeldewege)}: Wer sich in der Verwaltung anmeldet, wird dorthin geleitet; der Dienst erfährt, dass Sie sich bei dieser Installation anmelden, und übermittelt Ihre bestätigte E-Mail-Adresse. Es gelten zusätzlich dessen Datenschutzbestimmungen. Mieter melden sich mit Passwort direkt hier an; dabei ist kein Anmeldedienst beteiligt.`,
            ]
          : []),
        ...(k.gmail === "verbunden"
          ? ["Google (Gmail): Für den Abruf übermittelt der Server Suchanfragen mit den hinterlegten E-Mail-Adressen an Google und erhält die passenden Nachrichten (siehe „E-Mails aus Gmail“)."]
          : []),
        ...versandEmpfaenger(k.versand),
        ...kiEmpfaenger(k.ki),
        "Programme und KI-Assistenten der eingeladenen Personen: Personen der Verwaltung können API-Keys anlegen, mit denen Programme oder KI-Assistenten über die Programmierschnittstelle (REST bzw. MCP) den Bestand lesen und – mit Schreibrecht – anlegen und ändern, Dateien hochladen (in den persönlichen Eingang der Person oder direkt an einen Ort, über eine einmalige, nach wenigen Minuten verfallende Upload-Adresse), Dokumente selbst zuordnen und Übergabeprotokolle als Entwurf eintragen (mit Räumen, Mängeln, Schlüsseln, Zählerständen, Anwesenden und Fotos, etwa aus einem Papierprotokoll), höchstens mit den Rechten der Person. Abschließen und Unterschreiben eines Protokolls bleibt einem Menschen in der Web-Oberfläche vorbehalten. Dabei können auch Mieterdaten und Dokumente an diesen Assistenten bzw. seinen Anbieter gehen. Das geschieht nur auf Veranlassung der jeweiligen Person, die dafür verantwortlich ist. Mieter haben keine API-Keys.",
        "Push-Dienste der Browser-Hersteller (Google, Apple, Mozilla, Microsoft – je nach Browser des Geräts): Schaltet eine Person der Verwaltung oder ein Mieter Mitteilungen auf einem Gerät ein, sendet der Server neue Hinweise (an Mieter nur, dass es Neues zu einer Schadensmeldung gibt) an den Push-Dienst ihres Browsers, der sie an das Gerät zustellt. Übermittelt werden ein Titel, ein kurzer Text und die Seite der App, die beim Antippen öffnet – Ende-zu-Ende verschlüsselt, sodass der Dienst den Inhalt nicht lesen kann; er sieht die IP-Adresse des Servers, die Adresse der Installation, Zeitpunkt und Größe der Nachricht und die Kennung des Abonnements. Der Text ist neutral und nennt weder Mieter noch Beträge (etwa „Ein Mietverhältnis ist im Rückstand“), außer eine Person der Verwaltung schaltet für sich „mit Einzelheiten“ ein; dann erscheinen Namen, Beträge und Titel von Einträgen auf dem Sperrbildschirm ihres Geräts. Abschalten: auf dem Gerät oder unter Einstellungen › Erinnerungen bzw. im Mieterbereich unter „Konto“ (Geräte entfernen), für die ganze Installation durch Administratoren. Es gelten zusätzlich die Datenschutzbestimmungen des jeweiligen Herstellers.",
        "Anbieter einer Anzeige: Wählt eine berechtigte Person bei einem Kaufkandidaten „Anzeige abrufen“, ruft der Server einmalig die dort hinterlegte, von ihr angegebene Adresse ab (nur öffentliche https-Adressen, unter Beachtung der robots.txt der Seite). Dabei erhält der Anbieter der Seite die IP-Adresse des Servers und eine Kennung der Software, aber keine Daten aus dieser Installation. Der abgerufene Text bzw. das PDF wird als Dokument am Kandidaten gespeichert. Ohne diesen Knopfdruck ruft die App nichts ab.",
        "Darüber hinaus bleiben alle Daten auf dem Server des Betreibers. Die App lädt keine Inhalte von Dritten nach (keine fremden Schriften, Skripte oder Bilder) und gibt nichts zu Werbe- oder Analysezwecken weiter.",
      ],
    },
    {
      titel: "Cookies und Speicher im Browser",
      absaetze: [
        "Die App setzt nur technisch notwendige Cookies, deshalb gibt es keinen Cookie-Hinweis zum Einwilligen:",
      ],
      punkte: [
        "das Sitzungs-Cookie, das Sie nach der Anmeldung erkennt (nur für den Server lesbar, bis zur Abmeldung oder zum Ablauf der Sitzung);",
        "während einer Anmeldung über einen Anmeldedienst kurzlebige Cookies der Anmeldung (Prüfwerte gegen gefälschte Anfragen und für den Rücksprung);",
        "beim Verbinden von Gmail und beim Erlauben des Sendens ein verschlüsseltes Cookie für höchstens 10 Minuten;",
        "wenn der Vermieter den Mieterbereich unter einer eigenen Adresse nur ansieht: in seinem Browser ein Cookie für diese Ansicht, höchstens 15 Minuten;",
        "nur bei Links für Mietinteressenten, die mit einer PIN geschützt sind: ein Cookie, das die richtige Eingabe festhält (nur für den Server lesbar, nur für diesen Link, bis 30 Minuten nach der letzten Eingabe, ohne Angaben zu Ihrer Person).",
      ],
      danach: [
        "Im Speicher des Browsers (localStorage) merkt sich die App nur das gewählte Farbschema (hell, dunkel, System) und ob Sie die Hinweise „Als App installieren“ bzw. zur eingeschränkten Sicht ausgeblendet haben. Als installierbare App legt der Browser über einen Service Worker nur Programmdateien, Symbole und eine Offline-Seite ab – keine Seiten, keine Dokumente, keine Daten. Mit eingeschalteten Mitteilungen hält der Browser zudem ein Abonnement beim Push-Dienst seines Herstellers; der Service Worker zeigt eingehende Mitteilungen an, ohne sie zu speichern. Es gibt keine Analyse- oder Werbe-Cookies und kein Tracking.",
      ],
    },
    {
      titel: "Speicherdauer, Löschung und Sicherungen",
      absaetze: [
        "Daten bleiben gespeichert, bis eine berechtigte Person sie löscht; Einträge im persönlichen Eingang entfernt die App nach 30 Tagen. Erinnerungen, deren Anlass entfallen ist, und gelesene Wochenübersichten löscht sie nach 90 Tagen; das Abonnement eines Geräts, sobald der Push-Dienst es als abgelaufen meldet oder die Person das Gerät entfernt, bei Mietern auch mit dem Sperren des Zugangs; Vermerke über Mitteilungen an Mieter nach 90 Tagen. Sitzungen laufen ab (in der Verwaltung nach 30 Tagen, bei Mietern spätestens 7 Tage nach der Anmeldung) oder enden mit der Abmeldung, Einladungslinks für Mieter gelten 7 Tage, Links für Mietinteressenten höchstens 30 Tage. Konten löscht oder sperrt der Betreiber auf Wunsch, soweit keine Aufbewahrungspflicht entgegensteht.",
        "Die Datenbank wird regelmäßig gesichert; diese Sicherungen werden standardmäßig 30 Tage aufbewahrt. Weitere Sicherungen des Servers durch den Betreiber können gelöschte Daten noch für eine begrenzte Zeit enthalten.",
      ],
    },
    {
      titel: "Ihre Rechte",
      absaetze: [
        `Sie haben nach der DSGVO das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Gesetzliche Aufbewahrungspflichten können einer Löschung entgegenstehen; dann werden die Daten nur noch dafür aufbewahrt. Wenden Sie sich dafür ${kontakt}. Außerdem können Sie sich bei einer Datenschutz-Aufsichtsbehörde beschweren.`,
      ],
    },
    {
      titel: "Sicherheit",
      absaetze: [
        "Jeder Zugriff auf Daten – über Seiten und Schnittstellen – prüft die Rolle der angemeldeten Person; Personen mit eingeschränktem Zugriff (etwa Eigentümer oder Miteigentümer) sehen nur ihre eigenen und für sie freigegebenen Objekte, Mieter nur ihr eigenes Mietverhältnis. Geheimnisse wie Zugangs-Tokens und Schlüssel liegen verschlüsselt in der Datenbank, Passwörter und API-Keys nur als Prüfwert. Ein zweiter Faktor kann für jedes Konto eingerichtet werden. Für die verschlüsselte Verbindung (HTTPS) sorgt der Betreiber beim Betrieb.",
      ],
    },
  ];
}
