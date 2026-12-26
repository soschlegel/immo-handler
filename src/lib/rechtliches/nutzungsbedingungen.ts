// Text der Nutzungsbedingungen (/nutzungsbedingungen). Reine Funktion des Kontexts (kontext.ts); bewusst kurz.

import { kontaktWeg, wer, type RechtlicherKontext, type RechtsAbschnitt } from "./kontext";

export function nutzungsAbschnitte(k: RechtlicherKontext): RechtsAbschnitt[] {
  const b = k.betreiber;
  return [
    {
      titel: "Geltung",
      absaetze: [
        `Diese Installation der Immobilienverwaltung wird von ${wer(b)} privat betrieben. Nutzen darf sie nur, wer eingeladen wurde oder vom Vermieter einen Link für Mietinteressenten bekommen hat. Mit der Anmeldung gelten diese Bedingungen.`,
      ],
    },
    {
      titel: "Zugang",
      punkte: [
        "Der Zugang ist persönlich und auf Einladung. Ein Anspruch auf Zugang oder auf bestimmte Funktionen besteht nicht.",
        "Schützen Sie Ihre Zugangsdaten: Konto beim Anmeldedienst bzw. Passwort, zweiten Faktor und Wiederherstellungscodes. Geben Sie sie nicht weiter.",
        "API-Keys handeln in Ihrem Namen. Geben Sie einem Key nur die nötigen Rechte, bewahren Sie ihn sicher auf und widerrufen Sie ihn, wenn er nicht mehr gebraucht wird oder in falsche Hände geraten sein könnte. Was ein Programm oder KI-Assistent mit Ihrem Key liest, ändert, hochlädt oder zuordnet, verantworten Sie; prüfen Sie seine Zuordnungen und die von ihm eingetragenen Entwürfe von Übergabeprotokollen, bevor Sie sie abschließen.",
        "Der Betreiber kann Einladungen zurücknehmen, Rollen ändern und Zugänge sperren.",
      ],
    },
    {
      titel: "Für Mieterinnen und Mieter",
      punkte: [
        "Der Bereich „Mein Mietverhältnis“ (/mein) zeigt Ihr eigenes Mietverhältnis und die Unterlagen, die Ihr Vermieter freigibt. Bis auf Schadensmeldungen ist er nur zum Lesen.",
        "Schäden an der Mietsache können Sie dort mit Fotos melden. Die Meldung ist kein Notruf und wird möglicherweise erst später gelesen; in dringenden Fällen rufen Sie Ihren Vermieter zusätzlich an. Mitteilungen auf Ihr Gerät, die Sie unter „Konto“ einschalten können, sind ein Hinweis ohne Gewähr, dass sie ankommen; maßgeblich ist, was in Ihrem Bereich steht. Fotografieren Sie nur, was für den Schaden nötig ist, und möglichst keine Personen.",
        "Andere Mitteilungen, Anfragen und Erklärungen zum Mietverhältnis richten Sie weiterhin direkt an Ihren Vermieter; dafür ist die App nicht gedacht.",
        "Der Zugang kann gesperrt werden, etwa nach dem Ende des Mietverhältnisses. Ihre Rechte aus dem Mietvertrag bleiben davon unberührt.",
      ],
    },
    {
      titel: "Für Mietinteressenten",
      punkte: [
        "Ein Link für Ihre Angaben ist nur für Sie bestimmt; ein öffentlich ausgehängter Link für alle, die sich für die Einheit interessieren. Machen Sie nur Angaben zu sich und zu Personen, die mit Ihnen mieten wollen und davon wissen.",
        "Laden Sie nur die erbetenen Unterlagen hoch. Aus dem Ausfüllen entsteht kein Anspruch auf einen Mietvertrag.",
      ],
    },
    {
      titel: "Inhalte",
      punkte: [
        "Legen Sie nur Inhalte ab, die Sie ablegen dürfen – keine rechtswidrigen Inhalte und keine Schadsoftware. Daten anderer Personen (Mieter, Ansprechpartner) nur, soweit sie für die Verwaltung gebraucht werden.",
        "E-Mails, die Sie aus der App senden, gehen unter der Adresse des Betreibers hinaus. Prüfen Sie Empfänger, Text und Anhänge vor dem Senden; Werbung und Massenversand sind nicht erlaubt.",
        "Kein Umgehen der Rechteprüfung, kein Ausprobieren fremder Zugänge, keine übermäßige automatisierte Last.",
      ],
    },
    {
      titel: "KI-Ergebnisse und Mustertexte",
      punkte: [
        "Ergebnisse der KI-Auswertung sind Vorschläge. Sie können fehlerhaft sein und werden erst nach Prüfung und Bestätigung übernommen.",
        "Der Mietvertrag, den die App erzeugt, beruht auf einem Mustertext. Er ist keine Rechtsberatung und ersetzt im Zweifel nicht die Prüfung durch eine fachkundige Stelle.",
        "Berechnungen wie Abrechnungen, Grundsteuer-Anteile und der Steuer-Report sind Hilfen; maßgeblich bleiben die zugrunde liegenden Unterlagen.",
      ],
    },
    {
      titel: "Verfügbarkeit und Haftung",
      absaetze: [
        "Die Installation wird ohne Gewähr betrieben: Sie kann ausfallen, geändert oder eingestellt werden. Der Betreiber sichert die Daten nach bestem Bemühen, übernimmt aber keine Gewähr für Verfügbarkeit oder Bestand. Bewahren Sie Wichtiges zusätzlich an anderer Stelle auf. Die Haftung ist auf Vorsatz und grobe Fahrlässigkeit beschränkt, soweit das Gesetz nichts anderes vorschreibt.",
      ],
    },
    {
      titel: "Änderungen und Kontakt",
      absaetze: [`Diese Bedingungen können angepasst werden; es gilt die jeweils hier veröffentlichte Fassung. Fragen beantwortet der Betreiber ${kontaktWeg(b)}.`],
    },
  ];
}
