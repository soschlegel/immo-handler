// Prisma-Adapter für PostgreSQL, der in einer Transaktion immer nur eine Abfrage zur Zeit stellt (Issue #4).
//
// Eine Transaktion hat genau eine Verbindung. Prisma lädt aber mehrere Beziehungen einer Ebene (`select`/`include` mit zwei Geschwistern)
// intern mit `Promise.all`, auch in einer Transaktion. `pg` reiht das heute ein und warnt; ab pg 9 ist es ein Fehler. Das Einreihen übernimmt
// darum diese Datei: Reihenfolge und Ergebnis bleiben gleich, und kein Dienst muss seine Abfragen dafür zerlegen. Außerhalb einer
// Transaktion nimmt jede Abfrage eine eigene Verbindung aus dem Pool; dort bleibt alles gleichzeitig.

import { PrismaPg } from "@prisma/adapter-pg";

type Verbindung = Awaited<ReturnType<PrismaPg["connect"]>>;
type Transaktion = Awaited<ReturnType<Verbindung["startTransaction"]>>;

function nacheinander(tx: Transaktion): Transaktion {
  let letzte: Promise<unknown> = Promise.resolve();
  const reihe =
    <E, A>(stelle: (abfrage: A) => Promise<E>) =>
    (abfrage: A): Promise<E> => {
      const ergebnis = letzte.then(() => stelle(abfrage));
      // Ein Fehler gehört nur zu seiner Abfrage; die nächste wird trotzdem gestellt (sie muss z. B. ROLLBACK sein können).
      letzte = ergebnis.catch(() => undefined);
      return ergebnis;
    };
  // Auch BEGIN-Folgen, Savepoints, COMMIT und ROLLBACK gehen über diese beiden.
  tx.queryRaw = reihe(tx.queryRaw.bind(tx));
  tx.executeRaw = reihe(tx.executeRaw.bind(tx));
  return tx;
}

/** Wie `PrismaPg`; in einer Transaktion laufen die Abfragen nacheinander. Jeder Prisma-Client der App nutzt diesen Adapter. */
export class PgAdapter extends PrismaPg {
  override async connect(): Promise<Verbindung> {
    const verbindung = await super.connect();
    const starte = verbindung.startTransaction.bind(verbindung);
    verbindung.startTransaction = async (isolation) => nacheinander(await starte(isolation));
    return verbindung;
  }
}
