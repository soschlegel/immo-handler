// Schutz des Teilen-Ziels (/api/teilen) gegen fremde Seiten. Reine Funktion, damit sie testbar ist.
//
// Ausgangslage (Entscheidung Paket „App-Installation“, 18.12.2026):
// - Android startet beim Teilen die installierte App mit einem POST (multipart/form-data) auf das `share_target`.
//   Das ist eine vom Browser selbst ausgelöste Navigation, kein Formular einer Seite. Chromium schickt dabei
//   `Sec-Fetch-Site: none` (vom Nutzer bzw. Browser ausgelöst); kommt der POST aus der eigenen Seite (Knopf
//   „Dateien in den Eingang legen“), steht dort `same-origin`.
// - Das Sitzungs-Cookie ist `SameSite=Lax`: Bei einem POST, den eine fremde Seite auslöst (Formular, fetch), schickt
//   der Browser es nicht mit – der Handler sähe „nicht angemeldet“. Das ist der Schutz, auf den sich auch die
//   Vorlage (Digital Brain, app/api/teilen) verlässt; sie prüft die Herkunft nicht.
// - Zusätzlich (Verteidigung in der Tiefe, falls ein Browser das Cookie doch mitschickt, z. B. nach einer
//   Lockerung von „Lax“ für frisch gesetzte Cookies): Fetch-Metadaten prüfen. `Sec-Fetch-Site` setzt der Browser
//   selbst, eine Seite kann es nicht fälschen. Erlaubt sind nur `none` und `same-origin`; `same-site` und
//   `cross-site` werden abgelehnt. Fehlt der Kopf (ältere Browser, Werkzeuge wie curl), entscheidet `Origin`:
//   fehlt auch er, ist es kein Browser-Formular einer fremden Seite (Browser senden bei POST immer `Origin`)
//   und das Cookie muss ohnehin gültig sein; ist er gesetzt, muss er dem eigenen Ursprung gleichen („null“ nicht).
// - Selbst wenn alles andere versagte, legt der Handler nur Einträge im Eingang des angemeldeten Nutzers ab;
//   zugeordnet, gelöscht oder nach außen geschickt wird dabei nichts.

export type HerkunftsErgebnis = { ok: true } | { ok: false; grund: "fremde-seite" | "fremder-ursprung" };

export interface HerkunftsAngaben {
  secFetchSite: string | null;
  origin: string | null;
  /** Ursprung der App, z. B. https://immo.example (AUTH_URL oder der Ursprung der Anfrage). */
  eigenerUrsprung: string;
}

function ursprung(wert: string): string | null {
  try {
    return new URL(wert).origin;
  } catch {
    return null;
  }
}

export function pruefeTeilenHerkunft({ secFetchSite, origin, eigenerUrsprung }: HerkunftsAngaben): HerkunftsErgebnis {
  const site = secFetchSite?.trim().toLowerCase();
  if (site) {
    return site === "none" || site === "same-origin" ? { ok: true } : { ok: false, grund: "fremde-seite" };
  }
  if (origin === null || origin.trim() === "") return { ok: true };
  const eigen = ursprung(eigenerUrsprung);
  const fremd = ursprung(origin.trim());
  return eigen && fremd && eigen === fremd ? { ok: true } : { ok: false, grund: "fremder-ursprung" };
}
