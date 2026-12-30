// Hilfe-Abschnitt „E-Mails und Dokumente an Vorgängen“ (Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const Vorgaenge: HilfeAbschnitt = {
  id: "vorgaenge",
  gruppe: "dokumente",
  titel: "E-Mails und Dokumente an Vorgängen",
  kurz: "Post und Unterlagen zusätzlich einem Schaden, einer Aufgabe, einer Neuvermietung, einem Interessenten oder einer Kündigung zuordnen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Jede E-Mail und jedes Dokument liegt an einem Ort. Zusätzlich kann es zu <strong>einem Vorgang</strong> gehören: Schaden, Aufgabe,
        Neuvermietung, Interessent oder Kündigung. Das Feld <strong>Vorgang</strong> steht unter „Gehört zu“, wenn Sie eine E-Mail zuordnen
        (Postfach › E-Mail › „Zuordnen“), ein Dokument bearbeiten oder etwas aus dem Eingang ablegen. Es ist freiwillig.
      </p>
      <p>
        Zur Wahl stehen die offenen Vorgänge des gewählten Orts, die zuletzt geänderten zuerst, auch die am Objekt darüber und in der Einheit
        darunter; erledigte zeigt <strong>auch erledigte zeigen</strong>. Oft macht die App einen <strong>Vorschlag</strong>: wenn eine andere E-Mail
        desselben Gesprächs schon dazugehört, wenn der Betreff die Schadennummer oder den Titel nennt oder wenn es an dem Ort genau einen offenen
        Schaden gibt. Zugeordnet wird erst, wenn Sie ihn antippen und speichern; von selbst ordnet die App nichts zu.
      </p>
      <p>
        Am Vorgang zeigt der Abschnitt <strong>E-Mails und Dokumente</strong> beides in einer Liste. Dort können Sie auch gleich etwas hochladen,
        eine vorhandene E-Mail oder ein Dokument zuordnen und eine <strong>Zuordnung lösen</strong>. Aufgaben haben dafür eine eigene Seite: Tippen
        Sie in der Liste auf den Titel. Mit <strong>Aufgabe aus dieser E-Mail</strong> steht die E-Mail von selbst an der neuen Aufgabe. Anhänge gehen mit ihrer
        E-Mail mit.
      </p>
      <p>
        Gehört etwas zu einer <strong>Abrechnung</strong>, wählen Sie die Abrechnung als Ort. Ihre E-Mails stehen auf der Seite der Abrechnung
        unter den Dokumenten.
      </p>
      <p>
        Ändern Sie den Ort und passt der Vorgang nicht mehr dazu, sagt es der Dialog, und beim Speichern wird die Zuordnung gelöst. Wird ein Vorgang
        gelöscht, bleiben E-Mails und Dokumente an ihrem Ort. Beim Löschen eines Interessenten prüfen Sie bitte, ob sie Angaben zur Person enthalten;
        die Rückfrage nennt die Zahl. Nachweise von Interessenten gehören weiter unter „Nachweise“, nur dort sind sie geschützt.
      </p>
      <p>
        Im Postfach und unter „Alle Dokumente“ steht der Vorgang an der Zeile; der Filter <strong>Vorgang</strong> zeigt nur Einträge mit oder ohne.
        Sehen kann man am Vorgang nur, was man auch am Ort sehen darf. Mieter sehen keine Zuordnungen; ob sie ein Dokument sehen, bestimmt weiter allein
        „Für Mieter freigeben“.
      </p>
    </>
  ),
};
