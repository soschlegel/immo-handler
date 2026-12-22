// JSON-Rumpf einer Anfrage an REST (Paket „pflege3“): Länge vorab, dann begrenzt gelesen; zu groß oder kein JSON →
// EingabeFehler mit festen Texten (wie bisher).

import { EingabeFehler } from "@/server/access/fehler";
import { leseRumpfBegrenzt } from "@/server/http-begrenzt";

export async function leseJsonRumpf(request: Request, maxBytes: number): Promise<unknown> {
  const text = await leseRumpfBegrenzt(request, maxBytes, () => new EingabeFehler({ _: "Die Anfrage ist zu groß." }, "Die Anfrage ist zu groß."));
  try {
    return JSON.parse(text);
  } catch {
    throw new EingabeFehler({ _: "Ungültiges JSON." }, "Ungültiges JSON.");
  }
}
