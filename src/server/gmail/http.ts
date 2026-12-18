// HTTP-Anfragen an Google (Token, Gmail-API): keine Weiterleitungen, Zeitlimit, Größenlimit der Antwort,
// Tokens in Fehlermeldungen verdeckt. Nur Ziele aus `ziele.ts`.

/** Gegenstelle vorübergehend nicht erreichbar (Netz, Zeitlimit, 408, 429, 5xx): später erneut versuchen. */
export class GoogleNichtErreichbarFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleNichtErreichbarFehler";
  }
}

/** Token widerrufen oder ungültig (invalid_grant, 401): neu verbinden nötig. */
export class GoogleTokenUngueltigFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleTokenUngueltigFehler";
  }
}

/** Abgelehnt (3xx, 4xx außer den obigen): Wiederholen bringt nichts. */
export class GoogleAbgelehntFehler extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleAbgelehntFehler";
  }
}

export interface GoogleAntwort {
  status: number;
  text: string;
}

const ZEITLIMIT_MS = 60_000;

/**
 * Verdeckt Geheimnisse in Texten von außen: die übergebenen Tokens (auch Anfänge ab 8 Zeichen) und typische
 * Google-Formate (ya29.…, 1//…, Bearer …). Kürzt und entfernt Steuerzeichen.
 */
export function verdeckeTokens(text: string, geheimnisse: (string | null | undefined)[], max = 300): string {
  let t = text;
  for (const g of geheimnisse) {
    if (!g || g.length < 6) continue;
    t = t.split(g).join("[verdeckt]");
    for (let n = g.length - 1; n >= 8; n--) {
      if (t.includes(g.slice(0, n))) t = t.split(g.slice(0, n)).join("[verdeckt]");
    }
  }
  t = t
    .replace(/Bearer\s+(?!\[verdeckt\])[^\s"',;}\]]+/gi, "Bearer [verdeckt]")
    .replace(/\bya29\.[A-Za-z0-9._-]+/g, "[verdeckt]")
    .replace(/\b1\/\/[A-Za-z0-9._-]+/g, "[verdeckt]")
    .replace(/("(?:access_token|refresh_token|id_token|code|client_secret)"\s*:\s*")[^"]*"/gi, '$1[verdeckt]"')
    .replace(/\b(access_token|refresh_token|id_token|client_secret|code)=[^&\s"]+/gi, "$1=[verdeckt]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

async function leseBegrenzt(antwort: Response, maxBytes: number): Promise<string> {
  const laenge = Number(antwort.headers.get("content-length"));
  if (Number.isFinite(laenge) && laenge > maxBytes) {
    await antwort.body?.cancel().catch(() => {});
    throw new GoogleAbgelehntFehler("Die Antwort von Google ist zu groß.", antwort.status);
  }
  if (!antwort.body) return "";
  const leser = antwort.body.getReader();
  const teile: Uint8Array[] = [];
  let gesamt = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    gesamt += value.byteLength;
    if (gesamt > maxBytes) {
      await leser.cancel().catch(() => {});
      throw new GoogleAbgelehntFehler("Die Antwort von Google ist zu groß.", antwort.status);
    }
    teile.push(value);
  }
  return Buffer.concat(teile).toString("utf8");
}

/** Eine Anfrage; folgt keinen Weiterleitungen. Netzfehler und Zeitlimit → GoogleNichtErreichbarFehler. */
export async function anfrage(
  url: string,
  init: { method: "GET" | "POST"; headers?: Record<string, string>; body?: string },
  maxBytes: number,
  zeitlimitMs = ZEITLIMIT_MS,
): Promise<GoogleAntwort> {
  const signal = AbortSignal.timeout(zeitlimitMs);
  try {
    const antwort = await fetch(url, { ...init, redirect: "manual", signal, cache: "no-store" });
    return { status: antwort.status, text: await leseBegrenzt(antwort, maxBytes) };
  } catch (fehler) {
    if (fehler instanceof GoogleAbgelehntFehler) throw fehler;
    if (signal.aborted) throw new GoogleNichtErreichbarFehler(`Google: Zeitlimit von ${Math.round(zeitlimitMs / 1000)} s überschritten.`);
    throw new GoogleNichtErreichbarFehler("Google ist nicht erreichbar (Verbindung fehlgeschlagen).");
  }
}

/** Fehlermeldung aus einer Google-Antwort (`error_description`, `error.message`, `error`), verdeckt. */
export function googleFehlertext(text: string, geheimnisse: (string | null | undefined)[]): { code: string | null; text: string } {
  let code: string | null = null;
  let roh = text;
  try {
    const j = JSON.parse(text) as { error?: unknown; error_description?: unknown };
    if (typeof j.error === "string") {
      code = j.error;
      roh = typeof j.error_description === "string" ? `${j.error}: ${j.error_description}` : j.error;
    } else if (j.error && typeof j.error === "object") {
      const e = j.error as { message?: unknown; status?: unknown };
      if (typeof e.status === "string") code = e.status;
      if (typeof e.message === "string") roh = e.message;
    }
  } catch {
    // kein JSON
  }
  return { code, text: verdeckeTokens(roh, geheimnisse, 200) };
}

/** Wirft den passenden Fehler für eine Antwort, die nicht 2xx ist. */
export function wirfFuerStatus(
  antwort: GoogleAntwort,
  was: string,
  geheimnisse: (string | null | undefined)[],
  tokenEndpunkt = false,
): never {
  const { code, text } = googleFehlertext(antwort.text, geheimnisse);
  const s = antwort.status;
  if (s === 408 || s === 429 || s >= 500) {
    throw new GoogleNichtErreichbarFehler(`${was}: Google antwortet mit ${s}${text ? ` (${text})` : ""}.`);
  }
  if ((tokenEndpunkt && code === "invalid_grant") || (!tokenEndpunkt && s === 401)) {
    throw new GoogleTokenUngueltigFehler(`${was}: Zugriff widerrufen oder abgelaufen (${text || s}).`);
  }
  if (s >= 300 && s < 400) throw new GoogleAbgelehntFehler(`${was}: unerwartete Weiterleitung (${s}).`, s);
  throw new GoogleAbgelehntFehler(`${was}: abgelehnt (${s}${text ? `: ${text}` : ""}).`, s);
}
