// Hilfe-Abschnitt „E-Mails aus Gmail“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const EmailsGmail: HilfeAbschnitt = {
  id: "emails-gmail",
  gruppe: "dokumente",
  titel: "E-Mails aus Gmail",
  kurz: "Gmail nur lesend verbinden; welche Mails abgerufen und wie sie zugeordnet werden.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Ein Administrator verbindet unter <strong>Einstellungen › Automatik › Gmail</strong> mit <strong>Gmail verbinden</strong> sein
        Postfach. Google fragt dabei nur nach <em>Lesezugriff</em>; das Programm markiert nichts und löscht nichts in Gmail. Senden darf es
        erst, wenn Sie das eigens erlauben (siehe „E-Mails senden“).
      </p>
      <p>
        Abgerufen werden <strong>nur</strong> Mails von, an oder in Kopie an hinterlegte Adressen: die E-Mail der
        Hausverwaltungen, der Kontakte, der Mieter und die Adressen bzw. Domains der <strong>Regeln</strong>. Alle anderen Mails
        werden nie gelesen oder gespeichert. Welche Adressen das sind, zeigt der Abschnitt Gmail. Eine weitere Adresse oder eine
        ganze Domain kommt dazu, indem Sie sie als Regel unter <strong>Postfach › Regeln</strong> anlegen. Der Hintergrund-Worker ruft
        alle 15 Minuten ab, sofort mit <strong>Jetzt abrufen</strong>. Beim ersten Mal holt er die letzten 12 Monate (änderbar
        über <strong>Importzeitraum</strong>: 3, 12, 36 Monate oder alles); kommt eine Adresse dazu, holt der nächste Abruf ihre
        Mails für diesen Zeitraum nach. Liefert Google eine einzelne Mail nicht (gelöscht, kein Zugriff, zu groß), läuft der
        Abruf weiter; das Ergebnis nennt die Zahl der übersprungenen Mails, nach 7 Tagen versucht er sie erneut. Ein nicht
        lesbarer Anhang steht als Vermerk an der Mail. Viele Mails auf einmal holt er über mehrere Läufe nach und setzt
        jeweils dort fort, wo der letzte aufgehört hat.
      </p>
      <p>
        <strong>E-Mail-Zuordnung bestätigen:</strong> Trägt eine Person mit eingeschränktem Zugriff eine Adresse an einem
        Mieter, Kontakt oder einer Hausverwaltung ein (oder ändert sie), gilt diese Adresse zunächst nur für ihr eigenes
        Gmail-Postfach. Das Postfach eines Administrators sucht erst nach ihr, wenn ein Administrator sie unter{" "}
        <strong>Einstellungen › Automatik › Gmail</strong> bei <strong>E-Mail-Zuordnung bestätigen</strong> bestätigt
        hat. So kann niemand über eine selbst eingetragene Adresse fremde Post in seine Objekte holen. Die Liste zeigt,
        wer die Adresse eingetragen hat und ob sie schon an anderer Stelle steht. Adressen, die Administratoren oder
        Personen mit uneingeschränktem Zugriff eintragen, gelten sofort.
      </p>
      <p>
        <strong>Zuordnung:</strong> zuerst eine Regel mit genau dieser Adresse, dann eine Regel mit der Domain, dann ein Mieter
        (zu seinem Mietverhältnis; bei mehreren zu dem, das am Tag der Mail lief), dann ein Kontakt (zu dessen Wohnobjekt bzw.
        Mietverhältnis; gilt er für mehrere Objekte oder allgemein, bleibt der Ort offen), zuletzt die Hausverwaltung (verwaltet sie genau ein Wohnobjekt, auch zu diesem). Bei Mails, die Sie
        selbst geschrieben haben, zählen die Empfänger. Passt nichts, steht die Mail im <strong>Postfach</strong> als
        „nicht zugeordnet“. Wurde nur die Hausverwaltung erkannt (sie verwaltet mehrere Wohnobjekte), zeigt die Liste
        „Hausverwaltung · Name“; einen Ort hat die Mail dann noch nicht.
      </p>
      <p>
        Im <strong>Postfach</strong> filtern Sie nach „ohne Ort“ (auch Mails, bei denen nur die Hausverwaltung erkannt wurde), Ort, Absender, Zeitraum und Suchbegriff. In der
        E-Mail ordnen Sie mit <strong>Zuordnen</strong> von Hand zu – das bleibt so, auch nach weiteren Abrufen. Mit{" "}
        <strong>Regel für diesen Absender</strong> legen Sie eine Regel an und können vorhandene Mails dieses Absenders gleich
        mit zuordnen. Regeln stehen unter <strong>Postfach › Regeln</strong>; dort lassen sie sich mit dem Stift
        bearbeiten (Adresse bzw. Domain und Ort, auf Wunsch vorhandene Mails gleich mit zuordnen – von Hand zugeordnete
        bleiben, Mails der bisherigen Adresse bleiben, wo sie sind). Eine geänderte Adresse holt der nächste Abruf für den
        Importzeitraum nach. Zuordnen und Regeln ab Bearbeiter; E-Mails löschen
        nur Administratoren (nur hier, nicht in Gmail).
      </p>
      <p>
        <strong>Von Hand zuordnen:</strong> Kennt die App den Absender als Mieter, Kontakt oder Hausverwaltung, steht über dem Feld ein{" "}
        <strong>Vorschlag</strong> zum Antippen (bei einer Hausverwaltung mit mehreren Objekten bis zu vier); zugeordnet wird erst mit{" "}
        <strong>Speichern</strong>. In der Liste stehen die Mieter eingerückt unter ihrer Wohnung, der jetzige zuerst, frühere
        zuletzt; die Suche findet sie nach Namen. Was an der Wohnung statt am Mieter liegt, nennt das Mietverhältnis unter{" "}
        <strong>Dokumente &amp; Post › An der Wohnung zugeordnet</strong>, soweit es aus der Mietzeit stammt oder kein Datum hat.
      </p>
      <p>
        <strong>Anhänge</strong> (PDF, JPEG, PNG, WebP, TIFF, Text bis 25 MB) werden Dokumente der Kategorie Korrespondenz am selben
        Ort wie die Mail. Andere Anhänge werden mit Name und Grund an der E-Mail vermerkt. Angezeigt wird nur der Text
        einer Mail – Links sind nicht anklickbar, Bilder werden nie geladen.
      </p>
      <p>
        <strong>Eingebettete Bilder</strong> (Signaturen, Logos, Symbole) werden kein Dokument: Bilder unter 4 KB immer,
        sonst Bilder, die die Mail im Text anzeigt oder als „eingebettet“ kennzeichnet (auch Outlook-Namen wie
        image001.png), wenn sie höchstens 400 Pixel groß sind. Größere Bilder bleiben Anhänge – etwa ein in den Text
        eingefügtes Foto oder ein Handyfoto. Was nicht abgelegt wurde, steht aufklappbar unter den Anhängen der E-Mail.
      </p>
      <p>
        <strong>Schon vorhandene Anhänge</strong>: Liegt derselbe Inhalt am selben Ort schon als Dokument (z. B. ein
        weitergeleitetes oder in der Antwort erneut angehängtes PDF), entsteht kein zweites Dokument; die E-Mail verweist
        auf das vorhandene. An einem anderen Ort wird der Anhang wie bisher abgelegt, mit dem Hinweis, wo es ihn schon gibt.
      </p>
      <p>
        <strong>Bereinigen</strong> (nur Administratoren, <strong>Postfach › Bereinigen</strong>): Die Seite listet
        Signaturbilder, die vor dieser Erkennung als Dokumente abgelegt wurden (klein oder dasselbe Bild in mindestens drei
        E-Mails), und doppelte Dokumente am selben Ort – mit Vorschau. Gelöscht wird nur, was Sie auswählen und
        bestätigen; verwendete oder bearbeitete Dokumente (Beleg, Vertrag, Abrechnung, Freigabe, Exposé, KI, Notiz,
        umbenannt, umgehängt) erscheinen dort nie. An der E-Mail bleibt ein Vermerk.
      </p>
      <p>
        <strong>Klappt das Verbinden nicht</strong>, nennt der Abschnitt Gmail den Grund und was zu tun ist: Häkchen bei
        „E-Mails ansehen“ auf der Zustimmungsseite nicht gesetzt, Gmail API im Google-Projekt nicht aktiviert, kein
        Refresh-Token (Zugriff der App im Google-Konto entfernen und erneut verbinden), Client-Id oder Secret falsch
        oder die Weiterleitungs-URI nicht eingetragen. In allen anderen Fällen stehen die Einzelheiten im Server-Log.
      </p>
      <p className="text-gedaempft">
        Wird der Zugriff in Google widerrufen, zeigt der Abschnitt „neu verbinden nötig“. <strong>Trennen</strong> widerruft den
        Zugriff bei Google und löscht die Verbindung; gespeicherte E-Mails und Dokumente bleiben. E-Mails lesen auch API-Keys
        (REST <code className="font-mono text-xs">/api/v1/emails</code>, MCP <code className="font-mono text-xs">liste_emails</code>,{" "}
        <code className="font-mono text-xs">get_email</code>), ändern nicht.
      </p>
    </>
  ),
};
