import { db, type Tx } from "@/server/db";

/**
 * Mehrere unabhängige Abfragen über `client`: mit dem gemeinsamen `db` gleichzeitig (je eine Verbindung aus dem Pool), mit einem `tx`
 * nacheinander (eine Transaktion hat nur eine Verbindung). Für Funktionen, die beides annehmen; `Promise.all` über einen `tx` lehnt
 * abfragen.test.ts ab.
 */
export async function ladeZusammen<T extends readonly unknown[]>(client: Tx | typeof db, abfragen: readonly [...{ [K in keyof T]: () => Promise<T[K]> }]): Promise<T> {
  const liste = abfragen as readonly (() => Promise<unknown>)[];
  if (client === db) return (await Promise.all(liste.map((frage) => frage()))) as unknown as T;
  const ergebnisse: unknown[] = [];
  for (const frage of liste) ergebnisse.push(await frage());
  return ergebnisse as unknown as T;
}
