// Einlösen einer Upload-Adresse: PUT /api/mcp/upload/<token> (src/app/api/mcp/upload/[token]/route.ts), Gegenstück
// zum MCP-Werkzeug `anfordern_dokument_upload`. Der einzige Eingang, der OHNE Sitzung und OHNE Bearer-Key schreibt –
// das Token in der Adresse ist die Berechtigung. Deshalb eng:
// - nur PUT, Rumpf = Dateiinhalt (kein Multipart), höchstens 25 MB: Content-Length vorab (verbraucht die Adresse
//   nicht), beim Lesen erzwungen (413);
// - kein Cookie wird gelesen; ein mitgeschickter fremder `Origin` wird abgelehnt (Browser haben hier nichts verloren),
//   keine CORS-Kopfzeilen, OPTIONS → 405;
// - unbekannt, abgelaufen, benutzt: immer dieselbe 404; Fehlversuche je Absender begrenzt, danach dieselbe Absage
//   für jedes Token; zusätzlich eine Anfragegrenze je Absender;
// - nie das Token in Logs oder Antworten. Bewusst ohne next/* – Tests rufen den Handler direkt auf.

import { AnfrageZuGrossFehler, EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import { loeseUploadAdresseEin, UploadAdresseUnbekanntFehler } from "@/server/dienste/upload-adressen";
import { fremdeHerkunft } from "@/server/herkunft";
import { MAX_GROESSE } from "@/server/speicher";
import { leseBegrenzt, ZuGrossFehler } from "@/server/teilen/formular";
import { Begrenzung } from "./begrenzung";
import { apiFehler } from "./rest";
import { uploadErgebnisAus } from "./mcp/upload-werkzeuge";

const KOPF = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const MELDUNG_GROESSE = "Die Datei ist größer als 25 MB.";

/** Fehlversuche (unbekanntes Token) je Absender: 20 in 10 Minuten. */
const globalFuerUpload = globalThis as unknown as { immoUploadFehlversuche?: Begrenzung; immoUploadAnfragen?: Begrenzung };
export const uploadFehlversuche = (globalFuerUpload.immoUploadFehlversuche ??= new Begrenzung(20, 10 * 60_000));
/** Anfragen je Absender: 30 je Minute. */
export const uploadAnfragen = (globalFuerUpload.immoUploadAnfragen ??= new Begrenzung(30, 60_000));

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...KOPF, ...extra } });
}

function mitKopf(r: Response): Response {
  for (const [k, v] of Object.entries(KOPF)) r.headers.set(k, v);
  return r;
}

/** Absender wie bei der Anmeldung: erste Adresse aus X-Forwarded-For, sonst X-Real-IP. */
function absender(request: Request): string {
  const weitergeleitet = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (weitergeleitet || request.headers.get("x-real-ip") || "unbekannt").slice(0, 64);
}

const unbekannt = () => json(404, { fehler: new UploadAdresseUnbekanntFehler().message });

/** Andere Methoden (auch OPTIONS): 405, keine CORS-Antwort. */
export function uploadMethodeNichtErlaubt(): Response {
  return json(405, { fehler: 'Nur PUT mit dem Dateiinhalt als Rumpf, z. B. curl -T datei.pdf "<adresse>".' }, { Allow: "PUT" });
}

export async function bearbeiteUpload(request: Request, token: string): Promise<Response> {
  if (fremdeHerkunft(request)) return mitKopf(apiFehler(new VerbotenFehler("Fremde Herkunft.")));
  const wer = absender(request);
  const anfrage = uploadAnfragen.pruefe(wer);
  if (!anfrage.erlaubt) return json(429, { fehler: "Zu viele Anfragen. Bitte kurz warten." }, { "Retry-After": String(anfrage.wartenSekunden) });
  // Wer schon oft daneben lag, bekommt dieselbe Absage – ohne Datenbank, ohne Unterschied.
  if (uploadFehlversuche.istErschoepft(wer)) return unbekannt();

  const angegeben = Number(request.headers.get("content-length"));
  if (Number.isFinite(angegeben) && angegeben > MAX_GROESSE) return json(413, { fehler: MELDUNG_GROESSE });

  try {
    const r = await loeseUploadAdresseEin(token, async () => {
      try {
        const inhalt = await leseBegrenzt(request.body, MAX_GROESSE);
        if (inhalt.length === 0) throw new EingabeFehler({ datei: "Kein Inhalt. Die Datei gehört in den Rumpf (curl -T datei …)." });
        return inhalt;
      } catch (fehler) {
        if (fehler instanceof ZuGrossFehler) throw new AnfrageZuGrossFehler(MELDUNG_GROESSE);
        throw fehler;
      }
    });
    return json(201, { daten: uploadErgebnisAus(r) });
  } catch (fehler) {
    if (fehler instanceof UploadAdresseUnbekanntFehler) {
      uploadFehlversuche.pruefe(wer);
      return unbekannt();
    }
    return mitKopf(apiFehler(fehler));
  }
}
