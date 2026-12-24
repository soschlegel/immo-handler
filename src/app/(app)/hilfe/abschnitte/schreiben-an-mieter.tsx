// Hilfe-Abschnitt „Schreiben an Mieter: Anschrift, Daten, Reihenfolge“ (Paket „schreiben“; Liste: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const SchreibenAnMieter: HilfeAbschnitt = {
  id: "schreiben-an-mieter",
  gruppe: "mieter",
  titel: "Schreiben an Mieter: Anschrift, Daten, Reihenfolge",
  kurz: "Wohin Schreiben nach dem Auszug gehen, wann eine Mahnung passt und was die Kautionsabrechnung vor dem Auszug sagt.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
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
        <strong>Bankverbindung.</strong> Ist beim Eigentümer (bzw. in den Angaben des Betreibers) eine IBAN hinterlegt,
        nennen Nachzahlung, Zahlungserinnerung und Mahnung sie als Zahlungsziel; Guthaben und Kautionsauszahlung nennen sie
        als Bankverbindung des Vermieters. Ohne IBAN steht dort „auf das Ihnen bekannte Konto“; der Dialog der
        Nebenkostenabrechnung weist darauf hin.
      </p>
      <p className="text-gedaempft">Alle Schreiben sind Muster der App ohne Rechtsberatung; die App verschickt nichts von selbst.</p>
    </>
  ),
};
