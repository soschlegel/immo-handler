// Stammdaten eines Interessenten schreiben (Paket „interessenten“), in der Transaktion des Dienstes, der Recht und Ort geprüft hat.

import type { InteressentDaten } from "@/server/dienste/interessenten-schemata";
import type { Tx } from "@/server/db";

/** Felder am Interessenten selbst (ohne Personen). */
export function eigeneFelder(d: Omit<InteressentDaten, "notiz"> & { notiz?: string | null }) {
  const { erwachsene, kinder, notiz, iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung } = d;
  return { erwachsene, kinder, iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung, ...(notiz !== undefined ? { notiz } : {}) };
}

export async function speicherePersonen(tx: Tx, interessentId: string, personen: InteressentDaten["personen"]) {
  await tx.interessentPerson.deleteMany({ where: { interessentId } });
  await tx.interessentPerson.createMany({ data: personen.map((p, reihenfolge) => ({ ...p, interessentId, reihenfolge })) });
}
