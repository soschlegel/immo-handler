// Ein Durchgang des Dienstes „mieter-dateien“ und die Frage, wann der nächste fällig ist (Paket „ablage“).

import { db } from "@/server/db";
import { gleicheFreigabeAb, type FreigabeAbgleich } from "./freigabe";
import { raeumeEingangAuf, uebernimmEingang, type Uebernahme } from "./uebernahme";

/** Uploads übernehmen, Freigabe abgleichen, Eingang aufräumen – in dieser Reihenfolge (siehe uebernahme.ts). */
export async function gleicheMieterDateienAb(wurzel: string, jetzt: Date = new Date()): Promise<Uebernahme & FreigabeAbgleich> {
  const uebernahme = await uebernimmEingang(wurzel);
  const freigabe = await gleicheFreigabeAb(wurzel, jetzt);
  await raeumeEingangAuf(wurzel, jetzt);
  return { ...uebernahme, ...freigabe };
}

const FENSTER_MS = 2 * 60 * 1000;

/**
 * Meldet, ob seit dem letzten Aufruf etwas geschehen ist, das den Ordner betreffen kann. Als Anstoß dient das AuditLog: Jeder schreibende Dienst trägt
 * dort in derselben Transaktion ein, auch das Mieter-Image. So braucht kein Dienst, der etwas freigibt, zurücknimmt oder löscht, einen eigenen Aufruf,
 * und keiner lässt sich vergessen. Verglichen werden die Ids der letzten Minuten statt des neuesten Zeitpunkts, weil eine Transaktion später
 * abschließen kann als eine mit jüngerem Eintrag. Was der Kalender ändert (Mietende), findet der regelmäßige Durchgang.
 */
export function macheAnstoss(): (jetzt?: Date) => Promise<boolean> {
  let bekannt: Set<string> | null = null;
  return async (jetzt = new Date()) => {
    const zeilen = await db.auditLog.findMany({ where: { zeitpunkt: { gt: new Date(jetzt.getTime() - FENSTER_MS) } }, select: { id: true }, orderBy: { zeitpunkt: "desc" }, take: 1000 });
    const neu = bekannt === null || zeilen.some((z) => !bekannt!.has(z.id));
    bekannt = new Set(zeilen.map((z) => z.id));
    return neu;
  };
}
