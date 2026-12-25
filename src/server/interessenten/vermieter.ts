// Verantwortlicher im öffentlichen Formular (Paket „interessenten“): die Vermieter der Einheit laut `vermieterDerEinheit`. Alle müssen
// Name und Anschrift haben, sonst gibt es keinen Link.

import type { VermieterDerEinheit } from "@/server/eigentum/wirksam";

export function vermieterVollstaendig(v: VermieterDerEinheit): boolean {
  return v.vermieter.length > 0 && v.vermieter.every((x) => x.name.trim() !== "" && x.anschrift.trim() !== "");
}

export function verantwortliche(v: VermieterDerEinheit): { name: string; anschrift: string; kontakt: string | null }[] {
  return v.vermieter.map((x) => ({
    name: x.vertretenDurch ? `${x.name}, vertreten durch ${x.vertretenDurch}` : x.name,
    anschrift: x.anschrift,
    kontakt: [x.telefon && `Telefon ${x.telefon}`, x.email && `E-Mail ${x.email}`].filter(Boolean).join(", ") || null,
  }));
}
