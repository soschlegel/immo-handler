// Zweite Setup-Datei des Vitest-Projekts „datenbank“: Startet eine Abfrage, während auf derselben Verbindung noch eine läuft, scheitert der
// laufende Test (Issue #4). `pg` warnt dabei nur einmal je Prozess und erst ab der dritten Abfrage, ab pg 9 ist es ein Fehler; darum wird hier
// jede Überschneidung an `Client.query` festgestellt, nicht nur die Warnung.

import { Client } from "pg";
import { afterAll, afterEach } from "vitest";

const WARNUNG = "Calling client.query() when the client is already executing a query";

interface Innen {
  _activeQuery?: { text?: string } | null;
  _queryQueue?: unknown[];
}
const speicher = globalThis as unknown as { __gleichzeitigeAbfragen?: string[] };
const kurz = (text: unknown) => (typeof text === "string" ? text.replace(/\s+/g, " ").slice(0, 200) : "?");

if (!speicher.__gleichzeitigeAbfragen) {
  const funde: string[] = (speicher.__gleichzeitigeAbfragen = []);
  const query = Client.prototype.query as (...a: unknown[]) => unknown;
  Client.prototype.query = function (this: Client, ...a: unknown[]) {
    const innen = this as unknown as Innen;
    if (innen._activeQuery || innen._queryQueue?.length) funde.push(`„${kurz(typeof a[0] === "string" ? a[0] : (a[0] as { text?: string } | null)?.text)}“, während „${kurz(innen._activeQuery?.text)}“ lief`);
    return query.apply(this, a);
  } as typeof Client.prototype.query;
  // Falls pg seine inneren Felder umbenennt, bleibt die Warnung.
  process.on("warning", (w) => w.message.includes(WARNUNG) && funde.push(w.stack ?? w.message));
}

/** Gibt die bisher festgestellten Überschneidungen zurück und vergisst sie. */
export function nimmGleichzeitigeAbfragen(): string[] {
  return speicher.__gleichzeitigeAbfragen!.splice(0);
}

function pruefe() {
  const funde = nimmGleichzeitigeAbfragen();
  if (funde.length > 0) throw new Error(`${funde.length} Abfrage(n) gleichzeitig auf einer Verbindung (pg 9 lehnt das ab; in einer Transaktion nacheinander abfragen, siehe src/server/db-adapter.ts):\n${funde.slice(0, 3).join("\n")}`);
}
afterEach(pruefe);
afterAll(pruefe);
