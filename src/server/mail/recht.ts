// Recht an einer ausgehenden E-Mail (Paket „mailversand“): wie an ihrem Bezug, über den Sichtbaustein. Eine Testnachricht
// sehen nur, wer sie gesendet hat, und Administratoren; E-Mails an Interessenten nur Bearbeiter (wie Mietangebot und Vertragsentwurf selbst).

import type { Prisma } from "@/generated/prisma/client";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { ausgehendeMailBedingung, ladeSicht, undBereich, verlangeTreffer, type OrtRecht } from "@/server/access/sicht";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";

export const MAIL_UNBEKANNT = "Diese ausgehende E-Mail gibt es nicht.";

const eigeneTests = (akteur: Akteur): Prisma.AusgehendeMailWhereInput => ({ art: "TEST", erstelltVonId: akteur.nutzer.id });

export async function verlangeMail(akteur: Akteur, id: string, recht: OrtRecht): Promise<void> {
  const m = await db.ausgehendeMail.findUnique({ where: { id }, select: { art: true, erstelltVonId: true } });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  if (m.art === "TEST") {
    if (darfVerwalten(akteur) || m.erstelltVonId === akteur.nutzer.id) return;
    throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  }
  if (m.art === "INTERESSENT" && !darfSchreiben(akteur)) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  await verlangeTreffer(akteur, recht, (s, r) => db.ausgehendeMail.count({ where: undBereich({ id }, ausgehendeMailBedingung(s, r)) }), MAIL_UNBEKANNT);
}

/** Was die Person an ausgehenden E-Mails sieht. */
export async function sichtbareMails(akteur: Akteur, wo: Prisma.AusgehendeMailWhereInput): Promise<Prisma.AusgehendeMailWhereInput> {
  if (darfVerwalten(akteur)) return wo;
  const bezug = undBereich<Prisma.AusgehendeMailWhereInput>({ art: { notIn: darfSchreiben(akteur) ? ["TEST"] : ["TEST", "INTERESSENT"] } }, ausgehendeMailBedingung(await ladeSicht(akteur)));
  return { AND: [wo, { OR: [bezug, eigeneTests(akteur)] }] };
}
