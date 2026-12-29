// Hilfe-Abschnitt „Neuvermietung“ (Paket „neuvermietung“; Liste und Reihenfolge: ./index.ts).

import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const Neuvermietung: HilfeAbschnitt = {
  id: "neuvermietung",
  gruppe: "mieter",
  titel: "Neuvermietung und Mietangebot",
  kurz: "Schritte bis zum Einzug; ein Vorgang je Einheit mit Angebot, Exposé, Besichtigungen, Interessenten und Links; Nebenkosten ermitteln; wenn das Amt die Miete übernimmt.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Eine <strong>Neuvermietung</strong> bündelt alles, bis eine Einheit wieder vermietet ist. Sie beginnen sie an der Einheit im Reiter{" "}
        <strong>Vermietung</strong>, im Exposé oder am endenden Mietverhältnis. Legen Sie gleich einen Interessenten an, beginnt sie von selbst. Je
        Einheit läuft höchstens eine; alle offenen stehen unter <strong>Mieter › Interessenten</strong>.
      </p>
      <p>
        <strong>Schritte bis zum Einzug.</strong> Oben auf der Neuvermietung und am Interessenten steht, was erledigt ist, was fehlt und was als Nächstes
        kommt: Angebot, Interessent, Selbstauskunft, Vertragsbedingungen, Mietangebot und Bescheid, Übernahme, Mietvertrag, Übergabe. Der Knopf am
        hervorgehobenen Schritt führt an die richtige Stelle. Die übrigen gehen meist auch schon; nur was gesperrt ist, muss warten, und der Grund steht
        dabei. Am Rechner steht der hervorgehobene Schritt ausführlich da, erledigte und spätere daneben in einer Zeile. Am Handy klappen Sie mit <strong>Alle Schritte</strong> die übrigen auf. Die Selbstauskunft über einen Link ist freiwillig. Mietangebot
        und Bescheid zählen nur, wenn ein Amt zahlen soll; bei Stellplätzen entfallen Vertragsbedingungen und Mietvertrag. Nach der Übernahme stehen
        die letzten beiden Schritte in der Übersicht des Mietverhältnisses, bis der Vertrag unterschrieben und das Protokoll zum Einzug abgeschlossen ist.
      </p>
      <p>
        <strong>Stand in einem Zug.</strong> Mietangebot, Vertragsentwurf, Bescheid, Selbstauskunft und Übernahme setzen „will anmieten“ bzw. „ausgewählt“
        voraus. Steht die Person noch nicht dort, nennt der Dialog den neuen Stand und was er bedeutet; erst mit Ihrem Klick wechselt er. Bitte bestätigen
        Sie nur, was stimmt.
      </p>
      <p>
        <strong>Angebot.</strong> Kaltmiete, Nebenkosten, Kaution, frei ab, Haustiere und die Vorgaben für Links pflegen Sie einmal. Daraus sind
        alle Links, das Exposé, das Mietangebot und die Übernahme als Mieter vorbelegt. Was Sie in einem Link ändern, gilt nur dort; schon erzeugte
        Links behalten ihre Werte. Steht noch keine Miete im Angebot, merkt es sich die des ersten Links. Ohne laufende Neuvermietung zeigt das
        Exposé die Werte der letzten, sonst Vorschläge aus früheren Angaben.
      </p>
      <p>
        <strong>Kalte Nebenkosten, Heizkosten, Haushaltsstrom.</strong> Das Angebot führt sie getrennt, ihre Summe ist die Vorauszahlung. Kaltmiete
        plus kalte Nebenkosten ergibt die <strong>Bruttokaltmiete</strong>. Haushaltsstrom tragen Sie nur ein, wenn er über die Nebenkosten läuft;
        Allgemeinstrom gehört zu den kalten Nebenkosten. Stammt der Betrag aus einer früheren Gesamtsumme, steht am Schritt „Angebot“ der Hinweis,
        die Aufteilung zu prüfen.
      </p>
      <p>
        <strong>Nebenkosten aus der letzten Abrechnung ermitteln.</strong> Die App nimmt die jüngste versendete oder erledigte Nebenkostenabrechnung
        der Einheit, nie einen Entwurf. Sie teilt die umgelegten Kosten in die drei Gruppen, rechnet sie auf den Monat um und schlägt volle Euro vor,
        aufgerundet. Jeder Posten steht mit seiner Gruppe da; stimmt eine nicht, schieben Sie ihn um. Den CO2-Anteil des Vermieters zieht die App
        von den Heizkosten ab. Kabelgebühren sind seit dem 01.07.2024 nicht mehr umlagefähig: Sie sind gekennzeichnet und stehen auf „Nicht
        ansetzen“; ist es nur Betriebsstrom, wählen Sie eine Gruppe. Übernommen wird erst mit Ihrem Klick. Die Werte zeigen den Verbrauch des bisherigen Haushalts aus einem
        zurückliegenden Jahr; was der Mieter direkt mit einem Versorger abrechnet, fehlt.
      </p>
      <p>
        <strong>Vertragsbedingungen.</strong> Zustand bei Übergabe, Schönheits- und Kleinreparaturen, Räume und Schlüssel, Umlageschlüssel, sonstige
        Betriebskosten, Mietzeit, Mieterhöhung, Konto und Anlagen legen Sie schon hier fest, mit denselben Feldern und Prüfungen wie im Mietvertrag. Der{" "}
        <strong>Vertragsentwurf</strong> für einen Interessenten und der spätere <strong>Mietvertrag</strong> sind daraus vorbelegt; Miete, Nebenkosten und
        Kaution kommen weiter aus dem Angebot. Offenes darf offen bleiben: Es steht als „noch offen“ im Entwurf und am Schritt „Vertragsbedingungen“. Beim ersten
        Öffnen stehen Räume, Schlüssel, Betriebskosten und Kleinreparaturen des letzten von der App erzeugten Vertrags der Einheit da, sonst die
        Standardwerte. Sind an der Einheit Schlüssel gepflegt, gehen diese vor; fehlen sie in schon gespeicherten Bedingungen, übernehmen Sie sie dort
        mit <strong>Schlüssel der Wohnung übernehmen</strong>. Es gilt erst, was Sie speichern; ohne Bedingungen entsteht der Entwurf mit den Standardwerten. Sonstige Betriebskosten schlägt die
        App aus der letzten versendeten Nebenkostenabrechnung vor, ohne Beträge und ohne Haushaltsstrom.
      </p>
      <p>
        <strong>Haushaltsstrom im Vertrag.</strong> Steht Haushaltsstrom im Angebot, nennt der Vertrag ihn nicht: Seine Vorauszahlung auf Betriebskosten ist
        um diesen Betrag kleiner, und vor dem Erzeugen erscheint ein Hinweis. Kommt der Strom aus einer Anlage des Hauses, etwa einem Blockheizkraftwerk,
        schalten Sie in den Vertragsbedingungen <strong>Strom der Wohnung aus einer Anlage des Hauses wird über den Vermieter abgerechnet</strong> ein.
        Dann ist er in der Vorauszahlung auf Betriebskosten enthalten, nicht in den Heizkosten, und ein kurzer Absatz im Vertrag sagt das. Lesen Sie vorher
        den Risikohinweis am Schalter (Wissen: „Strom aus einer Anlage des Hauses“). Im Mietangebot steht er dann in den kalten Nebenkosten mit Anmerkung;
        die Bruttokaltmiete rechnet ohne Strom.
      </p>
      <p>
        <strong>Abschließen.</strong> Mit <strong>Als Mieter übernehmen</strong> ist die Neuvermietung vermietet und der offene Link widerrufen; den
        übrigen Interessenten sagen Sie danach gesammelt ab. Ist das Mietverhältnis anders entstanden, wählen Sie{" "}
        <strong>Als vermietet abschließen</strong>. <strong>Ohne Vermietung beenden</strong> setzt alle offenen Interessenten auf „abgesagt“ und macht
        alle Links ungültig. Danach ist der Vorgang nur noch lesbar. Verschickt wird nichts, Bescheid geben Sie selbst. Sind die Interessenten
        gelöscht, bleiben Angebot, Zeitraum und Zahl der Anfragen stehen.
      </p>
      <h3 className="pt-1 font-semibold">Wenn das Amt die Miete übernimmt</h3>
      <p>
        Jobcenter und Sozialamt entscheiden in der Regel, bevor ein Mietvertrag geschlossen ist, und brauchen dafür die Daten der Wohnung. Hat die Person
        in der Selbstauskunft angegeben, dass eine öffentliche Stelle zahlt, oder haben Sie es unter „Bearbeiten“ eingetragen oder den Bescheid hochgeladen, zählt unter den Schritten auch
        „Mietangebot und Bescheid“. Der Ablauf:
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>
          <strong>Mietangebot</strong> oder <strong>Vertragsentwurf</strong> erzeugen und mitgeben oder mit <strong>Per E-Mail senden</strong> verschicken. Beides setzt den Stand „will anmieten“ voraus. Das
          Mietangebot ist eine Seite mit Miete, Bruttokaltmiete, Heizkosten, Kaution und Angaben zur Wohnung; was nicht eingetragen ist, fehlt darin. Der
          Vertragsentwurf ist der Vertragstext mit den Angaben der Person, unverbindlich und auf jeder Seite als „Entwurf – nicht unterschrieben“ gekennzeichnet. Ein Mietverhältnis entsteht dabei nicht. Wie
          viele Personen einziehen, ändern Sie im Dialog; die Zahl wird am Interessenten gespeichert und geht beim Übernehmen in Mietverhältnis und
          Mietvertrag mit.
        </li>
        <li>
          Der Bescheid über die Kostenübernahme kommt. Dafür gibt es zwei Wege: Die Person lädt ihn über den Link „Nachweise und Vertragsdaten“ hoch (ab
          Stand „ausgewählt“), oder Sie laden ihn mit <strong>Bescheid hochladen</strong> selbst hoch, wenn Sie ihn auf Papier oder per E-Mail haben. Das
          geht ohne Link; mehrere Fotos werden ein PDF. Ist noch nicht eingetragen, dass eine öffentliche Stelle zahlen
          soll, geschieht das beim Hochladen mit. Er steht dann unter „Nachweise“ und lässt sich dort wieder entfernen.
        </li>
        <li>Sie übernehmen die Person als Mieter und schließen den Vertrag.</li>
      </ol>
      <p>
        Der Link nimmt den Nachweis der Kostenübernahme immer an, sobald eine öffentliche Stelle zahlen soll, auch wenn Sie ihn vorher erzeugt haben.
        Ist am Link angekreuzt, dass die Stelle vollständig und direkt zahlt, fragt er nur danach; sonst kann die Person auch Einkommens- und
        Bonitätsnachweis hochladen.
      </p>
      <p>
        Beide PDFs geben Sie selbst weiter; von allein verschickt die App nichts (Hilfe:{" "}
        <Verweis imText href="#mail-versand">E-Mails senden</Verweis>). Sie stehen nur am Interessenten, nicht unter Dokumente, und verschwinden mit ihm. Beim
        Übernehmen als Mieter wird das letzte Mietangebot ein Dokument am Mietverhältnis, wenn Sie es in der Prüfmaske nicht abwählen; ältere und der
        Vertragsentwurf werden gelöscht. Ob eine Stelle zustimmt oder die Miete für angemessen hält, sagt die App nicht. Keine Rechtsberatung.
      </p>
    </>
  ),
};
