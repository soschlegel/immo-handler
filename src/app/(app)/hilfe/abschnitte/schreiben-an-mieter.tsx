// Hilfe-Abschnitt „Schreiben an Mieter: Anschrift, Daten, Reihenfolge“ (Pakete „schreiben“, „schreiben2“; Liste: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const SchreibenAnMieter: HilfeAbschnitt = {
  id: "schreiben-an-mieter",
  gruppe: "mieter",
  titel: "Schreiben an Mieter: Anschrift, Daten, Reihenfolge",
  kurz: "Anrede, „ich“ oder „wir“, Anschrift und Konto in Schreiben; wohin sie nach dem Auszug gehen, wann eine Mahnung passt und was die Kautionsabrechnung vor dem Auszug sagt.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Anrede.</strong> Am Mietverhältnis wählen Sie unter <strong>Bearbeiten</strong> je Mieter „Herr“, „Frau“ oder
        eine <strong>eigene Anredezeile</strong> (z. B. „Sehr geehrte Familie Muster“, sie gilt für das ganze Schreiben). Die
        Schreiben beginnen dann mit „Sehr geehrter Herr Muster“, im Anschriftfeld steht „Herrn“ bzw. „Frau“; bei mehreren Mietern
        „Sehr geehrte Frau Muster, sehr geehrter Herr Muster“. Den Nachnamen leitet die App aus dem Namen ab; stimmt er nicht (etwa
        bei zwei Nachnamen), tragen Sie ihn ein. Die fertige Zeile steht zur Kontrolle im Formular. Fehlt die Angabe bei einem
        Mieter, heißt es für alle „Guten Tag Vorname Nachname“.
      </p>
      <p>
        <strong>„ich“ oder „wir“.</strong> Gehört die Wohnung einer einzelnen Person, schreibt sie in der Ich-Form; bei mehreren
        Eigentümern oder einer Gesellschaft heißt es „wir“. Maßgeblich ist die Angabe „Person oder Gesellschaft“ am Eigentümer; fehlt sie, erkennt die App es am Namen. Telefon und E-Mail stehen
        am Ende des Schreibens, wenn sie beim Eigentümer hinterlegt sind.
      </p>
      <p>
        <strong>Anschrift der Einheit.</strong> Heißt das Wohnobjekt „Lindenallee 12 + 14“, tragen Sie an der Einheit unter{" "}
        <strong>Bearbeiten</strong> die eigene Hausnummer („Lindenallee 12“) und einen Zusatz („App. 3“) ein. Beides steht dann im
        Anschriftfeld, im Betreff und überall, wo ein Schreiben die Wohnung nennt.
      </p>
      <p>
        <strong>Anschrift nach Auszug.</strong> Am Mietverhältnis tragen Sie unter <strong>Bearbeiten</strong> die neue
        Anschrift des Mieters ein (Straße, PLZ, Ort). Liegt das Datum eines Schreibens nach dem Ende des Mietverhältnisses,
        gehen Nebenkostenabrechnung, Zahlungserinnerung, Mahnung und Kautionsabrechnung an diese Anschrift. Fehlt sie, sagt
        der Dialog vor dem Erzeugen „Neue Anschrift fehlt – das Schreiben geht an die alte Anschrift“. Über REST und MCP
        heißen die Felder <code>anschriftNachAuszugStrasse</code>, <code>anschriftNachAuszugPlz</code> und{" "}
        <code>anschriftNachAuszugOrt</code>.
      </p>
      <p>
        <strong>Mahnung erst nach der Frist der Erinnerung.</strong> Solange die Frist der Zahlungserinnerung läuft, erzeugt
        die App eine Mahnung nur, wenn Sie ausdrücklich bestätigen, dass Sie trotzdem schon mahnen wollen. Die Frist der
        Mahnung endet immer nach der Frist der Erinnerung; die Mahnung nennt das Datum der Erinnerung, den Stand des
        Mietkontos und das Datum, bis zu dem der Mieter Einwände mitteilen kann. Im Verlauf steht bei einer Teilzahlung,
        wie viel von einem Schreiben noch offen ist.
      </p>
      <p>
        <strong>Kautionsabrechnung vor dem Auszug.</strong> Ist die Mietsache am Datum des Schreibens noch nicht zurückgegeben
        und läuft das Mietverhältnis noch, weist das Formular darauf hin und erzeugt die Abrechnung nur nach Bestätigung. Das
        Schreiben nennt Ende und Rückgabe dann als bevorstehend, eine Überweisung am selben Tag als „heute“ und behält
        Ansprüche aus dem Zustand bei der Rückgabe vor. Liegt die Kaution auf einem Sparbuch oder Kautionskonto und sind
        noch keine Zinsen erfasst, erinnert das Feld „Zinsen“ daran.
      </p>
      <p>
        <strong>Bankverbindung.</strong> Gemeint ist das Konto, auf das die Mieter zahlen. Es gilt die erste IBAN in dieser
        Reihenfolge: abweichendes Konto der Einheit, des Wohnobjekts, Konto des Eigentümers, sonst das des Betreibers (nur wenn kein
        Eigentümer zugeordnet ist). Ein abweichendes Konto legen Administratoren an der Karte „Konto für Mietzahlungen“ am
        Wohnobjekt bzw. an der Einheit fest. Mit einer IBAN
        nennen Nachzahlung, Zahlungserinnerung und Mahnung sie als Zahlungsziel; Guthaben und Kautionsauszahlung nennen sie
        als Bankverbindung des Vermieters. Ohne IBAN steht dort „auf das Ihnen bekannte Konto“; der Dialog der
        Nebenkostenabrechnung weist darauf hin.
      </p>
      <p className="text-gedaempft">Alle Schreiben sind Muster der App ohne Rechtsberatung (Version und Stand des Texts stehen im Dialog und in den Angaben der PDF-Datei, nicht auf dem Papier); die App verschickt nichts von selbst.</p>
    </>
  ),
};
