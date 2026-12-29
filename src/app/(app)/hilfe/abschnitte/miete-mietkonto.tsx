// Hilfe-Abschnitt „Miete und Mietkonto“ (Paket „mietkonto“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const MieteMietkonto: HilfeAbschnitt = {
  id: "miete-mietkonto",
  gruppe: "mieter",
  titel: "Miete und Mietkonto",
  kurz: "Mietverlauf mit Stufen, fällige Miete, Mietzahlungen, Rückstände und das Konto im Mieterbereich.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Mietverlauf.</strong> Miete und Mietkonto stehen am Mietverhältnis im Reiter <strong>Geld</strong>. Die Miete besteht aus <strong>Stufen</strong>: Kaltmiete und
        Nebenkosten-Vorauszahlung gelten ab einem Datum bis zur nächsten Stufe, mit Grund (Vereinbarung, Mietspiegel,
        Indexmiete, Staffelmiete, Modernisierung, Sonstiges) und Notiz. Die erste Stufe beginnt mit dem Mietverhältnis.
        Eine Mieterhöhung prüfen und erzeugen Sie unter <strong>Mietanpassung</strong> (Abschnitt „Mieterhöhung, Index- und
        Staffelmiete“); eine schon vereinbarte neue Miete tragen Sie unter <strong>Miete › Miete ändern ab …</strong> ein; die bisherige
        Miete bleibt für die Zeit davor erhalten. Mit dem Stift korrigieren Sie Tippfehler einer Stufe; löschen lässt sich
        jede Stufe außer der ersten. Eine Stufe, die erst in der Zukunft beginnt, gilt ab ihrem Tag (die Beträge „heute“ in
        Übersicht und Listen wechseln dann von selbst). Ändern Sie im Formular „Mietverhältnis bearbeiten“ die Beträge,
        wird die heute gültige Stufe korrigiert – keine neue angelegt.
      </p>
      <p>
        <strong>Fällige Miete.</strong> Das Mietkonto rechnet für jeden Kalendermonat ab Mietbeginn die fällige Miete aus
        den Stufen. Fällig ist sie am <strong>dritten Werktag</strong> des Monats (§ 556b Abs. 1 BGB). Samstage zählen
        dabei nicht als Werktag (Bundesgerichtshof, Urteile vom 13.07.2010, VIII ZR 129/09 und VIII ZR 291/09), ebenso
        wenig die bundesweiten Feiertage (Neujahr, Karfreitag, Ostermontag, 1. Mai, Christi Himmelfahrt, Pfingstmontag,
        3. Oktober, beide Weihnachtstage). <strong>Feiertage nur einzelner Bundesländer berücksichtigt die App nicht</strong>
        – dort kann die Miete in Wahrheit einen Werktag später fällig sein. Als <strong>Rückstand</strong> zählt ein offener
        Betrag erst nach einer Schonfrist (Vorgabe 7 Tage, einstellbar unter Einstellungen › Allgemein › Mietkonto).
      </p>
      <p>
        <strong>Was in der Liste steht.</strong> Ohne Aufklappen sehen Sie alles Offene, teilweise Bezahlte und noch nicht
        Fällige, gleich wie alt, dazu die letzten drei Monate. Ältere bezahlte Monate stehen als eine Zeile mit Anzahl und
        Summe da; <strong>Weitere anzeigen</strong> klappt sie auf. Bei den Zahlungen sind es die letzten drei. Der Saldo
        zählt immer alles. Die Mieter sehen ihr Konto genauso gekürzt.
      </p>
      <p>
        <strong>Ein- und Auszug mitten im Monat</strong> und eine neue Stufe mitten im Monat werden taggenau gerechnet: je
        Tag die an diesem Tag gültige Miete, geteilt durch die Tage des Monats, auf den Cent gerundet (Beispiel: 900 €
        Kaltmiete, Einzug am 16. April → 15 von 30 Tagen → 450,00 €). Sagt der Vertrag etwas anderes oder ist die Miete
        gemindert, tragen Sie unter <strong>Monat anpassen</strong> für diesen Monat andere Beträge mit Grund ein.
      </p>
      <p>
        <strong>Mietzahlung erfassen.</strong> Die Mieter überweisen meist die Warmmiete in einer Summe. Mit{" "}
        <strong>Mietzahlung erfassen</strong> oben am Mietverhältnis (oder am Handy über „Hinzufügen › Mietzahlung“) geben Sie nur Datum und Betrag ein. Die App verteilt den
        Betrag Monat für Monat ab dem ältesten offenen Monat – je Monat erst die Kaltmiete, dann die Vorauszahlung –,
        danach auf bis zu zwölf kommende Monate mit der dann gültigen Miete; ein Rest zählt als Miete (Guthaben).
        Beispiel: 640 € + 130 €, nur der laufende Monat offen, Überweisung 1.540 € → 1.280 € Miete und 260 €
        Vorauszahlung. Vor dem Speichern zeigt das Formular die Aufteilung; gebucht werden höchstens zwei Buchungen (Summe
        Miete, Summe Vorauszahlung). Eine Nachzahlung aus einer Nebenkostenabrechnung bedient sie nicht. Vorhandene einzelne Buchungen
        am Mietverhältnis zählen ebenso. Zahlungen werden automatisch mit dem <strong>ältesten offenen Monat</strong>{" "}
        verrechnet; eine Zuordnung von Hand gibt es nicht. Ein Saldo im Minus heißt: Der Mieter schuldet noch etwas; im
        Plus: Guthaben. Darin steckt auch die Miete des laufenden Monats, solange sie noch nicht fällig ist.
      </p>
      <p>
        <strong>Nebenkostenabrechnung.</strong> Sobald eine Nebenkostenabrechnung den Status „versendet“ hat, steht ihre
        Nachzahlung als Forderung bzw. ihr Guthaben als Gutschrift im Mietkonto, fällig 30 Tage nach dem Versand (Datum in
        der Abrechnung unter „Versendet am“ änderbar). Zahlungen dazu buchen Sie mit der Kategorie
        „Nebenkosten-Abrechnung“ am Mietverhältnis (Einnahme = Nachzahlung, Ausgabe = Erstattung an den Mieter); sie
        werden zuerst mit den Abrechnungen verrechnet. Setzen Sie eine Abrechnung auf <strong>„erledigt“</strong>, gilt sie
        als ausgeglichen: Sie erscheint als erledigt und erzeugt weder Rückstand noch Guthaben – gleich ob und wie viel
        dazu gebucht ist. Nur eine Erstattung über das Guthaben hinaus bleibt als Fehlbetrag im Saldo (nicht als
        Rückstand).
      </p>
      <p>
        <strong>Altbestand.</strong> Wurden frühere Zahlungen nicht erfasst, stünden sie als Rückstand da. Mit{" "}
        <strong>Konto führen ab …</strong> gelten frühere Monate als ausgeglichen: Forderungen und Zahlungen vor diesem
        Monat zählen nicht. Optional tragen Sie einen Anfangssaldo ein (Rückstand als Betrag, Guthaben mit Minus). Vor dem
        Übernehmen zeigt die App, was sich am Saldo ändert. Ein leeres Datum stellt wieder „ab Mietbeginn“ her. Gibt es
        an der Einheit Mietbuchungen ohne Mietverhältnis in dessen Laufzeit, zeigt das Mietkonto einen Hinweis mit dem
        Knopf <strong>Zuordnen</strong>: Nach einer Rückfrage mit Anzahl, Zeitraum und Summe werden sie diesem
        Mietverhältnis zugeordnet (Buchungen am Wohnobjekt bleiben unverändert).
      </p>
      <p>
        <strong>Übersicht und Mieterliste.</strong> Die Startseite nennt unter <strong>Als Nächstes</strong> bzw. in der Karte{" "}
        <strong>Mietrückstände</strong> nur, was nach der Schonfrist offen ist, mit Betrag und seit wann. In der Liste{" "}
        <strong>Mieter</strong> steht der Stand des Kontos; der Filter „Mietkonto: mit Rückstand“ zeigt nur diese.
      </p>
      <p>
        <strong>Mieterbereich.</strong> Je Mietverhältnis können Sie das Mietkonto für die Mieter sichtbar machen (Vorgabe:
        aus). Die Mieter sehen dann unter „Mietkonto“ Fälliges, Gezahltes und den Saldo – nur lesend, ohne Gründe und
        Notizen. Kaufkandidaten und selbst genutzte Zeiträume haben kein Mietkonto.
      </p>
    </>
  ),
};
