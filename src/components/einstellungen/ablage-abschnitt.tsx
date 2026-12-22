// Einstellungen › Automatik › Ablage (Paket „pflege3“): Ergebnis des täglichen Abgleichs Ablage ↔ Datenbank als
// kurzer Hinweis. Es wird nichts gelöscht außer `.tmp`-Resten; die Zahlen dienen der Sicherung und Fehlersuche.

import { Meldung } from "@/components/ui/meldung";
import type { Akteur } from "@/server/access/regeln";
import { ablageStand } from "@/server/dienste/wartung";
import { Abschnitt } from "./abschnitt";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

function groesse(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("de-DE")}\u00a0KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })}\u00a0MB`;
}

/** Abschnitt „Ablage“ (nur ADMIN; die Seite prüft das, der Dienst zusätzlich). */
export async function AblageAbschnitt({ akteur }: { akteur: Akteur }) {
  const stand = await ablageStand(akteur);
  return (
    <Abschnitt
      id="ablage"
      titel="Ablage"
      beschreibung="Einmal am Tag gleicht der Hintergrunddienst die Dateiablage mit der Datenbank ab. Gezählt wird nur, gelöscht werden allein Reste abgebrochener Uploads."
    >
      {stand === null ? (
        <Meldung ton="hinweis">Noch nicht geprüft. Die erste Prüfung läuft, sobald der Hintergrunddienst arbeitet.</Meldung>
      ) : (
        <Meldung ton="hinweis">
          {stand.ohneVerweis.anzahl === 0 && stand.ohneDatei.anzahl === 0
            ? "Ablage und Datenbank stimmen überein."
            : [
                stand.ohneVerweis.anzahl > 0 &&
                  `${stand.ohneVerweis.anzahl.toLocaleString("de-DE")} Datei(en) ohne Verweis in der Datenbank (${groesse(stand.ohneVerweis.bytes)}).`,
                stand.ohneDatei.anzahl > 0 &&
                  `${stand.ohneDatei.anzahl.toLocaleString("de-DE")} Eintrag/Einträge, deren Datei in der Ablage fehlt (z. B. ${stand.ohneDatei.beispiele
                    .slice(0, 3)
                    .map((b) => `${b.art} ${b.id}`)
                    .join(", ")}).`,
              ]
                .filter(Boolean)
                .join(" ")}
          <span className="mt-0.5 block text-xs font-normal">
            Zuletzt geprüft: {ZEIT.format(new Date(stand.geprueftAm))}. Betrachtet werden nur Dateien, die älter als ein Tag sind.
          </span>
        </Meldung>
      )}
    </Abschnitt>
  );
}
