// Namen der Test-Datenbanken (nur für `npm test`). Jeder Arbeiter von Vitest bekommt eine eigene Datenbank, damit
// Datenbank-Tests gleichzeitig laufen können: Kopie der Test-Datenbank mit dem Namen `<name>_w<n>_test`. Auch
// dieser Name endet auf _test: Daran hängen Prüfungen der App (Test-Anmeldung, Umlenkung der Google-Adressen), die
// dafür nicht gelockert werden. Ohne Importe, weil auch vitest.config.ts diese Datei lädt.

/** Test-Datenbank aus DATABASE_URL_TEST: Der Name endet auf _test. */
const VORLAGE = /^[a-z0-9_]+_test$/i;
/** Datenbank eines Arbeiters: <Name der Test-Datenbank>_w<n>_test. */
const ARBEITER = /^[a-z0-9_]+_test_w\d+_test$/i;
/** Länge, ab der Postgres Namen still kürzt. */
const HOECHSTLAENGE = 63;

function name(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(url ?? "").pathname.slice(1));
  } catch {
    return null;
  }
}

/** Name der Test-Datenbank, wenn die Adresse auf eine zeigt (Name auf _test), sonst null. */
export function vorlagenName(url: string | undefined): string | null {
  const n = name(url);
  return n !== null && VORLAGE.test(n) && !ARBEITER.test(n) && n.length <= HOECHSTLAENGE - "_w999_test".length ? n : null;
}

/** true, wenn die Adresse auf die Datenbank eines Arbeiters zeigt. Nur solche Datenbanken leeren die Tests. */
export function istArbeiterDatenbank(url: string | undefined): boolean {
  return ARBEITER.test(name(url) ?? "");
}

export const arbeiterName = (vorlage: string, nummer: number) => `${vorlage}_w${nummer}_test`;

/** true, wenn `kandidat` eine Arbeiter-Datenbank genau dieser Test-Datenbank ist (zum Aufräumen). */
export function gehoertZu(vorlage: string, kandidat: string): boolean {
  return kandidat.startsWith(vorlage) && /^_w\d+_test$/.test(kandidat.slice(vorlage.length));
}

/** Dieselbe Adresse mit anderem Datenbanknamen; Zugang und Parameter bleiben. */
export function mitDatenbank(url: string, datenbank: string): string {
  const u = new URL(url);
  u.pathname = `/${datenbank}`;
  return u.toString();
}
