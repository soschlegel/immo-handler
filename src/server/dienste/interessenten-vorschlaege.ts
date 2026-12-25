// Eingaben eines Interessenten prüfen und übernehmen (Paket „interessenten“): nur ein Mensch ab EDITOR in der Web-Oberfläche, je Feld
// oder gesammelt. Die Vorschläge rechnet der Dienst selbst neu (src/lib/interessenten/vorschlaege.ts); aus dem Formular kommen nur die
// Namen der gewählten Felder und das Kennzeichen des gezeigten Stands.

import { MAX_PERSONEN } from "@/lib/interessenten/arten";
import { baueVorschlaege, EIGENE_FELDER, PERSON_FELDER, type StandDaten, type Vorschlag } from "@/lib/interessenten/vorschlaege";
import { KonfliktFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { alsStand, geltendeEingaben, kennzeichen, ladeLinks, ladeStammdaten } from "@/server/interessenten/laden";
import { eigeneFelder, speicherePersonen } from "@/server/interessenten/speichern";
import { pruefe } from "./gemeinsam";
import { verlangeInteressent } from "./interessenten";
import { interessentSchema } from "./interessenten-schemata";

/** Übernimmt die gewählten Vorschläge (`schluessel`) in die Stammdaten; `gezeigt` ist das Kennzeichen des gezeigten Stands. */
export async function uebernimmVorschlaege(akteur: Akteur, id: string, gezeigt: unknown, schluessel: readonly string[]): Promise<{ uebernommen: number }> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  return db.$transaction(async (tx) => {
    const x = await verlangeInteressent(tx, akteur, id);
    const eingaben = geltendeEingaben(await ladeLinks(tx, id, x.stand));
    if (gezeigt !== kennzeichen(x.version, eingaben)) throw new KonfliktFehler();
    const stand = alsStand(await ladeStammdaten(tx, id));
    const alle = baueVorschlaege(stand, eingaben.map((l) => l.angaben!));
    const gewaehlt = alle.filter((v) => schluessel.includes(v.schluessel));
    if (gewaehlt.length === 0) throw new RegelFehler("Bitte mindestens eine Angabe zum Übernehmen wählen.");
    const d = wendeAn(stand, mitNamenNeuer(alle, gewaehlt));
    const neu = pruefe(interessentSchema.omit({ notiz: true }), d);
    const { count } = await tx.interessent.updateMany({ where: { id, version: x.version }, data: { ...eigeneFelder(neu), geprueftAm: new Date(), version: { increment: 1 } } });
    if (count === 0) throw new KonfliktFehler();
    await speicherePersonen(tx, id, neu.personen);
    await auditEintrag(tx, akteur, "uebernehmen", "Interessent", id, { felder: gewaehlt.length });
    return { uebernommen: gewaehlt.length };
  });
}

/** Eine neue Person entsteht nur mit Vor- und Nachnamen, auch wenn nur ein anderes Feld angekreuzt ist. */
function mitNamenNeuer(alle: Vorschlag[], gewaehlt: Vorschlag[]): Vorschlag[] {
  const neue = new Set(gewaehlt.filter((v) => v.neuePerson).map((v) => v.schluessel.split(".")[1]));
  const dazu = alle.filter((v) => v.neuePerson && neue.has(v.schluessel.split(".")[1]) && /\.(vorname|name)$/.test(v.schluessel) && !gewaehlt.includes(v));
  return [...gewaehlt, ...dazu];
}

function wendeAn(stand: StandDaten, gewaehlt: Vorschlag[]): Record<string, unknown> {
  const personen = new Map(stand.personen.map((p, i) => [i, { ...p } as Record<string, unknown>]));
  const daten: Record<string, unknown> = { ...stand.eigene };
  for (const v of gewaehlt) {
    const [art, a, b] = v.schluessel.split(".");
    if (art === "eigen" && (EIGENE_FELDER as readonly string[]).includes(a)) daten[a] = v.wert;
    if (art === "person" && (PERSON_FELDER as readonly string[]).includes(b)) personen.set(Number(a), { ...(personen.get(Number(a)) ?? {}), [b]: v.wert });
  }
  daten.personen = [...personen.entries()].sort(([a], [b]) => a - b).map(([, p]) => p).slice(0, MAX_PERSONEN);
  return daten;
}

/** „Angaben geprüft“: erledigt den Hinweis auf neue Eingaben, ohne etwas zu übernehmen. */
export async function markiereGeprueft(akteur: Akteur, id: string): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  await db.$transaction(async (tx) => {
    await verlangeInteressent(tx, akteur, id);
    await tx.interessent.update({ where: { id }, data: { geprueftAm: new Date() } });
    await auditEintrag(tx, akteur, "geprueft", "Interessent", id);
  });
}
