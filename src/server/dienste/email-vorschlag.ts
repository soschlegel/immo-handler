// Wahrscheinlichster Ort einer E-Mail für den Dialog „Zuordnen“ (Paket „dokumente“), aus Absender bzw. Empfängern. Nur lesen: Zuordnen
// bleibt `ordneEmailZu`. Genannt werden nur Orte im Bereich der Person mit Änderungsrecht – dieselben Daten, mit denen auch der Abruf
// für sie zuordnet (`ladeZuordnungsDaten`; unbestätigte Adressen anderer Personen zählen nicht).

import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { emailBedingung, ladeSicht, undBereich, verlangeTreffer } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeZuordnungsDaten } from "@/server/gmail/adressen";
import { leseAdressliste } from "@/server/gmail/nachricht";
import { schlageOrteVor, type MailOrtsVorschlag } from "@/server/gmail/vorschlag";

const UNBEKANNT = "Diese E-Mail gibt es nicht.";

export async function ortsVorschlaegeFuerEmail(akteur: Akteur, id: string): Promise<MailOrtsVorschlag[]> {
  verlangeSchreiben(akteur);
  await verlangeTreffer(akteur, "aendern", (s, r) => db.email.count({ where: undBereich({ id }, emailBedingung(s, r)) }), UNBEKANNT);
  const e = await db.email.findUnique({ where: { id }, select: { vonAdresse: true, an: true, cc: true, datum: true } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  const adressen = (kopf: string) => leseAdressliste(kopf).map((a) => a.adresse);
  return schlageOrteVor({ vonAdresse: e.vonAdresse, an: adressen(e.an), cc: adressen(e.cc), datum: e.datum }, await ladeZuordnungsDaten(await ladeSicht(akteur)));
}
