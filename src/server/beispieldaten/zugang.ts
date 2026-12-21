// Beispieldaten, Teil Zugang (Paket „zugang“): eine Person mit eingeschränkter Sicht, die für „Bernd Beispiel“ handelt
// (Bearbeiter; sieht nur die Musterstraße, an der Bernd zur Hälfte beteiligt ist). Legt nichts doppelt an. Anmelden in
// der Entwicklung über „Als Testperson anmelden“ mit derselben Adresse.

import type { Akteur } from "@/server/access/regeln";
import { TEST_PERSON_EMAIL } from "@/server/anmeldung/test-anmeldung";
import { db } from "@/server/db";
import { ladeEin } from "@/server/dienste/nutzer";

export async function legeBeispielZugangAn(a: Akteur): Promise<void> {
  if (await db.einladung.findUnique({ where: { email: TEST_PERSON_EMAIL }, select: { id: true } })) return;
  const bernd = await db.eigentuemer.findFirst({ where: { name: "Bernd Beispiel" }, select: { id: true } });
  if (!bernd) return;
  await ladeEin(a, { email: TEST_PERSON_EMAIL, rolle: "EDITOR", eingeschraenkt: true, eigentuemerIds: [bernd.id] });
}
