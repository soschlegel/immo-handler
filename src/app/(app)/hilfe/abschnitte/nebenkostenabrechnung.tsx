// Hilfe-Abschnitt „Nebenkostenabrechnung erstellen“ (Paket „nebenkosten“; Liste und Reihenfolge: ./index.ts).

import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const Nebenkostenabrechnung: HilfeAbschnitt = {
  id: "nebenkostenabrechnung",
  gruppe: "mieter",
  titel: "Nebenkostenabrechnung erstellen",
  kurz: "Geführter Weg von den Kosten über die Verteilung bis zum Schreiben an den Mieter; Mieterwechsel, Frist, neue Vorauszahlung.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Ablauf.</strong> Am Mietverhältnis im Reiter <strong>Abrechnungen</strong> die <strong>Nebenkostenabrechnung erstellen</strong> wählen und das Jahr
        angeben. Die App legt einen Entwurf an und führt in fünf Schritten weiter: <strong>Zeitraum</strong> (Abrechnungszeitraum,
        Mietzeit darin, alle Zeiträume der Einheit mit Leerstand, Frist), <strong>Kosten</strong> (Vorschläge zum Ankreuzen),
        <strong> Verteilung</strong> (je Posten Gesamtbetrag, Schlüssel, Anteil, Zeitanteil und „So gerechnet“),
        <strong> Vorauszahlungen</strong> und <strong>Ergebnis und Schreiben</strong>. Jeder Schritt speichert sofort; mit{" "}
        <strong>Weiter</strong> unten geht es zum nächsten. Sie können jederzeit aufhören und über die Abrechnung („Verteilung und Schreiben“) weitermachen.
      </p>
      <p>
        <strong>Noch keine Kosten?</strong> Sind 0,00 € Kosten angesetzt, bekäme der Mieter alle Vorauszahlungen zurück. Ein gelber Kasten nennt den
        Betrag und führt mit einem Knopf zu den Hauskosten, zur Hausgeldabrechnung oder zum Schritt „Kosten“. Vor dem Schreiben, vor „versendet“ bzw.
        „erledigt“ und vor der E-Mail fragt die App ausdrücklich nach. Über API-Keys und Assistenten lässt sich eine solche Abrechnung nicht versenden.
      </p>
      <p>
        <strong>Woher die Kosten kommen.</strong> Bei einer <strong>Eigentumswohnung in einer WEG</strong> ist die
        Hausgeldabrechnung des Jahres die Grundlage: Ihre umlagefähigen Posten werden mit dem Schlüssel „laut Abrechnung der
        Hausverwaltung“ übernommen; eigene Kosten wie die Grundsteuer kommen dazu. Bei einem <strong>einzeln vermieteten Haus
        oder Stellplatz</strong> schlägt die App die Ausgaben des Jahres aus den Finanzen vor (Grundsteuer, Versicherung,
        Sonstiges mit Kostenart aus der Beschreibung). Instandhaltung, Verwaltung, Darlehenszinsen und Tilgung sind keine
        Betriebskosten und werden nicht vorgeschlagen. Übernommene Buchungen bleiben verknüpft; ist ein gleichartiger Posten
        schon da (etwa die Grundsteuer), wird er verknüpft statt doppelt gezählt. Bei einem <strong>Mehrparteienhaus ohne
        WEG</strong> erfassen Sie am Wohnobjekt (Reiter <strong>Geld</strong>) die <strong>Hauskosten</strong> des Jahres (Betrag des ganzen Hauses,
        Kostenart, Schlüssel) und wählen <strong>Abrechnungen erzeugen</strong>: Für jedes Mietverhältnis entsteht ein Entwurf.
        Ändern Sie später die Hauskosten, aktualisiert derselbe Knopf die Entwürfe. Sobald eine Abrechnung daraus versendet
        ist, sind die darin abgerechneten Posten der Hauskosten fest (siehe „Versendet ist fest“).
      </p>
      <p>
        <strong>Hauskosten nachtragen.</strong> Kommt nach dem Versand einer Abrechnung noch eine Rechnung, ergänzen Sie sie in
        den Hauskosten als neuen Posten (von Hand oder aus den Buchungen) und wählen wieder „Abrechnungen erzeugen bzw.
        aktualisieren“. Der Posten geht nur in Abrechnungen ein, die noch nicht versendet sind. Verteilt wird weiter über alle
        Einheiten: Kostet der Winterdienst 100 € und sind zwei gleich große Wohnungen vermietet, eine davon schon abgerechnet,
        trägt der andere Mieter 50 € und Sie als Vermieter die übrigen 50 €. Die schon abgerechnete Einheit bleibt deshalb
        beteiligt. Betrifft der Posten sie wirklich nicht (etwa ein Aufzug nur für OG und DG), nehmen Sie den Haken weg und tragen
        eine kurze Begründung ein; dasselbe gilt für Beträge unter 1,00 € beim Schlüssel „direkt“. Die Begründung steht danach beim Posten und im
        Protokoll. Ein Posten nur für Stellplätze braucht keine. An der versendeten Abrechnung steht
        danach „weicht ab“; soll der Mieter den Posten doch tragen, setzen Sie sie auf „Entwurf“ zurück und versenden sie neu.
      </p>
      <p>
        <strong>Schlüssel.</strong> Wohnfläche, Personen (Personen × Tage; Leerstand zählt mit einer Person und trägt der
        Vermieter), Einheiten, Verbrauch (Zählerstände), Miteigentumsanteil, „laut Abrechnung der Hausverwaltung“, direkt
        zugeordnet und ein eigener Anteil als Bruch. Ohne Angabe gilt gesetzlich die Wohnfläche (§ 556a BGB). Die Kostenarten
        folgen § 2 der Betriebskostenverordnung (Nr. 1 Grundsteuer bis Nr. 17 sonstige Betriebskosten; bei Nr. 17 die Kosten
        genau bezeichnen). Rundung: Die Teile ergeben zusammen immer genau den Gesamtbetrag.
      </p>
      <p>
        <strong>Strom der Wohnung.</strong> Sieht ein Posten nach Strom der Wohnung aus und regelt der geltende von der App erzeugte Mietvertrag ihn nicht,
        steht oben ein Hinweis. Verträge von außerhalb kennt die App nicht; dann schweigt sie.
      </p>
      <p>
        <strong>Mieterwechsel.</strong> Ziehen Mieter im Jahr ein oder aus, teilt die App die Kosten der Einheit auf alle
        Zeiträume: verbrauchsabhängige Kosten (Wasser, Heizung, Warmwasser) nach den Zählerständen zu Beginn und Ende der
        Mietzeit (z. B. aus dem Übergabeprotokoll; ein Stand bis 14 Tage daneben zählt mit Vermerk), feste Kosten nach Tagen.
        Strom der Wohnung teilt die App nach dem Stromzähler, Gerätekosten immer nach Tagen, Grundkosten der Heizung nach
        Gradtagen. Kommen Zählerstände erst später dazu, bietet der Schritt „Verteilung“ <strong>Verteilung aktualisieren</strong> an und
        rechnet dann nach Zählern. Zähler mit verschiedenen Einheiten zählt sie nicht zusammen. Fehlt eine Zwischenablesung, gilt ersatzweise für Heizkosten die Gradtagszahl (Monatswerte von Januar 170 bis
        Dezember 160 Promille), für alles andere die Tage – mit Vermerk im Schreiben. Leerstand und Selbstnutzung trägt der
        Vermieter.
      </p>
      <p>
        <strong>Gesetzliche Stichtage.</strong> Kabel- und Breitbandgebühren (Kostenart Nr. 15) sind nur bis zum 30.06.2024
        umlagefähig. Betrifft ein Posten die Zeit danach, steht am Posten und oben in der Abrechnung ein Hinweis; ebenso in der
        Hausgeldabrechnung und in den Hauskosten. Sie entscheiden im Schritt „Verteilung“: <strong>Aufteilung übernehmen</strong>
        (nur wenn der Stichtag im Zeitraum liegt, z. B. 182 von 366 Tagen im Jahr 2024), <strong>Nicht umlagefähig</strong> oder
        <strong> Betrag ist umlagefähig</strong>, etwa bei Betriebsstrom oder einem Glasfaser-Bereitstellungsentgelt. Ohne Ihre Wahl
        ändert sich nichts; eine aufgeteilte Gebühr zählt nicht mehr zur neuen Vorauszahlung. Versendete Abrechnungen bleiben, wie
        sie sind.
      </p>
      <p>
        <strong>CO2-Angaben.</strong> Beginnt der Abrechnungszeitraum 2023 oder später, muss die Heizkostenabrechnung den Anteil des
        Mieters an den CO2-Kosten, die Stufe und die Berechnung nennen; sonst darf er die Heizkosten um 3 % kürzen. Fehlen die
        Angaben, steht das oben und an den Heizkosten. Im Schritt „Verteilung“ wählen Sie <strong>CO2-Angaben eintragen</strong> oder
        <strong> Trifft nicht zu</strong> mit einem Grund, z. B. Wärmepumpe oder Angaben in der beigelegten Abrechnung des
        Messdienstes. Das lässt sich zurücknehmen; die App kürzt nichts.
      </p>
      <p>
        <strong>Fernablesbare Geräte.</strong> Am Wohnobjekt, Reiter <strong>Geld</strong>, beantworten Sie „Verbrauchserfassung
        fernablesbar?“ mit ja, nein, weiß nicht oder nicht nötig (keine zentrale Heizung, Ausnahme). Bis zum 31.12.2026 müssen die
        Geräte umgestellt sein; danach darf der Mieter die Heizkosten um 3 % kürzen. Solange die Frage offen ist, steht sie unter
        „Was noch fehlt“ und an den Heizkosten einer noch nicht versendeten Abrechnung. Die App kürzt nichts und erinnert nicht;
        eine Aufgabe „Messdienst fragen“ legen Sie auf Wunsch per Knopf an.
      </p>
      <p>
        <strong>Vorauszahlungen.</strong> Sie sehen das Soll aus den Mietstufen und die tatsächlich gezahlten
        Vorauszahlungen. Vorgabe sind die gezahlten, wenn das Mietkonto für die ganze Mietzeit geführt wird und dort Zahlungen
        gebucht sind; sonst das Soll. Sie können auch einen eigenen Betrag eintragen.
      </p>
      <p>
        <strong>Frist.</strong> Die Abrechnung muss spätestens zwölf Monate nach dem Ende des Abrechnungszeitraums beim Mieter
        sein; danach ist eine Nachforderung in der Regel ausgeschlossen (§ 556 Abs. 3 BGB). Offene Abrechnungen des Vorjahres
        stehen mit Frist auf der Übersicht und unter Abrechnungen.
      </p>
      <p>
        <strong>Schreiben.</strong> <strong>Schreiben erzeugen (PDF)</strong> setzt ein Anschreiben (kurze Rechnung,
        Zahlungsziel bzw. Erstattung mit Verwendungszweck, Bankverbindung, Hinweis auf Belegeinsicht und Einwendungsfrist) und die
        Aufstellung: je Kostenart die Kosten des Hauses, die Verteilung mit Mengen (m², m³, kWh), den Betrag der Wohnung im Jahr, die
        Mietzeit und den Anteil des Mieters. Wohnte der Mieter nicht das ganze Jahr dort, nennen Betreff, Titel und Verwendungszweck die
        Mietzeit; sonst entfallen die beiden Spalten. Bei Posten mit Kennzeichen
        § 35a eine Anlage mit den Arbeitskosten des Mieters. Das PDF liegt an der Abrechnung und ist erst nach Ihrer Freigabe
        für den Mieter sichtbar. Die <strong>Abrechnung des Messdienstes</strong> hängen Sie im selben Dialog an: Dokument der
        Abrechnung (oder der Hausgeldabrechnung) wählen und bei Bedarf den Seitenbereich angeben, z. B. „1–8“; geschützte oder
        beschädigte PDFs lehnt die App ab. Das <strong>Zahlungsziel</strong> des Schreibens (Vorgabe 30 Tage) gilt nach dem Versand auch
        als Fälligkeit im Mietkonto. <strong>Der Text ist ein Muster der App ohne Rechtsberatung</strong>; prüfen Sie ihn vor dem
        Versand. <strong>Per E-Mail senden</strong> schickt das PDF nach einer Vorschau an die Mieter (Hilfe:{" "}
        <Verweis imText href="#mail-versand">E-Mails senden</Verweis>); den Status ändert das nicht. Mit <strong>Als versendet markieren</strong> steht das Ergebnis im Mietkonto.
      </p>
      <p>
        <strong>Versendet ist fest.</strong> Eine versendete oder erledigte Nebenkostenabrechnung lässt sich weder ändern noch
        löschen – Posten, Beträge, Zeitraum, Grundlage, Vorauszahlungen, CO2-Angaben und Mietverhältnis bleiben, wie der Mieter
        sie bekommen hat; ebenso die Posten der Hauskosten und die erfasste Grundsteuer, aus denen ihre Posten stammen, sowie
        Jahr und Zeitraum der Hauskosten. Knöpfe mit Schloss nennen den Grund. Weiter
        möglich: Notiz, Versanddatum und Fälligkeit, Dokumente und deren Freigabe, „erledigt“. Zum Berichtigen in der
        Abrechnung <strong>Status ändern</strong> auf „Entwurf“: Versanddatum und Fälligkeit entfallen, das Ergebnis steht nicht
        mehr im Mietkonto und der Mieter sieht die Abrechnung nicht mehr, bis Sie sie wieder als versendet markieren.
        Hausgeld-Abrechnungen der Hausverwaltung bleiben in jedem Status änderbar; löschen lassen sie sich nicht, solange eine
        versendete Nebenkostenabrechnung darauf aufbaut.
      </p>
      <p>
        <strong>Mietzeit nachträglich geändert.</strong> Ändern Sie Beginn oder Ende eines Mietverhältnisses oder beenden Sie es
        und betrifft das den Zeitraum einer versendeten Abrechnung, fragt die App nach: Die Zahlen der Abrechnung bleiben
        stehen, bitte prüfen Sie, ob sie zurückgesetzt und neu erstellt werden muss. Für die gezahlten Vorauszahlungen zählt
        weiter die Mietzeit, wie sie beim Versand galt. Bei Abrechnungen, die vor dieser Version versendet wurden, ist sie nicht
        gespeichert; dort gilt die heutige.
      </p>
      <p>
        <strong>Neue Vorauszahlung.</strong> Die App schlägt eine neue monatliche Vorauszahlung vor: die Jahreskosten der
        Einheit (Kosten im ganzen Abrechnungszeitraum, vor der Aufteilung auf Mietzeiten), davon ein Zwölftel, auf volle Euro
        gerundet; „So gerechnet“ zeigt die Rechnung (§ 560 Abs. 4 BGB). Ist am Mietverhältnis ein Ende eingetragen
        (beendet oder gekündigt, auch mit Ende in der Zukunft), gibt es keinen Vorschlag. Erst
        <strong> Als neue Vorauszahlung übernehmen</strong> legt eine Mietstufe „Betriebskosten“ ab dem gewählten Tag an
        (Kaltmiete unverändert); auf Wunsch nennt das Schreiben sie.
      </p>
      <p>
        <strong>Grenzen.</strong> Die Heizkosten eines Hauses verteilt die App nicht selbst (50–70 % nach Verbrauch, § 7
        Heizkostenverordnung – das macht der Messdienst): Tragen Sie die Beträge der Messdienst-Abrechnung je Einheit ein
        (Schlüssel „direkt“). Keine Einzelabrechnung von Wasserzählern eines ganzen Hauses ohne Zählerstände, kein Versand per
        E-Mail.
      </p>
    </>
  ),
};
