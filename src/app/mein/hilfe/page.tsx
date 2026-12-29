import type { Metadata } from "next";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { mieterFuerSeite } from "@/server/access/akteur";

export const metadata: Metadata = { title: "Hilfe" };

export default async function MeinHilfeSeite() {
  await mieterFuerSeite();
  return (
    <>
      <Seitenkopf titel="Hilfe" />
      <Karte className="max-w-3xl">
        <KarteKopf titel="Ihr Mieter-Bereich" />
        <KarteInhalt className="space-y-3 text-sm leading-relaxed">
          <p>
            Hier sehen Sie die Angaben zu Ihrem Mietverhältnis: Zeitraum, Miete, Vorauszahlung und Kaution, die
            Dokumente, die Ihre Vermieterin oder Ihr Vermieter für Sie freigegeben hat, Ihre Nebenkostenabrechnungen und
            die Ansprechpartner im Haus (zum Beispiel Hausmeister oder Hausverwaltung).
          </p>
          <p>
            Nach dem Ende Ihres Mietverhältnisses bleiben Ihre eigenen Unterlagen (Vertrag, Abrechnungen, Protokolle)
            hier lesbar; Aushänge und Ansprechpartner des Hauses sehen Sie nur bis zum letzten Tag des
            Mietverhältnisses.
          </p>
          <p>
            Bis auf Schadensmeldungen ist der Bereich nur zum Lesen. Fragen, Änderungen und andere Mitteilungen bitte wie
            gewohnt direkt an Ihre Vermieterin oder Ihren Vermieter.
          </p>
          <p>
            <strong>Schaden melden:</strong> Solange Ihr Mietverhältnis läuft, melden Sie einen Schaden mit Beschreibung,
            Dringlichkeit und bis zu sechs Fotos. Unter „Schäden“ sehen Sie danach den Stand und Nachrichten dazu und können
            Text oder Fotos nachreichen. Schon Gesendetes lässt sich nicht ändern oder löschen; sehen kann es, wer Ihre
            Wohnung verwaltet, und wer mit Ihnen im Mietvertrag steht und einen eigenen Zugang hat.
          </p>
          <p>
            <strong>Neues zu Ihrer Meldung:</strong> Ändert sich der Stand, schreibt Ihnen Ihre Vermieterin oder Ihr Vermieter
            dazu oder steht ein Handwerkertermin fest, zeigt die Übersicht einen Hinweis, bis Sie die Meldung öffnen. Dort
            finden Sie auch Tag und Zeitfenster des Termins. E-Mails schickt die App nicht.
          </p>
          <p>
            <strong>Mitteilungen aufs Gerät:</strong> Unter <strong>Konto</strong> können Sie einschalten, dass sich Ihr Handy oder
            Computer meldet, wenn es Neues zu einer Ihrer Schadensmeldungen gibt. Es kommt immer nur der Satz „Zu Ihrer
            Schadensmeldung gibt es eine Neuigkeit.“ – was es Neues gibt, steht erst hier nach der Anmeldung. Mehrere Änderungen kurz
            hintereinander ergeben eine Mitteilung, zwischen 21 und 7 Uhr kommt keine, sie folgt am Morgen. Sie schalten es für jedes
            Gerät einzeln ein und dort oder unter Konto wieder aus; Abmelden allein genügt nicht. Auf dem iPhone geht es erst, wenn
            Sie den Bereich über Teilen → „Zum Home-Bildschirm“ als App hinzugefügt haben. Nach einem neuen Passwort über einen Link
            schalten Sie es bitte neu ein.
          </p>
          <p>
            <strong>Im Notfall</strong> (Wasser läuft, Heizung im Winter aus) rufen Sie bitte zusätzlich an: Die Meldung ist
            kein Notruf und wird vielleicht erst später gelesen. Bei Gefahr für Menschen, Feuer oder Gasgeruch: 112.
          </p>
          <p>
            <strong>Übergaben:</strong> Unter „Übergaben“ finden Sie die abgeschlossenen Übergabeprotokolle zu Ein- und
            Auszug mit Zählerständen, Schlüsseln, Fotos und Unterschriften. Die Unterschriften wurden am Gerät gezeichnet
            und sind als Bild gespeichert.
          </p>
          <p>
            <strong>Mietkonto:</strong> Hat Ihre Vermieterin oder Ihr Vermieter es freigegeben, sehen Sie unter
            „Mietkonto“ je Monat die fällige Miete, was davon gezahlt ist, und den Kontostand (im Minus: noch zu zahlen,
            im Plus: Guthaben). Die Miete ist zum dritten Werktag des Monats fällig. Zahlungen erscheinen, sobald sie
            eingetragen sind; sie werden mit dem ältesten offenen Monat verrechnet.
          </p>
          <p>
            <strong>Passwort vergessen?</strong> Bitten Sie Ihre Vermieterin oder Ihren Vermieter um einen neuen Link.
            Ihr Passwort ändern Sie unter <strong>Konto</strong>; dort können Sie auch einen zweiten Faktor (Code aus
            einer Authenticator-App) einrichten.
          </p>
          <p>
            Nach fünf falschen Passwörtern ist die Anmeldung für 15 Minuten gesperrt. Sie bleiben 7 Tage angemeldet,
            danach melden Sie sich neu an.
          </p>
          <p>
            <strong>Als App:</strong> Sie können den Mieter-Bereich auf den Startbildschirm legen – auf dem iPhone in
            Safari über Teilen → „Zum Home-Bildschirm“, auf Android in Chrome über das Menü → „App installieren“. Es
            werden dabei keine Daten auf dem Gerät gespeichert. Dokumente und Fotos öffnen sich am Handy in einer eigenen
            Ansicht mit „Zurück“ und „Herunterladen“; ein PDF öffnen Sie dort mit „Anzeigen“. Haben Sie den Zugang zu Ihrer Authenticator-App
            verloren, kann Ihre Vermieterin oder Ihr Vermieter den zweiten Faktor zurücksetzen. Ihr Passwort bleibt dabei gleich.
          </p>
        </KarteInhalt>
      </Karte>
    </>
  );
}
