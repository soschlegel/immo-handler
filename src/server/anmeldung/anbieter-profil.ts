// Angaben der OAuth-Anbieter (GitHub, Google) prüfen: Zur Anmeldung – und damit zur Kontoverknüpfung über gleiche
// E-Mail-Adresse (allowDangerousEmailAccountLinking) – führt nur eine Adresse, die der Anbieter als verifiziert
// meldet. Rein bis auf `fetch` (austauschbar für Tests).

/** Zeitlimit je Abruf bei GitHub während der Anmeldung. */
export const GITHUB_ZEITLIMIT_MS = 10_000;

/**
 * Verifizierte Adresse aus dem Profil des Anbieters, sonst null. Verlangt `email_verified === true` (Google: Angabe
 * im ID-Token; GitHub: setzt `gitHubProfil` nur für die primäre, verifizierte Adresse) und, falls angegeben, dass
 * die Adresse des Nutzers dieselbe ist.
 */
export function verifizierteAdresse(profil: unknown, nutzerEmail?: string | null): string | null {
  if (!profil || typeof profil !== "object") return null;
  const { email, email_verified: verifiziert } = profil as { email?: unknown; email_verified?: unknown };
  if (verifiziert !== true || typeof email !== "string" || !email.trim()) return null;
  if (nutzerEmail != null && nutzerEmail.trim().toLowerCase() !== email.trim().toLowerCase()) return null;
  return email;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

/** Die primäre, verifizierte Adresse aus der Antwort von `GET /user/emails`, sonst null. */
export function primaereVerifizierteAdresse(adressen: unknown): string | null {
  if (!Array.isArray(adressen)) return null;
  const treffer = (adressen as Partial<GitHubEmail>[]).find(
    (a) => a && a.primary === true && a.verified === true && typeof a.email === "string" && a.email.trim() !== "",
  );
  return treffer?.email ?? null;
}

export class GitHubAbrufFehler extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GitHubAbrufFehler";
  }
}

/** Ruft eine GitHub-API-Adresse mit Zeitlimit ab; wirft GitHubAbrufFehler bei Zeitüberschreitung, Netz- oder HTTP-Fehler. */
export async function holeGitHubJson(
  url: string,
  accessToken: string | undefined,
  abruf: typeof fetch = fetch,
  zeitlimitMs = GITHUB_ZEITLIMIT_MS,
): Promise<unknown> {
  if (!accessToken) throw new GitHubAbrufFehler("GitHub hat kein Zugriffstoken geliefert.");
  let antwort: Response;
  try {
    antwort = await abruf(url, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json", "User-Agent": "immo-handler" },
      signal: AbortSignal.timeout(zeitlimitMs),
      redirect: "error",
    });
  } catch (fehler) {
    const zeit = fehler instanceof Error && (fehler.name === "TimeoutError" || fehler.name === "AbortError");
    throw new GitHubAbrufFehler(
      zeit ? `GitHub hat nicht innerhalb von ${zeitlimitMs / 1000} s geantwortet (${url}).` : `GitHub ist nicht erreichbar (${url}).`,
      { cause: fehler },
    );
  }
  if (!antwort.ok) throw new GitHubAbrufFehler(`GitHub antwortet mit HTTP ${antwort.status} (${url}).`);
  try {
    return await antwort.json();
  } catch (fehler) {
    throw new GitHubAbrufFehler(`GitHub hat keine lesbare Antwort geliefert (${url}).`, { cause: fehler });
  }
}

/**
 * Profil für Auth.js: Profil von `/user`, aber `email` nur als primäre, verifizierte Adresse aus `/user/emails`
 * (die Profil-Adresse von GitHub hat keine Verifizierungsangabe). Ohne solche Adresse: email null.
 */
export async function gitHubProfil(
  accessToken: string | undefined,
  abruf: typeof fetch = fetch,
  zeitlimitMs = GITHUB_ZEITLIMIT_MS,
): Promise<Record<string, unknown>> {
  const [profil, adressen] = await Promise.all([
    holeGitHubJson("https://api.github.com/user", accessToken, abruf, zeitlimitMs),
    holeGitHubJson("https://api.github.com/user/emails", accessToken, abruf, zeitlimitMs),
  ]);
  if (!profil || typeof profil !== "object") throw new GitHubAbrufFehler("GitHub hat kein Profil geliefert.");
  const email = primaereVerifizierteAdresse(adressen);
  return { ...(profil as Record<string, unknown>), email, email_verified: email !== null };
}
