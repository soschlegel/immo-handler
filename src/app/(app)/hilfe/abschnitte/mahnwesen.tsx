// Hilfe-Abschnitt „Zahlungserinnerung und Mahnung“ (Paket „kaution“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Mahnwesen: HilfeAbschnitt = {
  id: "mahnwesen",
  gruppe: "mieter",
  titel: "Zahlungserinnerung und Mahnung",
  kurz: "Bei einem Rückstand eine freundliche Erinnerung und danach eine Mahnung mit Frist als PDF, mit Verlauf am Mietkonto.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Wann.</strong> Besteht nach der Schonfrist ein Rückstand im Mietkonto, bietet das Mietverhältnis im Reiter <strong>Geld</strong> unter{" "}
        <strong>Zahlungserinnerungen und Mahnungen</strong> den Knopf <strong>Zahlungserinnerung erstellen</strong>. Gibt
        es schon eine Erinnerung und ist der Rückstand nicht beglichen, kommt <strong>Mahnung erstellen</strong> dazu.
      </p>
      <p>
        <strong>Inhalt.</strong> Der Dialog zeigt die offenen Beträge je Monat aus dem Mietkonto. Sie wählen das Datum, die
        Zahlungsfrist (Vorgabe 10 Tage für die Erinnerung, 7 Tage für die Mahnung) und auf Wunsch einen Zusatztext. Die
        Erinnerung ist freundlich gehalten, die Mahnung bestimmt mit dem Datum der Frist; beide nennen die offenen Beträge,
        die Bankverbindung des Vermieters und den Satz, dass das Schreiben gegenstandslos ist, wenn sich die Zahlung damit
        gekreuzt hat. Die Mahnung behält weitere Rechte vor, ohne sie zu nennen. Die App rechnet{" "}
        <strong>keine Mahngebühren und keine Verzugszinsen</strong> und kündigt nichts an.
      </p>
      <p>
        <strong>Verlauf.</strong> Jedes Schreiben liegt als PDF unter den Dokumenten des Mietverhältnisses (nicht für Mieter
        freigegeben) und erscheint im Verlauf mit Rückstand und Frist. Von selbst verschickt die App nichts; mit <strong>Per E-Mail senden</strong>{" "}
        öffnen Sie einen Entwurf (siehe „E-Mails senden“). Mit{" "}
        <strong>Als versendet vermerken</strong> halten Sie Datum und Weg fest (Post, E-Mail, persönlich). Sind alle Beträge
        eines Schreibens bezahlt, steht dort „erledigt durch Zahlung am …“. Läuft die Frist ab und ist noch etwas offen,
        erinnert „Was steht an“ daran.
      </p>
      <p>
        <strong>Hinweis zur Kündigungsschwelle.</strong> Ergibt das Mietkonto einen Rückstand, der die Miete für zwei
        aufeinanderfolgende Termine um mehr als eine Monatsmiete übersteigt oder über mehr als zwei Termine zwei Monatsmieten
        erreicht (§ 543 Abs. 2 Satz 1 Nr. 3, § 569 Abs. 3 Nr. 1 BGB), zeigt die App einen sachlichen Hinweis: bitte rechtlich
        prüfen lassen. Ein Kündigungsschreiben erzeugt sie nicht.
      </p>
      <p className="text-gedaempft">
        Muster ohne Rechtsberatung: Die Schreiben sind eigene Mustertexte der App; prüfen Sie sie vor dem Versand. Die Miete
        ist ohnehin zum dritten Werktag fällig; die Schreiben dienen der Klarheit und dem Nachweis.
      </p>
    </>
  ),
};
