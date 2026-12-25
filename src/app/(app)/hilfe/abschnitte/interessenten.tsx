// Hilfe-Abschnitt „Interessenten und Selbstauskunft“ (Paket „interessenten“; Liste und Reihenfolge: ./index.ts). Die Tabelle kommt aus
// derselben Datei wie die Fragen der Formulare.

import { FRAGEN_JE_PHASE, NICHT_GEFRAGT, QUELLE } from "@/lib/interessenten/fragen";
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
        Interessenten legen Sie an der Einheit im Reiter <strong>Vermietung</strong> an; alle offenen stehen unter{" "}
        <strong>Mieter › Interessenten</strong> und im Adressbuch. Wer gemeinsam mieten will, gehört zu einem Eintrag. Unter{" "}
        <strong>Stand und Notiz</strong> halten Sie fest, wie weit Sie sind; zu „Besichtigung geplant“ entsteht eine Aufgabe mit dem Termin.
      </p>
      <p>
        <strong>Links für Angaben ohne Konto.</strong> Zu jedem Zeitpunkt erzeugen Sie einen eigenen Link und geben ihn selbst weiter – die
        App verschickt nichts und zeigt den Link nur einmal. Er gilt 14 Tage (höchstens 30). Bis dahin kann die Person ihn erneut öffnen und ihre
        Angaben ändern; Sie sehen die letzte Fassung. Ein neuer Link für denselben Zeitpunkt macht den alten ungültig, ebenso{" "}
        <strong>Widerrufen</strong> und eine Absage. Der <strong>offene Link</strong> an der Einheit ist für Aushang oder Anzeige: Jede
        Absendung legt eine neue Anfrage an, höchstens 20 am Tag und 100 in 30 Tagen je Einheit. Voraussetzung ist, dass Name und Anschrift des Vermieters
        eingetragen sind, weil das Formular sagen muss, wer verantwortlich ist.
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
        übernehmen einzelne Felder oder alle. Antworten zur Prüfung (Einkommen, Insolvenz und Ähnliches) und Nachweise bleiben davon getrennt und
        kommen nie ins Mietverhältnis. Nachweise liegen nicht unter „Dokumente“: Es laufen weder Texterkennung noch KI, und jeder Abruf steht im
        Protokoll. Sehen können Eingaben und Nachweise nur Bearbeiter der Einheit.
      </p>
      <p>
        <strong>Als Mieter übernehmen</strong> erscheint beim Stand „ausgewählt“. Eine Prüfmaske zeigt Mieter, Miete, Bankverbindung und
        Notfallkontakt; erst mit dem Absenden entsteht das Mietverhältnis. Den übrigen Interessenten der Einheit sagen Sie danach gesammelt ab –
        Bescheid geben Sie ihnen selbst.
      </p>
      <p>
        <strong>Löschen.</strong> Nach einer Absage oder einem Rückzug merkt die App den Eintrag vor, spätestens sechs Monate danach. Nach dem
        Vertragsschluss merkt sie Nachweise und Antworten zur Prüfung vor (Vorgabe vier Wochen). „Prüfangaben jetzt löschen“ entfernt damit auch Kontakt,
        Geburtsdatum, Anschrift, Bankverbindung und Notfallkontakt am Interessenten; es bleiben Name, Stand, Verlauf und der Verweis auf das
        Mietverhältnis, wo steht, was Sie übernommen haben. Beides und Vorgänge, die sechs Monate liegen,
        erscheinen unter „Was steht an“ und melden sich täglich, bis Sie löschen. Von selbst löscht die App nichts. „Löschen“ entfernt alles samt Dateien; im Protokoll
        bleibt nur, dass gelöscht wurde. In Sicherungen verschwinden die Daten erst mit deren Ablauf.
      </p>
    </>
  ),
};
