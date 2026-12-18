// Öffentliche Adresse der App für den OAuth-Rückweg: AUTH_URL, sonst der Ursprung der Anfrage.

export function appBasis(request: Request): string {
  const env = process.env.AUTH_URL?.trim();
  if (env) return env.replace(/\/+$/, "");
  return new URL(request.url).origin;
}

/** Schutz gegen fremde Seiten: ein POST muss vom eigenen Ursprung kommen. */
export function vomEigenenUrsprung(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(appBasis(request)).origin;
  } catch {
    return false;
  }
}
