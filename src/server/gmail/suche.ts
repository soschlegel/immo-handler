// Aufbau der Gmail-Suche: nur nach hinterlegten Adressen (from/to/cc), in Teilen bei langen Listen, mit Zeitraum.
// Reine Funktionen.

/** Lokaler Teil und Domain ohne Zeichen, die in der Gmail-Suche eine Bedeutung haben könnten. */
const LOKAL = /^[a-z0-9.!#$%&'*+/=?^_`|~-]+$/;
const DOMAIN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/**
 * Normalisiert eine Adresse oder ein Muster „@domain“ (klein, ohne Leerraum am Rand). Null, wenn es sich nicht
 * sicher als Suchbegriff ausdrücken lässt (Anführungszeichen, Klammern, Leerzeichen, Backslash …).
 */
export function normalisiereAdresse(roh: string | null | undefined): string | null {
  const a = (roh ?? "").trim().toLowerCase();
  if (!a || a.length > 254) return null;
  const at = a.lastIndexOf("@");
  if (at < 0 || a.indexOf("@") !== at) return null;
  const lokal = a.slice(0, at);
  const domain = a.slice(at + 1);
  if (!DOMAIN.test(domain)) return null;
  if (lokal === "") return `@${domain}`; // Muster „@domain“
  if (lokal.length > 64 || !LOKAL.test(lokal) || lokal.startsWith(".") || lokal.endsWith(".")) return null;
  return a;
}

export function istDomainMuster(adresse: string): boolean {
  return adresse.startsWith("@");
}

/** Suchbegriff für eine Adresse: in Anführungszeichen (die Adresse enthält keine), von, an oder Kopie. */
export function suchbegriff(adresse: string): string {
  // Für „@domain“ sucht Gmail mit dem Domainnamen (from:"example.com" trifft alle Absender dieser Domain).
  const wert = istDomainMuster(adresse) ? adresse.slice(1) : adresse;
  return `from:"${wert}" OR to:"${wert}" OR cc:"${wert}"`;
}

/** Zeitraum-Teil: nach einem Zeitpunkt (Sekunden seit 1970, wie Gmail es versteht). */
export function zeitraumTeil(seit: Date | null): string {
  return seit ? ` after:${Math.floor(seit.getTime() / 1000)}` : "";
}

/** Höchstlänge einer Suche (Gmail verträgt lange Suchen, bleibt aber bei kurzen verlässlicher). */
export const MAX_SUCHLAENGE = 1500;

/**
 * Baut die Suchen für eine Adressliste: je Teil `(<begriffe>) after:<sekunden>`, so viele Adressen je Teil, wie
 * in `maxLaenge` passen (mindestens eine). Ungültige Adressen fallen weg; Dubletten auch.
 */
export function baueSuchen(adressen: string[], seit: Date | null, maxLaenge = MAX_SUCHLAENGE): string[] {
  const liste = [...new Set(adressen.map(normalisiereAdresse).filter((a): a is string => a !== null))].sort();
  const zeit = zeitraumTeil(seit);
  const suchen: string[] = [];
  let teil: string[] = [];
  const laenge = (t: string[]) => `(${t.join(" OR ")})${zeit}`.length;
  for (const adresse of liste) {
    const begriff = `(${suchbegriff(adresse)})`;
    if (teil.length > 0 && laenge([...teil, begriff]) > maxLaenge) {
      suchen.push(`(${teil.join(" OR ")})${zeit}`);
      teil = [];
    }
    teil.push(begriff);
  }
  if (teil.length > 0) suchen.push(`(${teil.join(" OR ")})${zeit}`);
  return suchen;
}

/** Beginn des Importzeitraums: vor `monate` Monaten, oder null (alles). */
export function importBeginn(monate: number | null, jetzt: Date): Date | null {
  if (monate === null || monate <= 0) return null;
  const d = new Date(jetzt);
  d.setUTCMonth(d.getUTCMonth() - monate);
  return d;
}

/** Überlappung bei Folgeläufen, damit spät zugestellte Mails nicht durchrutschen. */
export const UEBERLAPPUNG_MS = 2 * 24 * 60 * 60 * 1000;

/** Passt eine Adresse auf eine Liste aus Adressen und „@domain“-Mustern? */
export function passtAufListe(adresse: string, liste: Set<string>): boolean {
  const a = adresse.toLowerCase();
  if (liste.has(a)) return true;
  const at = a.lastIndexOf("@");
  return at >= 0 && liste.has(a.slice(at));
}
