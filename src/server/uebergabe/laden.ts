// Lesen eines Übergabeprotokolls und seiner Dateien ohne Rechteprüfung, für Dienste, die selbst geprüft und gefiltert haben: Verwaltung
// (dienste/uebergabeprotokolle.ts, uebergabe-dateien.ts) und Mieter (mieterportal-uebergaben.ts). Ohne Schreibwege und PDF-Erzeugung.

import type { Prisma } from "@/generated/prisma/client";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { leseRaeume, leseSchluessel, leseZaehlerangaben } from "@/server/dienste/uebergabe-schemata";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";

export const UNBEKANNT_PROTOKOLL = "Dieses Übergabeprotokoll gibt es nicht.";

/** Lädt ein Protokoll ohne Rechteprüfung (nur für Dienste, die selbst geprüft und gefiltert haben). Mit `ohneZaehler` bleibt die Zählerliste der Wohnung leer und ungelesen. */
export async function ladeProtokoll(where: Prisma.UebergabeprotokollWhereInput, o: { ohneZaehler?: boolean } = {}) {
  const p = await db.uebergabeprotokoll.findFirst({
    where,
    include: {
      mietverhaeltnis: {
        select: {
          id: true,
          beginn: true,
          ende: true,
          wohnungId: true,
          wohnung: {
            select: {
              id: true,
              bezeichnung: true,
              lage: true,
              zimmer: true,
              wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } },
            },
          },
          mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
        },
      },
      fotos: {
        select: { id: true, raumIndex: true, beschriftung: true, dateiname: true, mimeTyp: true, groesse: true, reihenfolge: true },
        orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }],
      },
      staende: { select: { id: true, zaehlerId: true, datum: true, stand: true, notiz: true } },
    },
  });
  if (!p) throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
  const papierDokument = p.papierUnterschriftDokumentId
    ? await db.dokument.findFirst({
        where: { id: p.papierUnterschriftDokumentId, mietverhaeltnisId: p.mietverhaeltnisId },
        select: { id: true, titel: true },
      })
    : null;
  const zaehler = o.ohneZaehler ? [] : await db.zaehler.findMany({
    where: { wohnungId: p.mietverhaeltnis.wohnungId },
    include: { staende: { select: { datum: true, stand: true, quelle: true }, orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }] } },
    orderBy: [{ art: "asc" }, { nummer: "asc" }],
  });
  return {
    ...p,
    papierDokument,
    raeume: leseRaeume(p.raeume),
    schluessel: leseSchluessel(p.schluessel),
    zaehlerangaben: leseZaehlerangaben(p.zaehlerangaben),
    staende: p.staende.map((s) => ({ ...s, stand: s.stand.toString() })),
    zaehler: zaehler.map((z) => ({
      id: z.id,
      art: z.art,
      nummer: z.nummer,
      einheit: z.einheit,
      lage: z.lage,
      ausgebautAm: z.ausgebautAm,
      staende: z.staende.map((s) => ({ ...s, stand: s.stand.toString() })),
    })),
  };
}

export type ProtokollRoh = Awaited<ReturnType<typeof ladeProtokoll>>;

/** Datei eines Protokolls (Foto oder Unterschrift) aus der Ablage. */
export async function leseProtokollDatei(sha: string, mimeTyp: string, dateiname: string) {
  if (!(await dateiVorhanden(sha))) throw new NichtGefundenFehler("Die Datei fehlt in der Ablage.");
  return { inhalt: await leseAbgelegteDatei(sha), mimeTyp, dateiname };
}
