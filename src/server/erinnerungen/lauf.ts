// Lauf der Erinnerungen (Paket „erinnerungen“): für jede Person die Hinweise abgleichen, danach die neuen als
// Mitteilung an ihre Geräte senden. Im Worker als Job „erinnerungen“ alle 15 Minuten (Job-Sperre gegen Doppelläufe,
// `src/server/jobs/arten/erinnerungen.ts`); „Jetzt prüfen“ gleicht nur die eigene Person ab.
//
// Versand je Person: nur mit „Mitteilungen am Gerät“ (Installation und Person) und mindestens einem Gerät; nicht in
// der Ruhezeit (Vorgabe 21–7 Uhr deutscher Zeit) – die Hinweise warten und gehen danach gebündelt („3 neue Hinweise“)
// hinaus; nur Anlässe in `DURCHBRICHT_RUHEZEIT` (vom Mieter gemeldeter Notfall) gehen auch in der Ruhezeit, ihre
// täglichen Wiederholungen (`wiederholtAm`, gesetzt in abgleich.ts) nicht. Gesendet werden ungelesene, aktive Hinweise der letzten 48 Stunden, die noch nicht gesendet sind. Scheitert
// der Versand an allen Geräten nur vorübergehend (429, 5xx, Netz), folgt der nächste Lauf. Ein Lauf ohne Versand
// (`ohneVersand`) legt Neues als zugestellt an (Paket „nachzug2“) – der nächste Lauf sendet dafür nichts nach.
// Leerlauf: je Person eine Abfrage je eingeschaltetem Anlass (keine Abfragen je Objekt), Mietkonten einmal je Lauf.

import { heute as heuteBerechnen } from "@/lib/datum";
import { baueMitteilung, DURCHBRICHT_RUHEZEIT, durchbrichtRuhezeit, type MitteilungsEintrag } from "@/lib/erinnerungen/anlaesse";
import { berlinZeit, inRuhezeit } from "@/lib/erinnerungen/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { gleicheAb } from "./abgleich";
import { beschreibe } from "./anzeige";
import { personenFuerLauf, type Person } from "./personen";
import { sendeAnGeraete } from "./push";
import { pushErlaubt } from "./push-stand";
import type { LaufZwischenspeicher } from "./typen";

export const VERSAND_FENSTER_MS = 48 * 60 * 60 * 1000;

export interface LaufErgebnis {
  personen: number;
  neu: number;
  zurueckgezogen: number;
  gesendet: number;
}

export async function fuehreErinnerungslaufAus(p: { jetzt?: Date; nurNutzerId?: string; ohneVersand?: boolean } = {}): Promise<LaufErgebnis> {
  const jetzt = p.jetzt ?? new Date();
  const heute = heuteBerechnen(jetzt);
  const personen = await personenFuerLauf(p.nurNutzerId);
  const lauf: LaufZwischenspeicher = {};
  const e: LaufErgebnis = { personen: personen.length, neu: 0, zurueckgezogen: 0, gesendet: 0 };
  for (const person of personen) {
    const r = await gleicheAb({ akteur: person.akteur, sicht: await ladeSicht(person.akteur), heute, jetzt, einstellungen: person.einstellungen, lauf, ohneVersand: p.ohneVersand });
    e.neu += r.neu;
    e.zurueckgezogen += r.zurueckgezogen;
  }
  if (!p.ohneVersand) e.gesendet = await versendeNeue(personen, jetzt);
  return e;
}

/** Sendet die neuen Hinweise je Person als eine Mitteilung; liefert die Zahl der Personen, an die gesendet wurde. */
export async function versendeNeue(personen: readonly Person[], jetzt: Date): Promise<number> {
  if (personen.length === 0 || !(await pushErlaubt())) return 0;
  const mitGeraet = new Set(
    (await db.pushAbo.groupBy({ by: ["nutzerId"], where: { fuerMieter: false, nutzerId: { in: personen.map((x) => x.akteur.nutzer.id) } } })).map((g) => g.nutzerId),
  );
  const stunde = berlinZeit(jetzt).stunde;
  const seit = new Date(jetzt.getTime() - VERSAND_FENSTER_MS);
  let gesendet = 0;
  for (const { akteur, einstellungen } of personen) {
    const nutzerId = akteur.nutzer.id;
    if (!einstellungen.mitteilungen || !mitGeraet.has(nutzerId)) continue;
    const ruhe = inRuhezeit(stunde, einstellungen.ruheVon, einstellungen.ruheBis);
    const offen = await db.erinnerung.findMany({
      where: { nutzerId, ...(ruhe ? { anlass: { in: [...DURCHBRICHT_RUHEZEIT] }, wiederholtAm: null } : {}), gesendetAm: null, erledigtAm: null, gelesenAm: null, OR: [{ erzeugtAm: { gte: seit } }, { wiederholtAm: { gte: seit } }] },
      select: { id: true, anlass: true, bezugId: true, datum: true, daten: true, wiederholtAm: true },
      orderBy: [{ datum: "asc" }, { id: "asc" }],
    });
    if (offen.length === 0) continue;
    const texte = await beschreibe(akteur, offen);
    const eintraege: MitteilungsEintrag[] = offen
      .filter((h) => texte.has(h.id))
      .map((h) => {
        const t = texte.get(h.id)!;
        // Die Wiederholung sagt „ist offen“, nicht noch einmal „wurde gemeldet“.
        return { anlass: h.wiederholtAm && h.anlass === "schaden-notfallmeldung" ? "schaden-notfall" : h.anlass, daten: h.daten as { anzahl?: number } | null, ziel: t.ziel, ...(einstellungen.einzelheiten ? { titel: t.titel, text: t.text } : {}) };
      });
    const m = baueMitteilung(eintraege, einstellungen.einzelheiten);
    const r = m ? await sendeAnGeraete(nutzerId, m, { dringend: offen.some((h) => !h.wiederholtAm && durchbrichtRuhezeit(h.anlass)) }) : null;
    if (r && r.ok === 0 && r.spaeter > 0) continue;
    await db.erinnerung.updateMany({ where: { id: { in: offen.map((h) => h.id) }, gesendetAm: null }, data: { gesendetAm: jetzt } });
    if (r && r.ok > 0) gesendet++;
  }
  return gesendet;
}
