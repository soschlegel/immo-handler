import { EingabeFehler, ZugriffsFehler } from "./fehler";

/** Setzt einen Fehler in eine JSON-Antwort um: Zugriffsfehler mit ihrem Status, alles andere als 500. */
export function fehlerAntwort(fehler: unknown): Response {
  if (fehler instanceof EingabeFehler) {
    return Response.json({ fehler: fehler.message, felder: fehler.feldFehler }, { status: fehler.status });
  }
  if (fehler instanceof ZugriffsFehler) {
    return Response.json({ fehler: fehler.message }, { status: fehler.status });
  }
  console.error(fehler);
  return Response.json({ fehler: "Interner Fehler." }, { status: 500 });
}

/**
 * Umhüllt einen Route-Handler: geworfene Zugriffsfehler werden zu 401/403/404.
 *
 * export const GET = mitFehlerbehandlung(async (req) => { … });
 */
export function mitFehlerbehandlung<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (fehler) {
      return fehlerAntwort(fehler);
    }
  };
}
