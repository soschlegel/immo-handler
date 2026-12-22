// Hilfe-Abschnitt „KI einrichten“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const KiEinrichten: HilfeAbschnitt = {
  id: "ki-einrichten",
  gruppe: "einrichtung",
  titel: "KI einrichten",
  kurz: "Welche KI Dokumente auswertet: Anthropic oder ein lokales Modell.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Administratoren legen unter <strong>Einstellungen › Automatik › KI</strong> fest, welche KI Dokumente auswertet.
        Ohne Einrichtung gibt es keine KI-Auswertung; alles andere funktioniert wie gewohnt.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Anthropic:</strong> API-Key der Claude API und Modell (z. B.{" "}
          <code className="font-mono text-xs">claude-opus-5-5</code>). Liest PDFs und Bilder direkt.
        </li>
        <li>
          <strong>OpenAI-kompatibel:</strong> für lokale Modelle mit Ollama oder LM Studio oder andere Anbieter.
          Adresse z. B. <code className="font-mono text-xs">http://localhost:11434/v1</code> (Ollama) oder{" "}
          <code className="font-mono text-xs">http://localhost:1234/v1</code> (LM Studio), dazu der Modellname
          wie beim Server und – falls verlangt – ein API-Key.
        </li>
      </ul>
      <p>
        Mit <strong>Verbindung testen</strong> schickt das Programm eine kleine Anfrage und zeigt Dauer bzw.
        Fehlermeldung. Mit <strong>Aktivieren</strong> gilt der Endpunkt; höchstens einer ist aktiv. Sind Endpunkte
        angelegt, aber keiner aktiv, wertet keine KI aus. Gibt es gar keinen Endpunkt, gilt wie bisher{" "}
        <code className="font-mono text-xs">ANTHROPIC_API_KEY</code> aus der Umgebung des Servers, falls gesetzt.
      </p>
      <p>
        <strong>Lokale Modelle und gescannte Dokumente:</strong> Ohne den Haken <em>Kann Dateien lesen</em> geht nur
        der ausgelesene Text an das Modell. Gescannte PDFs und Fotos haben keinen auslesbaren Text – sie lassen
        sich dann nicht auswerten; die Auswertung endet mit einem Hinweis. Mit dem Haken gehen Bilder als Bild an
        das Modell (nur sinnvoll bei Modellen mit Bildverarbeitung); PDFs mit Text gehen weiterhin als Text, nur
        PDFs ohne Text als Datei. Kleine lokale Modelle liefern oft ungenauere Beträge als große – den Vorschlag
        deshalb immer prüfen.
      </p>
      <p className="text-gedaempft">
        Der API-Key wird verschlüsselt gespeichert und nie wieder angezeigt; beim Bearbeiten bleibt er erhalten,
        wenn das Feld leer bleibt. Ändern Sie die Adresse auf einen anderen Server, muss der Key neu eingegeben
        werden. Adressen im eigenen Netz und <code className="font-mono text-xs">localhost</code> sind bewusst
        erlaubt, weil nur Administratoren sie einstellen können. Weiterleitungen folgt das Programm nicht. Ist der
        Endpunkt nicht erreichbar, versucht es die Auswertung bis zu 24 Stunden lang später erneut. Liefert die KI einen
        zu langen Text, zu viele Posten oder einzelne unbrauchbare Werte, bleibt die Auswertung erhalten: Gekürztes und
        Weggelassenes steht in den Hinweisen des Vorschlags.
      </p>
    </>
  ),
};
