// Absender einer Anfrage für Begrenzungen (Anmeldung, Einladung, Upload-Adressen) – eine Regel für alle Wege.
//
// Annahme: Vor der App steht genau ein eigener Reverse-Proxy, der X-Forwarded-For um die Adresse ergänzt, von der er
// die Verbindung bekommt. Maßgeblich ist deshalb der LETZTE Eintrag: Alles davor kann der Client selbst mitschicken
// (ein gefälschter erster Eintrag würde sonst je Anfrage einen neuen Zähler bekommen). Ohne X-Forwarded-For gilt
// X-Real-IP, sonst „unbekannt“. Ohne Proxy sind beide Köpfe fälschbar; die Sperre je Konto gilt trotzdem.

export interface Koepfe {
  get(name: string): string | null;
}

export function absenderAus(h: Koepfe): string {
  const eintraege = (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const letzter = eintraege.at(-1);
  return (letzter || h.get("x-real-ip")?.trim() || "unbekannt").slice(0, 64);
}
