// Datumswerte ohne Uhrzeit. Intern als Date um 00:00 UTC (so liefert Prisma @db.Date). Reine Funktionen.

/** Millisekunden eines Tags (Datumswerte um 00:00 UTC, ohne Sommerzeit). */
export const TAG_MS = 24 * 60 * 60 * 1000;

function utc(jahr: number, monat: number, tag: number): Date | null {
  const d = new Date(Date.UTC(jahr, monat - 1, tag));
  if (d.getUTCFullYear() !== jahr || d.getUTCMonth() !== monat - 1 || d.getUTCDate() !== tag) return null;
  if (jahr < 1800 || jahr > 2200) return null;
  return d;
}

/** Liest „JJJJ-MM-TT“ (Datumsfeld) oder „TT.MM.JJJJ“. Null, wenn ungültig. */
export function leseDatum(eingabe: string): Date | null {
  const text = eingabe.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m) return utc(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  if (m) return utc(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

const zwei = (n: number) => String(n).padStart(2, "0");

/** Anzeige „TT.MM.JJJJ“. Leer bei null. */
export function formatiereDatum(d: Date | null | undefined): string {
  if (!d) return "";
  return `${zwei(d.getUTCDate())}.${zwei(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

/** Vorbelegung für ein Datumsfeld (`<input type="date">`): „JJJJ-MM-TT“. Leer bei null. */
export function datumZuEingabe(d: Date | null | undefined): string {
  if (!d) return "";
  return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`;
}

const BERLIN_TAG = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Heutiges Datum (Kalendertag in Deutschland) als Date um 00:00 UTC. */
export function heute(jetzt: Date = new Date()): Date {
  return leseDatum(BERLIN_TAG.format(jetzt))!;
}

/** Zeitpunkt, zu dem ein Kalendertag (00:00 UTC) in Deutschland beginnt, für Vergleiche mit Zeitstempeln. */
export function tagesbeginn(tag: Date): Date {
  const sommer = new Date(tag.getTime() - 2 * 60 * 60 * 1000);
  return heute(sommer).getTime() === tag.getTime() ? sommer : new Date(tag.getTime() - 60 * 60 * 1000);
}

/** Datum plus volle Jahre (29. Februar → 28. Februar, wenn das Zieljahr keinen 29. hat). */
export function plusJahre(d: Date, jahre: number): Date {
  const z = new Date(Date.UTC(d.getUTCFullYear() + jahre, d.getUTCMonth(), d.getUTCDate()));
  if (z.getUTCDate() !== d.getUTCDate()) return new Date(Date.UTC(d.getUTCFullYear() + jahre, d.getUTCMonth() + 1, 0));
  return z;
}

/** Datum plus n Tage. */
export function plusTage(d: Date, n: number): Date {
  return new Date(d.getTime() + n * TAG_MS);
}

const ZEITPUNKT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
const ZEITPUNKT_SEKUNDEN = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "medium" });

/** Zeitpunkt mit Uhrzeit, immer in deutscher Zeit (Europe/Berlin), z. B. „22.12.2026, 14:05“ (mit Sekunden „14:05:09“). */
export function formatiereZeitpunkt(d: Date | string | number, mitSekunden = false): string {
  return (mitSekunden ? ZEITPUNKT_SEKUNDEN : ZEITPUNKT).format(typeof d === "string" ? new Date(d) : d);
}

/** Tage des Kalenderjahres: 365 bzw. 366 im Schaltjahr. */
export function tageImJahr(jahr: number): number {
  return (Date.UTC(jahr + 1, 0, 1) - Date.UTC(jahr, 0, 1)) / TAG_MS;
}
