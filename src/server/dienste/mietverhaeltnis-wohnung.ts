// Was an der Einheit eines Mietverhältnisses zugeordnet ist (Paket „dokumente“): Der Reiter „Dokumente & Post“ zeigt sonst nur eigene
// Einträge; wer beim Zuordnen die Wohnung statt des Mieters gewählt hat, fände sie dort nicht. Die Zuordnung bleibt, wie sie ist.
//
// Regel: nur Einträge aus der Mietzeit (Datum zwischen Beginn und Ende, beide Tage eingeschlossen, deutsche Zeit). Post von davor und
// danach gehört meist zu einem anderen Mieter. Dokumente ohne Datum zeigt die Liste mit dem Vermerk „ohne Datum“: Nichts spricht gegen
// sie, und Weglassen sähe aus, als gäbe es sie nicht. Fotos der Einheit gehören zum Exposé und zählen hier so wenig wie an der Einheit.

import type { Prisma } from "@/generated/prisma/client";
import { plusTage, tagesbeginn } from "@/lib/datum";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, emailBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { NEUESTE_ZUERST } from "@/server/dokumente/eintrag";

const UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
/** Mehr zeigt der Verweis zur Einheit. */
const HOECHSTENS = 20;

export async function listeAnDerWohnung(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { wohnungId: true, beginn: true, ende: true } });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  const s = await ladeSicht(akteur);
  const { wohnungId, beginn, ende } = mv;
  const dokumente = undBereich<Prisma.DokumentWhereInput>(
    { wohnungId, kategorie: { not: "FOTO" }, OR: [{ datum: null }, { datum: { gte: beginn, ...(ende ? { lte: ende } : {}) } }] },
    dokumentBedingung(s),
  );
  const emails = undBereich<Prisma.EmailWhereInput>({ wohnungId, datum: { gte: tagesbeginn(beginn), ...(ende ? { lt: tagesbeginn(plusTage(ende, 1)) } : {}) } }, emailBedingung(s));
  const [dokumentZeilen, dokumentZahl, emailZeilen, emailZahl] = await Promise.all([
    db.dokument.findMany({ where: dokumente, select: { id: true, titel: true, kategorie: true, datum: true }, orderBy: [...NEUESTE_ZUERST], take: HOECHSTENS }),
    db.dokument.count({ where: dokumente }),
    db.email.findMany({ where: emails, select: { id: true, betreff: true, von: true, datum: true }, orderBy: [{ datum: "desc" }, { id: "asc" }], take: HOECHSTENS }),
    db.email.count({ where: emails }),
  ]);
  return { wohnungId, dokumente: dokumentZeilen, emails: emailZeilen, gesamt: dokumentZahl + emailZahl };
}
