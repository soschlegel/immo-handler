// Hilfe-Abschnitt „Suche“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";
import { Verweis } from "@/components/ui/verweis";

export const Suche: HilfeAbschnitt = {
  id: "suche",
  gruppe: "erste-schritte",
  titel: "Suche",
  kurz: "Wohnungen, Mieter und Funktionen von jeder Seite aus finden; Volltext über Dokumente, E-Mails und alles andere.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        <strong>Von jeder Seite:</strong> <strong>Suche</strong> im Menü, am Handy in der Leiste unten, am Rechner auch mit der Taste{" "}
        <kbd className="rounded border border-rand px-1.5 font-sans text-xs">/</kbd>. Schon beim Tippen erscheinen Vorschläge: Wohnungen,
        Häuser, Mieter, Interessenten und Kontakte, daneben kurze Wege wie „Mietkonto“, „Mietvertrag“ und „Dokumente“. Pfeiltasten wählen,
        Enter öffnet. Ohne Auswahl führt Enter zur Suchseite mit allen Treffern.
      </p>
      <p>
        <strong>Funktionen finden:</strong> Tippen Sie, was Sie tun möchten, etwa <em>Schlüssel eintragen</em>, <em>Bescheid hochladen</em>,{" "}
        <em>Kontoauszug</em> oder <em>Steuererklärung</em>. Gehört die Funktion an eine Wohnung oder zu einem Mieter, schreiben Sie den Namen dazu:{" "}
        <em>Schlüssel WE 1</em> oder <em>Mietkonto Müller</em> führt direkt an die richtige Stelle.
      </p>
      <p>
        Die Seite <strong>Suche</strong> findet Wörter in Dokumenten – auch im ausgelesenen Text von PDFs und
        Textdateien und im erkannten Text von Scans –, in E-Mails (Betreff, Absender, Text), bei Mietern, Interessenten
        (Name, E-Mail, Telefon; abgeschlossene nach den offenen), Kontakten, Wohnobjekten, Einheiten,
        Hausverwaltungen, in Abrechnungen (Art, Jahr, Posten), in den Beschreibungen von Buchungen sowie in Aufgaben
        (Titel, Beschreibung, Kategorie; erledigte nach den offenen) und Verträgen (Name, Anbieter, Vertragsnummer,
        Notiz) sowie in den Artikeln und Notizen unter „Wissen“. Die Treffer
        stehen nach Art gruppiert: zuerst Wohnungen, Häuser und Personen, der am besten passende Name vorn, danach Dokumente, E-Mails und der Rest; „mehr“ zeigt alle Treffer einer Art.
      </p>
      <p>
        Die Suche kennt deutsche Wortformen: <em>Häuser</em> findet auch <em>Haus</em>, <em>Wärmezählers</em> auch{" "}
        <em>Wärmezähler</em>. Bei Namen und Adressen genügt der Anfang (<em>Größm</em> findet <em>Größmann</em>).
        Mehrere Wörter müssen alle vorkommen; <em>„Wortgruppe“</em> in Anführungszeichen sucht genau diese Folge,{" "}
        <em>-wort</em> schließt ein Wort aus. Mindestens zwei Zeichen.
      </p>
      <p>
        Mit <strong>Quelle</strong> und <strong>Ort</strong> grenzen Sie ein: Ein Wohnobjekt umfasst seine Einheiten,
        deren Mietverhältnisse und Abrechnungen. Ein Link wie <code className="font-mono text-xs">/suche?q=Wärmezähler</code>{" "}
        lässt sich speichern und weitergeben.
      </p>
      <p className="text-gedaempft">
        Text, der erst ausgelesen wird (direkt nach dem Hochladen), ist nach wenigen Sekunden auffindbar; bei Scans und
        Fotos von Briefen nach der <Verweis imText href="#texterkennung">Texterkennung</Verweis>{" "}
        (Treffer daraus tragen „Text per Texterkennung“). Mieter haben keine Suche.
      </p>
    </>
  ),
};
