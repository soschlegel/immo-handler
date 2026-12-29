// Hilfe-Abschnitt „Interessenten und Selbstauskunft“ (Paket „interessenten“; Liste und Reihenfolge: ./index.ts). Die Tabelle kommt aus
// derselben Datei wie die Fragen der Formulare.

import { FRAGEN_JE_PHASE, NICHT_GEFRAGT, QUELLE } from "@/lib/interessenten/fragen";
import { Verweis } from "@/components/ui/verweis";
import { PHASE_TEXT, PHASEN } from "@/lib/interessenten/arten";
import type { HilfeAbschnitt } from "./typ";

const WANN = { BESICHTIGUNG: "bei jedem offenen Stand", ANMIETUNG: "ab Stand „will anmieten“", ENTSCHEIDUNG: "nur bei Stand „ausgewählt“" } as const;

export const Interessenten: HilfeAbschnitt = {
  id: "interessenten",
  gruppe: "mieter",
  titel: "Interessenten und Selbstauskunft",
  kurz: "Anfragen zu einer Einheit, Besichtigung, Links für Angaben ohne Konto, Übernehmen als Mieter, Löschen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Interessenten gehören zur <Verweis imText href="#neuvermietung">Neuvermietung</Verweis> einer Einheit. Sie legen sie dort oder an der Einheit im
        Reiter <strong>Vermietung</strong> an, auf Wunsch gleich mit Stand und Termin; einzeln stehen alle unter <strong>Mieter › Interessenten › Alle Interessenten einzeln</strong>{" "}
        und die offenen im Adressbuch. Wer gemeinsam mieten will, gehört zu einem Eintrag. Unter{" "}
        <strong>Stand und Notiz</strong> halten Sie fest, wie weit Sie sind; zu „Besichtigung geplant“ entsteht eine Aufgabe mit dem Termin.
      </p>
      <p>
        <strong>Links für Angaben ohne Konto.</strong> Zu jedem Zeitpunkt erzeugen Sie einen eigenen Link und geben ihn selbst weiter – die
        App verschickt nichts und zeigt den Link nur einmal. Er gilt 14 Tage (höchstens 30). Bis dahin kann die Person ihn erneut öffnen und ihre
        Angaben ändern; Sie sehen die letzte Fassung. Ein neuer Link für denselben Zeitpunkt macht den alten ungültig, ebenso{" "}
        <strong>Widerrufen</strong> und eine Absage. Miete und Vorgaben kommen aus dem Angebot der Neuvermietung. Persönliche Links
        erzeugen Sie auf der Seite des Interessenten. Setzt ein Link einen anderen Stand voraus, fragt der Dialog, ob er mitwechseln soll. Der <strong>offene Link</strong> an der Neuvermietung ist für Aushang oder Anzeige: Jede
        Absendung legt eine neue Anfrage an, höchstens 20 am Tag und 100 in 30 Tagen je Einheit. Voraussetzung ist, dass Name und Anschrift des Vermieters
        eingetragen sind, weil das Formular sagen muss, wer verantwortlich ist.
      </p>
      <p>
        <strong>PIN.</strong> Einen persönlichen Link können Sie beim Erzeugen <strong>mit PIN schützen</strong>; empfohlen ist das bei „Nachweise
        und Vertragsdaten“. Die App würfelt sechs Ziffern und zeigt sie einmal zusammen mit dem Link. Geben Sie beides auf verschiedenen Wegen
        weiter, zum Beispiel den Link per E-Mail und die PIN am Telefon. Ohne PIN sieht man über den Link nichts, auch nicht, um welche Wohnung es
        geht. Nach fünf falschen Eingaben ist der Link gesperrt; Sie bekommen einen Hinweis und können <strong>Entsperren</strong> oder eine{" "}
        <strong>Neue PIN</strong> erzeugen. Damit die Person die PIN nicht bei jedem Schritt neu eingeben muss, merkt sich ihr Browser die Freigabe
        bis 30 Minuten nach der letzten Eingabe.
      </p>
      <p>
        <strong>Offene Links.</strong> Unter <strong>Mieter › Offene Links</strong> stehen alle gültigen Links über alle Einheiten: für wen, bis
        wann, zuletzt geöffnet, was eingegangen ist, ob mit PIN oder gesperrt. Dort widerrufen und entsperren Sie auch. Filtern lässt sich nach Ort,
        Neuvermietung, Zeitpunkt, „läuft bald ab“ und „gesperrt“; auf Wunsch erscheinen abgelaufene und widerrufene der letzten 30 Tage. Den Link selbst zeigt die
        App nie wieder an. <strong>Link verloren?</strong> Erzeugen Sie einen neuen, der alte wird damit ungültig. Läuft ein Link in zwei Tagen ab,
        ohne dass etwas eingegangen ist, erinnert „Was steht an“ einmal daran.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="mb-2 text-left font-medium">Was wann gefragt wird</caption>
          <thead>
            <tr className="border-b border-rand">
              <th scope="col" className="py-2 pr-4 font-medium">Zeitpunkt</th>
              <th scope="col" className="py-2 font-medium">Fragen</th>
            </tr>
          </thead>
          <tbody>
            {PHASEN.map((p) => (
              <tr key={p} className="border-b border-rand align-top">
                <th scope="row" className="py-2 pr-4 font-medium">
                  {PHASE_TEXT[p].titel}
                  <span className="block text-xs font-normal text-gedaempft">{WANN[p]}</span>
                </th>
                <td className="py-2">
                  <ul className="list-disc space-y-1 pl-5">
                    {FRAGEN_JE_PHASE[p].map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <strong>Was die App bewusst nicht fragt:</strong> {NICHT_GEFRAGT.join("; ")}. Bitte schreiben Sie so etwas auch nicht in die Notiz. Den
        Ausweis lassen Sie sich nur zeigen. Einwilligungen holt das Formular nicht ein; es informiert stattdessen nach Art. 13 DSGVO. Quelle:{" "}
        {QUELLE}. Die App leistet keine Rechtsberatung.
      </p>
      <p>
        <strong>Eingaben übernehmen.</strong> Was über einen Link kommt, ist ein Vorschlag: Bisheriger und neuer Wert stehen nebeneinander, Sie
        übernehmen einzelne Felder oder alle. Antworten zur Prüfung (Einkommen, Insolvenz und Ähnliches) und Nachweise bleiben davon getrennt. Nachweise liegen vor dem Vertrag nicht unter „Dokumente“: Es laufen weder Texterkennung noch KI, und jeder Abruf steht im
        Protokoll. Sehen können Eingaben und Nachweise nur Bearbeiter der Einheit. Einen Nachweis, den Sie nicht brauchen, entfernen Sie dort mit seiner Datei.
      </p>
      <p>
        <strong>Als Mieter übernehmen</strong> steht als Schritt oben auf der Seite; vor „ausgewählt“ heißt er <strong>Auswählen und übernehmen</strong> und fragt nach dem Standwechsel. Eine Prüfmaske zeigt Mieter, Miete aus dem Angebot, Bankverbindung,
        Notfallkontakt und Nachweise; erst mit dem Absenden entsteht das Mietverhältnis. Was dabei wohin geht:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Kontakt, Anrede, Geburtsdatum und bisherige Anschrift stehen danach am Mieter. Der Mieter sieht Geburtsdatum und bisherige Anschrift nicht.</li>
        <li>Die Antworten werden zu einem PDF „Selbstauskunft vom …“ am Mietverhältnis: jede Frage im Wortlaut mit der Antwort. Bankverbindung und Notfallkontakt stehen nicht darin, sondern am Mietverhältnis.</li>
        <li>
          Nachweise hängen als Dokumente am Mietverhältnis, mit Löschdatum ein Jahr nach Mietbeginn. Je Nachweis wählen Sie ein anderes Datum, kein
          Datum oder „nicht übernehmen“.
        </li>
        <li>
          Selbstauskunft und Nachweise sind <strong>geschützt</strong>: nie für Mieter, keine Texterkennung, keine KI, nicht in Suche und
          Jahresmappe, über Schnittstellen nur als Tatsache. Den Inhalt sehen und löschen können nur Bearbeiter des Objekts und Administratoren, jeder Abruf steht im Protokoll.
        </li>
      </ul>
      <p>
        Danach führen die Schritte am Mietverhältnis weiter zu <strong>Mietvertrag erstellen</strong>, vorbelegt mit allen Vertragsdaten, und zur
        Übergabe; sie bleiben stehen, bis beides erledigt ist. Unter „Vertragsdaten“ steht dort auch, aus welcher Neuvermietung und welchem
        Interessenten es entstanden ist. Die Neuvermietung ist damit abgeschlossen. Den übrigen Interessenten sagen Sie danach gesammelt ab –
        Bescheid geben Sie ihnen selbst.
      </p>
      <p>
        <strong>Löschen.</strong> Nach einer Absage oder einem Rückzug merkt die App den Eintrag vor, spätestens sechs Monate danach. Nach dem
        Übernehmen bleiben am Interessenten nur Name, Stand, Verlauf und der Verweis auf das Mietverhältnis; nicht übernommene Nachweise merkt die App
        dort zum Löschen vor (Vorgabe vier Wochen). Übernommene Nachweise melden sich an ihrem Löschdatum. Das Löschdatum gibt es für jedes
        Dokument unter „Bearbeiten“. All das und Vorgänge, die sechs Monate liegen,
        erscheinen unter „Was steht an“ und melden sich täglich, bis Sie löschen. Von selbst löscht die App nichts. „Löschen“ entfernt alles samt Dateien; im Protokoll
        bleibt nur, dass gelöscht wurde. In Sicherungen verschwinden die Daten erst mit deren Ablauf.
      </p>
    </>
  ),
};
