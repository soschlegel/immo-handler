// IBAN prüfen (ISO 13616): Länderkennung, Länge je Land, Prüfziffer nach Modulo 97. Reine Funktionen.

/** Längen der IBAN je Land (SEPA-Raum und Nachbarn; andere Länder: 15–34 Zeichen). */
const LAENGEN: Record<string, number> = {
  AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27,
  GB: 22, GI: 23, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27,
  MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, VA: 22,
};

export type IbanErgebnis = { ok: true; iban: string } | { ok: false; meldung: string };

/** Modulo 97 über die umgestellte IBAN (Buchstaben → Zahlen, A = 10 … Z = 35), stückweise ohne BigInt. */
function modulo97(iban: string): number {
  const umgestellt = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const zeichen of umgestellt) {
    const wert = /\d/.test(zeichen) ? zeichen : String(zeichen.charCodeAt(0) - 55);
    for (const ziffer of wert) rest = (rest * 10 + Number(ziffer)) % 97;
  }
  return rest;
}

/** Liest eine IBAN (Leerzeichen erlaubt, Groß-/Kleinschreibung egal) und gibt sie ohne Leerzeichen zurück. */
export function leseIban(eingabe: string): IbanErgebnis {
  const iban = eingabe.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) {
    return { ok: false, meldung: "Eine IBAN beginnt mit Länderkennung und Prüfziffer, z. B. DE12 …" };
  }
  const soll = LAENGEN[iban.slice(0, 2)];
  if (soll ? iban.length !== soll : iban.length < 15 || iban.length > 34) {
    return { ok: false, meldung: soll ? `Eine IBAN aus ${iban.slice(0, 2)} hat ${soll} Zeichen.` : "Die IBAN hat nicht die richtige Länge." };
  }
  if (modulo97(iban) !== 1) return { ok: false, meldung: "Die Prüfziffer der IBAN stimmt nicht. Bitte auf Tippfehler prüfen." };
  return { ok: true, iban };
}

/** Anzeige in Vierergruppen, z. B. „DE89 3704 0044 0532 0130 00“. */
export function formatiereIban(iban: string): string {
  return iban.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
}
