// Was der Eingang der Mieter aus den Einstellungen der Verwaltung braucht (Paket „mieteradresse“): eine Zeile in `MieterImageAngaben`, ohne ein
// Geheimnis. Die Einstellungen selbst (Systemzustand, KI-Endpunkte, Gmail, Versandwege) darf seine Datenbank-Rolle nicht lesen
// (src/server/mieter-rolle/). Hier nur das Lesen; geschrieben wird in mieter-image-angaben-nachfuehren.ts.

import type { MieterImageAngaben } from "@/generated/prisma/client";
import { db, type Tx } from "@/server/db";

export const MIETER_IMAGE_ANGABEN_ID = "mieter";

/** null, solange die Verwaltung die Angaben noch nie geschrieben hat. */
export function leseMieterImageAngaben(client: Tx | typeof db = db): Promise<MieterImageAngaben | null> {
  return client.mieterImageAngaben.findUnique({ where: { id: MIETER_IMAGE_ANGABEN_ID } });
}
