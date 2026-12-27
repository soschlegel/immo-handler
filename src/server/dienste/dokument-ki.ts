// KI-Auswertung eines Dokuments anstoßen (Paket „pflege3“: aus dokumente.ts gelöst). Die Auswertung selbst läuft im
// Worker (src/server/jobs/arten/dokumente.ts).

import { planeKiSenden } from "@/lib/ki-grundlage";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { JOB_KI_AUSWERTUNG, legeJobAn } from "@/server/jobs/warteschlange";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";
import { verlangeDokumentImBereich } from "./dokumente";

const UNBEKANNT = "Dieses Dokument gibt es nicht.";

/** Keine KI eingerichtet (die REST-API antwortet darauf mit 409). */
export class KiNichtEingerichtetFehler extends RegelFehler {
  constructor() {
    super("Die KI-Auswertung ist nicht eingerichtet. Ein Administrator kann sie unter Einstellungen › Automatik › KI einrichten.");
  }
}

/**
 * Stößt die KI-Auswertung an (ab EDITOR): Job anlegen und kiStatus LAEUFT setzen. Was gesendet wird, regelt
 * `planeKiSenden` (Datei, ausgelesener Text oder per Texterkennung gelesener Text); fehlt der nötige Text, kommt ein
 * Hinweis (Texterkennung abwarten bzw. starten) statt eines Jobs, der sicher scheitert.
 */
export async function sendeDokumentAnKi(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  // Eingeschränkte Sicht: KI-Auswertung nur an eigenen Orten (Paket „zugang“).
  await verlangeDokumentImBereich(akteur, id, "ki");
  const ki = await kiAnzeige();
  if (!ki.verfuegbar) throw new KiNichtEingerichtetFehler();
  const faehigkeit = endpunktFaehigkeit(ki.wirksam);
  return db.$transaction(async (tx) => {
    const dok = await tx.dokument.findUnique({
      where: { id },
      select: { id: true, mimeTyp: true, titel: true, kategorie: true, text: true, textQuelle: true, ocrStatus: true, geschuetzt: true, mitUnterschriftsbild: true },
    });
    if (!dok) throw new NichtGefundenFehler(UNBEKANNT);
    if (dok.geschuetzt) throw new RegelFehler("Dieses Dokument ist geschützt und geht nie an eine KI.");
    const plan = planeKiSenden(dok, faehigkeit);
    if (!plan.ok) throw new RegelFehler(plan.meldung);
    const job = await legeJobAn(tx, JOB_KI_AUSWERTUNG, { objekt: id });
    await tx.dokument.update({ where: { id }, data: { kiStatus: "LAEUFT", kiFehler: null } });
    await auditEintrag(tx, akteur, "ki_senden", "Dokument", id, { titel: dok.titel, jobId: job.id, grundlage: plan.grundlage });
    return { jobId: job.id, neu: job.neu };
  });
}
