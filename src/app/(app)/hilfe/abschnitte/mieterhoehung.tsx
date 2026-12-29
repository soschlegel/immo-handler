// Hilfe-Abschnitt „Mieterhöhung, Index- und Staffelmiete“ (Paket „mieterhoehung“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Mieterhoehung: HilfeAbschnitt = {
  id: "mieterhoehung",
  gruppe: "mieter",
  titel: "Mieterhöhung, Index- und Staffelmiete",
  kurz: "Grenzen und Fristen prüfen, Schreiben als PDF erzeugen und die neue Miete erst nach Zustimmung bzw. Versand übernehmen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Art der Mietanpassung.</strong> Am Mietverhältnis steht im Reiter <strong>Geld</strong> unter <strong>Mietanpassung</strong>, wie sich die Miete ändert: Vergleichsmiete
        (Vorgabe), Indexmiete oder Staffelmiete. Mit <strong>Art ändern</strong> stellen Sie ein, was im Mietvertrag vereinbart ist. Bei Index- und
        Staffelmiete ist eine Erhöhung bis zur Vergleichsmiete ausgeschlossen; die App bietet sie dann nicht an.
      </p>
      <p>
        <strong>Örtliche Werte.</strong> Am Wohnobjekt tragen Sie unter <strong>Vergleichsmiete eintragen</strong> die ortsübliche Vergleichsmiete je m², ihre
        Quelle, die Art der Begründung und die Kappungsgrenze ein: 20 % oder 15 % mit Verordnung und „gilt bis“. An einer Einheit lässt sich die
        Vergleichsmiete abweichend eintragen. Die App kennt diese Werte nicht und schätzt nichts.
      </p>
      <p>
        <strong>Mieterhöhung prüfen (§ 558 BGB).</strong> Die Seite nennt die höchstmögliche neue Kaltmiete mit Rechenweg: Kappungsgrenze (die Miete drei Jahre
        vor Beginn der neuen Miete plus 20 % bzw. 15 %) und Vergleichsmiete × Wohnfläche. Dazu, ab wann das Schreiben zugehen darf (ein Jahr nach der letzten
        Erhöhung, neue Miete frühestens nach 15 Monaten), bis wann der Mieter zustimmen kann und ab wann die neue Miete gilt. Erhöhungen mit dem Grund
        „Modernisierung“ oder „Betriebskosten“ zählen dabei nicht; achten Sie deshalb auf den richtigen Grund der Mietstufen. Liegt die gewünschte Miete über
        einer Grenze oder ist es zu früh, sagt die App warum und erzeugt kein Schreiben.
      </p>
      <p>
        <strong>Das Verlangen</strong> begründen Sie mit Mietspiegel, Mietdatenbank, Gutachten oder drei Vergleichswohnungen. Das PDF enthält eine vorbereitete
        Zustimmungserklärung. Danach halten Sie am Mietverhältnis fest: <strong>Als versendet vermerken</strong> (mit dem Tag des Zugangs, wenn bekannt – Fristen
        und Beginn richten sich danach), dann <strong>Zustimmung erhalten</strong>, <strong>Abgelehnt</strong> oder <strong>Zurückziehen</strong>. Erst mit der
        Zustimmung legt die App die neue Mietstufe an; Betrag und Datum können Sie dabei ändern, etwa bei einer Zustimmung nur zum Teil.
      </p>
      <p>
        <strong>Indexmiete (§ 557b BGB).</strong> Tragen Sie unter <strong>Art ändern</strong> den Stand des Verbraucherpreisindex ein, auf dem die heutige Miete
        beruht (Monat, Wert, Basisjahr). Unter <strong>Indexanpassung prüfen</strong> geben Sie den neuen Stand ein; beide Werte müssen dasselbe Basisjahr haben,
        die App rechnet nicht um und ruft nichts ab. Die geänderte Miete ist ab Beginn des übernächsten Monats nach dem Zugang zu zahlen, die Miete muss dann
        ein Jahr unverändert sein. Das Jahr ist ein Mindestabstand: Haben Sie länger nicht angepasst, zählt die ganze Änderung seit dem eingetragenen Stand. Eine Zustimmung ist nicht nötig: Nach dem Versand übernehmen Sie die Miete mit <strong>Neue Miete übernehmen</strong>; der
        Indexstand am Mietverhältnis rückt mit. Ist der Index gefallen, rechnet die App eine niedrigere Miete und weist darauf hin.
      </p>
      <p>
        <strong>Begrenzung der Indexmiete.</strong> Der Bundestag hat am 17.12.2026 beschlossen, dass in Gebieten mit abgesenkter Kappungsgrenze von einer
        Änderung über 3 % innerhalb eines Jahres nur die Hälfte zählt (8 % werden zu 5,5 %). Im Dezember 2026 war das noch nicht verkündet; die Regel ist deshalb
        abgeschaltet. Gilt sie, trägt ein Administrator unter <strong>Einstellungen › Allgemein › Indexmiete</strong> das Datum ein. Die App wendet sie dann an, wenn
        das Schreiben ab diesem Tag zugeht und das Wohnobjekt mit 15 % Kappungsgrenze eingetragen ist. Liegen mehr als zwölf Monate zwischen den
        beiden Indexmonaten, gilt die Grenze für jedes Jahr einzeln, für angefangene Jahre anteilig nach vollen Monaten. Dann fragt das Formular zusätzlich nach
        dem Indexstand an jedem Jahrestag. Wie mehrere Jahre zusammengerechnet werden, legt der beschlossene Text nicht fest: Die App rechnet sie nacheinander,
        jedes auf dem Stand zu seinem Beginn. Das ist eine Annahme der App – bitte prüfen Sie das Ergebnis, bevor Sie die Erklärung verschicken.
      </p>
      <p>
        <strong>Staffelmiete (§ 557a BGB).</strong> Unter <strong>Staffeln erfassen</strong> tragen Sie alle vereinbarten Staffeln auf einmal ein. Sie stehen als
        künftige Stufen in der Karte „Miete“; das Mietkonto fordert die neue Miete ab ihrem Datum. Liegt zwischen zwei Mieten weniger als ein Jahr, warnt die App.
        Sind alle Staffeln abgelaufen, stellen Sie die Art auf Vergleichsmiete um.
      </p>
      <p>
        <strong>Erinnerungen.</strong> „Was steht an“ erinnert ab 14 Tage vor dem Ende der Zustimmungsfrist, wenn eine Indexanpassung noch zu übernehmen ist, und
        ab 30 Tage vor der nächsten Staffel.
      </p>
      <p className="text-gedaempft">
        Hinweise und Schreiben sind Muster ohne Rechtsberatung: Die App rechnet nach den eingetragenen Werten; ob sie stimmen und ob weitere Vereinbarungen
        entgegenstehen, prüft sie nicht. Von selbst verschickt sie nichts; ein Schreiben lässt sich per E-Mail senden (siehe „E-Mails senden“).
      </p>
    </>
  ),
};
