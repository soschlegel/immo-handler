// Hilfe-Abschnitt „Mietvertrag erstellen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Mietvertrag: HilfeAbschnitt = {
  id: "mietvertrag",
  gruppe: "mieter",
  titel: "Mietvertrag erstellen",
  kurz: "Mietvertrag aus dem Bestand vorbelegen, prüfen und als PDF erzeugen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p className="rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 font-medium text-warnung">
        Der Vertragstext ist ein eigenes Muster der App. Er wurde nicht anwaltlich geprüft, und die App leistet keine
        Rechtsberatung. Prüfen Sie jeden Vertrag vor der Verwendung und lassen Sie ihn im Zweifel rechtlich prüfen. Die
        Rechtslage kann sich ändern; maßgeblich ist der Stand der Vorlage, der im PDF steht.
      </p>
      <p>
        Am Mietverhältnis im Reiter <strong>Vertrag</strong> legt <strong>Mietvertrag erstellen</strong> (ab Bearbeiter) einen Entwurf
        an. Vermieter, Mietsache, Mieter, Grundmiete, Vorauszahlung, Kaution und Beginn sind aus dem Bestand vorbelegt
        und lassen sich für diesen Vertrag ändern. E-Mail und Telefon der Mieter sind freiwillig: In neuen Entwürfen stehen sie wie am
        Mieter hinterlegt, in älteren tragen Sie sie selbst ein; der Vertrag nennt sie im Kopf unter dem Namen. Alles Weitere wählen Sie im Formular: Mietzeit (unbefristet, mit
        Kündigungsverzicht oder als Zeitmietvertrag mit gesetzlichem Grund), Staffel- oder Indexmiete, Betriebskosten als
        Vorauszahlung oder Pauschale, Kaution, Zustand bei Übergabe, Schönheits- und Kleinreparaturen, Anlagen und eigene
        Sondervereinbarungen.
      </p>
      <p>
        <strong>Anschrift und Konto</strong> (ab Vorlage 1.2): Der Vertrag nennt die Anschrift der Einheit, wenn dort eine eigene
        Hausnummer oder ein Zusatz eingetragen ist, und das Konto, das auch alle Schreiben an diese Mieter nennen: das der Einheit,
        sonst das des Wohnobjekts, sonst das des Vermieters. Hat ein zugeordneter Eigentümer keine IBAN, bleibt das Feld leer.
        Beim Kopieren kommen beide neu aus der Einheit. Weicht ein älterer Entwurf davon ab, weist die App darauf hin. Erzeugte Verträge ändern sich nicht.
      </p>
      <p>
        <strong>Kündigungsfristen</strong> (ab Vorlage 1.3): Unbefristete Verträge nennen die gesetzlichen Fristen im Klartext – für Mieter und Vermieter
        drei Monate, für den Vermieter nach fünf und acht Jahren sechs und neun. Das gibt nur das Gesetz wieder. Entwürfe bekommen den Absatz beim
        nächsten Erzeugen.
      </p>
      <p>
        <strong>Umlageschlüssel</strong> (ab Vorlage 1.4): Sie wählen eine Grundregel – Wohnfläche, Miteigentumsanteile oder „wie in der
        Eigentümergemeinschaft“, dann gilt deren jeweils beschlossener Schlüssel – und auf Wunsch andere Schlüssel für einzelne Kostenarten. Der Vertrag
        nennt sie in einer Tabelle, für alle übrigen gilt die Grundregel. Heizung und Warmwasser verteilt immer die Heizkostenverordnung. Am{" "}
        <strong>Wohnobjekt</strong> hinterlegen Sie unter <strong>Umlageschlüssel im Mietvertrag</strong> eine Vorgabe für neue Verträge; die App schlägt
        sie aus den Hauskosten oder der letzten Abrechnung vor. Verteilt eine Nebenkostenabrechnung einen Posten anders, als der geltende von der App
        erzeugte Vertrag es sagt, steht dort ein Hinweis.
      </p>
      <p>
        <strong>Neu entstehende Betriebskosten</strong> (ab Vorlage 1.4): eine Klausel, die Sie einschalten können. Sie gilt nur für Kostenarten, die der
        Vertrag schon nennt. Ob solche Klauseln wirksam sind, ist nicht abschließend geklärt; der Hinweis am Schalter nennt die Urteile.
      </p>
      <p>
        <strong>Strom aus einer Anlage des Hauses</strong> (ab Vorlage 1.5): ein Schalter, Standard aus. Eingeschaltet ist der Strom der Wohnung in der
        Vorauszahlung auf Betriebskosten enthalten, und ein kurzer Absatz sagt, dass Sie ihn nach dem Zähler der Wohnung mit abrechnen. Stand der Betrag im
        Angebot, rechnet der Schalter ihn hinein oder heraus; sonst steckt er schon in der Vorauszahlung. Der Text ist nicht anwaltlich geprüft, das Risiko
        tragen Sie. Nicht für Solaranlagen und nicht mit einer Pauschale.
      </p>
      <p>
        <strong>Belegung</strong> (ab Vorlage 1.6): Im Abschnitt Mietsache steht <strong>Personen bei Einzug</strong> (freiwillig, 1 bis 20), vorbelegt mit
        den „Personen im Haushalt“ des Mietverhältnisses, sonst mit der Zahl der Mieter. Der Vertrag nennt diese Zahl und regelt immer, dass der Mieter
        mitteilt, wenn weitere Personen auf Dauer einziehen, und dass eine Überbelegung nicht gestattet ist – ohne feste Grenze je Zimmer. Das Recht, nahe
        Angehörige aufzunehmen, bleibt. Ältere Entwürfe bekommen den Absatz beim nächsten Erzeugen, ohne Zahl, solange das Feld leer ist.
      </p>
      <p>
        <strong>Namensschilder, weitere Schlüssel, Teppichböden</strong> (ab Vorlage 1.7, immer im Vertrag): Der Mieter bringt seinen Namen an Klingel,
        Briefkasten und Wohnungstür an und zahlt die Schilder; eine einheitliche Ausführung hält er ein. Weitere Schlüssel lässt er mit Zustimmung auf eigene
        Kosten anfertigen. Mitvermietete Teppichböden reinigt er vor der Rückgabe, wenn ihr Zustand es erfordert; eine Fachfirma oder Pauschale verlangt der Vertrag nicht. Entwürfe
        bekommen die Sätze beim nächsten Erzeugen.
      </p>
      <p>
        <strong>Schlüssel der Wohnung übernehmen:</strong> Sind an der Einheit andere Schlüssel gepflegt, als im Entwurf stehen, bietet der Abschnitt
        Mietsache sie an. Der Klick ersetzt die Liste im Formular; gespeichert wird wie sonst.
      </p>
      <p>
        <strong>Aus einer Neuvermietung:</strong> Entstand das Mietverhältnis über „Als Mieter übernehmen“, ist der Entwurf aus deren Vertragsbedingungen
        vorbelegt. Alles bleibt änderbar; was abweicht, steht oben und am Feld. Verweise zur Neuvermietung und zu den Bedingungen stehen über dem Vertrag.
      </p>
      <p>
        <strong>Fehlt noch etwas,</strong> nennt <strong>Vertrag erzeugen</strong> die fehlenden Angaben mit Namen; ein Tipp darauf springt zum Feld.
      </p>
      <p>
        <strong>Haus</strong> (ab Vorlage 1.1): Ist die Einheit ein Haus, ist die Mietsache „das Haus“ auf dem
        Grundstück, und im Abschnitt Mietsache wählen Sie, ob das ganze Grundstück oder nur ein beschriebener Teil
        mitvermietet ist (mit Grundstücksfläche). Für <strong>Gartenpflege</strong>, <strong>Reinigung und
        Winterdienst</strong> auf Zugängen und Gehweg sowie <strong>Schornsteinfeger und Wartung</strong> der Heizung
        wählen Sie jeweils „keine Regelung“, „der Mieter“ oder „der Vermieter“; nur gewählte Regelungen kommen als eigener
        Paragraph in den Vertrag. Was der Mieter selbst übernimmt, wird nicht zusätzlich als Betriebskosten umgelegt. Ob
        solche Pflichten im Einzelfall wirksam übertragen werden können, hängt auch von örtlichen Satzungen ab – bitte
        besonders sorgfältig prüfen. Für Stellplätze und Garagen gibt es keinen Mustertext. Entwürfe merken sich die
        Vorlage, mit der sie zuletzt gespeichert oder erzeugt wurden; erzeugte Verträge bleiben unverändert.
      </p>
      <p>
        Hinweise erscheinen direkt am Feld: <strong>rot</strong> sind fehlende oder unzulässige Angaben (etwa eine
        Kaution über drei Monatskaltmieten, ein Kündigungsverzicht über vier Jahre oder Staffeln im Abstand unter einem
        Jahr) – damit lässt sich der Vertrag nicht erzeugen; <strong>gelb</strong> sind Warnungen zur Plausibilität.
        <strong> Zwischenspeichern</strong> sichert auch unfertige Angaben, <strong>Vorschau</strong> zeigt den
        zusammengesetzten Text.
      </p>
      <p>
        <strong>Vertrag erzeugen</strong> legt das PDF als Dokument der Kategorie „Mietvertrag“ am Mietverhältnis ab.
        Es enthält nur den Vertrag und lässt sich so weitergeben. Bei einem unbefristeten Vertrag ohne Staffel- oder Indexmiete setzt
        der Haken <strong>Meine Unterschrift einsetzen</strong> auf Wunsch Ihr hinterlegtes Unterschriftsbild ein (siehe „Unterschriftsbild in
        Schreiben“). Danach öffnet sich das PDF. Am Handy füllt es das ganze Fenster: Die Zurück-Geste führt zur Dateiansicht mit <strong>Herunterladen</strong>, <strong>Zurück</strong> dort zum Vertrag; in der installierten App tippen Sie zuerst auf <strong>Anzeigen</strong>. Oben stehen dort <strong>PDF öffnen</strong> und <strong>Per E-Mail senden</strong>: Der Knopf öffnet einen Entwurf an die
        Mieter mit dem PDF als Anhang; gesendet wird erst, wenn Sie dort auf Senden klicken. Ein erzeugter Vertrag lässt sich nicht
        mehr ändern; <strong>Als neuen Entwurf kopieren</strong> übernimmt die Angaben in einen neuen Entwurf
        (Anschrift und Konto neu aus der Einheit). Für
        Mieter sichtbar ist das PDF erst, wenn Sie das Dokument freigeben.
      </p>
      <p>
        <strong>Vor dem Vertragsschluss:</strong> Energieausweis vorlegen (§ 80 Gebäudeenergiegesetz), in Gebieten mit Mietpreisbremse die
        Auskunft nach § 556g Abs. 1a BGB in Textform erteilen und Datenschutzhinweise übergeben (Art. 13 DSGVO). Landesrecht ist im Mustertext nur
        allgemein berücksichtigt, Sondervereinbarungen werden unverändert übernommen und nicht geprüft.
      </p>
      <p id="mietvertrag-unterschrieben">
        <strong>Unterschriebenes Exemplar</strong> (ab Bearbeiter): Am erzeugten Vertrag – auf seiner Seite und in der
        Liste am Mietverhältnis – hängt <strong>Unterschriebenes Exemplar anhängen</strong> den Scan an: Datei hochladen,
        am Handy fotografieren (mehrere Seiten nacheinander mit <strong>Seite hinzufügen</strong>; daraus wird ein PDF) oder ein
        schon abgelegtes Dokument des Mietverhältnisses bzw. der Einheit wählen (Mietverträge zuerst). Dazu
        gehören das Datum der Unterschrift (nicht in der Zukunft), wer unterschrieben hat (Vermieter, Mieter – beide
        sind vorbelegt) und optional eine Notiz wie „Original liegt im Ordner“. Mit beiden Seiten heißt der Vertrag
        <strong> unterschrieben</strong>, mit einer Seite <strong>teilweise unterschrieben</strong>. Das erzeugte PDF
        bleibt daneben erhalten, auch wenn es Ihr Unterschriftsbild trägt: Unterschrieben ist der Vertrag erst mit dem Exemplar. Ändern und Lösen der Verknüpfung sind jederzeit
        möglich; das Dokument selbst bleibt. Wird das verknüpfte Dokument gelöscht, gilt der Vertrag sichtbar wieder als
        „erzeugt“. Wer einen schon unterschriebenen Vertrag kopiert und neu erzeugt, bekommt vorher eine ausdrückliche
        Rückfrage: Der neue Vertrag ersetzt den alten nicht von selbst.
      </p>
      <p>
        <strong>Nachträge und Anlagen</strong> hängen Sie genauso an, mit Art, Bezeichnung, Datum, Unterzeichnern und
        optional „gilt ab“. Die App erzeugt Nachträge nicht selbst und ändert durch sie nichts am Mietverhältnis – eine
        Mieterhöhung tragen Sie als Mietstufe ein. <strong>Ältere Verträge</strong>, die außerhalb der App erstellt
        wurden, kennzeichnen Sie am Mietverhältnis mit <strong>Unterschriebenen Vertrag kennzeichnen</strong> als
        geltenden Vertrag. Dort steht immer, welcher Vertrag gilt: das zuletzt von beiden Seiten unterschriebene Exemplar.
      </p>
      <p id="mietvertrag-uebernehmen">
        <strong>Bestehenden Mietvertrag übernehmen</strong> (z. B. nach dem Kauf einer vermieteten Wohnung): Ein neuer Vertrag ist nicht nötig. Am
        Mietverhältnis öffnen Sie <strong>Unterschriebenen Vertrag kennzeichnen</strong>, laden den alten Vertrag hoch oder wählen das schon
        abgelegte Dokument, tragen das damalige Datum ein und lassen beide Schalter an, wenn Mieter und damaliger Vermieter unterschrieben haben.
        Als Notiz genügt „Vermieterseite: Voreigentümer“. Danach gilt dieser Vertrag; <strong>Mietvertrag erstellen</strong> bleibt als kleiner Knopf
        für später.
      </p>
      <p>
        <strong>Erinnerung:</strong> Fehlt 14 Tage nach dem Erzeugen das vollständig unterschriebene Exemplar, erscheint
        der Vertrag unter <strong>Was steht an</strong> und auf <strong>Einrichten</strong> – nicht für beendete
        Mietverhältnisse. Liegt am Mietverhältnis schon ein später abgelegtes Dokument „Mietvertrag“, lautet der Hinweis
        milder „Unterschriebenes Exemplar verknüpfen?“ und das Dokument ist im Formular vorgewählt. Am Vertrag lässt sich
        die Erinnerung abschalten („wird nicht unterschrieben / anderer Vertrag gilt“). <strong>Für Mieter
        freigeben</strong> lassen sich Exemplar, Nachträge und Anlagen mit demselben Schalter wie andere Dokumente, nur
        in der Web-Oberfläche und nie von selbst; im Mieterbereich erscheinen sie als „Mietvertrag (unterschrieben)“ bzw.
        mit Art und Datum.
      </p>
      <p className="text-gedaempft">
        Vermieter und Bankverbindung kommen aus den <strong>Eigentümern</strong> der Einheit (mehrere gemeinsam als
        Vermieter, Konto wählbar), ohne Eigentümer aus den Angaben des Betreibers unter{" "}
        <strong>Einstellungen › Allgemein › Betreiber</strong>. Vor Vertragsschluss sind außerdem Energieausweis, gegebenenfalls die
        Auskunft zur Mietpreisbremse und Datenschutzhinweise zu übergeben – das erledigt die App nicht.
      </p>
    </>
  ),
};
