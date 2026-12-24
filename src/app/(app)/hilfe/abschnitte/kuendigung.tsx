// Hilfe-Abschnitt „Kündigung, Auszug, Aufhebungsvertrag“ (Paket „kuendigung“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Kuendigung: HilfeAbschnitt = {
  id: "kuendigung",
  gruppe: "mieter",
  titel: "Kündigung, Auszug und Aufhebungsvertrag",
  kurz: "Kündigung erfassen, Mietende mit Rechenweg, Bestätigung an die Mieter, Aufgaben zum Auszug, Aufhebungsvertrag.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p className="rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 font-medium text-warnung">
        Die App rechnet Fristen und erzeugt Mustertexte, sie leistet keine Rechtsberatung und sagt nicht, ob eine Kündigung
        wirksam ist. Ein Kündigungsschreiben erzeugt sie nicht, weder für Mieter noch für Vermieter.
      </p>
      <p>
        <strong>Erfassen.</strong> Am Mietverhältnis in der Karte <strong>Kündigung und Auszug</strong> halten Sie fest, wer
        gekündigt hat, wann die Kündigung zugegangen ist, Art, Form und auf Wunsch Grund, genannten Tag, Notiz und das Schreiben
        selbst (Datei, Foto oder abgelegtes Dokument). Das Mietverhältnis ändert sich dadurch noch nicht.
      </p>
      <p>
        <strong>Mietende.</strong> Bei einer ordentlichen Kündigung rechnet die App das Ende und zeigt den Rechenweg: Zugang
        spätestens am dritten Werktag eines Monats, dann Ende mit Ablauf des übernächsten Monats (§ 573c BGB); für den Vermieter
        verlängert sich die Frist nach fünf und acht Jahren um je drei Monate. Der Samstag zählt dabei als Werktag mit; fällt der
        dritte Werktag selbst auf einen Samstag, läuft die Frist erst am nächsten Werktag ab. Bei der Fälligkeit der Miete zählt
        der Samstag dagegen nie. Feiertage einzelner Bundesländer kennt die App nicht. Bei fristloser Kündigung und
        Sonderkündigung tragen Sie das Ende selbst ein. Ein anderes als das berechnete Ende lässt sich festlegen, dann mit
        Begründung.
      </p>
      <p>
        <strong>Fristen im Vertrag</strong> nimmt eine kürzere Frist für den Mieter (in Monaten) und einen Kündigungsausschluss
        bzw. eine Mindestmietzeit auf; die App rechnet damit und weist darauf hin.
      </p>
      <p>
        <strong>Bestätigen</strong> setzt das Mietende am Mietverhältnis. Ist eine schon versendete Nebenkostenabrechnung
        berührt, fragt die App nach wie beim Beenden. <strong>Zurücknehmen</strong> stellt das vorige Ende wieder her; Aufgaben und
        Schreiben bleiben, bitte prüfen. Künftige Mietstufen nach dem Mietende wirken nicht mehr, und ein noch offenes
        Mieterhöhungsverlangen nennt die App als Hinweis; zurückziehen müssen Sie es selbst. Das Ende direkt mit <strong>Beenden</strong> einzutragen bleibt möglich.
      </p>
      <p>
        <strong>Bestätigung schreiben</strong> (nur bei Kündigung durch den Mieter) erzeugt ein freundliches Schreiben mit
        Eingang, Mietende, Bitte um einen Übergabetermin, Hinweisen zu Schlüsseln, Zählern, Kaution und Betriebskosten und der
        Bitte um neue Anschrift und Bankverbindung. Es liegt danach unter den Dokumenten, nicht für Mieter freigegeben; verschickt
        wird nichts.
      </p>
      <p>
        <strong>Aufgaben zum Auszug</strong> schlägt nach dem Bestätigen sieben Aufgaben vor: Übergabetermin, Übergabeprotokoll,
        Zähler, Kaution, Nebenkosten, Exposé und Nachmieter. Jede lässt sich abwählen, die Fälligkeit ändern. Schon angelegte legt
        die App nicht doppelt an.
      </p>
      <p>
        <strong>Aufhebungsvertrag.</strong> Für ein Ende im Einvernehmen legt <strong>Aufhebungsvertrag erstellen</strong> einen
        Entwurf an: Ende, Rückgabe, auf Wunsch eine Ausgleichszahlung und freie Vereinbarungen, daneben die Vorschau.{" "}
        <strong>Vertrag erzeugen</strong> macht daraus ein PDF. Danach hängen Sie das unterschriebene Exemplar an wie beim
        Mietvertrag. Erst wenn Vermieter und Mieter als Unterzeichner eingetragen sind, lässt sich das Mietende übernehmen; die
        Aufgaben zum Auszug folgen wie bei der Kündigung. Muster ohne Rechtsberatung: bitte vor der Verwendung prüfen lassen.
      </p>
    </>
  ),
};
