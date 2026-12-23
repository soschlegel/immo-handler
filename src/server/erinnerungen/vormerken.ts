// Merker „Hinweise neu bestimmen“ (Paket „nachzug“): Ändert ein Administrator, was eine Person sieht (Eigentümer,
// Freigaben, eingeschränkt ja/nein, Rolle), setzt dieselbe Transaktion `User.hinweiseVorgemerktAm`. Beim nächsten
// Aufruf von „Was steht an“ oder der Glocke bestimmt `aktualisiereMeineErinnerungenVorgemerkt` die Hinweise der Person
// einmal mit dem Lauf des Workers für diese Person (ohne Versand) und löscht den Merker. Ohne Merker kein Abgleich
// beim Aufruf – auch nicht für Personen ohne jeden Anlass.
//
// Neue Konten tragen den Merker von Anfang an (Vorgabe der Spalte), damit „Was steht an“ schon beim ersten Aufruf
// gefüllt ist. Gibt es zur Adresse noch kein Konto, trifft das Setzen niemanden; das Konto entsteht dann mit Merker.

import type { Tx } from "@/server/db";

/** Merker für alle Konten mit dieser Adresse setzen (Groß-/Kleinschreibung egal), in der Transaktion des Aufrufers. */
export async function merkeHinweiseVor(tx: Tx, email: string, jetzt: Date = new Date()): Promise<void> {
  await tx.user.updateMany({ where: { email: { equals: email, mode: "insensitive" }, rolle: { not: "MIETER" } }, data: { hinweiseVorgemerktAm: jetzt } });
}
