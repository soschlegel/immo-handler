// Sicherheits-Kopfzeilen (Muster: Digital Brain, lib/csp.ts). Rein – kein next/*, keine Datenbank – und damit direkt
// testbar (kopfzeilen.test.ts). Angewendet in src/proxy.ts: je Seitenanfrage eine Nonce; die Richtlinie geht auf der
// Anfrage mit (Next.js liest daraus die Nonce für seine eigenen Skripte, das Wurzel-Layout für das Farbschema-Skript)
// und auf der Antwort an den Browser. API-Routen bekommen keine Seiten-Richtlinie (JSON bzw. Dateien); die
// Auslieferung von Dateien setzt ihre eigene (dateiRichtlinie, src/server/dokument-antwort.ts).
//
// Lockerungen der Seiten-Richtlinie und ihr Grund:
// - script-src 'strict-dynamic' mit Nonce, kein 'unsafe-inline': Next.js lädt seine Teile über Skripte mit Nonce
//   nach; 'self' bleibt nur als Rückfall für Browser ohne CSP 3. Nur im Entwicklungsserver 'unsafe-eval' (React
//   und Turbopack brauchen eval für Fehlerhilfen und HMR).
// - style-src 'unsafe-inline': React schreibt style-Attribute (z. B. Masken in reiter.tsx), next/font und der
//   Entwicklungsserver setzen <style>-Elemente, das QR-Code-SVG der Zwei-Faktor-Einrichtung trägt Stile. Stile
//   führen keinen Code aus. Keine Nonce in style-src – sie würde 'unsafe-inline' dort wirkungslos machen.
// - img-src data: blob:: Unterschrift auf dem Canvas (toDataURL), Vorschauen gewählter Fotos (Object-URLs).
// - form-action mit GitHub und Google: Anmelden und „Gmail verbinden“ sind Formulare, deren Antwort zum Anbieter
//   weiterleitet; Chromium prüft auch Weiterleitungsziele gegen form-action.
// - connect-src im Entwicklungsserver ws:/wss: für HMR (ältere Safari-Versionen zählen ws nicht zu 'self').
// - frame-src 'self': Die Dateiansicht (/datei/…) bettet PDFs der eigenen Datei-Routen ein; galt schon über default-src,
//   steht aber ausdrücklich da. Kein blob: und kein data: in Rahmen.
// Alles andere bleibt bei 'self' bzw. 'none' (object-src, base-uri, frame-ancestors).

/** Ziele der OAuth-Weiterleitungen nach einem Formular-POST (Anmeldung, Gmail verbinden). */
export const OAUTH_FORMULAR_ZIELE = ["https://github.com", "https://accounts.google.com"] as const;

/**
 * Geräte-APIs: Kamera nur für den eigenen Ursprung (Fotos im Übergabeprotokoll, auch wenn der Browser die Kamera
 * statt über das Dateifeld direkt anbietet); alles andere, was die App nie braucht, ist aus.
 */
export const PERMISSIONS_POLICY =
  "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=()";

/** Öffentliche Adresse (AUTH_URL) ist https? */
export function istHttps(url: string | undefined): boolean {
  return typeof url === "string" && /^https:\/\//i.test(url.trim());
}

/** Zufällige Nonce (128 Bit, base64) über Web-Crypto. */
export function erzeugeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export interface SeitenRichtlinieOptionen {
  nonce: string;
  /** Entwicklungsserver (next dev). */
  dev?: boolean;
  /** Öffentliche Adresse ist https. */
  https?: boolean;
}

/** Content-Security-Policy der Seiten. */
export function seitenRichtlinie({ nonce, dev = false, https = false }: SeitenRichtlinieOptionen): string {
  if (!/^[A-Za-z0-9+/=]{16,}$/.test(nonce)) throw new Error("Ungültige Nonce.");
  const direktiven: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:", "wss:"] : [])]],
    ["worker-src", ["'self'"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'self'", ...OAUTH_FORMULAR_ZIELE]],
    ["frame-ancestors", ["'none'"]],
  ];
  const teile = direktiven.map(([name, werte]) => `${name} ${werte.join(" ")}`);
  if (https && !dev) teile.push("upgrade-insecure-requests");
  return teile.join("; ");
}

/**
 * Feste Kopfzeilen für alle Antworten (Seiten, API, Dateien). HSTS nur bei https – sonst sperrte sich eine reine
 * http-Installation im LAN aus; ein Jahr, ohne includeSubDomains (andere Dienste derselben Domain bleiben unberührt).
 */
export function sicherheitsKopfzeilen({ https }: { https: boolean }): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    // Für Browser ohne frame-ancestors; wo die Richtlinie frame-ancestors nennt, hat sie Vorrang (CSP 2), auch bei PDFs.
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    ...(https ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
  };
}

/**
 * Content-Security-Policy einer ausgelieferten Datei (Dokument, Foto, Unterschrift). Bilder und alles andere in einer
 * Sandbox ohne Skripte und ohne Nachladen (wie im Digital Brain). PDF bekommt nur `frame-ancestors 'self'` (allein die
 * Dateiansicht der App darf es einbetten, keine fremde Seite), keine Sandbox: Der Betrachter des Browsers (PDFium, pdf.js) führt nichts aus der Datei mit den Rechten der App aus, und
 * ob er unter `sandbox` noch anzeigt, ist nur für Chromium geprüft (zeigt an), nicht für Firefox und Safari — ein
 * leerer Betrachter oder ein erzwungener Download wäre für die tägliche Arbeit schlimmer als der geringe Gewinn.
 */
export function dateiRichtlinie(mimeTyp: string): string {
  if (mimeTyp.toLowerCase() === "application/pdf") return "frame-ancestors 'self'";
  return "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox";
}

// Regeln für src/proxy.ts (hier, damit sie testbar sind; die Proxy-Datei exportiert nur proxy und config).

/** Öffentliche Rechtsseiten (Paket „Rechtliches“): ohne Sitzung erreichbar, normale Seiten-Richtlinie. */
export const RECHTLICHE_PFADE = ["/datenschutz", "/nutzungsbedingungen", "/impressum"] as const;

/**
 * Ohne Sitzung erreichbar: Anmeldung, Einladungslinks der Mieter, Formulare für Interessenten (/angaben/…), Links der Verwaltung auf die
 * Ansicht eines Mieters (/ansicht/…, nur im Mieter-Image), die Rechtsseiten (genau diese Pfade), API,
 * Next-Interna und Dateien mit Endung.
 */
export function brauchtAnmeldung(pfad: string): boolean {
  if ((RECHTLICHE_PFADE as readonly string[]).includes(pfad.replace(/\/$/, ""))) return false;
  return !/^\/(?:anmelden|einladung\/|angaben\/|ansicht\/|api\/|_next\/|favicon\.ico)/.test(pfad) && !/\.[a-zA-Z0-9]+$/.test(pfad);
}

/**
 * Zusätzliche Kopfzeilen der öffentlichen Formulare für Interessenten (Paket „interessenten“) und der Ansicht-Links: Die Adresse enthält das Token, deshalb
 * kein Referrer, kein Zwischenspeichern und kein Suchindex – auch für Server Actions und Fehlerseiten unter diesem Pfad.
 */
export function kopfzeilenOeffentlicherLink(pfad: string): Record<string, string> {
  if (!/^\/(?:angaben|ansicht)(?:\/|$)/.test(pfad)) return {};
  return { "Referrer-Policy": "no-referrer", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };
}

/** Bekommt die Seiten-Richtlinie (alles außer API und Next-Interna). */
export function istSeite(pfad: string): boolean {
  return !/^\/(?:api|_next)\//.test(pfad);
}

/**
 * Hat der Browser ein Formular selbst an seine Seite geschickt, bevor React es übernommen hat (Paket „formpost“)? Erkennbar an der Kodierung:
 * React sendet Server Actions immer als „multipart/form-data“ oder mit der Kopfzeile „next-action“; Formulare mit eigenem Ziel gehen an /api/….
 */
export function istFruehesFormular(pfad: string, methode: string, kopf: Pick<Headers, "get" | "has">): boolean {
  return methode === "POST" && istSeite(pfad) && !kopf.has("next-action") && /^application\/x-www-form-urlencoded\s*(?:;|$)/i.test(kopf.get("content-type") ?? "");
}
