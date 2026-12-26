// Hilfe-Abschnitt „E-Mails senden“ (Liste und Reihenfolge: ./index.ts).

import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const MailVersand: HilfeAbschnitt = {
  id: "mail-versand",
  gruppe: "dokumente",
  titel: "E-Mails senden",
  kurz: "Schreiben an Mieter, Aufträge an Handwerker und Antworten per E-Mail – nur nach Vorschau und Klick.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die App sendet E-Mails nur, wenn Sie es tun: Ein Knopf öffnet einen <strong>Entwurf</strong>, die <strong>Vorschau</strong>{" "}
        zeigt Absender, Empfänger, Betreff, Text und Anhänge mit Größe, und erst <strong>Jetzt senden</strong> schickt sie ab. Nichts
        geht von selbst hinaus, auch nicht durch Erinnerungen, Zeitpläne, API-Keys oder KI-Assistenten. Senden können Bearbeiter
        und Administratoren, Personen mit eingeschränktem Zugriff nur zu ihren Objekten, Betrachter nie.
      </p>
      <p>
        <strong>Was Sie senden können.</strong> Ein von der App erzeugtes <strong>Schreiben an die Mieter</strong> als PDF (Knopf{" "}
        <strong>Per E-Mail senden</strong> am Schreiben und am Dokument); einen <strong>Auftrag an den Handwerker</strong> mit
        Anschrift, Wunschtermin und Fotos (am Schaden, <strong>Auftrag per E-Mail</strong>); eine <strong>Antwort</strong> auf eine
        E-Mail im Postfach. Text und Empfänger sind Vorschläge und frei änderbar. An Schreiben und Antworten lassen sich weitere
        Dokumente hängen, zusammen höchstens 15 MB; Selbstauskunft und Nachweise nie.
      </p>
      <p>
        <strong>Name und Telefonnummer des Mieters</strong> gehen nur in den Auftrag, wenn Sie das im Dialog ankreuzen. Steht eine
        Adresse nicht in den Stammdaten zum Vorgang, hebt die Vorschau sie hervor – bitte dann genau hinsehen.
      </p>
      <p>
        <strong>Versandvermerk.</strong> Nach dem Senden steht am Schreiben und am Dokument, wann, von wem, an wen und über welchen
        Weg es hinausging. Alle E-Mails und offenen Entwürfe finden Sie unter{" "}
        <Verweis imText href="/postfach/gesendet">Post › Gesendet</Verweis>, dazu am Mietverhältnis, am Schaden und an der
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
        <strong>Einrichten</strong> (nur Administratoren, <strong>Einstellungen › E-Mail-Versand</strong>). Es gibt einen Weg für die
        ganze Installation; auch Antworten auf Mails aus anderen Postfächern gehen von dieser Adresse hinaus.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Gmail:</strong> Das Postfach muss unter Automatik verbunden sein. Es darf zunächst nur gelesen werden; mit{" "}
          <strong>Senden erlauben</strong> fragt Google Sie noch einmal um Zustimmung. Bitte dasselbe Konto wählen und beide Häkchen
          setzen. Danach „Gmail“ als Versandweg wählen. Gesendetes liegt auch in Gmail unter „Gesendet“. Der Abruf läuft
          unverändert weiter; wer das Senden nie erlaubt, behält die reine Leseverbindung.
        </li>
        <li>
          <strong>SMTP:</strong> Server, Port, Verschlüsselung, Benutzername, Passwort und Absenderadresse Ihres Anbieters eintragen
          (TLS meist Port 465, STARTTLS meist 587). Viele Anbieter verlangen ein eigenes App-Passwort. Unverschlüsselt sendet die App
          nicht, und das Zertifikat des Servers muss gültig sein. Eine Kopie im Ordner „Gesendet“ Ihres Postfachs entsteht dabei in
          der Regel nicht.
        </li>
        <li>
          <strong>Testnachricht an mich senden</strong> prüft den Weg mit einer kurzen E-Mail an Ihre eigene Adresse.
        </li>
      </ul>
      <p className="text-gedaempft">
        Was die App nicht tut: keine Serienmails, kein Nachfassen, keine Einladungslinks an Interessenten, kein HTML, keine
        Lesebestätigung. Ob ein Schreiben per E-Mail genügt oder eine andere Form braucht, prüft sie nicht. Höchstens fünf Empfänger je
        E-Mail und 20 E-Mails je Person und Stunde.
      </p>
    </>
  ),
};
