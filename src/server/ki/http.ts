// HTTP-Anfragen an KI-Endpunkte: Zeitlimit, Größenlimit der Antwort, keine Weiterleitungen,
// Geheimnisse in Fehlermeldungen verdeckt. Tests ersetzen `fetch` über `setzeKiFetch`.

type FetchFn = typeof fetch;

let fetchErsatz: FetchFn | null = null;

/** Nur für Tests: ersetzt `fetch` für die KI-Endpunkte (null stellt das echte wieder her). */
export function setzeKiFetch(f: FetchFn | null): void {
  fetchErsatz = f;
}

/** Netzfehler, Zeitlimit oder abgebrochene Verbindung: Gegenstelle nicht erreichbar. */
export class NichtErreichbarFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NichtErreichbarFehler";
  }
}

/** Antwort größer als erlaubt. */
export class AntwortZuGrossFehler extends Error {
  constructor() {
    super("Die Antwort des KI-Endpunkts ist zu groß.");
    this.name = "AntwortZuGrossFehler";
  }
}

export interface HttpAntwort {
  status: number;
  text: string;
}

/** Klasse einer HTTP-Antwort für die Fehlerbehandlung. */
export type Antwortklasse = "ok" | "weiterleitung" | "nicht-erreichbar" | "abgelehnt";

export function klassifiziere(status: number): Antwortklasse {
  if (status >= 200 && status < 300) return "ok";
  if (status >= 300 && status < 400) return "weiterleitung";
  if (status === 408 || status === 429 || status >= 500) return "nicht-erreichbar";
  return "abgelehnt";
}

async function leseBegrenzt(antwort: Response, maxBytes: number): Promise<string> {
  const laenge = Number(antwort.headers.get("content-length"));
  if (Number.isFinite(laenge) && laenge > maxBytes) {
    await antwort.body?.cancel().catch(() => {});
    throw new AntwortZuGrossFehler();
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
      throw new AntwortZuGrossFehler();
    }
    teile.push(value);
  }
  return Buffer.concat(teile).toString("utf8");
}

/**
 * POST mit JSON. Folgt keinen Weiterleitungen (3xx kommt als Status zurück). Wirft
 * `NichtErreichbarFehler` bei Netzfehler oder Zeitlimit, `AntwortZuGrossFehler` über `maxBytes`.
 */
export async function postJson(
  url: string,
  body: unknown,
  optionen: { apiKey: string | null; zeitlimitMs: number; maxBytes: number },
): Promise<HttpAntwort> {
  const signal = AbortSignal.timeout(optionen.zeitlimitMs);
  const kopf: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (optionen.apiKey) kopf.authorization = `Bearer ${optionen.apiKey}`;
  try {
    const antwort = await (fetchErsatz ?? fetch)(url, {
      method: "POST",
      headers: kopf,
      body: JSON.stringify(body),
      redirect: "manual",
      signal,
    });
    return { status: antwort.status, text: await leseBegrenzt(antwort, optionen.maxBytes) };
  } catch (fehler) {
    if (fehler instanceof AntwortZuGrossFehler) throw fehler;
    if (signal.aborted) throw new NichtErreichbarFehler(`Zeitlimit von ${Math.round(optionen.zeitlimitMs / 1000)} s überschritten`);
    throw new NichtErreichbarFehler("Verbindung fehlgeschlagen");
  }
}

/**
 * Verdeckt Geheimnisse in Texten von außen (Fehlermeldungen der Gegenstelle): den Key selbst,
 * „Bearer …“ und typische Key-Formate. Kürzt auf `max` Zeichen und entfernt Steuerzeichen.
 */
export function verdecke(text: string, key: string | null, max = 300): string {
  let t = text;
  if (key && key.length >= 4) t = t.split(key).join("[verdeckt]");
  t = t
    .replace(/Bearer\s+(?!\[verdeckt\])[^\s"',;}\]]+/gi, "Bearer [verdeckt]")
    .replace(/\b(sk|key|immo|api)[-_][A-Za-z0-9_-]{8,}/gi, "[verdeckt]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Nach dem Kürzen könnte ein Rest des Keys übrig bleiben: Key-Anfänge ab 8 Zeichen ebenfalls verdecken.
  if (key && key.length >= 12) {
    for (let n = key.length - 1; n >= 8; n--) {
      if (t.includes(key.slice(0, n))) t = t.split(key.slice(0, n)).join("[verdeckt]");
    }
  }
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Fehlertext aus einer Fehlerantwort (OpenAI-Format `{error:{message}}`, sonst Rohtext), verdeckt. */
export function fehlertextAus(text: string, key: string | null): string {
  let roh = text;
  try {
    const j = JSON.parse(text) as { error?: unknown; message?: unknown };
    if (typeof j.error === "string") roh = j.error;
    else if (j.error && typeof (j.error as { message?: unknown }).message === "string") roh = (j.error as { message: string }).message;
    else if (typeof j.message === "string") roh = j.message;
  } catch {
    // kein JSON: Rohtext
  }
  return verdecke(roh, key, 200);
}
