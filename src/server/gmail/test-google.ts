// Schein-Server für Google (Token, Widerruf, Gmail-API) für Datenbank-Tests. Nur in *.test.ts verwenden.
// Versteht von der Gmail-Suche nur, was die App schickt: from/to/cc mit Adresse oder Domain, after:<sekunden>.

import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface ScheinAnhang {
  name: string;
  mime: string;
  inhalt: Buffer;
  /** eingebettetes Bild mit Content-ID (Signatur) */
  cid?: string;
}

export interface ScheinNachricht {
  id: string;
  von: string;
  an: string;
  cc?: string;
  betreff: string;
  datum: Date;
  text?: string;
  html?: string;
  anhaenge?: ScheinAnhang[];
}

export interface ScheinZustand {
  adresse: string;
  nachrichten: ScheinNachricht[];
  /** gültige Refresh-Tokens */
  refreshTokens: Set<string>;
  /** ausgegebene Codes → PKCE-Challenge */
  codes: Map<string, string>;
  widerrufen: string[];
  suchen: string[];
  abgerufen: string[];
  /** Token-Endpunkt: normal, invalid_grant, 500; Fehlertext darf das Token enthalten (Test fürs Verdecken) */
  tokenModus: "ok" | "invalid_grant" | "fehler500" | "fehler400-mit-token";
  widerrufModus: "ok" | "fehler";
  /** Seitengröße der Nachrichtenliste (klein, um das Blättern zu prüfen) */
  seitenGroesse: number;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function teil(mime: string, daten: Buffer, kopf: { name: string; value: string }[], filename = "", attachmentId?: string) {
  return {
    mimeType: mime,
    filename,
    headers: kopf,
    body: attachmentId ? { size: daten.length, attachmentId } : { size: daten.length, data: b64(daten) },
  };
}

export function alsGmail(n: ScheinNachricht) {
  const textTeile = [];
  if (n.text !== undefined) textTeile.push(teil("text/plain", Buffer.from(n.text), [{ name: "Content-Type", value: 'text/plain; charset="UTF-8"' }]));
  if (n.html !== undefined) textTeile.push(teil("text/html", Buffer.from(n.html), [{ name: "Content-Type", value: "text/html; charset=UTF-8" }]));
  const anhaenge = (n.anhaenge ?? []).map((a, i) =>
    teil(
      a.mime,
      a.inhalt,
      a.cid
        ? [
            { name: "Content-ID", value: `<${a.cid}>` },
            { name: "Content-Disposition", value: `inline; filename="${a.name}"` },
          ]
        : [{ name: "Content-Disposition", value: `attachment; filename="${a.name}"` }],
      a.name,
      `anh-${n.id}-${i}`,
    ),
  );
  return {
    id: n.id,
    threadId: `t-${n.id}`,
    internalDate: String(n.datum.getTime()),
    payload: {
      mimeType: "multipart/mixed",
      filename: "",
      headers: [
        { name: "From", value: n.von },
        { name: "To", value: n.an },
        ...(n.cc ? [{ name: "Cc", value: n.cc }] : []),
        { name: "Subject", value: n.betreff },
        { name: "Date", value: n.datum.toUTCString() },
        { name: "Message-ID", value: `<${n.id}@schein>` },
      ],
      body: { size: 0 },
      parts: [{ mimeType: "multipart/alternative", filename: "", headers: [], body: { size: 0 }, parts: textTeile }, ...anhaenge],
    },
  };
}

function adressenIn(text: string): string[] {
  return [...text.matchAll(/[^\s<>,"]+@[^\s<>,"]+/g)].map((m) => m[0].toLowerCase());
}

/** Passt eine Nachricht zur Suche (from/to/cc mit Adresse oder Domain, after)? */
export function passtZurSuche(n: ScheinNachricht, q: string): boolean {
  const after = /after:(\d+)/.exec(q);
  if (after && n.datum.getTime() / 1000 <= Number(after[1])) return false;
  const werte = [...q.matchAll(/(?:from|to|cc):"([^"]+)"/g)].map((m) => m[1].toLowerCase());
  const beteiligte = [...adressenIn(n.von), ...adressenIn(n.an), ...adressenIn(n.cc ?? "")];
  return beteiligte.some((a) => werte.some((w) => (w.includes("@") ? a === w : a.endsWith(`@${w}`))));
}

async function koerper(req: IncomingMessage): Promise<string> {
  const teile: Buffer[] = [];
  for await (const t of req) teile.push(t as Buffer);
  return Buffer.concat(teile).toString("utf8");
}

export async function starteScheinGoogle(adresse = "ich@gmail.test") {
  const z: ScheinZustand = {
    adresse,
    nachrichten: [],
    refreshTokens: new Set(),
    codes: new Map(),
    widerrufen: [],
    suchen: [],
    abgerufen: [],
    tokenModus: "ok",
    widerrufModus: "ok",
    seitenGroesse: 500,
  };
  let zaehler = 0;
  const zugriff = new Set<string>();

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const json = (status: number, daten: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(daten));
    };
    if (req.method === "POST" && url.pathname === "/token") {
      const f = new URLSearchParams(await koerper(req));
      if (z.tokenModus === "fehler500") return json(500, { error: "internal" });
      if (f.get("grant_type") === "authorization_code") {
        const challenge = z.codes.get(f.get("code") ?? "");
        z.codes.delete(f.get("code") ?? "");
        const verifier = f.get("code_verifier") ?? "";
        if (!challenge || createHash("sha256").update(verifier).digest("base64url") !== challenge) {
          return json(400, { error: "invalid_grant", error_description: "Bad code" });
        }
        const refresh = `1//refresh-${++zaehler}-geheim`;
        const access = `ya29.access-${zaehler}-geheim`;
        z.refreshTokens.add(refresh);
        zugriff.add(access);
        return json(200, { access_token: access, refresh_token: refresh, expires_in: 3600, scope: "https://www.googleapis.com/auth/gmail.readonly" });
      }
      const rt = f.get("refresh_token") ?? "";
      if (z.tokenModus === "fehler400-mit-token") return json(400, { error: "unauthorized_client", error_description: `token ${rt} kaputt` });
      if (z.tokenModus === "invalid_grant" || !z.refreshTokens.has(rt)) {
        return json(400, { error: "invalid_grant", error_description: `Token has been expired or revoked: ${rt}` });
      }
      const access = `ya29.access-${++zaehler}-geheim`;
      zugriff.add(access);
      return json(200, { access_token: access, expires_in: 3600 });
    }
    if (req.method === "POST" && url.pathname === "/revoke") {
      const token = new URLSearchParams(await koerper(req)).get("token") ?? "";
      if (z.widerrufModus === "fehler") return json(503, { error: `nicht verfügbar für ${token}` });
      z.widerrufen.push(token);
      z.refreshTokens.delete(token);
      return json(200, {});
    }
    const pfad = url.pathname.replace(/^\/gmail\/v1\/users\/me\//, "");
    if (url.pathname.startsWith("/gmail/v1/users/me/")) {
      const auth = req.headers.authorization ?? "";
      if (!zugriff.has(auth.replace(/^Bearer /, ""))) return json(401, { error: { code: 401, message: "Invalid Credentials", status: "UNAUTHENTICATED" } });
      if (pfad === "profile") return json(200, { emailAddress: z.adresse });
      if (pfad === "messages") {
        const q = url.searchParams.get("q") ?? "";
        z.suchen.push(q);
        const treffer = z.nachrichten.filter((n) => passtZurSuche(n, q)).sort((a, b) => b.datum.getTime() - a.datum.getTime());
        const ab = Number(url.searchParams.get("pageToken") ?? 0);
        const seite = treffer.slice(ab, ab + z.seitenGroesse);
        const weiter = ab + z.seitenGroesse < treffer.length ? String(ab + z.seitenGroesse) : undefined;
        return json(200, { messages: seite.map((n) => ({ id: n.id, threadId: `t-${n.id}` })), nextPageToken: weiter, resultSizeEstimate: treffer.length });
      }
      const anhang = /^messages\/([^/]+)\/attachments\/anh-(.+)-(\d+)$/.exec(pfad);
      if (anhang) {
        const n = z.nachrichten.find((x) => x.id === anhang[1]);
        const a = n?.anhaenge?.[Number(anhang[3])];
        if (!a) return json(404, { error: { message: "Not Found" } });
        return json(200, { size: a.inhalt.length, data: b64(a.inhalt) });
      }
      const nachricht = /^messages\/([^/?]+)$/.exec(pfad);
      if (nachricht) {
        const n = z.nachrichten.find((x) => x.id === nachricht[1]);
        if (!n) return json(404, { error: { message: "Not Found" } });
        z.abgerufen.push(n.id);
        return json(200, alsGmail(n));
      }
    }
    json(404, { error: "unbekannt" });
  });
  await new Promise<void>((fertig) => server.listen(0, "127.0.0.1", fertig));
  const basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  /** Simuliert die Zustimmung: gibt einen Code für eine Challenge aus. */
  const zustimmen = (challenge: string) => {
    const code = `code-${++zaehler}`;
    z.codes.set(code, challenge);
    return code;
  };
  const schliessen = () => new Promise<void>((fertig) => server.close(() => fertig()));
  return { basis, zustand: z, zustimmen, schliessen };
}
