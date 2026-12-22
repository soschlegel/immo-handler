// Eine einzelne HTTPS-Anfrage an genau eine geprüfte IP-Adresse (Paket „kauf2“, Abruf einer Anzeige). Der Hostname
// geht als SNI und Host-Kopf mit (Zertifikat wird gegen ihn geprüft), aufgelöst wird er hier nie: `lookup` liefert
// immer die übergebene, vorher geprüfte Adresse (kein zweites Auflösen, DNS-Rebinding ausgeschlossen). Kein Agent
// (keine wiederverwendeten Verbindungen), keine Weiterleitungen (folgt der Aufrufer selbst), Zeit- und Größenlimit,
// keine Kompression. Tests geben die Anfragefunktion von `node:http` und einen lokalen Server hinein.

import type { IncomingHttpHeaders, RequestOptions } from "node:http";
import { request as httpsAnfrage } from "node:https";
import type { LookupFunction } from "node:net";

export interface Ziel {
  ip: string;
  familie: 4 | 6;
  host: string;
  port: number;
  /** Pfad mit Abfrage, z. B. „/expose/123?x=1“ */
  pfad: string;
}

export interface TransportOptionen {
  zeitlimitMs: number;
  maxBytes: number;
  kopf: Record<string, string>;
  /** Paket „erinnerungen“ (Web Push): POST mit Rumpf; ohne Angabe GET ohne Rumpf. */
  methode?: "GET" | "POST";
  rumpf?: Buffer;
}

export interface Antwort {
  status: number;
  kopf: IncomingHttpHeaders;
  inhalt: Buffer;
}

export class TransportFehler extends Error {
  constructor(readonly grund: "zeit" | "gross" | "netz") {
    super(grund === "zeit" ? "Zeitlimit überschritten." : grund === "gross" ? "Antwort zu groß." : "Verbindung gescheitert.");
  }
}

export type Transport = (ziel: Ziel, o: TransportOptionen) => Promise<Antwort>;

type Anfrage = (o: RequestOptions, cb: (res: import("node:http").IncomingMessage) => void) => import("node:http").ClientRequest;

export function erzeugeTransport(anfrage: Anfrage = httpsAnfrage as unknown as Anfrage): Transport {
  return (ziel, o) =>
    new Promise<Antwort>((ok, fehler) => {
      let fertig = false;
      const ende = (e: Error | null, a?: Antwort) => {
        if (fertig) return;
        fertig = true;
        clearTimeout(uhr);
        if (e) fehler(e);
        else ok(a!);
      };
      const lookup = ((_host: string, opts: { all?: boolean }, cb: (...args: unknown[]) => void) => {
        if (opts?.all) cb(null, [{ address: ziel.ip, family: ziel.familie }]);
        else cb(null, ziel.ip, ziel.familie);
      }) as unknown as LookupFunction;
      const req = anfrage(
        {
          hostname: ziel.host,
          port: ziel.port,
          path: ziel.pfad,
          method: o.methode ?? "GET",
          headers: { ...o.kopf, host: ziel.host, "accept-encoding": "identity", connection: "close" },
          lookup,
          family: ziel.familie,
          agent: false,
        },
        (res) => {
          const laenge = Number(res.headers["content-length"] ?? "0");
          if (Number.isFinite(laenge) && laenge > o.maxBytes) {
            ende(new TransportFehler("gross"));
            res.destroy();
            req.destroy();
            return;
          }
          const teile: Buffer[] = [];
          let summe = 0;
          res.on("data", (c: Buffer) => {
            summe += c.length;
            if (summe > o.maxBytes) {
              ende(new TransportFehler("gross"));
              res.destroy();
              req.destroy();
              return;
            }
            teile.push(c);
          });
          res.on("end", () => ende(null, { status: res.statusCode ?? 0, kopf: res.headers, inhalt: Buffer.concat(teile) }));
          res.on("error", () => ende(new TransportFehler("netz")));
          res.on("aborted", () => ende(new TransportFehler("netz")));
        },
      );
      const uhr = setTimeout(() => {
        ende(new TransportFehler("zeit"));
        req.destroy();
      }, o.zeitlimitMs);
      req.on("error", () => ende(new TransportFehler("netz")));
      req.end(o.rumpf);
    });
}
