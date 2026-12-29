// Abgleich der Hinweise einer Person mit den Anlässen zum Stichtag (Paket „erinnerungen“). Einzige Stelle, die
// Hinweise anlegt, nachführt und zurückzieht. Ausnahmen: Wechselt eine Aufgabe auf „Erledigt“ oder zurück, folgt ihr
// Hinweis sofort (`aufgabe-status.ts`, Paket „startseite“); ebenso bei einer Entscheidung zum Kündigungstermin eines Vertrags
// (`vertrag-entscheidung.ts`, Paket „weiterlaufen“).
//
// - Neu: Fund ohne aktiven Hinweis mit gleichem Schlüssel oder gleicher Kette → Hinweis (je Person und Schlüssel genau
//   einmal; ein früher zurückgezogener Schlüssel entsteht nicht neu).
// - Nachführen: Stichtag und Zahlen eines aktiven Hinweises (ohne neue Mitteilung, Lesestand bleibt).
// - Täglich wiederholen (Paket „nacharbeit7“, `TAEGLICH_WIEDERHOLT`): Wartet der Anlass weiter auf eine Reaktion (`Fund.wiederholen`)
//   und ist die Wiederholung fällig, wird derselbe Hinweis wieder ungelesen und ungesendet. Nur im Lauf des Workers. Lebt so ein
//   Anlass wieder auf (Schaden wieder geöffnet), kommt sein zurückgezogener Hinweis zurück, statt für immer zu fehlen.
// - Ohne Doppel (Paket „luecken“, `doppelte.ts`): Eine Aufgabe der App bekommt keinen Hinweis, solange die gerechnete Frist zum selben
//   Anlass einen hat. Fällt die Frist weg, kommt der Hinweis auf die Aufgabe zurück (`Fund.wiederbeleben`).
// - Zurückziehen: aktiver Hinweis eines verwalteten Anlasses ohne Fund (erledigt, außer Sicht, Anlass abgeschaltet);
//   bei Rückständen, deren Mietverhältnis geprüft wurde, zusätzlich „ausgeglichen“.
// - Wochenübersicht (montags ab 7 Uhr, einmal je Woche): danach, aus den aktiven Hinweisen (`woche.ts`); eine aktive wird nachgeführt.
// Alles für eine Person in einer Transaktion unter einer Sperre je Person (Lauf im Worker und „Jetzt prüfen“).
// - Ohne Versand (`k.ohneVersand`: Seitenaufruf, „Jetzt prüfen“): Neues entsteht als zugestellt (`gesendetAm`), der
//   Worker sendet dafür nichts nach. Dringender wird ein Hinweis nur als neuer Schlüssel (Nebenkosten-Stufe 90/30/7,
//   „ausgeglichen“); entsteht der im Worker, geht er wie bisher hinaus.

import type { Prisma } from "@/generated/prisma/client";
import { wirdTaeglichWiederholt, type Anlass } from "@/lib/erinnerungen/anlaesse";
import { wiederholungFaellig } from "@/lib/erinnerungen/regeln";
import { db } from "@/server/db";
import { ANLASS_REGISTRY } from "./anlaesse";
import { ohneDoppelteAufgaben } from "./doppelte";
import type { Fund, Kontext } from "./typen";
import { wochenuebersicht } from "./woche";

const VERWALTET: readonly Anlass[] = ANLASS_REGISTRY.flatMap((r) => r.definition.anlaesse);

export interface AbgleichErgebnis {
  neu: number;
  zurueckgezogen: number;
}

const gleich = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export async function gleicheAb(k: Kontext): Promise<AbgleichErgebnis> {
  const alle: Fund[] = [];
  const geprueft = new Set<string>();
  for (const { schalter, definition } of ANLASS_REGISTRY) {
    if (!k.einstellungen.anlaesse[schalter]) continue;
    const r = await definition.finde(k);
    alle.push(...r.funde);
    for (const id of r.geprueft ?? []) geprueft.add(id);
  }
  const funde = await ohneDoppelteAufgaben(alle);
  const nutzerId = k.akteur.nutzer.id;

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`erinnerungen:${nutzerId}`}))`;
    const wieder = funde.filter((f) => f.wiederbeleben || wirdTaeglichWiederholt(f.anlass)).map((f) => f.schluessel);
    if (wieder.length > 0) await tx.erinnerung.updateMany({ where: { nutzerId, schluessel: { in: wieder }, erledigtAm: { not: null } }, data: { erledigtAm: null, gelesenAm: null } });
    const bestehend = await tx.erinnerung.findMany({
      where: { nutzerId, erledigtAm: null, anlass: { in: [...VERWALTET] } },
      select: { id: true, schluessel: true, kette: true, anlass: true, bezugId: true, datum: true, daten: true, erzeugtAm: true, gesendetAm: true, wiederholtAm: true },
    });
    const ruhe = { von: k.einstellungen.ruheVon, bis: k.einstellungen.ruheBis };
    const nachSchluessel = new Map(bestehend.map((e) => [e.schluessel, e]));
    const nachKette = new Map(bestehend.filter((e) => e.kette).map((e) => [e.kette!, e]));
    const gesehen = new Set<string>();
    const neu: Prisma.ErinnerungCreateManyInput[] = [];
    for (const f of funde) {
      const e = nachSchluessel.get(f.schluessel) ?? (f.kette ? nachKette.get(f.kette) : undefined);
      if (!e || gesehen.has(e.id)) {
        if (!e) neu.push({ nutzerId, schluessel: f.schluessel, kette: f.kette, anlass: f.anlass, bezugId: f.bezugId, datum: f.datum, daten: f.daten });
        continue;
      }
      gesehen.add(e.id);
      const zuletzt = new Date(Math.max(...[e.erzeugtAm, e.gesendetAm, e.wiederholtAm].map((d) => d?.getTime() ?? 0)));
      const wiederholen = !k.ohneVersand && f.wiederholen === true && wirdTaeglichWiederholt(f.anlass) && wiederholungFaellig(zuletzt, k.jetzt, ruhe);
      if (wiederholen || e.anlass !== f.anlass || e.datum.getTime() !== f.datum.getTime() || !gleich(e.daten, f.daten)) {
        await tx.erinnerung.update({
          where: { id: e.id },
          data: { anlass: f.anlass, datum: f.datum, daten: f.daten, ...(wiederholen ? { wiederholtAm: k.jetzt, gesendetAm: null, gelesenAm: null } : {}) },
        });
      }
    }
    const weg = bestehend.filter((e) => !gesehen.has(e.id));
    if (weg.length > 0) await tx.erinnerung.updateMany({ where: { id: { in: weg.map((e) => e.id) } }, data: { erledigtAm: k.jetzt } });
    for (const e of weg) {
      if (e.anlass === "rueckstand" && e.bezugId && geprueft.has(e.bezugId) && k.einstellungen.anlaesse.rueckstaende) {
        neu.push({ nutzerId, schluessel: `ausgeglichen:${e.schluessel}`, anlass: "ausgeglichen", bezugId: e.bezugId, datum: k.heute });
      }
    }
    // ohne Versand Entstandenes gilt als zugestellt (Paket „nachzug2“); eine spätere Stufe ist ein neuer Hinweis
    if (k.ohneVersand) for (const h of neu) h.gesendetAm = k.jetzt;
    const angelegt = neu.length > 0 ? (await tx.erinnerung.createMany({ data: neu, skipDuplicates: true })).count : 0;
    const woche = await wochenuebersicht(tx, k);
    return { neu: angelegt + woche, zurueckgezogen: weg.length };
  });
}
