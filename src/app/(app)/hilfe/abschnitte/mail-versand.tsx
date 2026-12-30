// Hilfe-Abschnitt „E-Mails senden“ (Liste und Reihenfolge: ./index.ts).

import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const MailVersand: HilfeAbschnitt = {
  id: "mail-versand",
  gruppe: "dokumente",
  titel: "E-Mails senden",
  kurz: "Abrechnungen, Schreiben, Mietangebote, Aufträge und beliebige Dokumente per E-Mail – nur nach Vorschau und Klick.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die App sendet E-Mails nur, wenn Sie es tun: Ein Knopf öffnet einen <strong>Entwurf</strong>, die <strong>Vorschau</strong>{" "}
        zeigt Versandweg, Absender, Empfänger, Betreff, Text und Anhänge mit Größe, und erst <strong>Jetzt senden</strong> schickt sie ab. Danach
        führt <strong>Zurück zu …</strong> oben wieder an die Stelle, zu der die E-Mail gehört (Mietvertrag, Abrechnung, Interessent, Schaden). Nichts
        geht von selbst hinaus, auch nicht durch Erinnerungen, Zeitpläne, API-Keys oder KI-Assistenten. Senden können Bearbeiter
        und Administratoren, Personen mit eingeschränktem Zugriff nur zu ihren Objekten, Betrachter nie.
      </p>
      <p>
        <strong>Was Sie senden können.</strong> Ein von der App erzeugtes <strong>Schreiben an die Mieter</strong> als PDF (Knopf{" "}
        <strong>Per E-Mail senden</strong> am Schreiben und am Dokument); einen <strong>Auftrag an den Handwerker</strong> mit
        Anschrift, Wunschtermin und Fotos (am Schaden, <strong>Auftrag per E-Mail</strong>); eine <strong>Antwort</strong> auf eine
        E-Mail im Postfach. Text und Empfänger sind Vorschläge und frei änderbar. An Schreiben, Antworten und Dokumente lassen sich mit{" "}
        <strong>Dokument anhängen</strong> weitere Dokumente hängen, zusammen höchstens 15 MB; Selbstauskunft und Nachweise nie.
      </p>
      <p>
        <strong>Beliebiges Dokument.</strong> In jeder Dokumentenliste (Symbol mit dem Brief), auf der Seite des Dokuments und in der
        Dateiansicht öffnet <strong>Per E-Mail senden</strong> einen Entwurf mit der Datei als Anhang. Den Empfänger tragen Sie selbst ein;
        hinterlegte Adressen von Mietern, Kontakten und Hausverwaltung des Orts übernehmen Sie mit einem Klick. Das Dokument muss einem
        Objekt, einer Einheit, einem Mietverhältnis oder einer Abrechnung zugeordnet sein.
      </p>
      <p>
        <strong>Nebenkostenabrechnung.</strong> Auf der Seite der Abrechnung sendet <strong>Per E-Mail senden</strong> das zuletzt erzeugte
        Schreiben mit der Aufstellung; alle Mieter mit hinterlegter Adresse sind vorbelegt. Gibt es noch kein PDF, führt der Knopf dorthin,
        wo Sie es erzeugen. Danach bietet die Seite <strong>Als versendet markieren</strong> an; von selbst geschieht das nicht.
      </p>
      <p>
        <strong>Mietangebot und Vertragsentwurf</strong> senden Sie auf der Seite des Interessenten, solange er „will anmieten“ oder
        „ausgewählt“ ist. Diese E-Mails sehen nur Bearbeiter und Administratoren. Sie verschwinden zusammen mit dem Interessenten und auch, wenn
        Sie ihn als Mieter übernehmen, weil dann seine Kontaktdaten dort gelöscht werden.
      </p>
      <p>
        <strong>Name und Telefonnummer des Mieters</strong> gehen nur in den Auftrag, wenn Sie das im Dialog ankreuzen. Steht eine
        Adresse nicht in den Stammdaten zum Vorgang, hebt die Vorschau sie hervor – bitte dann genau hinsehen.
      </p>
      <p>
        <strong>Versandvermerk.</strong> Nach dem Senden steht am Schreiben und am Dokument, wann, von wem, an wen, über welchen
        Versandweg und mit welcher Absenderadresse es hinausging. Alle E-Mails und offenen Entwürfe finden Sie unter{" "}
        <Verweis imText href="/postfach/gesendet">Post &amp; Dokumente › Gesendet</Verweis>, dazu am Mietverhältnis (Reiter <strong>Dokumente &amp; Post</strong>), am Schaden und an der
        beantworteten E-Mail. Den Status „versendet“ einer Abrechnung, Mahnung oder Mieterhöhung setzt die App dabei{" "}
        <strong>nicht</strong>: Davon hängen Fristen und das Mietkonto ab. „Als versendet vermerken“ ist mit Tag und Weg der E-Mail
        vorbelegt.
      </p>
      <p>
        <strong>Wenn etwas schiefgeht.</strong> „Nicht gesendet“ heißt sicher nicht hinausgegangen; der Grund steht an der E-Mail, und{" "}
        <strong>Als neuen Entwurf öffnen</strong> startet einen neuen Versuch. „Unklar“ heißt, der Server hat den Empfang nicht
        bestätigt: Bitte erst im Postfach des Absenders oder beim Empfänger nachsehen und das Ergebnis eintragen. Von selbst sendet die
        App nie ein zweites Mal. „Gesendet“ heißt, der Server hat die E-Mail angenommen – ob sie ankam oder gelesen wurde, weiß die
        App nicht. Fehlermeldungen kommen an das Postfach des Absenders.
      </p>
      <p>
        <strong>Versandwege einrichten.</strong> Worüber eine E-Mail hinausgeht, legen Sie je <strong>Eigentümer</strong> fest: auf
        seiner Seite in der Karte <strong>Versandwege</strong>. Ein Eigentümer kann mehrere haben, jeder mit eigener Bezeichnung,
        Absendername und Adresse. Das dürfen Administratoren und Bearbeiter, deren Zugang mit dem Eigentümer verknüpft ist.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>SMTP:</strong> Server, Port, Verschlüsselung, Benutzername, Passwort und Absenderadresse des Anbieters eintragen (TLS
          meist Port 465, STARTTLS meist 587). Viele Anbieter verlangen ein eigenes App-Passwort. Über einen SMTP-Weg senden alle, die
          am Objekt senden dürfen. Unverschlüsselt sendet die App nicht, und das Zertifikat des Servers muss gültig sein. Einen Server
          im eigenen Netz trägt nur ein Administrator ein. Eine Kopie im Ordner „Gesendet“ des Postfachs entsteht in der Regel nicht.
        </li>
        <li>
          <strong>Gmail:</strong> Nur das eigene Postfach, und nur Sie selbst senden darüber – andere sehen den Weg nicht zur Auswahl.
          Verbinden Sie es (Administratoren unter <strong>Einstellungen › Automatik</strong>, Personen mit eigenem Postfach unter{" "}
          <strong>Konto</strong>) und wählen Sie dort <strong>Senden erlauben</strong>; Google fragt noch einmal um Zustimmung. Bitte
          dasselbe Konto wählen und beide Häkchen setzen. Danach lässt es sich beim Eigentümer als Versandweg anlegen, auch bei
          mehreren. Wer das Senden nie erlaubt, behält die reine Leseverbindung.
        </li>
        <li>
          <strong>Testnachricht an mich</strong> prüft einen Weg mit einer kurzen E-Mail an Ihre eigene Adresse.
        </li>
      </ul>
      <p>
        <strong>Standard am Objekt und Auswahl beim Senden.</strong> Am Wohnobjekt legt die Karte <strong>E-Mail-Versand</strong> einen
        Standard fest; er ist im Entwurf vorbelegt. Ohne Standard ist der einzige nutzbare Weg vorbelegt, bei mehreren wählen Sie selbst.
        Geht es um eine Einheit oder ihr Mietverhältnis, stehen nur die Wege der Eigentümer dieser Einheit zur Wahl; gehört sie nicht dem
        Eigentümer des Standards, greift er dort nicht. Geht es um das ganze Objekt, sind es die Wege aller, die am Objekt oder an einer
        seiner Einheiten beteiligt sind. Ist der Standard das
        Gmail-Postfach einer anderen Person, gilt er für Sie nicht. Wird er gelöscht oder ist sein Eigentümer nicht mehr beteiligt, steht
        das am Objekt. Ein getrenntes Gmail-Postfach macht den Weg „nicht nutzbar“, bis es wieder verbunden ist. Antworten auf E-Mails
        gehen von der Adresse des gewählten Wegs hinaus, nicht von der, an die sie kamen.
      </p>
      <p className="text-gedaempft">
        Was die App nicht tut: keine Serienmails, kein Nachfassen, keine Einladungslinks an Interessenten, kein HTML, keine
        Lesebestätigung. Ob ein Schreiben per E-Mail genügt oder eine andere Form braucht, prüft sie nicht. Höchstens fünf Empfänger je
        E-Mail und 20 E-Mails je Person und Stunde.
      </p>
    </>
  ),
};
