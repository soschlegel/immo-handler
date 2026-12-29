// Regeln für Adressen nach außen (Abruf einer Anzeige, Push-Dienste, SMTP; Paket „kauf2“, Schutz gegen Abrufe ins eigene Netz).
// Reine Funktionen ohne Netzzugriff.
//
// - Nur https, Port 443 (ohne Angabe), keine Zugangsdaten in der Adresse, Hostname mit Punkt; nie `localhost`,
//   `*.localhost`, `*.local`, `*.internal`, `*.lan`, `*.home.arpa`.
// - Jede Zieladresse (aus der Adresse selbst oder aus der Namensauflösung) muss eine öffentliche Unicast-Adresse sein.
//   IPv4 gesperrt: 0/8, 10/8, 100.64/10 (CGNAT), 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.88.99/24,
//   192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4 (Multicast), 240/4 (reserviert, mit Broadcast).
//   IPv6 erlaubt nur 2000::/3 (globale Unicast) ohne 2001::/23 (IETF, u. a. Teredo), 2001:db8::/32 (Doku) und 2002::/16
//   (6to4); alles andere gesperrt (::, ::1, fc00::/7, fe80::/10, fec0::/10, ff00::/8, 100::/64 …). Adressen mit
//   eingebetteter IPv4 (::ffff:a.b.c.d, ::a.b.c.d, 64:ff9b::/96) werden nach der eingebetteten IPv4 beurteilt.
// - Schreibweisen wie `0x7f.1`, `2130706433` oder `[::ffff:7f00:1]` normalisiert der URL-Parser bzw. `ipv6Gruppen`,
//   bevor geprüft wird.

import { isIP } from "node:net";

export const GESPERRTE_ENDUNGEN = [".localhost", ".local", ".internal", ".lan", ".home.arpa"];

export type AdressGrund = "ungueltig" | "nicht-https" | "port" | "zugangsdaten" | "host";

export function pruefeAdresse(text: string): { ok: true; url: URL; host: string } | { ok: false; grund: AdressGrund } {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, grund: "ungueltig" };
  }
  if (url.protocol !== "https:") return { ok: false, grund: "nicht-https" };
  if (url.username || url.password) return { ok: false, grund: "zugangsdaten" };
  if (url.port !== "" && url.port !== "443") return { ok: false, grund: "port" };
  const host = hostOhneKlammern(url.hostname).toLowerCase().replace(/\.$/, "");
  if (!host) return { ok: false, grund: "host" };
  const ip = isIP(host);
  if (ip) return ipErlaubt(host) ? { ok: true, url, host } : { ok: false, grund: "host" };
  if (host === "localhost" || !host.includes(".") || GESPERRTE_ENDUNGEN.some((e) => host.endsWith(e))) return { ok: false, grund: "host" };
  return { ok: true, url, host };
}

export function hostOhneKlammern(h: string): string {
  return h.startsWith("[") && h.endsWith("]") ? h.slice(1, -1) : h;
}

function v4Zahlen(ip: string): number[] | null {
  const teile = ip.split(".");
  if (teile.length !== 4 || teile.some((t) => !/^\d{1,3}$/.test(t) || Number(t) > 255)) return null;
  return teile.map(Number);
}

const V4_GESPERRT: [number[], number][] = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 88, 99, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 4],
  [[240, 0, 0, 0], 4],
];

function alsZahl(z: number[]): number {
  return ((z[0] << 24) >>> 0) + (z[1] << 16) + (z[2] << 8) + z[3];
}

export function ipv4Erlaubt(ip: string): boolean {
  const z = v4Zahlen(ip);
  if (!z) return false;
  const n = alsZahl(z);
  return !V4_GESPERRT.some(([netz, laenge]) => {
    const maske = laenge === 0 ? 0 : (0xffffffff << (32 - laenge)) >>> 0;
    return ((n & maske) >>> 0) === ((alsZahl(netz) & maske) >>> 0);
  });
}

/** IPv6-Text → 8 Gruppen à 16 Bit (auch mit `::` und eingebetteter IPv4); null bei ungültiger Schreibweise. */
export function ipv6Gruppen(ip: string): number[] | null {
  let text = ip.toLowerCase();
  const zone = text.indexOf("%");
  if (zone >= 0) text = text.slice(0, zone);
  let v4: number[] | null = null;
  const letzter = text.lastIndexOf(":");
  if (text.slice(letzter + 1).includes(".")) {
    v4 = v4Zahlen(text.slice(letzter + 1));
    if (!v4) return null;
    text = `${text.slice(0, letzter + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const doppelt = text.split("::");
  if (doppelt.length > 2) return null;
  const teil = (s: string) => (s === "" ? [] : s.split(":"));
  const vorn = teil(doppelt[0]);
  const hinten = doppelt.length === 2 ? teil(doppelt[1]) : [];
  const fehlend = 8 - vorn.length - hinten.length;
  if ((doppelt.length === 2 && fehlend < 1) || (doppelt.length === 1 && fehlend !== 0)) return null;
  const gruppen = [...vorn, ...Array(doppelt.length === 2 ? fehlend : 0).fill("0"), ...hinten];
  if (gruppen.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return gruppen.map((g) => parseInt(g, 16));
}

function v4Aus(g: number[], ab: number): string {
  return [g[ab] >> 8, g[ab] & 0xff, g[ab + 1] >> 8, g[ab + 1] & 0xff].join(".");
}

export function ipv6Erlaubt(ip: string): boolean {
  const g = ipv6Gruppen(ip);
  if (!g) return false;
  const nullBis = (n: number) => g.slice(0, n).every((x) => x === 0);
  // ::ffff:a.b.c.d (IPv4-mapped) und ::a.b.c.d (IPv4-kompatibel, veraltet; dazu :: und ::1)
  if (nullBis(5) && g[5] === 0xffff) return ipv4Erlaubt(v4Aus(g, 6));
  if (nullBis(6)) return g[6] !== 0 && ipv4Erlaubt(v4Aus(g, 6));
  // NAT64 64:ff9b::/96 → eingebettete IPv4
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return ipv4Erlaubt(v4Aus(g, 6));
  if ((g[0] & 0xe000) !== 0x2000) return false; // nur 2000::/3
  if (g[0] === 0x2001 && g[1] < 0x0200) return false; // 2001::/23 (IETF, Teredo)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // Doku
  if (g[0] === 0x2002) return false; // 6to4
  return true;
}

/** true, wenn die Adresse (IPv4 oder IPv6) öffentlich erreichbar sein soll. */
export function ipErlaubt(ip: string): boolean {
  const roh = hostOhneKlammern(ip);
  const art = isIP(roh.split("%")[0]);
  if (art === 4) return ipv4Erlaubt(roh);
  if (art === 6) return ipv6Erlaubt(roh);
  return false;
}
