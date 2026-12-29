// Versand der Mitteilungen an Mieter (Paket „nacharbeit7“), jede Minute aus dem Worker. Regeln und Texte stehen in
// src/lib/erinnerungen/mieter-anlaesse.ts, Einschalten in src/server/dienste/mieterportal-mitteilungen.ts.
//
// - Der Lauf liest den Stand der Daten (z. B. `Schaden.neuesFuerMieterAm`), statt dass der Fachdienst etwas anstößt: So ist die
//   Änderung längst gespeichert, kann am Versand nicht scheitern, und jeder Weg zählt (Web-Oberfläche, REST, MCP).
// - Empfänger je Neuigkeit: Konten der Rolle MIETER mit aktivem Zugang zu genau diesem Mietverhältnis, die Mitteilungen eingeschaltet
//   haben, bevor es die Neuigkeit gab, und sie noch nicht gesehen haben. Geprüft bei jedem Lauf neu, unmittelbar vor dem Senden.
// - Vermerk (`MieterMitteilung`) unter Sperre je Mietverhältnis VOR dem Senden: Zwei Worker oder ein Absturz ergeben höchstens eine
//   Mitteilung zu wenig, nie eine doppelt. War kein Gerät erreichbar (429, 5xx, Netz), gilt die Neuigkeit als offen und kommt nach
//   dem Mindestabstand wieder dran; auch das zählt zur Tagesgrenze.
// - Geräte, die der Push-Dienst als abgelaufen meldet, entfernt `sendeAnGeraete` wie bei der Verwaltung.

import { FENSTER_MS, MIETER_ANLAESSE, MIETER_ANLASS, mieterMitteilung, mitteilungFaellig, TAG_FENSTER_MS, type MieterAnlass } from "@/lib/erinnerungen/mieter-anlaesse";
import { db } from "@/server/db";
import { sendeAnGeraete } from "./push";
import { mieterPushErlaubt } from "./push-stand";

interface MieterFund {
  mietverhaeltnisId: string;
  bezugId: string;
  neuAm: Date;
  ziel: string;
  /** Konten, die diese Neuigkeit schon gesehen haben */
  gesehen: Set<string>;
}

/** Neuigkeiten seit `seit` je Anlass. */
const SUCHE: Record<MieterAnlass, (seit: Date) => Promise<MieterFund[]>> = {
  "schaden-neues": async (seit) => {
    const liste = await db.schaden.findMany({
      where: { gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: { not: null }, neuesFuerMieterAm: { gte: seit } },
      select: { id: true, mietverhaeltnisId: true, neuesFuerMieterAm: true, gesehen: { select: { nutzerId: true, bisAm: true } } },
      orderBy: [{ neuesFuerMieterAm: "asc" }, { id: "asc" }],
    });
    return liste.flatMap(({ id, mietverhaeltnisId, neuesFuerMieterAm: neuAm, gesehen }) =>
      mietverhaeltnisId && neuAm
        ? [{ mietverhaeltnisId, bezugId: id, neuAm, ziel: `/mein/${mietverhaeltnisId}/schaeden/${id}`, gesehen: new Set(gesehen.filter((g) => g.bisAm.getTime() >= neuAm.getTime()).map((g) => g.nutzerId)) }]
        : [],
    );
  },
};

/** Konten, die zu diesem Fund eine Mitteilung bekommen (Dateikopf). */
async function empfaengerFuer(f: MieterFund): Promise<string[]> {
  const konten = await db.user.findMany({
    where: {
      rolle: "MIETER",
      id: { notIn: [...f.gesehen] },
      mieterZugaenge: { some: { gesperrtAm: null, mieter: { mietverhaeltnisId: f.mietverhaeltnisId } } },
      pushAbos: { some: { fuerMieter: true, erstelltAm: { lt: f.neuAm } } },
    },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  return konten.map((k) => k.id);
}

/** Prüft Bündelung, Tagesgrenze und Ruhezeit und vermerkt den Versand; null = jetzt nicht. */
async function merkeVor(anlass: MieterAnlass, f: MieterFund, jetzt: Date): Promise<string | null> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mieter-mitteilung:${f.mietverhaeltnisId}`}))`;
    const zumEintrag = { anlass, bezugId: f.bezugId };
    const letzte = await tx.mieterMitteilung.findFirst({ where: zumEintrag, orderBy: { gesendetAm: "desc" }, select: { gesendetAm: true } });
    const stand = await tx.mieterMitteilung.aggregate({ where: { ...zumEintrag, zugestellt: true }, _max: { standAm: true } });
    const zahlAmTag = await tx.mieterMitteilung.count({ where: { mietverhaeltnisId: f.mietverhaeltnisId, gesendetAm: { gt: new Date(jetzt.getTime() - TAG_FENSTER_MS) } } });
    const lage = { neuAm: f.neuAm, mitgeteiltBis: stand._max.standAm, zuletztAm: letzte?.gesendetAm ?? null, zahlAmTag };
    if (!mitteilungFaellig(lage, MIETER_ANLASS[anlass], jetzt)) return null;
    const m = await tx.mieterMitteilung.create({ data: { ...zumEintrag, mietverhaeltnisId: f.mietverhaeltnisId, standAm: f.neuAm, zugestellt: true, gesendetAm: jetzt }, select: { id: true } });
    return m.id;
  });
}

async function sende(anlass: MieterAnlass, f: MieterFund, jetzt: Date): Promise<boolean> {
  const empfaenger = await empfaengerFuer(f);
  if (empfaenger.length === 0) return false;
  const vermerk = await merkeVor(anlass, f, jetzt);
  if (!vermerk) return false;
  const m = mieterMitteilung(anlass, f.ziel);
  let ok = 0;
  let spaeter = 0;
  for (const nutzerId of empfaenger) {
    const r = await sendeAnGeraete(nutzerId, m, { fuerMieter: true, angemeldetVor: f.neuAm });
    ok += r.ok;
    spaeter += r.spaeter;
  }
  if (ok === 0 && spaeter > 0) await db.mieterMitteilung.update({ where: { id: vermerk }, data: { zugestellt: false } });
  return ok > 0;
}

/** Sendet, was fällig ist; liefert die Zahl der zugestellten Mitteilungen. Ein Fehler bei einer hält die übrigen nicht auf. */
export async function sendeMieterMitteilungen(jetzt: Date = new Date()): Promise<number> {
  if ((await db.pushAbo.count({ where: { fuerMieter: true } })) === 0 || !(await mieterPushErlaubt())) return 0;
  let gesendet = 0;
  for (const anlass of MIETER_ANLAESSE) {
    for (const f of await SUCHE[anlass](new Date(jetzt.getTime() - FENSTER_MS))) {
      try {
        if (await sende(anlass, f, jetzt)) gesendet++;
      } catch (fehler) {
        console.error("Mitteilung an Mieter nicht gesendet:", fehler instanceof Error ? fehler.message : fehler);
      }
    }
  }
  return gesendet;
}
