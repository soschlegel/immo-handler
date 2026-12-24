// Prüfung einer hochgeladenen Datei, die ein Dokument wird (Typ am Inhalt, Größe; Fotos an den Maßen), mit der Meldung am
// Formularfeld. Gemeinsam für unterschriebene Exemplare (Paket „vertrag“) und Kündigungen (Paket „kuendigung“).

import { EingabeFehler } from "@/server/access/fehler";
import { bildTypAmInhalt } from "@/server/bildmasse";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { pruefeDatei } from "@/server/speicher";

/** Liefert den erkannten Typ oder wirft EingabeFehler am Feld `feld`. */
export function pruefeDokumentDatei(datei: { name: string; inhalt: Uint8Array }, feld: string): string {
  if (datei.inhalt.length === 0) throw new EingabeFehler({ [feld]: "Die Datei ist leer." });
  const geprueft = pruefeDatei(datei.inhalt, datei.name);
  if (!geprueft.ok) throw new EingabeFehler({ [feld]: geprueft.meldung });
  if (bildTypAmInhalt(datei.inhalt)) pruefeFotoMasse(datei.inhalt, feld);
  return geprueft.mimeTyp;
}
