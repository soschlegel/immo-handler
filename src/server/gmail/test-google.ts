// Schein-Server für Google (Token, Widerruf, Gmail-API) für Datenbank-Tests. Nur in *.test.ts verwenden.
// Versteht von der Gmail-Suche nur, was die App schickt: from/to/cc mit Adresse oder Domain, after:<sekunden>.

import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface ScheinAnhang {
  name: string;
  mime: string;
  inhalt: Buffer;
  /** eingebettetes Bild mit Content-ID und „inline“ (Signatur wie bei Gmail/Apple Mail) */
  cid?: string;
  /**
   * Wie Outlook/Exchange und zitierende Antworten: Content-ID, aber `Content-Disposition: attachment`; das Bild liegt
   * in multipart/related beim HTML-Teil, der es mit `cid:` anzeigt (Name meist image001.png).
   */
  outlookCid?: string;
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
  /** Code-Tausch: normal, ohne gmail.readonly im Scope, ohne Refresh-Token, Client oder Weiterleitungs-URI abgelehnt */
  codeModus: "ok" | "ohne-scope" | "ohne-refresh" | "invalid_client" | "redirect_uri_mismatch";
  /** Profil: normal oder Gmail API im Projekt nicht aktiviert (403 wie bei Google) */
  profilModus: "ok" | "api-aus";
  /** So viele der nächsten Anfragen an die Gmail-API (nach dem Profil) mit 403 ablehnen: Ratenbegrenzung oder Tagesgrenze */
  begrenzt: number;
  begrenzungsArt: "minute" | "tag";
  /** So viele Anfragen an die Gmail-API (ohne Profil) gehen durch, bevor die Begrenzung greift */
  begrenztNach: number;
  /** Zähler der Anfragen an die Gmail-API (ohne Profil) */
  gmailAnfragen: number;
  /** Pausen, die der Takt eingelegt hätte (Tests warten nicht wirklich) */
  gewartet: number[];
  /** Seitengröße der Nachrichtenliste (klein, um das Blättern zu prüfen) */
  seitenGroesse: number;
  /** Nachrichten, die die Suche liefert, deren Abruf aber 404 ergibt (wie gelöschte oder verschobene Mails) */
  nichtLesbar: Set<string>;
  /** Nachrichten, deren Anhänge beim Abruf 404 ergeben */
  anhangNichtLesbar: Set<string>;
  /** Seitenmarken, die Google einmal nicht (mehr) annimmt: 400 „Invalid pageToken“ */
  ungueltigeSeiten: Set<string>;
  /** Paket „mailversand“: weitere Scopes, die der Mensch beim nächsten Verbinden erteilt (gmail.readonly kommt immer dazu) */
  erteilt: string[];
  /** Scopes je Refresh-Token; ohne Eintrag nur gmail.readonly */
  scopes: Map<string, string[]>;
  /** gesendete Nachrichten, wie sie ankamen */
  gesendet: { raw: string; threadId: string | null; weg: "json" | "upload" }[];
  /** messages.send: normal, 500 vor dem Annehmen, angenommen ohne lesbare Antwort bzw. mit Abbruch, abgelehnt */
  sendeModus: "ok" | "fehler500" | "kein-json" | "abbruch" | "abgelehnt";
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
  const liste = n.anhaenge ?? [];
  const outlook = liste.filter((a) => a.outlookCid);
  let html = n.html;
  if (outlook.length > 0) html = `${html ?? `<p>${n.text ?? ""}</p>`}${outlook.map((a) => `<img src="cid:${a.outlookCid}">`).join("")}`;
  const textTeile = [];
  if (n.text !== undefined) textTeile.push(teil("text/plain", Buffer.from(n.text), [{ name: "Content-Type", value: 'text/plain; charset="UTF-8"' }]));
  if (html !== undefined) textTeile.push(teil("text/html", Buffer.from(html), [{ name: "Content-Type", value: "text/html; charset=UTF-8" }]));
  const kopfVon = (a: ScheinAnhang) =>
    a.outlookCid
      ? [
          { name: "Content-ID", value: `<${a.outlookCid}>` },
          { name: "Content-Disposition", value: `attachment; filename="${a.name}"; size=${a.inhalt.length}` },
        ]
      : a.cid
        ? [
            { name: "Content-ID", value: `<${a.cid}>` },
            { name: "Content-Disposition", value: `inline; filename="${a.name}"` },
          ]
        : [{ name: "Content-Disposition", value: `attachment; filename="${a.name}"` }];
  const alsTeil = (a: ScheinAnhang) => teil(a.mime, a.inhalt, kopfVon(a), a.name, `anh-${n.id}-${liste.indexOf(a)}`);
  const alternative = { mimeType: "multipart/alternative", filename: "", headers: [], body: { size: 0 }, parts: textTeile };
  const textBlock =
    outlook.length > 0
      ? { mimeType: "multipart/related", filename: "", headers: [], body: { size: 0 }, parts: [alternative, ...outlook.map(alsTeil)] }
      : alternative;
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
      parts: [textBlock, ...liste.filter((a) => !a.outlookCid).map(alsTeil)],
    },
  };
}

function adressenIn(text: string): string[] {
  return [...text.matchAll(/[^\s<>,"]+@[^\s<>,"]+/g)].map((m) => m[0].toLowerCase());
}

/** Passt eine Nachricht zur Suche (from/to/cc mit Adresse oder Domain, after)? Eine Domain trifft wie bei Gmail auch Subdomains. */
export function passtZurSuche(n: ScheinNachricht, q: string): boolean {
  const after = /after:(\d+)/.exec(q);
  if (after && n.datum.getTime() / 1000 <= Number(after[1])) return false;
  const werte = [...q.matchAll(/(?:from|to|cc):"([^"]+)"/g)].map((m) => m[1].toLowerCase());
  const beteiligte = [...adressenIn(n.von), ...adressenIn(n.an), ...adressenIn(n.cc ?? "")];
  return beteiligte.some((a) => werte.some((w) => (w.includes("@") ? a === w : a.endsWith(`@${w}`) || a.endsWith(`.${w}`))));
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
    codeModus: "ok",
    profilModus: "ok",
    begrenzt: 0,
    begrenzungsArt: "minute",
    begrenztNach: 0,
    gmailAnfragen: 0,
    gewartet: [],
    seitenGroesse: 500,
    nichtLesbar: new Set(),
    anhangNichtLesbar: new Set(),
    ungueltigeSeiten: new Set(),
    erteilt: [],
    scopes: new Map(),
    gesendet: [],
    sendeModus: "ok",
  };
  let zaehler = 0;
  const zugriff = new Set<string>();
  const LESEN = "https://www.googleapis.com/auth/gmail.readonly";
  const SENDEN = "https://www.googleapis.com/auth/gmail.send";
  const sendeZugriff = new Set<string>();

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
        if (z.codeModus === "invalid_client") return json(401, { error: "invalid_client", error_description: "The OAuth client was not found." });
        if (z.codeModus === "redirect_uri_mismatch") return json(400, { error: "redirect_uri_mismatch", error_description: "Bad Request" });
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
        const scope = z.codeModus === "ohne-scope" ? "openid" : [LESEN, ...z.erteilt].join(" ");
        z.scopes.set(refresh, scope.split(" "));
        return json(200, { access_token: access, ...(z.codeModus === "ohne-refresh" ? {} : { refresh_token: refresh }), expires_in: 3600, scope });
      }
      const rt = f.get("refresh_token") ?? "";
      if (z.tokenModus === "fehler400-mit-token") return json(400, { error: "unauthorized_client", error_description: `token ${rt} kaputt` });
      if (z.tokenModus === "invalid_grant" || !z.refreshTokens.has(rt)) {
        return json(400, { error: "invalid_grant", error_description: `Token has been expired or revoked: ${rt}` });
      }
      const access = `ya29.access-${++zaehler}-geheim`;
      zugriff.add(access);
      const scopes = z.scopes.get(rt) ?? [LESEN];
      if (scopes.includes(SENDEN)) sendeZugriff.add(access);
      return json(200, { access_token: access, expires_in: 3600, scope: scopes.join(" ") });
    }
    if (req.method === "POST" && url.pathname === "/revoke") {
      const token = new URLSearchParams(await koerper(req)).get("token") ?? "";
      if (z.widerrufModus === "fehler") return json(503, { error: `nicht verfügbar für ${token}` });
      z.widerrufen.push(token);
      z.refreshTokens.delete(token);
      return json(200, {});
    }
    if (req.method === "POST" && /^\/(upload\/)?gmail\/v1\/users\/me\/messages\/send$/.test(url.pathname)) {
      const rumpf = await koerper(req);
      const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      if (!zugriff.has(token)) return json(401, { error: { code: 401, message: "Invalid Credentials", status: "UNAUTHENTICATED" } });
      if (!sendeZugriff.has(token)) {
        return json(403, { error: { code: 403, message: "Request had insufficient authentication scopes.", errors: [{ reason: "insufficientPermissions" }], status: "PERMISSION_DENIED" } });
      }
      if (/"threadId":"weg"/.test(rumpf)) return json(404, { error: { code: 404, message: "Requested entity was not found.", status: "NOT_FOUND" } });
      if (z.sendeModus === "fehler500") return json(500, { error: { code: 500, message: "Backend Error" } });
      if (z.sendeModus === "abgelehnt") return json(400, { error: { code: 400, message: "Invalid To header", status: "INVALID_ARGUMENT" } });
      if (url.pathname.startsWith("/upload/")) {
        const grenze = /boundary=(\S+)/.exec(req.headers["content-type"] ?? "")?.[1] ?? "?";
        const teile = rumpf.split(`--${grenze}`).slice(1, -1).map((t) => t.slice(t.indexOf("\r\n\r\n") + 4).replace(/\r\n$/, ""));
        z.gesendet.push({ raw: teile[1], threadId: (JSON.parse(teile[0]) as { threadId?: string }).threadId ?? null, weg: "upload" });
      } else {
        const j = JSON.parse(rumpf) as { raw: string; threadId?: string };
        z.gesendet.push({ raw: Buffer.from(j.raw, "base64url").toString("latin1"), threadId: j.threadId ?? null, weg: "json" });
      }
      if (z.sendeModus === "abbruch") return req.socket.destroy();
      if (z.sendeModus === "kein-json") return res.writeHead(200).end("<html>");
      return json(200, { id: `gesendet-${z.gesendet.length}`, threadId: z.gesendet.at(-1)!.threadId ?? "neu", labelIds: ["SENT"] });
    }
    const pfad = url.pathname.replace(/^\/gmail\/v1\/users\/me\//, "");
    if (url.pathname.startsWith("/gmail/v1/users/me/")) {
      const auth = req.headers.authorization ?? "";
      if (!zugriff.has(auth.replace(/^Bearer /, ""))) return json(401, { error: { code: 401, message: "Invalid Credentials", status: "UNAUTHENTICATED" } });
      if (pfad !== "profile") z.gmailAnfragen++;
      if (pfad !== "profile" && z.begrenzt > 0 && z.gmailAnfragen > z.begrenztNach) {
        z.begrenzt--;
        const grund = z.begrenzungsArt === "tag" ? "dailyLimitExceeded" : "rateLimitExceeded";
        res.writeHead(403, { "content-type": "application/json", "retry-after": "3" });
        return res.end(
          JSON.stringify({
            error: {
              code: 403,
              message: "Quota exceeded for quota metric 'Total Query Cost' and limit 'Units per minute per user'",
              errors: [{ message: "Quota exceeded", domain: "usageLimits", reason: grund }],
              status: "PERMISSION_DENIED",
            },
          }),
        );
      }
      if (pfad === "profile" && z.profilModus === "api-aus") {
        return json(403, {
          error: {
            code: 403,
            message: "Gmail API has not been used in project 123 before or it is disabled.",
            errors: [{ message: "Gmail API has not been used", domain: "usageLimits", reason: "accessNotConfigured" }],
            status: "PERMISSION_DENIED",
            details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", domain: "googleapis.com" }],
          },
        });
      }
      if (pfad === "profile") return json(200, { emailAddress: z.adresse });
      if (pfad === "messages") {
        const q = url.searchParams.get("q") ?? "";
        z.suchen.push(q);
        const treffer = z.nachrichten.filter((n) => passtZurSuche(n, q)).sort((a, b) => b.datum.getTime() - a.datum.getTime());
        const marke = url.searchParams.get("pageToken");
        if (marke !== null && (z.ungueltigeSeiten.delete(marke) || !/^\d+$/.test(marke))) {
          return json(400, { error: { code: 400, message: "Invalid pageToken", status: "INVALID_ARGUMENT" } });
        }
        const ab = Number(marke ?? 0);
        const seite = treffer.slice(ab, ab + z.seitenGroesse);
        const weiter = ab + z.seitenGroesse < treffer.length ? String(ab + z.seitenGroesse) : undefined;
        return json(200, { messages: seite.map((n) => ({ id: n.id, threadId: `t-${n.id}` })), nextPageToken: weiter, resultSizeEstimate: treffer.length });
      }
      const anhang = /^messages\/([^/]+)\/attachments\/anh-(.+)-(\d+)$/.exec(pfad);
      if (anhang) {
        const n = z.nachrichten.find((x) => x.id === anhang[1]);
        const a = n?.anhaenge?.[Number(anhang[3])];
        if (!a || z.anhangNichtLesbar.has(anhang[1])) return json(404, { error: { code: 404, message: "Requested entity was not found.", status: "NOT_FOUND" } });
        return json(200, { size: a.inhalt.length, data: b64(a.inhalt) });
      }
      const nachricht = /^messages\/([^/?]+)$/.exec(pfad);
      if (nachricht) {
        const n = z.nachrichten.find((x) => x.id === nachricht[1]);
        if (!n || z.nichtLesbar.has(n.id)) return json(404, { error: { code: 404, message: "Requested entity was not found.", status: "NOT_FOUND" } });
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
