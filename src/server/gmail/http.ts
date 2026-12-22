// HTTP-Anfragen an Google (Token, Gmail-API): keine Weiterleitungen, Zeitlimit, Größenlimit der Antwort,
// Tokens in Fehlermeldungen verdeckt. Nur Ziele aus `ziele.ts`.

/**
 * Gegenstelle vorübergehend nicht erreichbar (Netz, Zeitlimit, 408, 429, 5xx, Ratenbegrenzung je Minute): später
 * erneut versuchen. `ursache` „ratenbegrenzung“: Google begrenzt die Abrufe je Minute; `wartenMs` aus Retry-After.
 */
export class GoogleNichtErreichbarFehler extends Error {
  constructor(
    message: string,
    readonly ursache?: "ratenbegrenzung",
    readonly wartenMs?: number,
  ) {
    super(message);
    this.name = "GoogleNichtErreichbarFehler";
  }
}

/**
 * Maschinenlesbare Ursache einer Ablehnung, damit das Verbinden einen festen, passenden Text zeigen kann, ohne
 * Meldungen von außen zu vergleichen oder anzuzeigen. Fehlt sie, ist die Ursache keine der bekannten.
 */
export type GoogleUrsache =
  /** gmail.readonly fehlt in der Token-Antwort bzw. das Token reicht für Gmail nicht (Häkchen nicht gesetzt). */
  | "scope-fehlt"
  /** Gmail API im Google-Projekt nicht aktiviert (403 accessNotConfigured / SERVICE_DISABLED). */
  | "api-aus"
  /** Token-Antwort ohne Refresh-Token (App hatte schon Zugriff). */
  | "kein-refresh-token"
  /** Token-Endpunkt: invalid_client / unauthorized_client (Client-Id oder -Secret falsch). */
  | "client-abgelehnt"
  /** Token-Endpunkt: redirect_uri_mismatch (Weiterleitungs-URI nicht in der Google-App eingetragen). */
  | "weiterleitung-falsch"
  /** Token-Endpunkt: invalid_grant (Code abgelaufen oder benutzt bzw. Refresh-Token widerrufen). */
  | "grant-ungueltig"
  /** Tägliche Grenze erreicht (dailyLimitExceeded, quotaExceeded): heute nicht weiter wiederholen. */
  | "tageslimit"
  /** Antwort größer als erlaubt (eine einzelne Nachricht oder ein Anhang). */
  | "zu-gross"
  /** Antwort unbrauchbar: kein JSON, ungültige Id, andere Nachricht als angefragt, Anhang ohne Daten. */
  | "antwort-ungueltig";

/** Token widerrufen oder ungültig (invalid_grant, 401): neu verbinden nötig. */
export class GoogleTokenUngueltigFehler extends Error {
  constructor(
    message: string,
    readonly ursache?: GoogleUrsache,
  ) {
    super(message);
    this.name = "GoogleTokenUngueltigFehler";
  }
}

/** Abgelehnt (3xx, 4xx außer den obigen): Wiederholen bringt nichts. */
export class GoogleAbgelehntFehler extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly ursache?: GoogleUrsache,
  ) {
    super(message);
    this.name = "GoogleAbgelehntFehler";
  }
}

export interface GoogleAntwort {
  status: number;
  text: string;
  /** Retry-After in Millisekunden (Sekunden oder HTTP-Datum), sonst null. */
  wartenMs?: number | null;
}

/** Retry-After lesen: Sekunden oder HTTP-Datum; höchstens eine Stunde, sonst null. */
export function leseRetryAfter(wert: string | null, jetzt = Date.now()): number | null {
  if (!wert) return null;
  const s = wert.trim();
  const ms = /^\d{1,6}$/.test(s) ? Number(s) * 1000 : Date.parse(s) - jetzt;
  return Number.isFinite(ms) && ms >= 0 ? Math.min(ms, 3_600_000) : null;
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
    throw new GoogleAbgelehntFehler("Die Antwort von Google ist zu groß.", antwort.status, "zu-gross");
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
      throw new GoogleAbgelehntFehler("Die Antwort von Google ist zu groß.", antwort.status, "zu-gross");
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
    const wartenMs = antwort.status === 429 || antwort.status === 403 ? leseRetryAfter(antwort.headers.get("retry-after")) : null;
    return { status: antwort.status, text: await leseBegrenzt(antwort, maxBytes), wartenMs };
  } catch (fehler) {
    if (fehler instanceof GoogleAbgelehntFehler) throw fehler;
    if (signal.aborted) throw new GoogleNichtErreichbarFehler(`Google: Zeitlimit von ${Math.round(zeitlimitMs / 1000)} s überschritten.`);
    throw new GoogleNichtErreichbarFehler("Google ist nicht erreichbar (Verbindung fehlgeschlagen).");
  }
}

/** `reason` aus `error.errors[]` (ältere Form) und `error.details[]` (google.rpc.ErrorInfo) – nur Kennungen. */
function gruendeAus(e: { errors?: unknown; details?: unknown }): string[] {
  const listen = [e.errors, e.details].filter(Array.isArray) as unknown[][];
  return listen
    .flat()
    .map((x) => (x && typeof x === "object" ? (x as { reason?: unknown }).reason : undefined))
    .filter((r): r is string => typeof r === "string" && /^[A-Za-z_]{1,64}$/.test(r));
}

/**
 * Fehlermeldung aus einer Google-Antwort (`error_description`, `error.message`, `error`), verdeckt; dazu der
 * Fehlercode (`error` bzw. `error.status`) und die Gründe (`reason`) als Kennungen.
 */
export function googleFehlertext(
  text: string,
  geheimnisse: (string | null | undefined)[],
): { code: string | null; gruende: string[]; text: string } {
  let code: string | null = null;
  let gruende: string[] = [];
  let roh = text;
  try {
    const j = JSON.parse(text) as { error?: unknown; error_description?: unknown };
    if (typeof j.error === "string") {
      code = j.error;
      roh = typeof j.error_description === "string" ? `${j.error}: ${j.error_description}` : j.error;
    } else if (j.error && typeof j.error === "object") {
      const e = j.error as { message?: unknown; status?: unknown; errors?: unknown; details?: unknown };
      if (typeof e.status === "string") code = e.status;
      if (typeof e.message === "string") roh = e.message;
      gruende = gruendeAus(e);
    }
  } catch {
    // kein JSON
  }
  return { code, gruende, text: verdeckeTokens(roh, geheimnisse, 200) };
}

const TOKEN_URSACHEN: Record<string, GoogleUrsache> = {
  invalid_client: "client-abgelehnt",
  unauthorized_client: "client-abgelehnt",
  redirect_uri_mismatch: "weiterleitung-falsch",
  invalid_grant: "grant-ungueltig",
};

const TAGES_GRUENDE = new Set(["dailyLimitExceeded", "quotaExceeded"]);
const RATEN_GRUENDE = new Set(["rateLimitExceeded", "userRateLimitExceeded", "RATE_LIMIT_EXCEEDED"]);

/**
 * Begrenzung durch Google: „minute“ = Ratenbegrenzung je Minute (429, 403 rateLimitExceeded/userRateLimitExceeded,
 * RESOURCE_EXHAUSTED) – kurz warten hilft; „tag“ = tägliche Grenze (dailyLimitExceeded, quotaExceeded) – nicht
 * wiederholen; sonst null.
 */
export function begrenzungAus(status: number, code: string | null, gruende: string[]): "minute" | "tag" | null {
  if (status !== 403 && status !== 429) return null;
  if (gruende.some((g) => TAGES_GRUENDE.has(g))) return "tag";
  if (status === 429 || code === "RESOURCE_EXHAUSTED" || gruende.some((g) => RATEN_GRUENDE.has(g))) return "minute";
  return null;
}

/** Ursache aus Status, Fehlercode und Gründen einer Antwort; undefined, wenn keine bekannte. */
export function ursacheAus(status: number, code: string | null, gruende: string[], tokenEndpunkt: boolean): GoogleUrsache | undefined {
  if (tokenEndpunkt) return code && Object.hasOwn(TOKEN_URSACHEN, code) ? TOKEN_URSACHEN[code] : undefined;
  if (begrenzungAus(status, code, gruende) === "tag") return "tageslimit";
  if (status !== 403) return undefined;
  if (gruende.some((g) => g === "accessNotConfigured" || g === "SERVICE_DISABLED")) return "api-aus";
  if (gruende.some((g) => g === "insufficientPermissions" || g === "ACCESS_TOKEN_SCOPE_INSUFFICIENT")) return "scope-fehlt";
  return undefined;
}

/** Wirft den passenden Fehler für eine Antwort, die nicht 2xx ist. */
export function wirfFuerStatus(
  antwort: GoogleAntwort,
  was: string,
  geheimnisse: (string | null | undefined)[],
  tokenEndpunkt = false,
): never {
  const { code, gruende, text } = googleFehlertext(antwort.text, geheimnisse);
  const s = antwort.status;
  const ursache = ursacheAus(s, code, gruende, tokenEndpunkt);
  const begrenzung = tokenEndpunkt ? null : begrenzungAus(s, code, gruende);
  if (begrenzung === "minute") {
    throw new GoogleNichtErreichbarFehler(`${was}: Google begrenzt die Abrufe je Minute (${s}).`, "ratenbegrenzung", antwort.wartenMs ?? undefined);
  }
  // Tägliche Grenze: nicht wiederholen (auch nicht bei 429), der geplante Abruf versucht es später erneut.
  if (begrenzung === "tag") throw new GoogleAbgelehntFehler(`${was}: tägliche Grenze erreicht (${s}${text ? `: ${text}` : ""}).`, s, ursache);
  if (s === 408 || s === 429 || s >= 500) {
    throw new GoogleNichtErreichbarFehler(`${was}: Google antwortet mit ${s}${text ? ` (${text})` : ""}.`);
  }
  if ((tokenEndpunkt && code === "invalid_grant") || (!tokenEndpunkt && s === 401)) {
    throw new GoogleTokenUngueltigFehler(`${was}: Zugriff widerrufen oder abgelaufen (${text || s}).`, ursache);
  }
  if (s >= 300 && s < 400) throw new GoogleAbgelehntFehler(`${was}: unerwartete Weiterleitung (${s}).`, s);
  throw new GoogleAbgelehntFehler(`${was}: abgelehnt (${s}${text ? `: ${text}` : ""}).`, s, ursache);
}

/**
 * Betrifft eine Ablehnung nur die eine Nachricht bzw. den einen Anhang (404, 403 ohne bekannte Ursache, zu groß,
 * unbrauchbare Antwort)? Dann ein fester Grund für die Anzeige, sonst null (Token, Tagesgrenze, API aus, Scope,
 * Weiterleitung und alles Unbekannte betreffen den ganzen Lauf). Nur Klasse, Status und `ursache` zählen.
 */
export function grundEinzelnerAblehnung(fehler: unknown): string | null {
  if (!(fehler instanceof GoogleAbgelehntFehler)) return null;
  if (fehler.ursache === "zu-gross") return "zu groß";
  if (fehler.ursache === "antwort-ungueltig") return "unbrauchbare Antwort";
  if (fehler.ursache) return null;
  if (fehler.status === 404) return "nicht mehr vorhanden";
  if (fehler.status === 403) return "kein Zugriff";
  if (fehler.status === 400) return "abgelehnt";
  return null;
}
