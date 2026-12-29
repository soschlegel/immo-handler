// Beispieldaten, Teil „schreiben“: Der ausgezogene Vormieter im Kastanienhof (Jonas Wechsel, Ende 31.03. des
// Abrechnungsjahrs) bekommt eine Anschrift nach Auszug; Schreiben an ihn gehen danach dorthin. Alles erfunden.
// Mehrfach aufrufbar: Ist die Anschrift schon eingetragen (oder fehlt der Vormieter), passiert nichts.

import { datumZuEingabe } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { aendereMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export async function legeSchreibenBeispieleAn(a: Akteur): Promise<void> {
  const mv = await db.mietverhaeltnis.findFirst({
    where: { mieter: { some: { name: "Jonas Wechsel" } }, ende: { not: null } },
    include: { mieter: { orderBy: MIETER_REIHENFOLGE } },
  });
  if (!mv || mv.anschriftNachAuszugStrasse) return;
  await aendereMietverhaeltnis(a, mv.id, String(mv.version), {
    beginn: datumZuEingabe(mv.beginn),
    ende: datumZuEingabe(mv.ende),
    kaltmiete: String(mv.kaltmieteCent / 100).replace(".", ","),
    nebenkostenVorauszahlung: mv.nebenkostenVorauszahlungCent === null ? "" : String(mv.nebenkostenVorauszahlungCent / 100).replace(".", ","),
    kaution: mv.kautionCent === null ? "" : String(mv.kautionCent / 100).replace(".", ","),
    notiz: mv.notiz ?? "",
    anschriftNachAuszugStrasse: "Birkenstraße 4",
    anschriftNachAuszugPlz: "04317",
    anschriftNachAuszugOrt: "Leipzig",
    mieter: mv.mieter.map((m) => ({ id: m.id, name: m.name, email: m.email ?? "", telefon: m.telefon ?? "" })),
  });
}
