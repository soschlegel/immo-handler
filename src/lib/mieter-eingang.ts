// Zwei Eingänge aus einem Repository: die volle App und der schlanke Eingang für Mieter und Interessenten (eingang/, docs/entwurf.md
// „Zweiter Eingang“). Der Wert EINGANG wird beim Bauen eingesetzt (next.config.ts, eingang/next.config.ts) und lässt sich im fertigen Image
// nicht umstellen. Was der schlanke Eingang nicht enthält, regelt der Build; hier geht es nur um das, was beide gemeinsam nutzen.
//
// MIETER_URL (Paket „mieteradresse“) trennt beide: Ist sie in Verwaltung und Worker gesetzt, zeigen alle Links an Mieter und Interessenten
// dorthin, und die Verwaltung nimmt deren Wege nicht mehr an. Ohne sie bleibt alles in der Verwaltung.

type Umgebung = Record<string, string | undefined>;

/** true im schlanken Eingang: nur Mieter-Konten und Links für Interessenten. */
export function istEingangFuerMieter(): boolean {
  return process.env.EINGANG === "oeffentlich";
}

/** Adresse des Eingangs für Mieter und Interessenten (ohne Schrägstrich am Ende); null ohne MIETER_URL und im Eingang selbst. */
export function mieterAdresse(env: Umgebung = process.env): string | null {
  const roh = env.MIETER_URL?.trim();
  if (!roh || istEingangFuerMieter()) return null;
  return URL.canParse(roh) ? new URL(roh).origin : null;
}

/** Nimmt dieser Eingang Mieter und Interessenten an? Der schlanke immer, die Verwaltung nur, solange keine Mieter-Adresse gesetzt ist. */
export function mieterwegeHier(): boolean {
  return istEingangFuerMieter() || !process.env.MIETER_URL?.trim();
}

/** Fehlermeldung zu MIETER_URL oder null. `produktion` false erlaubt http an diesem Rechner (Entwicklung, Browser-Durchlauf). */
export function mieterUrlFehler(env: Umgebung, produktion: boolean): string | null {
  const roh = env.MIETER_URL?.trim();
  if (!roh) return null;
  const beispiel = "z. B. https://mieter.example.org";
  if (!URL.canParse(roh)) return `MIETER_URL ist keine vollständige Adresse (${beispiel}).`;
  const u = new URL(roh);
  const lokal = !produktion && u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname);
  if (u.protocol !== "https:" && !lokal) return `MIETER_URL braucht https:// (${beispiel}).`;
  if (u.pathname !== "/" || u.search || u.hash || u.username || u.password) return `MIETER_URL darf nur die Adresse enthalten, ohne Pfad und Zugangsdaten (${beispiel}).`;
  // Gleicher Rechnername mit anderem Port reicht nicht: Cookies unterscheiden keine Ports.
  if (env.AUTH_URL && URL.canParse(env.AUTH_URL) && new URL(env.AUTH_URL).hostname === u.hostname) return "MIETER_URL braucht einen anderen Rechnernamen als AUTH_URL (die Adresse der Verwaltung).";
  return null;
}

/** Wege der Mieter und Interessenten: Seiten und Datei-Routen, die nur unter der Mieter-Adresse liegen, wenn sie gesetzt ist. */
export function istMieterweg(pfad: string): boolean {
  return /^\/(?:mein|angaben|einladung|ansicht|api\/mein)(?:\/|$)/.test(pfad);
}

/**
 * Derselbe Weg unter der Mieter-Adresse, für alte Lesezeichen und Links. Übernommen wird nur, was die Form eines eigenen Wegs hat, nie die
 * Abfrage; alles andere führt auf die Startseite.
 */
export function zielUnterMieterAdresse(adresse: string, pfad: string): string {
  const form = /^\/(?:(?:angaben|einladung)\/[A-Za-z0-9_-]{43}|mein(?:\/[A-Za-z0-9_-]{1,64})*)$/;
  return form.test(pfad) ? `${adresse}${pfad}` : adresse;
}
