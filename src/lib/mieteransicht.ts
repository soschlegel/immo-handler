// „Mieterbereich ansehen“ (Paket „mieteradresse“): Werte, die Proxy, Oberfläche und Dienst gemeinsam brauchen. Ablauf: src/server/mieteransicht.ts.

/** Gültigkeit des Links und, ab dem Einlösen, der Ansicht. */
export const ANSICHT_MINUTEN = 15;

/** Eigenes Cookie neben dem Sitzungs-Cookie, damit die Ansicht nie als Anmeldung zählt. */
export function ansichtCookieName(sicher: boolean): string {
  return sicher ? "__Secure-mieter-ansicht" : "mieter-ansicht";
}
