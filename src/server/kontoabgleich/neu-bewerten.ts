// Offene Umsätze neu bewerten (Pakete „konto“, „abgleich“): Erkenner und „schon gebucht?“ laufen mit dem heutigen Stand der
// Stammdaten, Zuordnungen und Buchungen erneut. Gebucht und verknüpft wird nichts – auch nicht bei sicheren oder
// eindeutigen Treffern; die Prüfliste zeigt sie nur so an. Anlässe: Knopf „Vorschläge neu berechnen“ (REST/MCP ebenso), eine
// gemerkte, geänderte oder gelöschte Zuordnung, eine geänderte Darlehensnummer, ein verknüpfter oder zurückgenommener Umsatz.
//
// - Nur offene Umsätze der Person; erledigte haben keinen Inhalt mehr.
// - Offene ohne Angaben aus der Datei (zurückgenommen bzw. nach 90 Tagen gelöscht) behalten ihren Vorschlag; neu geprüft wird
//   nur „schon gebucht?“. Sie werden nie „sicher“.
// - Eine Darlehensnummer betrifft alle, die am Ort buchen dürfen: die eigenen Umsätze sofort nach dem Speichern, die der
//   anderen Personen über den Worker (Job „kontoabgleich-neu“, in derselben Transaktion vorgemerkt; `src/server/jobs/arten/`).

import { Prisma } from "@/generated/prisma/client";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import type { Akteur } from "@/server/access/regeln";
import { db, type Tx } from "@/server/db";
import { legeJobAn } from "@/server/jobs/warteschlange";
import { bewerte, mitPruefung, zaehleKonkurrenz } from "./bewerten";
import { ladeKontext } from "./kontext";
import { BEFUND_GRUENDE } from "./schon-gebucht";

export const JOB_KONTOABGLEICH_NEU = "kontoabgleich-neu";
const BLOCK = 200;

export interface NeuBewertet {
  /** offene Umsätze, die neu berechnet wurden */
  geprueft: number;
  /** davon mit geändertem Vorschlag */
  geaendert: number;
}

/** Vorschlag ohne die Angaben der Prüfung „schon gebucht?“. */
function ohneBefund(v: Vorschlag): Vorschlag {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { befund, vorhandene, eindeutig, ortUnsicher, ...rest } = v;
  return {
    ...rest,
    sicher: false,
    gruende: v.gruende.filter((g) => !BEFUND_GRUENDE.has(g.code)),
    ...(v.aufteilung
      ? {
          aufteilung: {
            ...v.aufteilung,
            zeilen: v.aufteilung.zeilen?.map((z) => ({ ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), betragCent: z.betragCent })) ?? null,
          },
        }
      : {}),
  };
}

const VORNE = new Set(["zurueckgenommen", "inhalt_geloescht"]);

/**
 * Bewertet offene Umsätze der Person neu (siehe Dateikopf). `importId` = nur ein Import; `mitBuchungen` = nur Umsätze, deren
 * Vorschlag eine dieser Buchungen nennt (nach dem Verknüpfen: ihr Rest hat sich geändert).
 */
export async function bewerteOffeneNeu(akteur: Akteur, p: { importId?: string; mitBuchungen?: readonly string[] } = {}): Promise<NeuBewertet> {
  const where: Prisma.KontoumsatzWhereInput = { nutzerId: akteur.nutzer.id, status: "OFFEN" };
  const alle = await db.kontoumsatz.findMany({ where, select: { datum: true, betragCent: true, ibanHash: true, gegenseite: true } });
  if (alle.length === 0) return { geprueft: 0, geaendert: 0 };
  const konkurrenz = zaehleKonkurrenz(alle);
  const betroffen = p.mitBuchungen ? new Set(p.mitBuchungen) : null;
  let ctx: Awaited<ReturnType<typeof ladeKontext>> | null = null;
  const ergebnis: NeuBewertet = { geprueft: 0, geaendert: 0 };
  let ab: string | undefined;
  for (;;) {
    const offen = await db.kontoumsatz.findMany({
      where: { ...where, ...(p.importId ? { importId: p.importId } : {}) },
      select: { id: true, datum: true, betragCent: true, gegenseite: true, verwendungszweck: true, ibanHash: true, ibanMaske: true, vorschlag: true, inhaltGeloeschtAm: true },
      orderBy: { id: "asc" },
      take: BLOCK,
      ...(ab ? { cursor: { id: ab }, skip: 1 } : {}),
    });
    for (const o of offen) {
      const alt = o.vorschlag as unknown as Vorschlag | null;
      if (betroffen && ![...(alt?.vorhandene ?? []), ...(alt?.aufteilung?.zeilen ?? []).flatMap((z) => z.vorhandene ?? [])].some((id) => betroffen.has(id))) continue;
      const anzahl = konkurrenz(o);
      let neu: Vorschlag;
      if (o.inhaltGeloeschtAm || alt?.gruende.some((g) => g.code === "zurueckgenommen")) {
        if (!alt) continue;
        neu = { ...(await mitPruefung(akteur, o, ohneBefund(alt), anzahl)), sicher: false };
        neu.gruende = [...neu.gruende.filter((g) => VORNE.has(g.code)), ...neu.gruende.filter((g) => !VORNE.has(g.code))];
      } else {
        ctx ??= await ladeKontext(akteur);
        neu = await bewerte(
          akteur,
          { nr: 0, datum: o.datum, wertstellung: null, betragCent: o.betragCent, gegenseite: o.gegenseite ?? "", zweck: o.verwendungszweck ?? "", buchungstext: "", iban: o.ibanMaske, konto: null, kategorie: null, ibanHash: o.ibanHash },
          ctx,
          anzahl,
        );
      }
      ergebnis.geprueft++;
      if (gleich(alt, neu)) continue;
      const { count } = await db.kontoumsatz.updateMany({ where: { id: o.id, status: "OFFEN" }, data: { vorschlag: neu as unknown as Prisma.InputJsonObject } });
      ergebnis.geaendert += count;
    }
    if (offen.length < BLOCK) return ergebnis;
    ab = offen.at(-1)!.id;
  }
}

/** Inhaltlich gleich (die Datenbank ordnet die Schlüssel eines JSON-Werts um). */
function gleich(a: unknown, b: unknown): boolean {
  const sortiert = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(sortiert) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, w]) => w !== undefined).sort(([m], [n]) => (m < n ? -1 : 1)).map(([k, w]) => [k, sortiert(w)])) : x;
  return JSON.stringify(sortiert(a)) === JSON.stringify(sortiert(b));
}

/** Merkt für alle anderen Personen mit offenen Umsätzen vor, dass der Worker sie neu bewertet (in der Transaktion des Aufrufers). */
export async function merkeNeubewertungVorInTx(tx: Tx, akteur: Akteur): Promise<void> {
  const andere = await tx.kontoumsatz.findMany({ where: { status: "OFFEN", nutzerId: { not: akteur.nutzer.id } }, distinct: ["nutzerId"], select: { nutzerId: true }, orderBy: { nutzerId: "asc" } });
  for (const n of andere) await legeJobAn(tx, JOB_KONTOABGLEICH_NEU, { objekt: n.nutzerId });
}
