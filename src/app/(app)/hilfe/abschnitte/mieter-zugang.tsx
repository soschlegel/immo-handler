// Hilfe-Abschnitt „Zugang für Mieter“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const MieterZugang: HilfeAbschnitt = {
  id: "mieter-zugang",
  gruppe: "mieter",
  titel: "Zugang für Mieter",
  kurz: "Was Mieter unter /mein sehen und wie der Zugang angelegt wird.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Mieter können unter <strong>/mein</strong> ihr eigenes Mietverhältnis ansehen: Zeitraum, Miete,
        Vorauszahlung, Kaution und die Namen der Mitmieter, die für sie freigegebenen Dokumente, die
        Nebenkostenabrechnungen ab Status „Versendet“ und die freigegebenen Ansprechpartner. Notizen, Kaufdaten,
        ausgelesene Texte, KI-Ergebnisse, Hausgeld-Abrechnungen und andere Mietverhältnisse sehen sie nie. Ändern
        können Mieter nichts; sie können aber Schäden melden und ihre Meldungen ergänzen (siehe <strong>Schäden und Reparaturen</strong>).
      </p>
      <p>
        <strong>Zugang anlegen:</strong> Als Administrator auf der Seite des Mietverhältnisses beim Mieter{" "}
        <strong>Einladungslink erzeugen</strong> wählen (der Mieter braucht eine E-Mail-Adresse). Der Link wird nur
        einmal angezeigt; kopieren und dem Mieter selbst schicken. Er gilt 7 Tage und einmal; ein neuer Link macht
        ältere ungültig. Über den Link legt der Mieter sein Passwort fest und meldet sich danach auf der
        Anmeldeseite unter <strong>Als Mieter anmelden</strong> an. Passwort vergessen: <strong>Passwort
        zurücksetzen</strong> erzeugt einen neuen Link und meldet den Mieter überall ab. Nach wiederholt falschen Eingaben ist die Anmeldung für einige
        Minuten gesperrt; ein Neustart der App hebt das nicht auf.
      </p>
      <p>
        <strong>Zweiten Faktor zurücksetzen:</strong> Hat der Mieter einen zweiten Faktor eingerichtet und keinen Zugriff mehr
        auf Authenticator-App und Wiederherstellungscodes, wählen Sie am Mieter diesen Knopf. Passwort und Zugang bleiben. Geheimnis und
        Wiederherstellungscodes werden gelöscht, der Mieter wird überall abgemeldet und meldet sich danach nur mit dem Passwort an, bis er unter{" "}
        <strong>Konto</strong> einen neuen zweiten Faktor einrichtet. Mitteilungen aufs Gerät schaltet er neu ein. Prüfen Sie vorher, dass die Bitte wirklich vom
        Mieter kommt. Braucht er auch ein neues Passwort, setzen Sie stattdessen bei <strong>Passwort zurücksetzen</strong> den Haken{" "}
        <strong>Zweiten Faktor entfernen</strong>. Beides gibt es nur für Mieter-Konten, nicht für Verwalter.
      </p>
      <p>
        <strong>Sperren</strong> beendet sofort alle Sitzungen des Mieters; <strong>Entsperren</strong> gibt den
        Zugang mit dem bisherigen Passwort wieder frei. Einen Mieter mit aktivem Zugang können Sie erst nach dem
        Sperren aus dem Mietverhältnis entfernen; seine E-Mail-Adresse lässt sich erst nach dem Entfernen des
        Zugangs ändern. Nach dem Ende des Mietverhältnisses bleibt der Zugang zum Lesen bestehen, bis Sie ihn
        sperren: Eigenes (Vertrag, Abrechnungen, Protokolle, Dokumente am Mietverhältnis) bleibt sichtbar, Freigaben
        am Wohnobjekt (Dokumente und Kontakte „für alle Mieter des Objekts“) sieht er nur bis einschließlich zum
        letzten Tag des Mietverhältnisses.
      </p>
      <p>
        <strong>Freigeben:</strong> Am Dokument <strong>Bearbeiten</strong> wählen und den Schalter{" "}
        <strong>Für Mieter freigeben</strong> setzen (ab Rolle Bearbeiter). Das geht für Dokumente am
        Mietverhältnis, an einer Nebenkostenabrechnung und am Wohnobjekt (dort für alle Mieter des Objekts), nicht an
        der Einheit oder an einer Hausgeld-Abrechnung. Kontakte am Wohnobjekt geben Sie mit dem Schalter{" "}
        <strong>Für alle Mieter des Objekts sichtbar</strong> frei; gilt ein Kontakt für mehrere Objekte, entscheiden Sie das je
        Objekt. Einen allgemeinen Kontakt sehen Mieter nur, wenn er zusätzlich ihrem Objekt zugeordnet und dort
        freigegeben ist. Freigegebenes trägt in den Listen das Abzeichen
        „für Mieter“.
      </p>
      <p>
        <strong>Eigene Mieter-Adresse:</strong> Auf Wunsch arbeiten Mieter und Interessenten unter einer eigenen Adresse,
        getrennt von der Verwaltung. Eingestellt wird sie auf dem Server. Neue Links zeigen dann dorthin, und unter{" "}
        <strong>Einstellungen › Mieter-Adresse</strong> stehen alle noch gültigen Links zum Neuverschicken. Mieter melden
        sich dort mit ihrem bisherigen Passwort neu an; App, Mitteilungen aufs Gerät und zweiten Faktor richten sie neu
        ein. Beim ersten Mal hilft statt des Codes der App ein Wiederherstellungscode; ohne Codes setzen Sie den zweiten Faktor wie oben zurück.
        Fotos und Nachweise von dort erscheinen nach wenigen Sekunden in der Verwaltung; bis dahin steht dort „wird übernommen“.
        Ist der Speicher für neue Dateien voll, bekommt der Absender eine Meldung (ein Schaden lässt sich weiter ohne Fotos melden), und Administratoren
        sehen unter <strong>Was steht an</strong> den Hinweis „Dateien von Mietern wurden abgelehnt“.
      </p>
      <p>
        <strong>Mieterbereich ansehen:</strong> Mit eigener Mieter-Adresse steht dieser Knopf am Mietverhältnis bei jedem Mieter
        (ab Rolle Bearbeiter). Er öffnet den Bereich so, wie der Mieter ihn sieht, für 15 Minuten und nur zum Lesen: keine Schadensmeldung, kein Hochladen, keine
        Kontoeinstellungen. Der Link funktioniert einmal; wer ihn wann erzeugt und geöffnet hat, steht im AuditLog.
      </p>
      <p className="text-gedaempft">
        Mieter-Konten erscheinen unter Einstellungen › Zugang als „Mieter-Konto“; sie lassen sich nicht zu
        Verwaltern machen und haben keine API-Keys. Einen zweiten Faktor (Code aus einer Authenticator-App)
        richten Sie für Ihr eigenes Konto über Ihren Namen unten in der Seitenleiste › <strong>Konto und zweiter
        Faktor</strong> ein.
      </p>
    </>
  ),
};
