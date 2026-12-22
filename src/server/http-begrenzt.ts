// Begrenztes Lesen von Anfrage- und Antwortrümpfen (Paket „pflege3“, vorher dreifach vorhanden): Eine angegebene
// Länge über der Grenze bricht sofort ab, sonst wird nur bis zur Grenze gelesen und dann abgebrochen. Welcher Fehler
// geworfen wird, bestimmt der Aufrufer (`zuGross`).

/** Liest einen Datenstrom bis höchstens `max` Bytes; darüber wirft er `zuGross()` (der Rest wird nicht gelesen). */
export async function leseStromBegrenzt(
  strom: ReadableStream<Uint8Array> | null,
  max: number,
  zuGross: () => Error,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!strom) return new Uint8Array(0);
  const leser = strom.getReader();
  const teile: Uint8Array[] = [];
  let laenge = 0;
  try {
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      laenge += value.byteLength;
      if (laenge > max) {
        await leser.cancel().catch(() => undefined);
        throw zuGross();
      }
      teile.push(value);
    }
  } finally {
    leser.releaseLock();
  }
  const ergebnis = new Uint8Array(laenge);
  let pos = 0;
  for (const t of teile) {
    ergebnis.set(t, pos);
    pos += t.byteLength;
  }
  return ergebnis;
}

/**
 * Rumpf einer Anfrage oder Antwort als UTF-8-Text, höchstens `max` Bytes: zuerst `content-length` (dann wird gar
 * nicht gelesen), danach begrenzt gelesen.
 */
export async function leseRumpfBegrenzt(
  quelle: { headers: Headers; body: ReadableStream<Uint8Array> | null },
  max: number,
  zuGross: () => Error,
): Promise<string> {
  const angegeben = Number(quelle.headers.get("content-length"));
  if (quelle.headers.has("content-length") && Number.isFinite(angegeben) && angegeben > max) {
    await quelle.body?.cancel().catch(() => undefined);
    throw zuGross();
  }
  return Buffer.from(await leseStromBegrenzt(quelle.body, max, zuGross)).toString("utf8");
}
