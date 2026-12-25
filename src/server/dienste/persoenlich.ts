// Persönliche Einstellungen der Oberfläche (Paket „ansicht“): Ansicht (Eigenheim, Vermietung, Beides) und „Zuschneiden vorschlagen“.
// Jede Person ändert nur ihre eigenen und nur über die Web-Sitzung. Gelesen werden sie mit der Sitzung (`sitzungs-stand.ts`), ohne
// weitere Abfrage. Ohne AuditLog: Es ändern sich weder Fachdaten noch Rechte (wie Lese- und Ausblendstände).

import { z } from "zod";
import { ANSICHTEN } from "@/lib/ansicht/bereiche";
import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { pruefe } from "./gemeinsam";

const schema = z
  .object({
    ansicht: z.enum(ANSICHTEN, "Bitte eine Ansicht wählen.").optional(),
    zuschnittVorschlagen: z.enum(["ja", "nein"]).transform((w) => w === "ja").optional(),
  })
  .strict();

/** Ändert die genannten eigenen Einstellungen; fehlende bleiben, wie sie sind. */
export async function speicherePersoenliches(akteur: Akteur, eingabe: unknown): Promise<void> {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Persönliche Einstellungen ändert jede Person selbst in der Web-Oberfläche.");
  const daten = pruefe(schema, eingabe);
  await db.user.update({ where: { id: akteur.nutzer.id }, data: daten, select: { id: true } });
}
