// Telefonnummern vergleichen und wählen (Paket „kontakte“). Reine Funktionen.

/** Ziffern einer Nummer in Inlandsform: „+49 (0)171 / 555-12“ und „0049171 55512“ → „017155512“. */
export function telefonZiffern(nummer: string): string {
  const roh = nummer.trim().replace(/\(0\)/g, "");
  const ziffern = roh.replace(/\D/g, "");
  if (roh.startsWith("+49")) return `0${ziffern.slice(2)}`;
  if (roh.startsWith("+")) return `00${ziffern}`;
  return ziffern.startsWith("0049") ? `0${ziffern.slice(4)}` : ziffern;
}

/** Schlüssel für „gleiche Nummer“; unter sechs Ziffern (Durchwahl, Notruf) kein Vergleich. */
export function telefonSchluessel(nummer: string | null | undefined): string | null {
  const z = telefonZiffern(nummer ?? "");
  return z.length >= 6 ? z : null;
}

export function telefonHref(nummer: string): string {
  return `tel:${nummer.replace(/\(0\)/g, "").replace(/[^\d+]/g, "")}`;
}
