// Hilfe-Abschnitt „Mietvertrag erstellen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Mietvertrag: HilfeAbschnitt = {
  id: "mietvertrag",
  gruppe: "mieter",
  titel: "Mietvertrag erstellen",
  kurz: "Mietvertrag aus dem Bestand vorbelegen, prüfen und als PDF erzeugen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p className="rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 font-medium text-warnung">
        Der Vertragstext ist ein eigenes Muster der App. Er wurde nicht anwaltlich geprüft, und die App leistet keine
        Rechtsberatung. Prüfen Sie jeden Vertrag vor der Verwendung und lassen Sie ihn im Zweifel rechtlich prüfen. Die
        Rechtslage kann sich ändern; maßgeblich ist der Stand der Vorlage, der im PDF steht.
      </p>
      <p>
        Auf der Seite eines Mietverhältnisses legt <strong>Mietvertrag erstellen</strong> (ab Bearbeiter) einen Entwurf
        an. Vermieter, Mietsache, Mieter, Grundmiete, Vorauszahlung, Kaution und Beginn sind aus dem Bestand vorbelegt
        und lassen sich für diesen Vertrag ändern. Alles Weitere wählen Sie im Formular: Mietzeit (unbefristet, mit
        Kündigungsverzicht oder als Zeitmietvertrag mit gesetzlichem Grund), Staffel- oder Indexmiete, Betriebskosten als
        Vorauszahlung oder Pauschale, Kaution, Zustand bei Übergabe, Schönheits- und Kleinreparaturen, Anlagen und eigene
        Sondervereinbarungen.
      </p>
      <p>
        <strong>Haus</strong> (ab Vorlage 1.1): Ist die Einheit ein Haus, ist die Mietsache „das Haus“ auf dem
        Grundstück, und im Abschnitt Mietsache wählen Sie, ob das ganze Grundstück oder nur ein beschriebener Teil
        mitvermietet ist (mit Grundstücksfläche). Für <strong>Gartenpflege</strong>, <strong>Reinigung und
        Winterdienst</strong> auf Zugängen und Gehweg sowie <strong>Schornsteinfeger und Wartung</strong> der Heizung
        wählen Sie jeweils „keine Regelung“, „der Mieter“ oder „der Vermieter“; nur gewählte Regelungen kommen als eigener
        Paragraph in den Vertrag. Was der Mieter selbst übernimmt, wird nicht zusätzlich als Betriebskosten umgelegt. Ob
        solche Pflichten im Einzelfall wirksam übertragen werden können, hängt auch von örtlichen Satzungen ab – bitte
        besonders sorgfältig prüfen. Für Stellplätze und Garagen gibt es keinen Mustertext. Entwürfe merken sich die
        Vorlage, mit der sie zuletzt gespeichert oder erzeugt wurden; erzeugte Verträge bleiben unverändert.
      </p>
      <p>
        Hinweise erscheinen direkt am Feld: <strong>rot</strong> sind fehlende oder unzulässige Angaben (etwa eine
        Kaution über drei Monatskaltmieten, ein Kündigungsverzicht über vier Jahre oder Staffeln im Abstand unter einem
        Jahr) – damit lässt sich der Vertrag nicht erzeugen; <strong>gelb</strong> sind Warnungen zur Plausibilität.
        <strong> Zwischenspeichern</strong> sichert auch unfertige Angaben, <strong>Vorschau</strong> zeigt den
        zusammengesetzten Text.
      </p>
      <p>
        <strong>Vertrag erzeugen</strong> legt das PDF als Dokument der Kategorie „Mietvertrag“ am Mietverhältnis ab.
        Vor dem Vertrag steht ein Hinweisblatt, das nicht zum Vertrag gehört. Ein erzeugter Vertrag lässt sich nicht
        mehr ändern; <strong>Als neuen Entwurf kopieren</strong> übernimmt die Angaben in einen neuen Entwurf. Für
        Mieter sichtbar ist das PDF erst, wenn Sie das Dokument freigeben.
      </p>
      <p className="text-gedaempft">
        Vermieter und Bankverbindung kommen aus den <strong>Eigentümern</strong> der Einheit (mehrere gemeinsam als
        Vermieter, Konto wählbar), ohne Eigentümer aus den Angaben des Betreibers unter{" "}
        <strong>Einstellungen › Allgemein › Betreiber</strong>. Vor Vertragsschluss sind außerdem Energieausweis, gegebenenfalls die
        Auskunft zur Mietpreisbremse und Datenschutzhinweise zu übergeben – das erledigt die App nicht.
      </p>
    </>
  ),
};
