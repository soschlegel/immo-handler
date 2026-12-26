// Recht an einer ausgehenden E-Mail (Paket „mailversand“): wie an ihrem Bezug, über den Sichtbaustein. Testnachrichten gehören den Administratoren.

import type { Prisma } from "@/generated/prisma/client";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { ausgehendeMailBedingung, ladeSicht, undBereich, verlangeTreffer, type OrtRecht } from "@/server/access/sicht";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";

export const MAIL_UNBEKANNT = "Diese ausgehende E-Mail gibt es nicht.";

const ohneTest = (akteur: Akteur): Prisma.AusgehendeMailWhereInput => (darfVerwalten(akteur) ? {} : { art: { not: "TEST" } });

export async function verlangeMail(akteur: Akteur, id: string, recht: OrtRecht): Promise<void> {
  if ((await db.ausgehendeMail.count({ where: { AND: [{ id }, ohneTest(akteur)] } })) === 0) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  await verlangeTreffer(akteur, recht, (s, r) => db.ausgehendeMail.count({ where: undBereich({ id }, ausgehendeMailBedingung(s, r)) }), MAIL_UNBEKANNT);
}

/** Was die Person an ausgehenden E-Mails sieht. */
export async function sichtbareMails(akteur: Akteur, wo: Prisma.AusgehendeMailWhereInput): Promise<Prisma.AusgehendeMailWhereInput> {
  return undBereich<Prisma.AusgehendeMailWhereInput>({ AND: [wo, ohneTest(akteur)] }, ausgehendeMailBedingung(await ladeSicht(akteur)));
}
