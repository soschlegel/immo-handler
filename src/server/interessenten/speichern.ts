// Stammdaten eines Interessenten schreiben (Paket „interessenten“), in der Transaktion des Dienstes, der Recht und Ort geprüft hat.

import { Prisma } from "@/generated/prisma/client";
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

/**
 * Leert einen Interessenten nach dem Vertragsschluss: Es bleiben Name, Stand, Verlauf und der Verweis auf das Mietverhältnis. Links mit
 * allen Eingaben verschwinden; mit `nachweiseBleiben` bleibt der Link abgewählter Nachweise ohne Eingaben, und die Vormerkung zum Löschen
 * besteht weiter.
 */
export async function leereInteressent(tx: Tx, id: string, nachweiseBleiben: boolean): Promise<void> {
  await tx.interessentLink.deleteMany({ where: { interessentId: id, ...(nachweiseBleiben ? { unterlagen: { none: {} } } : {}) } });
  if (nachweiseBleiben) await tx.interessentLink.updateMany({ where: { interessentId: id }, data: { angaben: Prisma.DbNull, angabenAm: null, einstellungen: {}, pinHash: null } });
  await tx.interessentPerson.updateMany({ where: { interessentId: id }, data: { anrede: null, geburtsdatum: null, anschrift: null, telefon: null, email: null } });
  await tx.interessent.update({
    where: { id },
    data: {
      ...{ iban: null, kontoinhaber: null, notfallName: null, notfallTelefon: null, notfallBeziehung: null },
      ...{ erwachsene: null, kinder: null, wunschtermine: null, besichtigungAm: null, besichtigungUm: null, notiz: null },
      pruefdatenGeloeschtAm: nachweiseBleiben ? null : new Date(),
      geprueftAm: new Date(),
      version: { increment: 1 },
    },
  });
}
